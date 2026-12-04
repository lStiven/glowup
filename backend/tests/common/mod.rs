#![allow(dead_code)]

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use lambda_http::{Body, Request, Response};
use serde_json::{json, Value};

use mi_agenda_backend::handler::{route_request, HandlerConfig};
use mi_agenda_backend::mailer::EmailSender;
use mi_agenda_backend::models::{
    AppError, Appointment, Client, RecoveryChallenge, ServiceItem, UserAccount,
};
use mi_agenda_backend::repo::SalonRepository;
use mi_agenda_backend::services::SalonService;

#[derive(Debug, Clone)]
pub struct SentRecoveryEmail {
    pub to_email: String,
    pub code: String,
    pub salon_name: String,
}

#[derive(Default)]
pub struct InMemoryEmailSender {
    pub sent: Mutex<Vec<SentRecoveryEmail>>,
}

#[async_trait]
impl EmailSender for InMemoryEmailSender {
    async fn send_recovery_code(
        &self,
        to_email: &str,
        code: &str,
        salon_name: &str,
    ) -> Result<(), AppError> {
        self.sent.lock().unwrap().push(SentRecoveryEmail {
            to_email: to_email.to_string(),
            code: code.to_string(),
            salon_name: salon_name.to_string(),
        });
        Ok(())
    }
}

/// Pure in-memory CRUD repository without duplicated business logic.
/// All business rules (overlap checks, client deduplication/upsert, sorting) run through `SalonService`.
pub struct InMemorySalonRepository {
    users: Mutex<HashMap<String, UserAccount>>,
    email_index: Mutex<HashMap<String, String>>,
    recovery_challenges: Mutex<HashMap<String, RecoveryChallenge>>,
    appointments: Mutex<HashMap<String, HashMap<String, Appointment>>>,
    clients: Mutex<HashMap<String, HashMap<String, Client>>>,
    services: Mutex<HashMap<String, HashMap<String, ServiceItem>>>,
}

impl InMemorySalonRepository {
    pub fn new() -> Self {
        Self {
            users: Mutex::new(HashMap::new()),
            email_index: Mutex::new(HashMap::new()),
            recovery_challenges: Mutex::new(HashMap::new()),
            appointments: Mutex::new(HashMap::new()),
            clients: Mutex::new(HashMap::new()),
            services: Mutex::new(HashMap::new()),
        }
    }

    pub fn insert_legacy_user(&self, user: UserAccount) {
        self.users
            .lock()
            .unwrap()
            .insert(user.username.clone(), user);
    }

    pub fn expire_recovery_challenge(&self, email: &str, expired_at_ms: i64) {
        if let Some(ch) = self.recovery_challenges.lock().unwrap().get_mut(email) {
            ch.expires_at_ms = expired_at_ms;
        }
    }
}

impl Default for InMemorySalonRepository {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl SalonRepository for InMemorySalonRepository {
    async fn create_user(&self, user: &UserAccount) -> Result<(), AppError> {
        let mut users = self.users.lock().unwrap();
        let mut emails = self.email_index.lock().unwrap();
        let conflict_msg =
            "Ese usuario o correo ya está registrado. Prueba con otro o recupera tu cuenta.";

        if users.contains_key(&user.username) {
            return Err(AppError::Conflict(conflict_msg.to_string()));
        }
        if let Some(email) = user.email.as_deref().filter(|e| !e.is_empty()) {
            if emails.contains_key(email) {
                return Err(AppError::Conflict(conflict_msg.to_string()));
            }
            emails.insert(email.to_string(), user.username.clone());
        }
        users.insert(user.username.clone(), user.clone());
        Ok(())
    }

    async fn find_user_by_username(&self, username: &str) -> Result<Option<UserAccount>, AppError> {
        Ok(self.users.lock().unwrap().get(username).cloned())
    }

    async fn find_user_by_email(&self, email: &str) -> Result<Option<UserAccount>, AppError> {
        let username = self.email_index.lock().unwrap().get(email).cloned();
        match username {
            Some(u) => Ok(self.users.lock().unwrap().get(&u).cloned()),
            None => Ok(None),
        }
    }

