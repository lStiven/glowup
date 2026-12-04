mod common;

use chrono::Utc;
use serde_json::json;

use common::TestApp;
use mi_agenda_backend::auth::sign_token;
use mi_agenda_backend::models::PublicUser;

#[tokio::test]
async fn health_check_returns_ok() {
    let app = TestApp::new();
    let (status, body) = app.request("GET", "/health", None, None).await;
    assert_eq!(status, 200);
    assert_eq!(body, json!({ "ok": true }));
}

#[tokio::test]
async fn register_and_login_validate_inputs_and_enforce_unique_usernames() {
    let app = TestApp::new();

    // Invalid short username
    let (s_short, _) = app
        .request(
            "POST",
            "/auth/register",
            Some(json!({ "username": "ab", "pin": "1234" })),
            None,
        )
        .await;
    assert_eq!(s_short, 400);

    // Invalid non-numeric PIN
    let (s_bad_pin, _) = app
        .request(
            "POST",
            "/auth/register",
            Some(json!({ "username": "marta", "pin": "12ab" })),
            None,
        )
        .await;
    assert_eq!(s_bad_pin, 400);

    // Valid registration
    let (s_ok, b_ok) = app
        .request(
            "POST",
            "/auth/register",
            Some(json!({
                "username": "  Marta.Estilista ",
                "pin": "2580",
                "salonName": "Salón Marta"
            })),
            None,
        )
        .await;
    assert_eq!(s_ok, 201);
    assert_eq!(b_ok["user"]["username"], "marta.estilista");
    assert_eq!(b_ok["user"]["salonName"], "Salón Marta");
    assert!(b_ok["token"].as_str().unwrap().contains('.'));
    assert!(b_ok["expiresAt"].as_str().is_some());

    // Duplicate username (case-insensitive) -> 409 Conflict
    let (s_dup, _) = app
        .request(
            "POST",
            "/auth/register",
            Some(json!({ "username": "MARTA.ESTILISTA", "pin": "9999" })),
            None,
        )
        .await;
    assert_eq!(s_dup, 409);

    // Login with wrong PIN -> 401
    let (s_wrong_pin, _) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "username": "marta.estilista", "pin": "0000" })),
            None,
        )
        .await;
    assert_eq!(s_wrong_pin, 401);

    // Login with unknown username -> 401
    let (s_unknown, _) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "username": "noexiste", "pin": "2580" })),
            None,
        )
        .await;
    assert_eq!(s_unknown, 401);

    // Valid login + /auth/me
    let (s_login, b_login) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "username": "Marta.Estilista", "pin": "2580" })),
            None,
        )
        .await;
    assert_eq!(s_login, 200);
    let token = b_login["token"].as_str().unwrap();

    let (s_me, b_me) = app.request("GET", "/auth/me", None, Some(token)).await;
    assert_eq!(s_me, 200);
    assert_eq!(b_me["user"]["username"], "marta.estilista");
    assert_eq!(b_me["user"]["salonName"], "Salón Marta");
}

#[tokio::test]
async fn protected_routes_reject_missing_invalid_and_expired_tokens() {
    let app = TestApp::new();

    let (s1, _) = app.request("GET", "/appointments", None, None).await;
    assert_eq!(s1, 401);

    let (s2, _) = app
        .request("GET", "/clients", None, Some("bad.token"))
        .await;
    assert_eq!(s2, 401);

    // Token signed 400 days ago (past 365-day TTL) must be rejected
    let user = PublicUser {
        id: "u-expired".to_string(),
        username: "antigua".to_string(),
        salon_name: "Mi Agenda".to_string(),
    };
    let expired_iat = Utc::now().timestamp_millis() - (400 * 24 * 60 * 60 * 1000);
    let (expired_token, _) = sign_token(&user, &app.config.token_secret, expired_iat);
    let (s3, _) = app
        .request("GET", "/appointments", None, Some(&expired_token))
        .await;
    assert_eq!(s3, 401);
}
