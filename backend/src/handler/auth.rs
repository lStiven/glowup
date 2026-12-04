use chrono::Utc;
use lambda_http::{Body, Request, Response};
use serde_json::json;

use crate::auth::{
    hash_pin, sign_token, verify_dummy_pin_hash, verify_pin_hash, AuthenticatedUser,
};
use crate::models::{
    validate_email, validate_login_input, validate_pin, validate_recovery_code,
    validate_register_input, validate_update_email_input, AppError, LoginInput,
    RecoveryRequestInput, RecoveryResetInput, RecoveryVerifyInput, RegisterInput, UpdateEmailInput,
};
use crate::repo::SalonRepository;
use crate::services::SalonService;

use super::{json_response, map_error, parse_body, HandlerConfig};

const GENERIC_LOGIN_ERROR: &str =
    "Credenciales incorrectas. Verifica tus datos e inténtalo de nuevo.";
const GENERIC_RECOVERY_REQUEST_MSG: &str = "Si ese correo está asociado a una cuenta, te enviamos un código de 6 dígitos. Revisa tu bandeja de entrada o correo no deseado.";

pub(super) async fn handle_public_auth<R: SalonRepository>(
    method: &str,
    path: &str,
    req: &Request,
    service: &SalonService<R>,
    config: &HandlerConfig,
    origin: &str,
) -> Option<Response<Body>> {
    if method == "POST" && path == "/auth/register" {
        let raw_input = match parse_body::<RegisterInput>(req) {
            Ok(p) => p,
            Err(e) => return Some(map_error(e, origin)),
        };
        let input = match validate_register_input(raw_input) {
            Ok(v) => v,
            Err(e) => return Some(map_error(e, origin)),
        };
        let pin_hash = hash_pin(&input.pin);
        let account = match service
            .register_user(&input.username, &input.email, &input.salon_name, &pin_hash)
            .await
        {
            Ok(u) => u,
            Err(e) => return Some(map_error(e, origin)),
        };
        let public_user = account.to_public();
        let (token, expires_at) = sign_token(
            &public_user,
            &config.token_secret,
            Utc::now().timestamp_millis(),
        );
        return Some(json_response(
            201,
            json!({ "token": token, "expiresAt": expires_at, "user": public_user }),
            origin,
        ));
    }

    if method == "POST" && path == "/auth/login" {
        let raw_input = match parse_body::<LoginInput>(req) {
            Ok(p) => p,
            Err(e) => return Some(map_error(e, origin)),
        };
        let input = match validate_login_input(raw_input) {
            Ok(v) => v,
            Err(e) => return Some(map_error(e, origin)),
        };
        let account = match service.find_user_by_identifier(&input.identifier).await {
            Ok(Some(u)) => u,
            Ok(None) => {
                verify_dummy_pin_hash(&input.pin);
                return Some(json_response(
                    401,
                    json!({ "error": GENERIC_LOGIN_ERROR }),
                    origin,
                ));
            }
            Err(e) => return Some(map_error(e, origin)),
        };

        if !verify_pin_hash(&input.pin, &account.pin_hash) {
            return Some(json_response(
                401,
                json!({ "error": GENERIC_LOGIN_ERROR }),
                origin,
            ));
        }

        let public_user = account.to_public();
        let (token, expires_at) = sign_token(
            &public_user,
            &config.token_secret,
            Utc::now().timestamp_millis(),
        );
        return Some(json_response(
            200,
            json!({ "token": token, "expiresAt": expires_at, "user": public_user }),
            origin,
        ));
    }

    if method == "POST" && path == "/auth/recovery/request" {
        let raw_input = match parse_body::<RecoveryRequestInput>(req) {
            Ok(p) => p,
            Err(e) => return Some(map_error(e, origin)),
        };
        let email = match validate_email(&raw_input.email) {
            Ok(e) => e,
            Err(e) => return Some(map_error(e, origin)),
        };
        if let Err(e) = service
            .request_account_recovery(&email, &config.token_secret, Utc::now().timestamp_millis())
            .await
        {
            return Some(map_error(e, origin));
        }
        return Some(json_response(
            200,
            json!({ "message": GENERIC_RECOVERY_REQUEST_MSG }),
            origin,
        ));
    }

    if method == "POST" && path == "/auth/recovery/verify" {
        let raw_input = match parse_body::<RecoveryVerifyInput>(req) {
            Ok(p) => p,
            Err(e) => return Some(map_error(e, origin)),
        };
        let email = match validate_email(&raw_input.email) {
            Ok(e) => e,
            Err(e) => return Some(map_error(e, origin)),
        };
        let code = match validate_recovery_code(&raw_input.code) {
            Ok(c) => c,
            Err(e) => return Some(map_error(e, origin)),
        };
        let (reset_token, username) = match service
            .verify_account_recovery(
                &email,
                &code,
                &config.token_secret,
                Utc::now().timestamp_millis(),
            )
            .await
        {
            Ok(res) => res,
            Err(e) => return Some(map_error(e, origin)),
        };
        return Some(json_response(
            200,
            json!({ "resetToken": reset_token, "username": username }),
            origin,
        ));
    }

    if method == "POST" && path == "/auth/recovery/reset" {
        let raw_input = match parse_body::<RecoveryResetInput>(req) {
            Ok(p) => p,
            Err(e) => return Some(map_error(e, origin)),
        };
        let email = match validate_email(&raw_input.email) {
            Ok(e) => e,
            Err(e) => return Some(map_error(e, origin)),
        };
        let reset_token = raw_input.reset_token.trim().to_string();
        if reset_token.is_empty() {
            return Some(map_error(
                AppError::Validation(
                    "Tu sesión de recuperación expiró. Solicita un nuevo código.".to_string(),
                ),
                origin,
            ));
        }
        let new_pin = match validate_pin(&raw_input.new_pin) {
            Ok(p) => p,
            Err(e) => return Some(map_error(e, origin)),
        };
        let new_pin_hash = hash_pin(&new_pin);
        let account = match service
            .reset_pin_with_recovery(
                &email,
                &reset_token,
                &new_pin_hash,
                &config.token_secret,
                Utc::now().timestamp_millis(),
            )
            .await
        {
            Ok(u) => u,
            Err(e) => return Some(map_error(e, origin)),
        };
        let public_user = account.to_public();
        let (token, expires_at) = sign_token(
            &public_user,
            &config.token_secret,
            Utc::now().timestamp_millis(),
        );
        return Some(json_response(
            200,
            json!({ "token": token, "expiresAt": expires_at, "user": public_user }),
            origin,
        ));
    }

    None
}

