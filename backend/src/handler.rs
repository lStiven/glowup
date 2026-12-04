use chrono::Utc;
use lambda_http::{Body, Request, RequestExt, Response};
use serde_json::{json, Value};

use crate::auth::{hash_pin, sign_token, verify_pin_hash, verify_token};
use crate::models::{
    is_valid_date, validate_appointment_input, validate_client_input, validate_login_input,
    validate_register_input, AppError, AppointmentInput, ClientInput, LoginInput, RegisterInput,
    StatusUpdateInput,
};
use crate::repo::SalonRepository;

#[derive(Debug, Clone)]
pub struct HandlerConfig {
    pub token_secret: String,
    pub allowed_origin: String,
}

fn json_response(status: u16, body: Value, origin: &str) -> Response<Body> {
    Response::builder()
        .status(status)
        .header("Content-Type", "application/json; charset=utf-8")
        .header("Access-Control-Allow-Origin", origin)
        .header(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization",
        )
        .header(
            "Access-Control-Allow-Methods",
            "GET, POST, PUT, PATCH, DELETE, OPTIONS",
        )
        .body(Body::from(body.to_string()))
        .expect("valid HTTP response")
}

fn parse_body<T: serde::de::DeserializeOwned>(req: &Request) -> Result<T, AppError> {
    let bytes = match req.body() {
        Body::Empty => &b"{}"[..],
        Body::Text(s) if s.trim().is_empty() => &b"{}"[..],
        Body::Text(s) => s.as_bytes(),
        Body::Binary(b) if b.is_empty() => &b"{}"[..],
        Body::Binary(b) => b.as_slice(),
    };

    serde_json::from_slice::<T>(bytes)
        .map_err(|_| AppError::Validation("El cuerpo de la petición no es válido.".to_string()))
}

fn extract_bearer_token(req: &Request) -> Option<String> {
    let header_val = req
        .headers()
        .get("authorization")
        .and_then(|v| v.to_str().ok())?;
    let trimmed = header_val.trim();
    let rest = trimmed
        .strip_prefix("Bearer ")
        .or_else(|| trimmed.strip_prefix("bearer "))?;
    let token = rest.trim();
    if token.is_empty() {
        None
    } else {
        Some(token.to_string())
    }
}

fn extract_query_param(req: &Request, key: &str) -> Option<String> {
    if let Some(val) = req.query_string_parameters().first(key) {
        return Some(val.to_string());
    }
    let query = req.uri().query()?;
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == key {
                return Some(v.to_string());
            }
        }
    }
    None
}

fn map_error(err: AppError, origin: &str) -> Response<Body> {
    match err {
        AppError::Validation(msg) => json_response(400, json!({ "error": msg }), origin),
        AppError::Conflict(msg) => json_response(409, json!({ "error": msg }), origin),
        AppError::NotFound(msg) => json_response(404, json!({ "error": msg }), origin),
        AppError::Internal(msg) => {
            tracing::error!("Internal error: {msg}");
            json_response(
                500,
                json!({ "error": "Error interno del servidor." }),
                origin,
            )
        }
    }
}

