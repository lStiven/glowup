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
use crate::services::SalonService;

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

/// Routes every API Gateway HTTP request through `SalonService` with strict per-user isolation.
pub async fn route_request<R: SalonRepository>(
    req: Request,
    service: &SalonService<R>,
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
        let account = match service
            .register_user(&input.username, &input.salon_name, &pin_hash)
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
        let account = match service.find_user_by_username(&input.username).await {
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
            let appointments = service.list_appointments(user_id, &from, &to).await?;
            return Ok(json_response(
                200,
                json!({ "appointments": appointments }),
                origin,
            ));
        }

        if path == "/appointments" && method == "POST" {
            let raw_input: AppointmentInput = parse_body(&req)?;
            let input = validate_appointment_input(raw_input)?;
            let appointment = service.create_appointment(user_id, input).await?;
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
                    let appointment = service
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
                    let appointment = service.update_appointment(user_id, rest, input).await?;
                    return Ok(json_response(
                        200,
                        json!({ "appointment": appointment }),
                        origin,
                    ));
                }
                if method == "DELETE" {
                    service.delete_appointment(user_id, rest).await?;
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
            let clients = service.list_clients(user_id).await?;
            return Ok(json_response(200, json!({ "clients": clients }), origin));
        }

        if path == "/clients" && method == "POST" {
            let raw_input: ClientInput = parse_body(&req)?;
            let input = validate_client_input(raw_input)?;
            let client = service.create_client(user_id, input).await?;
            return Ok(json_response(201, json!({ "client": client }), origin));
        }

        if let Some(id) = path.strip_prefix("/clients/") {
            if !id.is_empty() && !id.contains('/') {
                if method == "PUT" {
                    let raw_input: ClientInput = parse_body(&req)?;
                    let input = validate_client_input(raw_input)?;
                    let client = service.update_client(user_id, id, input).await?;
                    return Ok(json_response(200, json!({ "client": client }), origin));
                }
                if method == "DELETE" {
                    service.delete_client(user_id, id).await?;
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