pub(super) async fn handle_authenticated_auth<R: SalonRepository>(
    method: &str,
    path: &str,
    req: &Request,
    auth_user: &AuthenticatedUser,
    service: &SalonService<R>,
    config: &HandlerConfig,
    origin: &str,
) -> Result<Option<Response<Body>>, AppError> {
    if path == "/auth/me" && method == "GET" {
        let public_user = service
            .find_user_by_username(&auth_user.username)
            .await?
            .filter(|u| u.id == auth_user.user_id)
            .map(|u| u.to_public())
            .unwrap_or_else(|| auth_user.to_public());

        return Ok(Some(json_response(
            200,
            json!({ "user": public_user }),
            origin,
        )));
    }

    if path == "/auth/email" && method == "PUT" {
        let raw_input: UpdateEmailInput = parse_body(req)?;
        let input = validate_update_email_input(raw_input)?;

        let Some(account) = service.find_user_by_username(&auth_user.username).await? else {
            return Ok(Some(json_response(
                401,
                json!({ "error": "Sesión inválida o expirada. Inicia sesión nuevamente." }),
                origin,
            )));
        };
        if account.id != auth_user.user_id {
            return Ok(Some(json_response(
                401,
                json!({ "error": "Sesión inválida o expirada. Inicia sesión nuevamente." }),
                origin,
            )));
        }

        if !verify_pin_hash(&input.current_pin, &account.pin_hash) {
            return Ok(Some(json_response(
                401,
                json!({ "error": "El PIN actual no es correcto." }),
                origin,
            )));
        }

        let updated = service
            .update_user_email(&auth_user.username, &auth_user.user_id, &input.email)
            .await?;
        let public_user = updated.to_public();
        let (token, expires_at) = sign_token(
            &public_user,
            &config.token_secret,
            Utc::now().timestamp_millis(),
        );
        return Ok(Some(json_response(
            200,
            json!({ "token": token, "expiresAt": expires_at, "user": public_user }),
            origin,
        )));
    }

    Ok(None)
}
