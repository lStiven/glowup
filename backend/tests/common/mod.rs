#![allow(dead_code)]

use std::collections::HashMap;
use std::sync::Mutex;

use async_trait::async_trait;
use lambda_http::{Body, Request, Response};
use serde_json::{json, Value};

use mi_agenda_backend::handler::{route_request, HandlerConfig};
use mi_agenda_backend::models::{AppError, Appointment, Client, UserAccount};
use mi_agenda_backend::repo::SalonRepository;
use mi_agenda_backend::services::SalonService;

/// Pure in-memory CRUD repository without duplicated business logic.
/// All business rules (overlap checks, client deduplication/upsert, sorting) run through `SalonService`.
pub struct InMemorySalonRepository {
    users: Mutex<HashMap<String, UserAccount>>,
    appointments: Mutex<HashMap<String, HashMap<String, Appointment>>>,
    clients: Mutex<HashMap<String, HashMap<String, Client>>>,
}

impl InMemorySalonRepository {
    pub fn new() -> Self {
        Self {
            users: Mutex::new(HashMap::new()),
            appointments: Mutex::new(HashMap::new()),
            clients: Mutex::new(HashMap::new()),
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
        if users.contains_key(&user.username) {
            return Err(AppError::Conflict(
                "Ese nombre de usuario ya está registrado. Elige otro.".to_string(),
            ));
        }
        users.insert(user.username.clone(), user.clone());
        Ok(())
    }

    async fn find_user_by_username(&self, username: &str) -> Result<Option<UserAccount>, AppError> {
        Ok(self.users.lock().unwrap().get(username).cloned())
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
}

pub struct TestApp {
    pub service: SalonService<InMemorySalonRepository>,
    pub config: HandlerConfig,
}

impl TestApp {
    pub fn new() -> Self {
        Self {
            service: SalonService::new(InMemorySalonRepository::new()),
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
        let (status, body) = self
            .request(
                "POST",
                "/auth/register",
                Some(json!({
                    "username": username,
                    "pin": pin,
                    "salonName": salon_name
                })),
                None,
            )
            .await;
        assert_eq!(status, 201);
        body["token"].as_str().unwrap().to_string()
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