/// Routes every API Gateway HTTP request to the salon repository with strict per-user isolation.
pub async fn route_request<R: SalonRepository>(
    req: Request,
    repo: &R,
    config: &HandlerConfig,
) -> Response<Body> {
    let origin = if config.allowed_origin.is_empty() {
        "*"
    } else {
        config.allowed_origin.as_str()
    };

    let method = req.method().as_str().to_uppercase();
    let raw_path = req.uri().path();
    let path = if raw_path.len() > 1 {
        raw_path.trim_end_matches('/')
    } else {
        raw_path
    };

    if method == "OPTIONS" {
        return Response::builder()
            .status(204)
            .header("Access-Control-Allow-Origin", origin)
            .header(
                "Access-Control-Allow-Headers",
                "Content-Type, Authorization",
            )
            .header(
                "Access-Control-Allow-Methods",
                "GET, POST, PUT, PATCH, DELETE, OPTIONS",
            )
            .body(Body::Empty)
            .expect("valid OPTIONS response");
    }

    if method == "GET" && path == "/health" {
        return json_response(200, json!({ "ok": true }), origin);
    }

    if method == "POST" && path == "/auth/register" {
        let raw_input = match parse_body::<RegisterInput>(&req) {
            Ok(p) => p,
            Err(e) => return map_error(e, origin),
        };
        let input = match validate_register_input(raw_input) {
            Ok(v) => v,
            Err(e) => return map_error(e, origin),
        };
        let pin_hash = hash_pin(&input.pin);
        let account = match repo
            .create_user(&input.username, &input.salon_name, &pin_hash)
            .await
        {
            Ok(u) => u,
            Err(e) => return map_error(e, origin),
        };
        let public_user = account.to_public();
        let (token, expires_at) = sign_token(
            &public_user,
            &config.token_secret,
            Utc::now().timestamp_millis(),
        );
        return json_response(
            201,
            json!({ "token": token, "expiresAt": expires_at, "user": public_user }),
            origin,
        );
    }

    if method == "POST" && path == "/auth/login" {
        let raw_input = match parse_body::<LoginInput>(&req) {
            Ok(p) => p,
            Err(e) => return map_error(e, origin),
        };
        let input = match validate_login_input(raw_input) {
            Ok(v) => v,
            Err(e) => return map_error(e, origin),
        };
        let account = match repo.find_user_by_username(&input.username).await {
            Ok(Some(u)) => u,
            Ok(None) => {
                return json_response(401, json!({ "error": "Usuario o PIN incorrecto." }), origin);
            }
            Err(e) => return map_error(e, origin),
        };

        if !verify_pin_hash(&input.pin, &account.pin_hash) {
            return json_response(401, json!({ "error": "Usuario o PIN incorrecto." }), origin);
        }

        let public_user = account.to_public();
        let (token, expires_at) = sign_token(
            &public_user,
            &config.token_secret,
            Utc::now().timestamp_millis(),
        );
        return json_response(
            200,
            json!({ "token": token, "expiresAt": expires_at, "user": public_user }),
            origin,
        );
    }

    // Require valid Bearer token for all remaining endpoints
    let now_ms = Utc::now().timestamp_millis();
    let Some(token) = extract_bearer_token(&req) else {
        return json_response(
            401,
            json!({ "error": "Sesión inválida o expirada. Inicia sesión nuevamente." }),
            origin,
        );
    };
    let Some(auth_user) = verify_token(&token, &config.token_secret, now_ms) else {
        return json_response(
            401,
            json!({ "error": "Sesión inválida o expirada. Inicia sesión nuevamente." }),
            origin,
        );
    };
    let user_id = auth_user.user_id.as_str();

    let result: Result<Response<Body>, AppError> = async {
        if path == "/auth/me" && method == "GET" {
            return Ok(json_response(
                200,
                json!({ "user": auth_user.to_public() }),
                origin,
            ));
        }

        // /appointments
        if path == "/appointments" && method == "GET" {
            let from =
                extract_query_param(&req, "from").unwrap_or_else(|| "2000-01-01".to_string());
            let to = extract_query_param(&req, "to").unwrap_or_else(|| "2099-12-31".to_string());
            if !is_valid_date(&from) || !is_valid_date(&to) {
                return Err(AppError::Validation(
                    "Los parámetros from y to deben tener formato YYYY-MM-DD.".to_string(),
                ));
            }
            let appointments = repo.list_appointments(user_id, &from, &to).await?;
            return Ok(json_response(
                200,
                json!({ "appointments": appointments }),
                origin,
            ));
        }

        if path == "/appointments" && method == "POST" {
            let raw_input: AppointmentInput = parse_body(&req)?;
            let input = validate_appointment_input(raw_input)?;
            let appointment = repo.create_appointment(user_id, input).await?;
            return Ok(json_response(
                201,
                json!({ "appointment": appointment }),
                origin,
            ));
        }

        // /appointments/{id}/status
        if let Some(rest) = path.strip_prefix("/appointments/") {
            if let Some(id) = rest.strip_suffix("/status") {
                if !id.is_empty() && !id.contains('/') && method == "PATCH" {
                    let body: StatusUpdateInput = parse_body(&req)?;
                    let appointment = repo
                        .update_appointment_status(user_id, id, body.status)
                        .await?;
                    return Ok(json_response(
                        200,
                        json!({ "appointment": appointment }),
                        origin,
                    ));
                }
            } else if !rest.is_empty() && !rest.contains('/') {
                if method == "PUT" {
                    let raw_input: AppointmentInput = parse_body(&req)?;
                    let input = validate_appointment_input(raw_input)?;
                    let appointment = repo.update_appointment(user_id, rest, input).await?;
                    return Ok(json_response(
                        200,
                        json!({ "appointment": appointment }),
                        origin,
                    ));
                }
                if method == "DELETE" {
                    repo.delete_appointment(user_id, rest).await?;
                    return Ok(json_response(
                        200,
                        json!({ "deleted": true, "id": rest }),
                        origin,
                    ));
                }
            }
        }

        // /clients
        if path == "/clients" && method == "GET" {
            let clients = repo.list_clients(user_id).await?;
            return Ok(json_response(200, json!({ "clients": clients }), origin));
        }

        if path == "/clients" && method == "POST" {
            let raw_input: ClientInput = parse_body(&req)?;
            let input = validate_client_input(raw_input)?;
            let client = repo.create_client(user_id, input).await?;
            return Ok(json_response(201, json!({ "client": client }), origin));
        }

        if let Some(id) = path.strip_prefix("/clients/") {
            if !id.is_empty() && !id.contains('/') {
                if method == "PUT" {
                    let raw_input: ClientInput = parse_body(&req)?;
                    let input = validate_client_input(raw_input)?;
                    let client = repo.update_client(user_id, id, input).await?;
                    return Ok(json_response(200, json!({ "client": client }), origin));
                }
                if method == "DELETE" {
                    repo.delete_client(user_id, id).await?;
                    return Ok(json_response(
                        200,
                        json!({ "deleted": true, "id": id }),
                        origin,
                    ));
                }
            }
        }

        Ok(json_response(
            404,
            json!({ "error": "Ruta no encontrada." }),
            origin,
        ))
    }
    .await;

    match result {
        Ok(resp) => resp,
        Err(err) => map_error(err, origin),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{
        conflict_error_message, find_conflicting_appointment, normalize_name,
        normalize_phone_digits, Appointment, AppointmentStatus, Client, PublicUser, UserAccount,
    };
    use async_trait::async_trait;
    use chrono::SecondsFormat;
    use std::collections::HashMap;
    use std::sync::Mutex;
    use uuid::Uuid;

    struct InMemorySalonRepository {
        users: Mutex<HashMap<String, UserAccount>>,
        appointments: Mutex<HashMap<String, HashMap<String, Appointment>>>,
        clients: Mutex<HashMap<String, HashMap<String, Client>>>,
    }

    impl InMemorySalonRepository {
        fn new() -> Self {
            Self {
                users: Mutex::new(HashMap::new()),
                appointments: Mutex::new(HashMap::new()),
                clients: Mutex::new(HashMap::new()),
            }
        }

        fn upsert_client(
            &self,
            user_id: &str,
            name: &str,
            phone: &str,
            visit_date: &str,
            services: &[String],
            increment: bool,
        ) -> Client {
            let mut all_clients = self.clients.lock().unwrap();
            let clients = all_clients.entry(user_id.to_string()).or_default();
            let norm_name = normalize_name(name);
            let norm_phone = normalize_phone_digits(phone);
            let now = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);

            let matched_id = clients
                .values()
                .find(|c| {
                    let c_phone = normalize_phone_digits(&c.phone);
                    if norm_phone.len() >= 7 && c_phone.len() >= 7 && c_phone == norm_phone {
                        return true;
                    }
                    normalize_name(&c.name) == norm_name
                })
                .map(|c| c.id.clone());

            if let Some(id) = matched_id {
                let existing = clients.get(&id).unwrap().clone();
                let updated = Client {
                    id: existing.id.clone(),
                    name: if name.is_empty() {
                        existing.name
                    } else {
                        name.to_string()
                    },
                    phone: if phone.is_empty() {
                        existing.phone
                    } else {
                        phone.to_string()
                    },
                    notes: existing.notes,
                    visit_count: if increment {
                        existing.visit_count + 1
                    } else {
                        existing.visit_count.max(1)
                    },
                    last_visit_date: Some(visit_date.to_string()),
                    last_services: Some(services.to_vec()),
                    created_at: existing.created_at,
                    updated_at: now,
                };
                clients.insert(id, updated.clone());
                return updated;
            }

            let created = Client {
                id: Uuid::new_v4().to_string(),
                name: name.to_string(),
                phone: phone.to_string(),
                notes: String::new(),
                visit_count: 1,
                last_visit_date: Some(visit_date.to_string()),
                last_services: Some(services.to_vec()),
                created_at: now.clone(),
                updated_at: now,
            };
            clients.insert(created.id.clone(), created.clone());
            created
        }
    }

    #[async_trait]
    impl SalonRepository for InMemorySalonRepository {
        async fn create_user(
            &self,
            username: &str,
            salon_name: &str,
            pin_hash: &str,
        ) -> Result<UserAccount, AppError> {
            let mut users = self.users.lock().unwrap();
            if users.contains_key(username) {
                return Err(AppError::Conflict(
                    "Ese nombre de usuario ya está registrado. Elige otro.".to_string(),
                ));
            }
            let now = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
            let account = UserAccount {
                id: Uuid::new_v4().to_string(),
                username: username.to_string(),
                salon_name: salon_name.to_string(),
                pin_hash: pin_hash.to_string(),
                created_at: now.clone(),
                updated_at: now,
            };
            users.insert(username.to_string(), account.clone());
            Ok(account)
        }

        async fn find_user_by_username(
            &self,
            username: &str,
        ) -> Result<Option<UserAccount>, AppError> {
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

        async fn create_appointment(
            &self,
            user_id: &str,
            input: AppointmentInput,
        ) -> Result<Appointment, AppError> {
            let status = input.status.unwrap_or(AppointmentStatus::Pending);
            if status != AppointmentStatus::Cancelled {
                let same_day = self
                    .list_appointments(user_id, &input.date, &input.date)
                    .await?;
                if let Some(conflict) =
                    find_conflicting_appointment(&same_day, &input.date, &input.time, None)
                {
                    return Err(AppError::Conflict(conflict_error_message(conflict)));
                }
            }
            let client = self.upsert_client(
                user_id,
                &input.client_name,
                &input.client_phone,
                &input.date,
                &input.services,
                true,
            );
            let now = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
            let appt = Appointment {
                id: Uuid::new_v4().to_string(),
                client_id: Some(client.id),
                client_name: input.client_name,
                client_phone: input.client_phone,
                date: input.date,
                time: input.time,
                services: input.services,
                notes: input.notes,
                status,
                created_at: now.clone(),
                updated_at: now,
            };
            self.appointments
                .lock()
                .unwrap()
                .entry(user_id.to_string())
                .or_default()
                .insert(appt.id.clone(), appt.clone());
            Ok(appt)
        }

        async fn update_appointment(
            &self,
            user_id: &str,
            id: &str,
            input: AppointmentInput,
        ) -> Result<Appointment, AppError> {
            let existing = self
                .appointments
                .lock()
                .unwrap()
                .get(user_id)
                .and_then(|m| m.get(id))
                .cloned()
                .ok_or_else(|| AppError::NotFound("No se encontró la cita.".to_string()))?;

            let next_status = input.status.unwrap_or(existing.status);
            if next_status != AppointmentStatus::Cancelled {
                let same_day = self
                    .list_appointments(user_id, &input.date, &input.date)
                    .await?;
                if let Some(conflict) =
                    find_conflicting_appointment(&same_day, &input.date, &input.time, Some(id))
                {
                    return Err(AppError::Conflict(conflict_error_message(conflict)));
                }
            }

            let client = self.upsert_client(
                user_id,
                &input.client_name,
                &input.client_phone,
                &input.date,
                &input.services,
                false,
            );
            let updated = Appointment {
                id: existing.id.clone(),
                client_id: Some(client.id),
                client_name: input.client_name,
                client_phone: input.client_phone,
                date: input.date,
                time: input.time,
                services: input.services,
                notes: input.notes,
                status: next_status,
                created_at: existing.created_at,
                updated_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
            };
            self.appointments
                .lock()
                .unwrap()
                .entry(user_id.to_string())
                .or_default()
                .insert(id.to_string(), updated.clone());
            Ok(updated)
        }

        async fn update_appointment_status(
            &self,
            user_id: &str,
            id: &str,
            status: AppointmentStatus,
        ) -> Result<Appointment, AppError> {
            let existing = self
                .appointments
                .lock()
                .unwrap()
                .get(user_id)
                .and_then(|m| m.get(id))
                .cloned()
                .ok_or_else(|| AppError::NotFound("No se encontró la cita.".to_string()))?;
            if existing.status == AppointmentStatus::Cancelled
                && status != AppointmentStatus::Cancelled
            {
                let same_day = self
                    .list_appointments(user_id, &existing.date, &existing.date)
                    .await?;
                if let Some(conflict) = find_conflicting_appointment(
                    &same_day,
                    &existing.date,
                    &existing.time,
                    Some(id),
                ) {
                    return Err(AppError::Conflict(conflict_error_message(conflict)));
                }
            }
            let mut all = self.appointments.lock().unwrap();
            let appt = all
                .get_mut(user_id)
                .and_then(|m| m.get_mut(id))
                .ok_or_else(|| AppError::NotFound("No se encontró la cita.".to_string()))?;
            appt.status = status;
            appt.updated_at = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
            Ok(appt.clone())
        }

        async fn delete_appointment(&self, user_id: &str, id: &str) -> Result<(), AppError> {
            self.appointments
                .lock()
                .unwrap()
                .get_mut(user_id)
                .and_then(|m| m.remove(id))
                .map(|_| ())
                .ok_or_else(|| AppError::NotFound("No se encontró la cita.".to_string()))
        }

        async fn list_clients(&self, user_id: &str) -> Result<Vec<Client>, AppError> {
            let all = self.clients.lock().unwrap();
            let Some(map) = all.get(user_id) else {
                return Ok(Vec::new());
            };
            let mut list: Vec<Client> = map.values().cloned().collect();
            list.sort_by_key(|a| std::cmp::Reverse(a.visit_count));
            Ok(list)
        }

        async fn create_client(
            &self,
            user_id: &str,
            input: ClientInput,
        ) -> Result<Client, AppError> {
            let now = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
            let client = Client {
                id: Uuid::new_v4().to_string(),
                name: input.name,
                phone: input.phone,
                notes: input.notes,
                visit_count: 0,
                last_visit_date: None,
                last_services: None,
                created_at: now.clone(),
                updated_at: now,
            };
            self.clients
                .lock()
                .unwrap()
                .entry(user_id.to_string())
                .or_default()
                .insert(client.id.clone(), client.clone());
            Ok(client)
        }

        async fn update_client(
            &self,
            user_id: &str,
            id: &str,
            input: ClientInput,
        ) -> Result<Client, AppError> {
            let mut all = self.clients.lock().unwrap();
            let client = all
                .get_mut(user_id)
                .and_then(|m| m.get_mut(id))
                .ok_or_else(|| AppError::NotFound("No se encontró la clienta.".to_string()))?;
            client.name = input.name;
            client.phone = input.phone;
            client.notes = input.notes;
            client.updated_at = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
            Ok(client.clone())
        }

        async fn delete_client(&self, user_id: &str, id: &str) -> Result<(), AppError> {
            self.clients
                .lock()
                .unwrap()
                .get_mut(user_id)
                .and_then(|m| m.remove(id))
                .map(|_| ())
                .ok_or_else(|| AppError::NotFound("No se encontró la clienta.".to_string()))
        }
    }

    fn test_config() -> HandlerConfig {
        HandlerConfig {
            token_secret: "unit-test-secret-key".to_string(),
            allowed_origin: "*".to_string(),
        }
    }

    fn make_request(method: &str, uri: &str, body: Option<Value>, token: Option<&str>) -> Request {
        let mut builder = lambda_http::http::Request::builder()
            .method(method)
            .uri(format!("https://example.com{uri}"));
        if let Some(t) = token {
            builder = builder.header("Authorization", format!("Bearer {t}"));
        }
        let body = match body {
            Some(v) => Body::from(v.to_string()),
            None => Body::Empty,
        };
        builder.body(body).unwrap()
    }

    fn response_json(resp: Response<Body>) -> (u16, Value) {
        let status = resp.status().as_u16();
        let bytes = match resp.body() {
            Body::Empty => b"{}".to_vec(),
            Body::Text(s) => s.as_bytes().to_vec(),
            Body::Binary(b) => b.clone(),
        };
        let val = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
        (status, val)
    }

    async fn register_user(
        repo: &InMemorySalonRepository,
        cfg: &HandlerConfig,
        username: &str,
        pin: &str,
        salon_name: &str,
    ) -> String {
        let (status, body) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/auth/register",
                    Some(json!({
                        "username": username,
                        "pin": pin,
                        "salonName": salon_name
                    })),
                    None,
                ),
                repo,
                cfg,
            )
            .await,
        );
        assert_eq!(status, 201);
        body["token"].as_str().unwrap().to_string()
    }

    #[tokio::test]
    async fn health_check_returns_ok() {
        let repo = InMemorySalonRepository::new();
        let resp = route_request(
            make_request("GET", "/health", None, None),
            &repo,
            &test_config(),
        )
        .await;
        let (status, body) = response_json(resp);
        assert_eq!(status, 200);
        assert_eq!(body, json!({ "ok": true }));
    }

    #[tokio::test]
    async fn register_and_login_validate_inputs_and_enforce_unique_usernames() {
        let repo = InMemorySalonRepository::new();
        let cfg = test_config();

        // Invalid short username
        let (s_short, _) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/auth/register",
                    Some(json!({ "username": "ab", "pin": "1234" })),
                    None,
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_short, 400);

        // Invalid non-numeric PIN
        let (s_bad_pin, _) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/auth/register",
                    Some(json!({ "username": "marta", "pin": "12ab" })),
                    None,
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_bad_pin, 400);

        // Valid registration
        let (s_ok, b_ok) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/auth/register",
                    Some(json!({
                        "username": "  Marta.Estilista ",
                        "pin": "2580",
                        "salonName": "Salón Marta"
                    })),
                    None,
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_ok, 201);
        assert_eq!(b_ok["user"]["username"], "marta.estilista");
        assert_eq!(b_ok["user"]["salonName"], "Salón Marta");
        assert!(b_ok["token"].as_str().unwrap().contains('.'));
        assert!(b_ok["expiresAt"].as_str().is_some());

        // Duplicate username (case-insensitive) -> 409 Conflict
        let (s_dup, _) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/auth/register",
                    Some(json!({ "username": "MARTA.ESTILISTA", "pin": "9999" })),
                    None,
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_dup, 409);

        // Login with wrong PIN -> 401
        let (s_wrong_pin, _) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/auth/login",
                    Some(json!({ "username": "marta.estilista", "pin": "0000" })),
                    None,
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_wrong_pin, 401);

        // Login with unknown username -> 401
        let (s_unknown, _) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/auth/login",
                    Some(json!({ "username": "noexiste", "pin": "2580" })),
                    None,
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_unknown, 401);

        // Valid login + /auth/me
        let (s_login, b_login) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/auth/login",
                    Some(json!({ "username": "Marta.Estilista", "pin": "2580" })),
                    None,
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_login, 200);
        let token = b_login["token"].as_str().unwrap();

        let (s_me, b_me) = response_json(
            route_request(
                make_request("GET", "/auth/me", None, Some(token)),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_me, 200);
        assert_eq!(b_me["user"]["username"], "marta.estilista");
        assert_eq!(b_me["user"]["salonName"], "Salón Marta");
    }

    #[tokio::test]
    async fn protected_routes_reject_missing_invalid_and_expired_tokens() {
        let repo = InMemorySalonRepository::new();
        let cfg = test_config();

        let (s1, _) = response_json(
            route_request(
                make_request("GET", "/appointments", None, None),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s1, 401);

        let (s2, _) = response_json(
            route_request(
                make_request("GET", "/clients", None, Some("bad.token")),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s2, 401);

        // Token signed 400 days ago (past 365-day TTL) must be rejected
        let user = PublicUser {
            id: "u-expired".to_string(),
            username: "antigua".to_string(),
            salon_name: "Mi Agenda".to_string(),
        };
        let expired_iat = Utc::now().timestamp_millis() - (400 * 24 * 60 * 60 * 1000);
        let (expired_token, _) = sign_token(&user, &cfg.token_secret, expired_iat);
        let (s3, _) = response_json(
            route_request(
                make_request("GET", "/appointments", None, Some(&expired_token)),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s3, 401);
    }

    #[tokio::test]
    async fn full_appointment_lifecycle_and_client_deduplication() {
        let repo = InMemorySalonRepository::new();
        let cfg = test_config();
        let token = register_user(&repo, &cfg, "carmen", "2580", "Salón Carmen").await;

        // Create two appointments for same client with accent difference
        let (s1, b1) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/appointments",
                    Some(json!({
                        "clientName": "María José López",
                        "clientPhone": "3001234567",
                        "date": "2026-12-05",
                        "time": "14:30",
                        "services": ["Tinte / Color", "Cepillado"],
                        "notes": "Tono 7.1 sin amoníaco"
                    })),
                    Some(&token),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s1, 201);
        let appt1_id = b1["appointment"]["id"].as_str().unwrap().to_string();
        assert_eq!(b1["appointment"]["status"], "pending");

        let (s2, _) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/appointments",
                    Some(json!({
                        "clientName": "Maria Jose Lopez",
                        "clientPhone": "300 123 4567",
                        "date": "2026-12-12",
                        "time": "09:00",
                        "services": ["Corte"]
                    })),
                    Some(&token),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s2, 201);

        // List by range
        let (ls, lb) = response_json(
            route_request(
                make_request(
                    "GET",
                    "/appointments?from=2026-12-01&to=2026-12-10",
                    None,
                    Some(&token),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(ls, 200);
        assert_eq!(lb["appointments"].as_array().unwrap().len(), 1);
        assert_eq!(lb["appointments"][0]["id"], appt1_id);

        // Reschedule
        let (us, ub) = response_json(
            route_request(
                make_request(
                    "PUT",
                    &format!("/appointments/{appt1_id}"),
                    Some(json!({
                        "clientName": "María José López",
                        "clientPhone": "3001234567",
                        "date": "2026-12-06",
                        "time": "10:00",
                        "services": ["Tinte / Color"],
                        "notes": "Movida al domingo"
                    })),
                    Some(&token),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(us, 200);
        assert_eq!(ub["appointment"]["date"], "2026-12-06");
        assert_eq!(ub["appointment"]["time"], "10:00");

        // Patch status
        let (ps, pb) = response_json(
            route_request(
                make_request(
                    "PATCH",
                    &format!("/appointments/{appt1_id}/status"),
                    Some(json!({ "status": "completed" })),
                    Some(&token),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(ps, 200);
        assert_eq!(pb["appointment"]["status"], "completed");

        // Clients deduplicated with visitCount == 2
        let (cs, cb) = response_json(
            route_request(
                make_request("GET", "/clients", None, Some(&token)),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(cs, 200);
        let clients = cb["clients"].as_array().unwrap();
        assert_eq!(clients.len(), 1);
        assert_eq!(clients[0]["visitCount"], 2);

        // Delete
        let (ds, _) = response_json(
            route_request(
                make_request(
                    "DELETE",
                    &format!("/appointments/{appt1_id}"),
                    None,
                    Some(&token),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(ds, 200);
    }

    #[tokio::test]
    async fn strict_multi_user_isolation_prevents_cross_tenant_access() {
        let repo = InMemorySalonRepository::new();
        let cfg = test_config();

        let token_ana = register_user(&repo, &cfg, "ana", "1111", "Salón Ana").await;
        let token_lucia = register_user(&repo, &cfg, "lucia", "2222", "Salón Lucía").await;

        // Ana creates an appointment (which also creates a client)
        let (s_create, b_create) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/appointments",
                    Some(json!({
                        "clientName": "Doña Rosa",
                        "clientPhone": "3109998877",
                        "date": "2026-12-10",
                        "time": "11:00",
                        "services": ["Corte"]
                    })),
                    Some(&token_ana),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_create, 201);
        let ana_appt_id = b_create["appointment"]["id"].as_str().unwrap().to_string();
        let ana_client_id = b_create["appointment"]["clientId"]
            .as_str()
            .unwrap()
            .to_string();

        // Lucia sees zero appointments and zero clients
        let (s_la, b_la) = response_json(
            route_request(
                make_request(
                    "GET",
                    "/appointments?from=2026-12-01&to=2026-12-31",
                    None,
                    Some(&token_lucia),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_la, 200);
        assert!(b_la["appointments"].as_array().unwrap().is_empty());

        let (s_lc, b_lc) = response_json(
            route_request(
                make_request("GET", "/clients", None, Some(&token_lucia)),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_lc, 200);
        assert!(b_lc["clients"].as_array().unwrap().is_empty());

        // Lucia cannot update, patch, or delete Ana's appointment even if she knows the exact ID
        let (s_put_appt, _) = response_json(
            route_request(
                make_request(
                    "PUT",
                    &format!("/appointments/{ana_appt_id}"),
                    Some(json!({
                        "clientName": "Robada",
                        "clientPhone": "3000000000",
                        "date": "2026-12-10",
                        "time": "12:00",
                        "services": ["Corte"]
                    })),
                    Some(&token_lucia),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_put_appt, 404);

        let (s_patch_appt, _) = response_json(
            route_request(
                make_request(
                    "PATCH",
                    &format!("/appointments/{ana_appt_id}/status"),
                    Some(json!({ "status": "cancelled" })),
                    Some(&token_lucia),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_patch_appt, 404);

        let (s_del_appt, _) = response_json(
            route_request(
                make_request(
                    "DELETE",
                    &format!("/appointments/{ana_appt_id}"),
                    None,
                    Some(&token_lucia),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_del_appt, 404);

        // Lucia cannot update or delete Ana's client even if she knows the exact ID
        let (s_put_client, _) = response_json(
            route_request(
                make_request(
                    "PUT",
                    &format!("/clients/{ana_client_id}"),
                    Some(json!({ "name": "Hack", "phone": "000" })),
                    Some(&token_lucia),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_put_client, 404);

        let (s_del_client, _) = response_json(
            route_request(
                make_request(
                    "DELETE",
                    &format!("/clients/{ana_client_id}"),
                    None,
                    Some(&token_lucia),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_del_client, 404);

        // Lucia creates an appointment with the exact same client name & phone -> isolated from Ana
        let (s_lucia_appt, _) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/appointments",
                    Some(json!({
                        "clientName": "Doña Rosa",
                        "clientPhone": "3109998877",
                        "date": "2026-12-11",
                        "time": "15:00",
                        "services": ["Cepillado"]
                    })),
                    Some(&token_lucia),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_lucia_appt, 201);

        // Ana still has only 1 visit for her Doña Rosa and only her own 1 appointment
        let (_, b_ana_clients) = response_json(
            route_request(
                make_request("GET", "/clients", None, Some(&token_ana)),
                &repo,
                &cfg,
            )
            .await,
        );
        let ana_clients = b_ana_clients["clients"].as_array().unwrap();
        assert_eq!(ana_clients.len(), 1);
        assert_eq!(ana_clients[0]["visitCount"], 1);
    }

    #[tokio::test]
    async fn appointment_overlap_requires_at_least_one_hour_gap() {
        let repo = InMemorySalonRepository::new();
        let cfg = test_config();

        let token_ana = register_user(&repo, &cfg, "ana", "1111", "Salón Ana").await;
        let token_lucia = register_user(&repo, &cfg, "lucia", "2222", "Salón Lucía").await;

        // Ana books 10:00
        let (s1, b1) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/appointments",
                    Some(json!({
                        "clientName": "Doña Carmen",
                        "date": "2026-12-15",
                        "time": "10:00",
                        "services": ["Corte"]
                    })),
                    Some(&token_ana),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s1, 201);
        let appt_10_id = b1["appointment"]["id"].as_str().unwrap().to_string();

        // Less than 1 hour before or after -> 409 Conflict
        for conflicting_time in ["09:01", "09:30", "10:00", "10:30", "10:59"] {
            let (sc, _) = response_json(
                route_request(
                    make_request(
                        "POST",
                        "/appointments",
                        Some(json!({
                            "clientName": "Otra Clienta",
                            "date": "2026-12-15",
                            "time": conflicting_time,
                            "services": ["Cepillado"]
                        })),
                        Some(&token_ana),
                    ),
                    &repo,
                    &cfg,
                )
                .await,
            );
            assert_eq!(sc, 409, "Expected 409 conflict for {conflicting_time}");
        }

        // Exact 1-hour gap before (09:00) and after (11:00) -> 201 Created
        let (s_before, _) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/appointments",
                    Some(json!({
                        "clientName": "Sofía",
                        "date": "2026-12-15",
                        "time": "09:00",
                        "services": ["Manicure"]
                    })),
                    Some(&token_ana),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_before, 201);

        let (s_after, b_after) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/appointments",
                    Some(json!({
                        "clientName": "Valeria",
                        "date": "2026-12-15",
                        "time": "11:00",
                        "services": ["Peinado"]
                    })),
                    Some(&token_ana),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_after, 201);
        let appt_11_id = b_after["appointment"]["id"].as_str().unwrap().to_string();

        // Editing the 10:00 appointment in place does not conflict with itself
        let (s_edit_self, _) = response_json(
            route_request(
                make_request(
                    "PUT",
                    &format!("/appointments/{appt_10_id}"),
                    Some(json!({
                        "clientName": "Doña Carmen",
                        "date": "2026-12-15",
                        "time": "10:00",
                        "services": ["Corte", "Cepillado"]
                    })),
                    Some(&token_ana),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_edit_self, 200);

        // Cancelling the 11:00 appointment frees that slot
        let (s_cancel, _) = response_json(
            route_request(
                make_request(
                    "PATCH",
                    &format!("/appointments/{appt_11_id}/status"),
                    Some(json!({ "status": "cancelled" })),
                    Some(&token_ana),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_cancel, 200);

        let (s_rebook, _) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/appointments",
                    Some(json!({
                        "clientName": "Lucía",
                        "date": "2026-12-15",
                        "time": "11:00",
                        "services": ["Tinte / Color"]
                    })),
                    Some(&token_ana),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_rebook, 201);

        // Reactivating the cancelled 11:00 appointment now conflicts -> 409
        let (s_reactivate, _) = response_json(
            route_request(
                make_request(
                    "PATCH",
                    &format!("/appointments/{appt_11_id}/status"),
                    Some(json!({ "status": "pending" })),
                    Some(&token_ana),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_reactivate, 409);

        // Another user (Lucia) can book 10:00 on the exact same date without conflict
        let (s_other_user, _) = response_json(
            route_request(
                make_request(
                    "POST",
                    "/appointments",
                    Some(json!({
                        "clientName": "Clienta de Lucía",
                        "date": "2026-12-15",
                        "time": "10:00",
                        "services": ["Corte"]
                    })),
                    Some(&token_lucia),
                ),
                &repo,
                &cfg,
            )
            .await,
        );
        assert_eq!(s_other_user, 201);
    }
}