    async fn update_user_email(
        &self,
        username: &str,
        user_id: &str,
        old_email: Option<&str>,
        new_email: &str,
        updated_at: &str,
    ) -> Result<(), AppError> {
        let mut users = self.users.lock().unwrap();
        let mut emails = self.email_index.lock().unwrap();

        if let Some(owner) = emails.get(new_email) {
            if owner != username {
                return Err(AppError::Conflict(
                    "No fue posible asociar ese correo. Verifica que no esté en uso en otra cuenta."
                        .to_string(),
                ));
            }
        }

        let Some(user) = users.get_mut(username) else {
            return Err(AppError::NotFound("No se encontró la cuenta.".to_string()));
        };
        if user.id != user_id {
            return Err(AppError::NotFound("No se encontró la cuenta.".to_string()));
        }

        if let Some(prev) = old_email.filter(|e| !e.is_empty() && *e != new_email) {
            emails.remove(prev);
        }
        emails.insert(new_email.to_string(), username.to_string());
        user.email = Some(new_email.to_string());
        user.updated_at = updated_at.to_string();
        Ok(())
    }

    async fn update_user_pin(
        &self,
        username: &str,
        user_id: &str,
        new_pin_hash: &str,
        updated_at: &str,
    ) -> Result<(), AppError> {
        let mut users = self.users.lock().unwrap();
        let Some(user) = users.get_mut(username) else {
            return Err(AppError::NotFound("No se encontró la cuenta.".to_string()));
        };
        if user.id != user_id {
            return Err(AppError::NotFound("No se encontró la cuenta.".to_string()));
        }
        user.pin_hash = new_pin_hash.to_string();
        user.updated_at = updated_at.to_string();
        Ok(())
    }

    async fn get_recovery_challenge(
        &self,
        email: &str,
    ) -> Result<Option<RecoveryChallenge>, AppError> {
        Ok(self.recovery_challenges.lock().unwrap().get(email).cloned())
    }

    async fn save_recovery_challenge(&self, challenge: &RecoveryChallenge) -> Result<(), AppError> {
        self.recovery_challenges
            .lock()
            .unwrap()
            .insert(challenge.email.clone(), challenge.clone());
        Ok(())
    }

    async fn increment_recovery_attempts(&self, email: &str) -> Result<u32, AppError> {
        let mut map = self.recovery_challenges.lock().unwrap();
        let Some(ch) = map.get_mut(email) else {
            return Ok(u32::MAX);
        };
        ch.attempts = ch.attempts.saturating_add(1);
        Ok(ch.attempts)
    }

    async fn delete_recovery_challenge(&self, email: &str) -> Result<(), AppError> {
        self.recovery_challenges.lock().unwrap().remove(email);
        Ok(())
    }

    async fn list_appointments(
        &self,
        user_id: &str,
        from_date: &str,
        to_date: &str,
    ) -> Result<Vec<Appointment>, AppError> {
        let all = self.appointments.lock().unwrap();
        let Some(map) = all.get(user_id) else {
            return Ok(Vec::new());
        };
        let mut list: Vec<Appointment> = map
            .values()
            .filter(|a| a.date.as_str() >= from_date && a.date.as_str() <= to_date)
            .cloned()
            .collect();
        list.sort_by(|a, b| {
            format!("{}T{}", a.date, a.time).cmp(&format!("{}T{}", b.date, b.time))
        });
        Ok(list)
    }

    async fn get_appointment(
        &self,
        user_id: &str,
        id: &str,
    ) -> Result<Option<Appointment>, AppError> {
        Ok(self
            .appointments
            .lock()
            .unwrap()
            .get(user_id)
            .and_then(|m| m.get(id))
            .cloned())
    }

    async fn save_appointment(&self, user_id: &str, appt: &Appointment) -> Result<(), AppError> {
        self.appointments
            .lock()
            .unwrap()
            .entry(user_id.to_string())
            .or_default()
            .insert(appt.id.clone(), appt.clone());
        Ok(())
    }

    async fn delete_appointment(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        if let Some(map) = self.appointments.lock().unwrap().get_mut(user_id) {
            map.remove(id);
        }
        Ok(())
    }

