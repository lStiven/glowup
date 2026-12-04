mod common;

use chrono::Utc;
use serde_json::json;

use common::TestApp;
use mi_agenda_backend::auth::{
    hash_pin, hash_recovery_code, sign_reset_token, sign_token, verify_recovery_code,
    verify_reset_token,
};
use mi_agenda_backend::models::{PublicUser, UserAccount};

#[tokio::test]
async fn health_check_returns_ok() {
    let app = TestApp::new();
    let (status, body) = app.request("GET", "/health", None, None).await;
    assert_eq!(status, 200);
    assert_eq!(body, json!({ "ok": true }));
}

#[tokio::test]
async fn register_and_login_support_username_or_email_and_prevent_enumeration() {
    let app = TestApp::new();

    // Invalid short username
    let (s_short, _) = app
        .request(
            "POST",
            "/auth/register",
            Some(json!({ "username": "ab", "email": "marta@salon.com", "pin": "1234" })),
            None,
        )
        .await;
    assert_eq!(s_short, 400);

    // Invalid non-numeric PIN
    let (s_bad_pin, _) = app
        .request(
            "POST",
            "/auth/register",
            Some(json!({ "username": "marta", "email": "marta@salon.com", "pin": "12ab" })),
            None,
        )
        .await;
    assert_eq!(s_bad_pin, 400);

    // Missing or malformed emails
    for bad_email in [
        "",
        "   ",
        "sin-arroba",
        "a@b",
        "@dom.com",
        "user@dom",
        "a..b@dom.com",
        "user@dom.12",
    ] {
        let (s_bad_email, _) = app
            .request(
                "POST",
                "/auth/register",
                Some(json!({ "username": "marta", "email": bad_email, "pin": "2580" })),
                None,
            )
            .await;
        assert_eq!(s_bad_email, 400, "expected 400 for email {bad_email}");
    }

    // Valid registration normalizes username & email
    let (s_ok, b_ok) = app
        .request(
            "POST",
            "/auth/register",
            Some(json!({
                "username": "  Marta.Estilista ",
                "email": "  Marta@Salon.COM ",
                "pin": "2580",
                "salonName": "Salón Marta"
            })),
            None,
        )
        .await;
    assert_eq!(s_ok, 201);
    assert_eq!(b_ok["user"]["username"], "marta.estilista");
    assert_eq!(b_ok["user"]["email"], "marta@salon.com");
    assert_eq!(b_ok["user"]["salonName"], "Salón Marta");
    assert!(b_ok["token"].as_str().unwrap().contains('.'));
    assert!(b_ok["expiresAt"].as_str().is_some());

    // Duplicate username with different email -> 409
    let (s_dup_user, b_dup_user) = app
        .request(
            "POST",
            "/auth/register",
            Some(
                json!({ "username": "MARTA.ESTILISTA", "email": "otra@salon.com", "pin": "9999" }),
            ),
            None,
        )
        .await;
    assert_eq!(s_dup_user, 409);

    // Duplicate email with different username -> 409 with identical non-enumerating message
    let (s_dup_email, b_dup_email) = app
        .request(
            "POST",
            "/auth/register",
            Some(
                json!({ "username": "otra.estilista", "email": "MARTA@salon.com", "pin": "9999" }),
            ),
            None,
        )
        .await;
    assert_eq!(s_dup_email, 409);
    assert_eq!(b_dup_user["error"], b_dup_email["error"]);

    // Anti-enumeration on login: wrong PIN (by username or email) and unknown account return identical 401
    let (s1, e1) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "marta.estilista", "pin": "0000" })),
            None,
        )
        .await;
    let (s2, e2) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "marta@salon.com", "pin": "0000" })),
            None,
        )
        .await;
    let (s3, e3) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "noexiste", "pin": "2580" })),
            None,
        )
        .await;
    let (s4, e4) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "noexiste@salon.com", "pin": "2580" })),
            None,
        )
        .await;
    assert_eq!((s1, s2, s3, s4), (401, 401, 401, 401));
    assert_eq!(e1["error"], e2["error"]);
    assert_eq!(e2["error"], e3["error"]);
    assert_eq!(e3["error"], e4["error"]);

    // Valid login by username (also test legacy `username` field alias)
    let (s_login_user, b_login_user) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "username": "Marta.Estilista", "pin": "2580" })),
            None,
        )
        .await;
    assert_eq!(s_login_user, 200);
    let token_user = b_login_user["token"].as_str().unwrap();

    // Valid login by email (case-insensitive)
    let (s_login_email, b_login_email) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "  MARTA@SALON.COM ", "pin": "2580" })),
            None,
        )
        .await;
    assert_eq!(s_login_email, 200);
    assert_eq!(b_login_email["user"]["username"], "marta.estilista");
    assert_eq!(b_login_email["user"]["email"], "marta@salon.com");

    // /auth/me returns email
    let (s_me, b_me) = app.request("GET", "/auth/me", None, Some(token_user)).await;
    assert_eq!(s_me, 200);
    assert_eq!(b_me["user"]["username"], "marta.estilista");
    assert_eq!(b_me["user"]["email"], "marta@salon.com");
    assert_eq!(b_me["user"]["salonName"], "Salón Marta");
}

