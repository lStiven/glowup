use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use chrono::{DateTime, SecondsFormat, Utc};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use subtle::ConstantTimeEq;
use uuid::Uuid;

use crate::models::PublicUser;

type HmacSha256 = Hmac<Sha256>;

const TOKEN_TTL_MS: i64 = 365 * 24 * 60 * 60 * 1000; // 365 days
const PBKDF2_SCHEME: &str = "pbkdf2_sha256";
const PBKDF2_ITERATIONS: u32 = 60_000;
const RECOVERY_CODE_SCHEME: &str = "hmac_sha256";
const RESET_TOKEN_PURPOSE: &str = "pin_reset";
const RESET_TOKEN_DOMAIN_PREFIX: &[u8] = b"pin-reset.";
const DUMMY_PIN_HASH: &str =
    "pbkdf2_sha256$60000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AuthenticatedUser {
    pub user_id: String,
    pub username: String,
    pub email: Option<String>,
    pub salon_name: String,
}

impl AuthenticatedUser {
    pub fn to_public(&self) -> PublicUser {
        PublicUser {
            id: self.user_id.clone(),
            username: self.username.clone(),
            email: self.email.clone(),
            salon_name: self.salon_name.clone(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
struct TokenPayload {
    sub: String,
    username: String,
    #[serde(default)]
    email: Option<String>,
    #[serde(default = "default_salon_name")]
    salon_name: String,
    iat: i64,
    exp: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResetTokenClaims {
    pub sub: String,
    pub email: String,
    pub nonce: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct ResetTokenPayload {
    purpose: String,
    sub: String,
    email: String,
    nonce: String,
    iat: i64,
    exp: i64,
}

fn default_salon_name() -> String {
    "Mi Agenda".to_string()
}

/// Derives a 32-byte key using PBKDF2-HMAC-SHA256 (RFC 2898, single block).
fn pbkdf2_hmac_sha256(password: &[u8], salt: &[u8], iterations: u32) -> [u8; 32] {
    let mut mac = HmacSha256::new_from_slice(password).expect("HMAC-SHA256 accepts any key size");
    mac.update(salt);
    mac.update(&1u32.to_be_bytes());
    let mut u: [u8; 32] = mac.finalize().into_bytes().into();
    let mut dk = u;

    for _ in 1..iterations {
        let mut iter_mac =
            HmacSha256::new_from_slice(password).expect("HMAC-SHA256 accepts any key size");
        iter_mac.update(&u);
        u = iter_mac.finalize().into_bytes().into();
        for (out_b, u_b) in dk.iter_mut().zip(u.iter()) {
            *out_b ^= *u_b;
        }
    }

    dk
}

/// Hashes a user's PIN with a random 128-bit salt using PBKDF2-HMAC-SHA256.
pub fn hash_pin(pin: &str) -> String {
    let salt = Uuid::new_v4();
    let salt_bytes = salt.as_bytes();
    let dk = pbkdf2_hmac_sha256(pin.as_bytes(), salt_bytes, PBKDF2_ITERATIONS);
    format!(
        "{PBKDF2_SCHEME}${PBKDF2_ITERATIONS}${}${}",
        URL_SAFE_NO_PAD.encode(salt_bytes),
        URL_SAFE_NO_PAD.encode(dk)
    )
}

/// Constant-time verification of a PIN against a stored PBKDF2-HMAC-SHA256 hash.
pub fn verify_pin_hash(input_pin: &str, stored_hash: &str) -> bool {
    let parts: Vec<&str> = stored_hash.split('$').collect();
    if parts.len() != 4 || parts[0] != PBKDF2_SCHEME {
        return false;
    }

    let Ok(iterations) = parts[1].parse::<u32>() else {
        return false;
    };
    if iterations == 0 || iterations > 500_000 {
        return false;
    }

    let Ok(salt_bytes) = URL_SAFE_NO_PAD.decode(parts[2]) else {
        return false;
    };
    let Ok(expected_dk) = URL_SAFE_NO_PAD.decode(parts[3]) else {
        return false;
    };
    if expected_dk.len() != 32 {
        return false;
    }

    let derived = pbkdf2_hmac_sha256(input_pin.as_bytes(), &salt_bytes, iterations);
    bool::from(derived.as_slice().ct_eq(expected_dk.as_slice()))
}

/// Runs a full PBKDF2 verification against a dummy hash when an account does not exist,
/// preventing timing side-channels in login.
pub fn verify_dummy_pin_hash(input_pin: &str) {
    let _ = verify_pin_hash(input_pin, DUMMY_PIN_HASH);
}

/// Constant-time comparison for two UTF-8 strings.
pub fn constant_time_eq(a: &str, b: &str) -> bool {
    a.len() == b.len() && bool::from(a.as_bytes().ct_eq(b.as_bytes()))
}

/// Generates a 6-digit numeric recovery code using rejection sampling to avoid modulo bias.
pub fn generate_recovery_code() -> String {
    loop {
        let id = Uuid::new_v4();
        let bytes = id.as_bytes();
        let raw = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);
        if raw < 4_294_000_000 {
            return format!("{:06}", raw % 1_000_000);
        }
    }
}

/// Hashes a 6-digit recovery code with a random 128-bit salt using HMAC-SHA256.
pub fn hash_recovery_code(code: &str, secret: &str) -> String {
    let salt = Uuid::new_v4();
    let salt_bytes = salt.as_bytes();
    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC-SHA256 accepts any key size");
    mac.update(b"recovery-code:");
    mac.update(salt_bytes);
    mac.update(code.as_bytes());
    let digest = mac.finalize().into_bytes();

    format!(
        "{RECOVERY_CODE_SCHEME}${}${}",
        URL_SAFE_NO_PAD.encode(salt_bytes),
        URL_SAFE_NO_PAD.encode(digest)
    )
}

/// Constant-time verification of a recovery code against a stored salted HMAC-SHA256 hash.
pub fn verify_recovery_code(code: &str, stored_hash: &str, secret: &str) -> bool {
    let parts: Vec<&str> = stored_hash.split('$').collect();
    if parts.len() != 3 || parts[0] != RECOVERY_CODE_SCHEME {
        return false;
    }

    let Ok(salt_bytes) = URL_SAFE_NO_PAD.decode(parts[1]) else {
        return false;
    };
    let Ok(expected_digest) = URL_SAFE_NO_PAD.decode(parts[2]) else {
        return false;
    };
    if expected_digest.len() != 32 {
        return false;
    }

    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC-SHA256 accepts any key size");
    mac.update(b"recovery-code:");
    mac.update(&salt_bytes);
    mac.update(code.as_bytes());
    let computed = mac.finalize().into_bytes();

    bool::from(computed.as_slice().ct_eq(expected_digest.as_slice()))
}

/// Issues a short-lived, domain-separated token solely for completing a PIN reset.
pub fn sign_reset_token(
    user_id: &str,
    email: &str,
    nonce: &str,
    secret: &str,
    now_ms: i64,
    ttl_ms: i64,
) -> String {
    let payload = ResetTokenPayload {
        purpose: RESET_TOKEN_PURPOSE.to_string(),
        sub: user_id.to_string(),
        email: email.to_string(),
        nonce: nonce.to_string(),
        iat: now_ms,
        exp: now_ms + ttl_ms,
    };

    let payload_json = serde_json::to_vec(&payload).expect("reset token payload serializes");
    let encoded_payload = URL_SAFE_NO_PAD.encode(payload_json);

    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC-SHA256 accepts any key size");
    mac.update(RESET_TOKEN_DOMAIN_PREFIX);
    mac.update(encoded_payload.as_bytes());
    let signature = URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes());

    format!("{encoded_payload}.{signature}")
}

/// Verifies a PIN reset token signature, domain separation prefix, purpose, and expiration.
pub fn verify_reset_token(token: &str, secret: &str, now_ms: i64) -> Option<ResetTokenClaims> {
    let (encoded_payload, signature) = token.split_once('.')?;
    if encoded_payload.is_empty() || signature.is_empty() || signature.contains('.') {
        return None;
    }

    let sig_bytes = URL_SAFE_NO_PAD.decode(signature).ok()?;

    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC-SHA256 accepts any key size");
    mac.update(RESET_TOKEN_DOMAIN_PREFIX);
    mac.update(encoded_payload.as_bytes());
    if mac.verify_slice(&sig_bytes).is_err() {
        return None;
    }

    let payload_bytes = URL_SAFE_NO_PAD.decode(encoded_payload).ok()?;
    let payload = serde_json::from_slice::<ResetTokenPayload>(&payload_bytes).ok()?;

    if payload.purpose != RESET_TOKEN_PURPOSE
        || payload.exp <= now_ms
        || payload.sub.trim().is_empty()
        || payload.email.trim().is_empty()
        || payload.nonce.trim().is_empty()
    {
        return None;
    }

    Some(ResetTokenClaims {
        sub: payload.sub,
        email: payload.email,
        nonce: payload.nonce,
    })
}

/// Issues a long-lived HMAC-SHA256 signed session token (365 days) bound to a specific user.
pub fn sign_token(user: &PublicUser, secret: &str, now_ms: i64) -> (String, String) {
    let exp_ms = now_ms + TOKEN_TTL_MS;
    let payload = TokenPayload {
        sub: user.id.clone(),
        username: user.username.clone(),
        email: user.email.clone(),
        salon_name: user.salon_name.clone(),
        iat: now_ms,
        exp: exp_ms,
    };

    let payload_json = serde_json::to_vec(&payload).expect("token payload serializes");
    let encoded_payload = URL_SAFE_NO_PAD.encode(payload_json);

    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC-SHA256 accepts any key size");
    mac.update(encoded_payload.as_bytes());
    let signature = URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes());

    let expires_at = DateTime::<Utc>::from_timestamp_millis(exp_ms)
        .unwrap_or_else(Utc::now)
        .to_rfc3339_opts(SecondsFormat::Millis, true);

    (format!("{encoded_payload}.{signature}"), expires_at)
}

/// Verifies an HMAC-SHA256 Bearer token signature and expiration timestamp, returning the authenticated user.
pub fn verify_token(token: &str, secret: &str, now_ms: i64) -> Option<AuthenticatedUser> {
    let (encoded_payload, signature) = token.split_once('.')?;
    if encoded_payload.is_empty() || signature.is_empty() || signature.contains('.') {
        return None;
    }

    let sig_bytes = URL_SAFE_NO_PAD.decode(signature).ok()?;

    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC-SHA256 accepts any key size");
    mac.update(encoded_payload.as_bytes());
    if mac.verify_slice(&sig_bytes).is_err() {
        return None;
    }

    let payload_bytes = URL_SAFE_NO_PAD.decode(encoded_payload).ok()?;
    let payload = serde_json::from_slice::<TokenPayload>(&payload_bytes).ok()?;

    if payload.exp <= now_ms || payload.sub.trim().is_empty() || payload.username.trim().is_empty()
    {
        return None;
    }

    Some(AuthenticatedUser {
        user_id: payload.sub,
        username: payload.username,
        email: payload.email,
        salon_name: payload.salon_name,
    })
}
