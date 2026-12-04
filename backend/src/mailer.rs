use async_trait::async_trait;
use lettre::message::{Mailbox, MultiPart};
use lettre::transport::smtp::authentication::Credentials;
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};

use crate::models::AppError;

#[async_trait]
pub trait EmailSender: Send + Sync {
    async fn send_recovery_code(
        &self,
        to_email: &str,
        code: &str,
        salon_name: &str,
    ) -> Result<(), AppError>;
}

const GMAIL_SMTP_HOST: &str = "smtp.gmail.com";

/// Sends recovery emails through Gmail SMTP using an app password.
pub struct GmailEmailSender {
    gmail_user: String,
    app_password: String,
}

impl GmailEmailSender {
    pub fn new(gmail_user: String, app_password: String) -> Self {
        Self {
            gmail_user,
            app_password,
        }
    }
}

#[async_trait]
impl EmailSender for GmailEmailSender {
    async fn send_recovery_code(
        &self,
        to_email: &str,
        code: &str,
        salon_name: &str,
    ) -> Result<(), AppError> {
        let user = self.gmail_user.trim();
        let password: String = self
            .app_password
            .chars()
            .filter(|c| !c.is_whitespace())
            .collect();
        if user.is_empty() || password.is_empty() {
            tracing::error!("GMAIL_USER or GMAIL_APP_PASSWORD is not configured");
            return Err(AppError::Internal(
                "El servicio de correo aún no está configurado.".to_string(),
            ));
        }

        let safe_salon = if salon_name.trim().is_empty() {
            "Mi Agenda"
        } else {
            salon_name.trim()
        };

        let subject_text = format!("Tu código de recuperación · {safe_salon}");
        let plain_body = format!(
            "Hola,\n\nRecibimos una solicitud para recuperar tu cuenta de {safe_salon}.\n\n\
             Tu código de verificación es: {code}\n\n\
             Este código vence en 15 minutos y solo se puede usar una vez.\n\
             Si no solicitaste este código, puedes ignorar este correo de forma segura.\n"
        );
        let escaped_salon = escape_html(safe_salon);
        let html_body = format!(
            "<!DOCTYPE html><html lang=\"es\"><body style=\"font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#FAF8FC; color:#2A1F26; padding:24px;\">\
            <div style=\"max-width:460px; margin:0 auto; background:#FFFFFF; border:1px solid #E8DFDA; border-radius:20px; padding:28px;\">\
            <p style=\"margin:0 0 8px; font-size:13px; font-weight:700; color:#5B3272; text-transform:uppercase; letter-spacing:0.06em;\">{escaped_salon}</p>\
            <h1 style=\"margin:0 0 12px; font-size:22px; color:#2A1F26;\">Recupera el acceso a tu agenda</h1>\
            <p style=\"margin:0 0 20px; font-size:15px; line-height:1.5; color:#63545E;\">Usa este código de 6 dígitos dentro de la aplicación para ver tu usuario o cambiar tu PIN:</p>\
            <div style=\"background:#F2EBFA; border-radius:14px; padding:16px; text-align:center; font-size:32px; font-weight:700; letter-spacing:0.25em; color:#5B3272;\">{code}</div>\
            <p style=\"margin:20px 0 0; font-size:13px; line-height:1.5; color:#84747E;\">Este código vence en 15 minutos. Si no solicitaste recuperar tu cuenta, puedes ignorar este mensaje.</p>\
            </div></body></html>"
        );

        let from: Mailbox = user
            .parse()
            .map_err(|e| AppError::Internal(format!("Invalid GMAIL_USER address: {e}")))?;
        let to: Mailbox = to_email
            .parse()
            .map_err(|e| AppError::Internal(format!("Invalid recipient address: {e}")))?;
        let message = Message::builder()
            .from(from)
            .to(to)
            .subject(subject_text)
            .multipart(MultiPart::alternative_plain_html(plain_body, html_body))
            .map_err(|e| AppError::Internal(format!("Email build error: {e}")))?;

        let transport = AsyncSmtpTransport::<Tokio1Executor>::relay(GMAIL_SMTP_HOST)
            .map_err(|e| AppError::Internal(format!("SMTP transport error: {e}")))?
            .credentials(Credentials::new(user.to_string(), password))
            .build();

        transport
            .send(message)
            .await
            .map_err(|err| AppError::Internal(format!("SMTP send error: {err}")))?;

        Ok(())
    }
}

fn escape_html(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}