#[tokio::test]
async fn legacy_user_can_associate_and_update_email_with_pin_verification() {
    let app = TestApp::new();
    app.repo.insert_legacy_user(UserAccount {
        id: "legacy-1".to_string(),
        username: "legada".to_string(),
        email: None,
        salon_name: "Salón Clásico".to_string(),
        pin_hash: hash_pin("4321"),
        created_at: "2026-01-01T00:00:00.000Z".to_string(),
        updated_at: "2026-01-01T00:00:00.000Z".to_string(),
    });
    let _other_token = app
        .register_with_email("otra", "ocupado@salon.com", "1111", "Otro")
        .await;

    // Legacy user logs in with username
    let (s_login, b_login) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "legada", "pin": "4321" })),
            None,
        )
        .await;
    assert_eq!(s_login, 200);
    assert!(b_login["user"]["email"].is_null());
    let token = b_login["token"].as_str().unwrap().to_string();

    // Wrong current PIN -> 401
    let (s_bad_pin, _) = app
        .request(
            "PUT",
            "/auth/email",
            Some(json!({ "email": "legada@salon.com", "currentPin": "0000" })),
            Some(&token),
        )
        .await;
    assert_eq!(s_bad_pin, 401);

    // Email already in use -> 409
    let (s_conflict, _) = app
        .request(
            "PUT",
            "/auth/email",
            Some(json!({ "email": "OCUPADO@salon.com", "currentPin": "4321" })),
            Some(&token),
        )
        .await;
    assert_eq!(s_conflict, 409);

    // Valid association -> 200 and now login by email works
    let (s_ok, b_ok) = app
        .request(
            "PUT",
            "/auth/email",
            Some(json!({ "email": "Legada@Salon.com", "currentPin": "4321" })),
            Some(&token),
        )
        .await;
    assert_eq!(s_ok, 200);
    assert_eq!(b_ok["user"]["email"], "legada@salon.com");

    let (s_email_login, _) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "legada@salon.com", "pin": "4321" })),
            None,
        )
        .await;
    assert_eq!(s_email_login, 200);

    // Change to a new email and verify the old email is released
    let (s_change, b_change) = app
        .request(
            "PUT",
            "/auth/email",
            Some(json!({ "email": "nueva@salon.com", "currentPin": "4321" })),
            Some(&token),
        )
        .await;
    assert_eq!(s_change, 200);
    assert_eq!(b_change["user"]["email"], "nueva@salon.com");

    let (s_old_login, _) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "legada@salon.com", "pin": "4321" })),
            None,
        )
        .await;
    assert_eq!(s_old_login, 401);

    let _reused = app
        .register_with_email("tercera", "legada@salon.com", "5555", "Tercera")
        .await;
}

