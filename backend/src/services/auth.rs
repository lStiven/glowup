use uuid::Uuid;

use crate::auth::{
    constant_time_eq, generate_recovery_code, hash_recovery_code, sign_reset_token,
    verify_recovery_code, verify_reset_token,
};
use crate::models::{AppError, RecoveryChallenge, UserAccount};
use crate::repo::SalonRepository;

use super::{now_iso, SalonService};

const RECOVERY_CODE_TTL_MS: i64 = 15 * 60 * 1000; // 15 minutes
const RESET_TOKEN_TTL_MS: i64 = 10 * 60 * 1000; // 10 minutes
const RESEND_COOLDOWN_MS: i64 = 60 * 1000; // 60 seconds
const MAX_RECOVERY_ATTEMPTS: u32 = 5;
const TTL_BUFFER_SECS: i64 = 3600;

impl<R: SalonRepository> SalonService<R> {
    pub async fn register_user(
        &self,
        username: &str,
        email: &str,
        salon_name: &str,
        pin_hash: &str,
    ) -> Result<UserAccount, AppError> {
        let now = now_iso();
        let user = UserAccount {
            id: Uuid::new_v4().to_string(),
            username: username.to_string(),
            email: Some(email.to_string()),
            salon_name: salon_name.to_string(),
            pin_hash: pin_hash.to_string(),
            created_at: now.clone(),
            updated_at: now,
        };
        self.repo.create_user(&user).await?;
        Ok(user)
    }

    pub async fn find_user_by_identifier(
        &self,
        identifier: &str,
    ) -> Result<Option<UserAccount>, AppError> {
        if identifier.contains('@') {
            self.repo.find_user_by_email(identifier).await
        } else {
            self.repo.find_user_by_username(identifier).await
        }
    }

    pub async fn find_user_by_username(
        &self,
        username: &str,
    ) -> Result<Option<UserAccount>, AppError> {
        self.repo.find_user_by_username(username).await
    }

    pub async fn update_user_email(
        &self,
        username: &str,
        user_id: &str,
        new_email: &str,
    ) -> Result<UserAccount, AppError> {
        let mut user = self
            .repo
            .find_user_by_username(username)
            .await?
            .filter(|u| u.id == user_id)
            .ok_or_else(|| AppError::NotFound("No se encontró la cuenta.".to_string()))?;

        if user.email.as_deref() == Some(new_email) {
            return Ok(user);
        }

        let updated_at = now_iso();
        self.repo
            .update_user_email(
                username,
                user_id,
                user.email.as_deref(),
                new_email,
                &updated_at,
            )
            .await?;

        user.email = Some(new_email.to_string());
        user.updated_at = updated_at;
        Ok(user)
    }

    /// Starts account recovery for an email without revealing whether the email exists.
    pub async fn request_account_recovery(
        &self,
        email: &str,
        token_secret: &str,
        now_ms: i64,
    ) -> Result<(), AppError> {
        let Some(user) = self.repo.find_user_by_email(email).await? else {
            return Ok(());
        };

        if let Some(existing) = self.repo.get_recovery_challenge(email).await? {
            if now_ms - existing.created_at_ms < RESEND_COOLDOWN_MS
                && existing.expires_at_ms > now_ms
            {
                return Ok(());
            }
        }

        let code = generate_recovery_code();
        let expires_at_ms = now_ms + RECOVERY_CODE_TTL_MS;
        let challenge = RecoveryChallenge {
            email: email.to_string(),
            user_id: user.id.clone(),
            username: user.username.clone(),
            code_hash: hash_recovery_code(&code, token_secret),
            reset_nonce: None,
            attempts: 0,
            created_at_ms: now_ms,
            expires_at_ms,
            ttl: (expires_at_ms / 1000) + TTL_BUFFER_SECS,
        };

        self.repo.save_recovery_challenge(&challenge).await?;
        if let Err(err) = self
            .mailer
            .send_recovery_code(email, &code, &user.salon_name)
            .await
        {
            let _ = self.repo.delete_recovery_challenge(email).await;
            return Err(err);
        }

        Ok(())
    }

    /// Validates a 6-digit recovery code and returns `(reset_token, username)`.
    pub async fn verify_account_recovery(
        &self,
        email: &str,
        code: &str,
        token_secret: &str,
        now_ms: i64,
    ) -> Result<(String, String), AppError> {
        let invalid = || {
            AppError::Validation("El código es inválido o expiró. Solicita uno nuevo.".to_string())
        };

        let Some(challenge) = self.repo.get_recovery_challenge(email).await? else {
            return Err(invalid());
        };

        if now_ms > challenge.expires_at_ms
            || challenge.attempts >= MAX_RECOVERY_ATTEMPTS
            || challenge.code_hash.is_empty()
        {
            return Err(invalid());
        }

        if !verify_recovery_code(code, &challenge.code_hash, token_secret) {
            let attempts = self.repo.increment_recovery_attempts(email).await?;
            if attempts >= MAX_RECOVERY_ATTEMPTS {
                let _ = self.repo.delete_recovery_challenge(email).await;
            }
            return Err(invalid());
        }

        let reset_nonce = Uuid::new_v4().to_string();
        let expires_at_ms = now_ms + RESET_TOKEN_TTL_MS;
        let updated = RecoveryChallenge {
            email: challenge.email,
            user_id: challenge.user_id,
            username: challenge.username,
            code_hash: String::new(),
            reset_nonce: Some(reset_nonce.clone()),
            attempts: challenge.attempts,
            created_at_ms: challenge.created_at_ms,
            expires_at_ms,
            ttl: (expires_at_ms / 1000) + TTL_BUFFER_SECS,
        };

        self.repo.save_recovery_challenge(&updated).await?;

        let reset_token = sign_reset_token(
            &updated.user_id,
            email,
            &reset_nonce,
            token_secret,
            now_ms,
            RESET_TOKEN_TTL_MS,
        );

        Ok((reset_token, updated.username))
    }

    /// Completes PIN reset with a one-time reset token and returns the updated user account.
    pub async fn reset_pin_with_recovery(
        &self,
        email: &str,
        reset_token: &str,
        new_pin_hash: &str,
        token_secret: &str,
        now_ms: i64,
    ) -> Result<UserAccount, AppError> {
        let expired = || {
            AppError::Validation(
                "Tu sesión de recuperación expiró. Solicita un nuevo código.".to_string(),
            )
        };

        let Some(claims) = verify_reset_token(reset_token, token_secret, now_ms) else {
            return Err(expired());
        };
        if claims.email != email {
            return Err(expired());
        }

        let Some(challenge) = self.repo.get_recovery_challenge(email).await? else {
            return Err(expired());
        };
        if now_ms > challenge.expires_at_ms || challenge.user_id != claims.sub {
            return Err(expired());
        }
        let Some(stored_nonce) = challenge.reset_nonce.as_deref() else {
            return Err(expired());
        };
        if !constant_time_eq(stored_nonce, &claims.nonce) {
            return Err(expired());
        }

        let updated_at = now_iso();
        self.repo
            .update_user_pin(
                &challenge.username,
                &challenge.user_id,
                new_pin_hash,
                &updated_at,
            )
            .await?;
        self.repo.delete_recovery_challenge(email).await?;

        self.repo
            .find_user_by_username(&challenge.username)
            .await?
            .ok_or_else(|| AppError::NotFound("No se encontró la cuenta.".to_string()))
    }
}
