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

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AuthenticatedUser {
    pub user_id: String,
    pub username: String,
    pub salon_name: String,
}

impl AuthenticatedUser {
    pub fn to_public(&self) -> PublicUser {
        PublicUser {
            id: self.user_id.clone(),
            username: self.username.clone(),
            salon_name: self.salon_name.clone(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
struct TokenPayload {
    sub: String,
    username: String,
    #[serde(default = "default_salon_name")]
    salon_name: String,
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

/// Issues a long-lived HMAC-SHA256 signed session token (365 days) bound to a specific user.
pub fn sign_token(user: &PublicUser, secret: &str, now_ms: i64) -> (String, String) {
    let exp_ms = now_ms + TOKEN_TTL_MS;
    let payload = TokenPayload {
        sub: user.id.clone(),
        username: user.username.clone(),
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
        salon_name: payload.salon_name,
    })
}