    async fn list_clients(&self, user_id: &str) -> Result<Vec<Client>, AppError> {
        Ok(self
            .clients
            .lock()
            .unwrap()
            .get(user_id)
            .map(|m| m.values().cloned().collect())
            .unwrap_or_default())
    }

    async fn get_client(&self, user_id: &str, id: &str) -> Result<Option<Client>, AppError> {
        Ok(self
            .clients
            .lock()
            .unwrap()
            .get(user_id)
            .and_then(|m| m.get(id))
            .cloned())
    }

    async fn save_client(&self, user_id: &str, client: &Client) -> Result<(), AppError> {
        self.clients
            .lock()
            .unwrap()
            .entry(user_id.to_string())
            .or_default()
            .insert(client.id.clone(), client.clone());
        Ok(())
    }

    async fn delete_client(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        if let Some(map) = self.clients.lock().unwrap().get_mut(user_id) {
            map.remove(id);
        }
        Ok(())
    }
    async fn list_services(&self, user_id: &str) -> Result<Vec<ServiceItem>, AppError> {
        Ok(self
            .services
            .lock()
            .unwrap()
            .get(user_id)
            .map(|m| m.values().cloned().collect())
            .unwrap_or_default())
    }

    async fn get_service(&self, user_id: &str, id: &str) -> Result<Option<ServiceItem>, AppError> {
        Ok(self
            .services
            .lock()
            .unwrap()
            .get(user_id)
            .and_then(|m| m.get(id))
            .cloned())
    }

    async fn save_service(&self, user_id: &str, service: &ServiceItem) -> Result<(), AppError> {
        self.services
            .lock()
            .unwrap()
            .entry(user_id.to_string())
            .or_default()
            .insert(service.id.clone(), service.clone());
        Ok(())
    }

    async fn delete_service(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        if let Some(map) = self.services.lock().unwrap().get_mut(user_id) {
            map.remove(id);
        }
        Ok(())
    }
}

pub struct TestApp {
    pub repo: Arc<InMemorySalonRepository>,
    pub service: SalonService<ArcRepo>,
    pub mailer: Arc<InMemoryEmailSender>,
    pub config: HandlerConfig,
}

#[derive(Clone)]
pub struct ArcRepo(pub Arc<InMemorySalonRepository>);

#[async_trait]
impl SalonRepository for ArcRepo {
    async fn create_user(&self, user: &UserAccount) -> Result<(), AppError> {
        self.0.create_user(user).await
    }
    async fn find_user_by_username(&self, username: &str) -> Result<Option<UserAccount>, AppError> {
        self.0.find_user_by_username(username).await
    }
    async fn find_user_by_email(&self, email: &str) -> Result<Option<UserAccount>, AppError> {
        self.0.find_user_by_email(email).await
    }
    async fn update_user_email(
        &self,
        username: &str,
        user_id: &str,
        old_email: Option<&str>,
        new_email: &str,
        updated_at: &str,
    ) -> Result<(), AppError> {
        self.0
            .update_user_email(username, user_id, old_email, new_email, updated_at)
            .await
    }
    async fn update_user_pin(
        &self,
        username: &str,
        user_id: &str,
        new_pin_hash: &str,
        updated_at: &str,
    ) -> Result<(), AppError> {
        self.0
            .update_user_pin(username, user_id, new_pin_hash, updated_at)
            .await
    }
    async fn get_recovery_challenge(
        &self,
        email: &str,
    ) -> Result<Option<RecoveryChallenge>, AppError> {
        self.0.get_recovery_challenge(email).await
    }
    async fn save_recovery_challenge(&self, challenge: &RecoveryChallenge) -> Result<(), AppError> {
        self.0.save_recovery_challenge(challenge).await
    }
    async fn increment_recovery_attempts(&self, email: &str) -> Result<u32, AppError> {
        self.0.increment_recovery_attempts(email).await
    }
    async fn delete_recovery_challenge(&self, email: &str) -> Result<(), AppError> {
        self.0.delete_recovery_challenge(email).await
    }
    async fn list_appointments(
        &self,
        user_id: &str,
        from_date: &str,
        to_date: &str,
    ) -> Result<Vec<Appointment>, AppError> {
        self.0.list_appointments(user_id, from_date, to_date).await
    }
    async fn get_appointment(
        &self,
        user_id: &str,
        id: &str,
    ) -> Result<Option<Appointment>, AppError> {
        self.0.get_appointment(user_id, id).await
    }
    async fn save_appointment(&self, user_id: &str, appt: &Appointment) -> Result<(), AppError> {
        self.0.save_appointment(user_id, appt).await
    }
    async fn delete_appointment(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        self.0.delete_appointment(user_id, id).await
    }
    async fn list_clients(&self, user_id: &str) -> Result<Vec<Client>, AppError> {
        self.0.list_clients(user_id).await
    }
    async fn get_client(&self, user_id: &str, id: &str) -> Result<Option<Client>, AppError> {
        self.0.get_client(user_id, id).await
    }
    async fn save_client(&self, user_id: &str, client: &Client) -> Result<(), AppError> {
        self.0.save_client(user_id, client).await
    }
    async fn delete_client(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        self.0.delete_client(user_id, id).await
    }
    async fn list_services(&self, user_id: &str) -> Result<Vec<ServiceItem>, AppError> {
        self.0.list_services(user_id).await
    }
    async fn get_service(&self, user_id: &str, id: &str) -> Result<Option<ServiceItem>, AppError> {
        self.0.get_service(user_id, id).await
    }
    async fn save_service(&self, user_id: &str, service: &ServiceItem) -> Result<(), AppError> {
        self.0.save_service(user_id, service).await
    }
    async fn delete_service(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        self.0.delete_service(user_id, id).await
    }
}

impl TestApp {
    pub fn new() -> Self {
        let repo = Arc::new(InMemorySalonRepository::new());
        let mailer = Arc::new(InMemoryEmailSender::default());
        Self {
            repo: Arc::clone(&repo),
            service: SalonService::new(ArcRepo(repo), mailer.clone()),
            mailer,
            config: HandlerConfig {
                token_secret: "unit-test-secret-key".to_string(),
                allowed_origin: "*".to_string(),
            },
        }
    }