#[tokio::test]
async fn account_recovery_flow_enforces_otp_security_and_resets_pin() {
    let app = TestApp::new();
    let _token = app
        .register_with_email("carolina.nails", "carolina@nails.co", "1357", "Carolina")
        .await;

    // 1. Unknown email returns 200 with generic message and sends 0 emails
    let (s_unknown_req, b_unknown_req) = app
        .request(
            "POST",
            "/auth/recovery/request",
            Some(json!({ "email": "nadie@nails.co" })),
            None,
        )
        .await;
    assert_eq!(s_unknown_req, 200);
    assert!(app.sent_emails().is_empty());

    // 2. Registered email returns exact same generic 200 message and sends 1 code
    let (s_req, b_req) = app
        .request(
            "POST",
            "/auth/recovery/request",
            Some(json!({ "email": "  CAROLINA@NAILS.CO " })),
            None,
        )
        .await;
    assert_eq!(s_req, 200);
    assert_eq!(b_req["message"], b_unknown_req["message"]);
    assert_eq!(app.sent_emails().len(), 1);
    let code = app.last_code_for("carolina@nails.co").unwrap();
    assert_eq!(code.len(), 6);
    assert!(code.chars().all(|c| c.is_ascii_digit()));

    // 3. Immediate second request hits 60s cooldown -> 200 without sending duplicate email
    let (s_cooldown, _) = app
        .request(
            "POST",
            "/auth/recovery/request",
            Some(json!({ "email": "carolina@nails.co" })),
            None,
        )
        .await;
    assert_eq!(s_cooldown, 200);
    assert_eq!(app.sent_emails().len(), 1);

    // 4. Invalid code and unknown email produce identical 400 error
    let (s_bad_code, b_bad_code) = app
        .request(
            "POST",
            "/auth/recovery/verify",
            Some(json!({ "email": "carolina@nails.co", "code": "000000" })),
            None,
        )
        .await;
    let (s_bad_unknown, b_bad_unknown) = app
        .request(
            "POST",
            "/auth/recovery/verify",
            Some(json!({ "email": "nadie@nails.co", "code": "000000" })),
            None,
        )
        .await;
    assert_eq!((s_bad_code, s_bad_unknown), (400, 400));
    assert_eq!(b_bad_code["error"], b_bad_unknown["error"]);

    // 5. Valid code returns resetToken + username
    let (s_verify, b_verify) = app
        .request(
            "POST",
            "/auth/recovery/verify",
            Some(json!({ "email": "carolina@nails.co", "code": code })),
            None,
        )
        .await;
    assert_eq!(s_verify, 200);
    assert_eq!(b_verify["username"], "carolina.nails");
    let reset_token = b_verify["resetToken"].as_str().unwrap().to_string();

    // Reusing the 6-digit code fails
    let (s_reuse_code, _) = app
        .request(
            "POST",
            "/auth/recovery/verify",
            Some(json!({ "email": "carolina@nails.co", "code": code })),
            None,
        )
        .await;
    assert_eq!(s_reuse_code, 400);

    // 6. Domain separation: resetToken cannot access protected routes, and session token cannot reset PIN
    let (s_reset_as_auth, _) = app
        .request("GET", "/appointments", None, Some(&reset_token))
        .await;
    assert_eq!(s_reset_as_auth, 401);

    let (s_auth_as_reset, _) = app
        .request(
            "POST",
            "/auth/recovery/reset",
            Some(json!({
                "email": "carolina@nails.co",
                "resetToken": _token,
                "newPin": "9876"
            })),
            None,
        )
        .await;
    assert_eq!(s_auth_as_reset, 400);

    // 7. Reset PIN succeeds and returns active session
    let (s_reset, b_reset) = app
        .request(
            "POST",
            "/auth/recovery/reset",
            Some(json!({
                "email": "carolina@nails.co",
                "resetToken": reset_token,
                "newPin": "9876"
            })),
            None,
        )
        .await;
    assert_eq!(s_reset, 200);
    assert_eq!(b_reset["user"]["username"], "carolina.nails");
    assert_eq!(b_reset["user"]["email"], "carolina@nails.co");
    assert!(b_reset["token"].as_str().is_some());

    // Replay of resetToken fails
    let (s_replay, _) = app
        .request(
            "POST",
            "/auth/recovery/reset",
            Some(json!({
                "email": "carolina@nails.co",
                "resetToken": reset_token,
                "newPin": "5555"
            })),
            None,
        )
        .await;
    assert_eq!(s_replay, 400);

    // Old PIN is rejected; new PIN works with both username and email
    let (s_old_pin, _) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "carolina.nails", "pin": "1357" })),
            None,
        )
        .await;
    assert_eq!(s_old_pin, 401);

    let (s_new_user, _) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "carolina.nails", "pin": "9876" })),
            None,
        )
        .await;
    let (s_new_email, _) = app
        .request(
            "POST",
            "/auth/login",
            Some(json!({ "identifier": "carolina@nails.co", "pin": "9876" })),
            None,
        )
        .await;
    assert_eq!((s_new_user, s_new_email), (200, 200));
}