    pub async fn request(
        &self,
        method: &str,
        uri: &str,
        body: Option<Value>,
        token: Option<&str>,
    ) -> (u16, Value) {
        let req = make_request(method, uri, body, token);
        response_json(route_request(req, &self.service, &self.config).await)
    }

    pub async fn register(&self, username: &str, pin: &str, salon_name: &str) -> String {
        let email = format!("{username}@test.local");
        self.register_with_email(username, &email, pin, salon_name)
            .await
    }

    pub async fn register_with_email(
        &self,
        username: &str,
        email: &str,
        pin: &str,
        salon_name: &str,
    ) -> String {
        let (status, body) = self
            .request(
                "POST",
                "/auth/register",
                Some(json!({
                    "username": username,
                    "email": email,
                    "pin": pin,
                    "salonName": salon_name
                })),
                None,
            )
            .await;
        assert_eq!(status, 201);
        body["token"].as_str().unwrap().to_string()
    }

    pub fn sent_emails(&self) -> Vec<SentRecoveryEmail> {
        self.mailer.sent.lock().unwrap().clone()
    }

    pub fn last_code_for(&self, email: &str) -> Option<String> {
        self.mailer
            .sent
            .lock()
            .unwrap()
            .iter()
            .rev()
            .find(|e| e.to_email == email)
            .map(|e| e.code.clone())
    }
}

fn make_request(method: &str, uri: &str, body: Option<Value>, token: Option<&str>) -> Request {
    let mut builder = lambda_http::http::Request::builder()
        .method(method)
        .uri(format!("https://example.com{uri}"));
    if let Some(t) = token {
        builder = builder.header("authorization", format!("Bearer {t}"));
    }
    let body_payload = match body {
        Some(v) => Body::from(v.to_string()),
        None => Body::Empty,
    };
    builder.body(body_payload).unwrap()
}

fn response_json(resp: Response<Body>) -> (u16, Value) {
    let status = resp.status().as_u16();
    let text = match resp.body() {
        Body::Text(s) => s.clone(),
        Body::Binary(b) => String::from_utf8_lossy(b).to_string(),
        Body::Empty => "{}".to_string(),
    };
    (status, serde_json::from_str(&text).unwrap_or(json!({})))
}