#[tokio::test]
async fn recovery_locks_out_after_five_failed_attempts() {
    let app = TestApp::new();
    let _ = app
        .register_with_email("paula", "paula@salon.co", "2468", "Paula")
        .await;

    let (s_req, _) = app
        .request(
            "POST",
            "/auth/recovery/request",
            Some(json!({ "email": "paula@salon.co" })),
            None,
        )
        .await;
    assert_eq!(s_req, 200);
    let real_code = app.last_code_for("paula@salon.co").unwrap();
    let wrong_code = if real_code == "111111" {
        "222222"
    } else {
        "111111"
    };

    for _ in 0..5 {
        let (s_try, _) = app
            .request(
                "POST",
                "/auth/recovery/verify",
                Some(json!({ "email": "paula@salon.co", "code": wrong_code })),
                None,
            )
            .await;
        assert_eq!(s_try, 400);
    }

    // Even the real code must fail after 5 wrong attempts
    let (s_real_after_lockout, _) = app
        .request(
            "POST",
            "/auth/recovery/verify",
            Some(json!({ "email": "paula@salon.co", "code": real_code })),
            None,
        )
        .await;
    assert_eq!(s_real_after_lockout, 400);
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
        email: Some("antigua@salon.com".to_string()),
        salon_name: "Mi Agenda".to_string(),
    };
    let expired_iat = Utc::now().timestamp_millis() - (400 * 24 * 60 * 60 * 1000);
    let (expired_token, _) = sign_token(&user, &app.config.token_secret, expired_iat);
    let (s3, _) = app
        .request("GET", "/appointments", None, Some(&expired_token))
        .await;
    assert_eq!(s3, 401);
}

#[test]
fn recovery_crypto_helpers_enforce_expiration_and_constant_time_verification() {
    let secret = "crypto-test-secret";
    let hash = hash_recovery_code("654321", secret);
    assert!(verify_recovery_code("654321", &hash, secret));
    assert!(!verify_recovery_code("123456", &hash, secret));
    assert!(!verify_recovery_code("654321", &hash, "wrong-secret"));

    let now_ms = 1_700_000_000_000;
    let reset_token = sign_reset_token("u1", "a@b.com", "nonce-1", secret, now_ms, 60_000);
    assert!(verify_reset_token(&reset_token, secret, now_ms + 30_000).is_some());
    assert!(verify_reset_token(&reset_token, secret, now_ms + 60_001).is_none());
    assert!(verify_reset_token(&reset_token, "wrong-secret", now_ms).is_none());
}
