use chrono::{NaiveDate, NaiveTime};
use serde::{Deserialize, Serialize};
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AppointmentStatus {
    Pending,
    Completed,
    Cancelled,
}

impl AppointmentStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            AppointmentStatus::Pending => "pending",
            AppointmentStatus::Completed => "completed",
            AppointmentStatus::Cancelled => "cancelled",
        }
    }
}

impl std::str::FromStr for AppointmentStatus {
    type Err = ();

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        match value {
            "pending" => Ok(AppointmentStatus::Pending),
            "completed" => Ok(AppointmentStatus::Completed),
            "cancelled" => Ok(AppointmentStatus::Cancelled),
            _ => Err(()),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Appointment {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub client_id: Option<String>,
    pub client_name: String,
    pub client_phone: String,
    pub date: String,
    pub time: String,
    pub services: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub price: Option<u64>,
    pub notes: String,
    pub status: AppointmentStatus,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppointmentInput {
    pub client_name: String,
    #[serde(default)]
    pub client_phone: String,
    pub date: String,
    pub time: String,
    #[serde(default)]
    pub services: Vec<String>,
    #[serde(default)]
    pub duration: Option<String>,
    #[serde(default)]
    pub price: Option<u64>,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub status: Option<AppointmentStatus>,
    #[serde(default)]
    pub allow_overlap: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Client {
    pub id: String,
    pub name: String,
    pub phone: String,
    pub notes: String,
    pub visit_count: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_visit_date: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_services: Option<Vec<String>>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientInput {
    pub name: String,
    #[serde(default)]
    pub phone: String,
    #[serde(default)]
    pub notes: String,
}

/// A service the stylist offers, with its default price in COP (whole pesos).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceItem {
    pub id: String,
    pub name: String,
    pub price: u64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceItemInput {
    pub name: String,
    #[serde(default)]
    pub price: u64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct StatusUpdateInput {
    pub status: AppointmentStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PublicUser {
    pub id: String,
    pub username: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
    pub salon_name: String,
}

#[derive(Debug, Clone)]
pub struct UserAccount {
    pub id: String,
    pub username: String,
    pub email: Option<String>,
    pub salon_name: String,
    pub pin_hash: String,
    pub created_at: String,
    pub updated_at: String,
}

impl UserAccount {
    pub fn to_public(&self) -> PublicUser {
        PublicUser {
            id: self.id.clone(),
            username: self.username.clone(),
            email: self.email.clone(),
            salon_name: self.salon_name.clone(),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegisterInput {
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub pin: String,
    #[serde(default)]
    pub salon_name: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginInput {
    #[serde(default, alias = "username", alias = "email")]
    pub identifier: String,
    #[serde(default)]
    pub pin: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateEmailInput {
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub current_pin: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryRequestInput {
    #[serde(default)]
    pub email: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryVerifyInput {
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub code: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryResetInput {
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub reset_token: String,
    #[serde(default)]
    pub new_pin: String,
}

#[derive(Debug, Clone)]
pub struct RecoveryChallenge {
    pub email: String,
    pub user_id: String,
    pub username: String,
    pub code_hash: String,
    pub reset_nonce: Option<String>,
    pub attempts: u32,
    pub created_at_ms: i64,
    pub expires_at_ms: i64,
    pub ttl: i64,
}

#[derive(Debug)]
pub enum AppError {
    Validation(String),
    Conflict(String),
    NotFound(String),
    Internal(String),
}

impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AppError::Validation(msg)
            | AppError::Conflict(msg)
            | AppError::NotFound(msg)
            | AppError::Internal(msg) => {
                write!(f, "{msg}")
            }
        }
    }
}

/// Validates a YYYY-MM-DD calendar date.
pub fn is_valid_date(value: &str) -> bool {
    value.len() == 10 && NaiveDate::parse_from_str(value, "%Y-%m-%d").is_ok()
}

/// Validates an HH:MM 24-hour time string.
pub fn is_valid_time(value: &str) -> bool {
    value.len() == 5 && NaiveTime::parse_from_str(value, "%H:%M").is_ok()
}

/// Minimum required separation between two active appointments (in minutes).
pub const MIN_APPOINTMENT_GAP_MINUTES: i32 = 60;

/// Converts a valid HH:MM string into minutes since midnight.
pub fn time_to_minutes(hhmm: &str) -> Option<i32> {
    let (h, m) = hhmm.split_once(':')?;
    let hours: i32 = h.parse().ok()?;
    let mins: i32 = m.parse().ok()?;
    if !(0..=23).contains(&hours) || !(0..=59).contains(&mins) {
        return None;
    }
    Some(hours * 60 + mins)
}

/// Formats HH:MM (24h) into Spanish 12h AM/PM (e.g. "2:30 p. m.").
pub fn format_time_12h_es(hhmm: &str) -> String {
    let Some(total_mins) = time_to_minutes(hhmm) else {
        return hhmm.to_string();
    };
    let h = total_mins / 60;
    let m = total_mins % 60;
    let period = if h >= 12 { "p. m." } else { "a. m." };
    let h12 = if h % 12 == 0 { 12 } else { h % 12 };
    format!("{h12}:{m:02} {period}")
}

/// Returns the first active appointment on the same date that is closer than 60 minutes.
pub fn find_conflicting_appointment<'a>(
    existing: &'a [Appointment],
    date: &str,
    time: &str,
    exclude_id: Option<&str>,
) -> Option<&'a Appointment> {
    let target_mins = time_to_minutes(time)?;
    existing.iter().find(|appt| {
        if appt.status == AppointmentStatus::Cancelled {
            return false;
        }
        if exclude_id == Some(appt.id.as_str()) {
            return false;
        }
        if appt.date != date {
            return false;
        }
        let Some(existing_mins) = time_to_minutes(&appt.time) else {
            return false;
        };
        (existing_mins - target_mins).abs() < MIN_APPOINTMENT_GAP_MINUTES
    })
}

/// Builds a clear Spanish conflict message for overlapping appointments.
pub fn conflict_error_message(conflict: &Appointment) -> String {
    format!(
        "Ese horario se cruza con la cita de {} a las {}. Debe haber al menos 1 hora entre citas.",
        conflict.client_name,
        format_time_12h_es(&conflict.time)
    )
}

/// Normalizes and validates an appointment creation/update payload.
pub fn validate_appointment_input(input: AppointmentInput) -> Result<AppointmentInput, AppError> {
    let client_name = input.client_name.trim().to_string();
    if client_name.is_empty() {
        return Err(AppError::Validation(
            "El nombre del cliente es obligatorio.".to_string(),
        ));
    }

    let date = input.date.trim().to_string();
    if !is_valid_date(&date) {
        return Err(AppError::Validation(
            "La fecha debe tener formato válido YYYY-MM-DD.".to_string(),
        ));
    }

    let time = input.time.trim().to_string();
    if !is_valid_time(&time) {
        return Err(AppError::Validation(
            "La hora debe tener formato válido HH:MM.".to_string(),
        ));
    }

    let services: Vec<String> = input
        .services
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();

    let duration = input
        .duration
        .map(|d| d.trim().to_string())
        .filter(|d| !d.is_empty());

    Ok(AppointmentInput {
        client_name,
        client_phone: input.client_phone.trim().to_string(),
        date,
        time,
        services,
        duration,
        price: input.price,
        notes: input.notes.trim().to_string(),
        status: input.status,
        allow_overlap: input.allow_overlap,
    })
}

/// Normalizes and validates a client creation/update payload.
pub fn validate_client_input(input: ClientInput) -> Result<ClientInput, AppError> {
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::Validation(
            "El nombre del cliente es obligatorio.".to_string(),
        ));
    }
    Ok(ClientInput {
        name,
        phone: input.phone.trim().to_string(),
        notes: input.notes.trim().to_string(),
    })
}

pub const MAX_SERVICE_NAME_CHARS: usize = 60;
pub const MAX_SERVICE_PRICE_COP: u64 = 100_000_000;

pub fn validate_service_input(input: ServiceItemInput) -> Result<ServiceItemInput, AppError> {
    let name = input.name.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() {
        return Err(AppError::Validation(
            "Escribe el nombre del servicio.".to_string(),
        ));
    }
    if name.contains(',') {
        return Err(AppError::Validation(
            "El nombre del servicio no puede llevar comas.".to_string(),
        ));
    }
    if name.chars().count() > MAX_SERVICE_NAME_CHARS {
        return Err(AppError::Validation(format!(
            "El nombre del servicio no puede superar {MAX_SERVICE_NAME_CHARS} caracteres."
        )));
    }
    if input.price > MAX_SERVICE_PRICE_COP {
        return Err(AppError::Validation(
            "El precio indicado es demasiado alto. Revisa el valor.".to_string(),
        ));
    }
    Ok(ServiceItemInput {
        name,
        price: input.price,
    })
}

/// Folds common Spanish accents and collapses whitespace for client deduplication.
pub fn normalize_name(name: &str) -> String {
    let folded: String = name
        .to_lowercase()
        .chars()
        .map(|ch| match ch {
            'á' | 'à' | 'ä' | 'â' => 'a',
            'é' | 'è' | 'ë' | 'ê' => 'e',
            'í' | 'ì' | 'ï' | 'î' => 'i',
            'ó' | 'ò' | 'ö' | 'ô' => 'o',
            'ú' | 'ù' | 'ü' | 'û' => 'u',
            'ñ' => 'n',
            other => other,
        })
        .collect();

    folded.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Extracts only ASCII digits from a phone string for comparison.
pub fn normalize_phone_digits(phone: &str) -> String {
    phone.chars().filter(|c| c.is_ascii_digit()).collect()
}

/// Normalizes a username to lowercase trimmed form.
pub fn normalize_username(username: &str) -> String {
    username.trim().to_lowercase()
}

/// Validates a normalized username: 3-30 ASCII alphanumeric, dot, underscore, or hyphen.
pub fn validate_username(raw: &str) -> Result<String, AppError> {
    let username = normalize_username(raw);
    if username.len() < 3 || username.len() > 30 {
        return Err(AppError::Validation(
            "El nombre de usuario debe tener entre 3 y 30 caracteres.".to_string(),
        ));
    }
    if !username
        .chars()
        .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '_' | '-'))
    {
        return Err(AppError::Validation(
            "El nombre de usuario solo puede usar letras, números, punto, guion o guion bajo."
                .to_string(),
        ));
    }
    Ok(username)
}

/// Normalizes an email address to trimmed lowercase form.
pub fn normalize_email(raw: &str) -> String {
    raw.trim().to_lowercase()
}

/// Validates and normalizes an email address.
pub fn validate_email(raw: &str) -> Result<String, AppError> {
    let email = normalize_email(raw);
    let invalid = || AppError::Validation("Ingresa un correo electrónico válido.".to_string());

    if email.len() < 5
        || email.len() > 254
        || email.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err(invalid());
    }

    let Some((local, domain)) = email.split_once('@') else {
        return Err(invalid());
    };
    if domain.contains('@') {
        return Err(invalid());
    }

    if local.is_empty()
        || local.len() > 64
        || local.starts_with('.')
        || local.ends_with('.')
        || local.contains("..")
        || !local.chars().all(|c| {
            c.is_ascii_alphanumeric()
                || matches!(
                    c,
                    '.' | '_'
                        | '-'
                        | '+'
                        | '!'
                        | '#'
                        | '$'
                        | '%'
                        | '&'
                        | '\''
                        | '*'
                        | '/'
                        | '='
                        | '?'
                        | '^'
                        | '`'
                        | '{'
                        | '|'
                        | '}'
                        | '~'
                )
        })
    {
        return Err(invalid());
    }

    if domain.len() < 3 || domain.len() > 253 || !domain.contains('.') {
        return Err(invalid());
    }

    let labels: Vec<&str> = domain.split('.').collect();
    if labels.iter().any(|label| {
        label.is_empty()
            || label.len() > 63
            || label.starts_with('-')
            || label.ends_with('-')
            || !label.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
    }) {
        return Err(invalid());
    }

    let Some(tld) = labels.last() else {
        return Err(invalid());
    };
    if tld.len() < 2 || !tld.chars().all(|c| c.is_ascii_alphabetic()) {
        return Err(invalid());
    }

    Ok(email)
}

/// Validates a 6-digit recovery verification code.
pub fn validate_recovery_code(raw: &str) -> Result<String, AppError> {
    let code = raw.trim().to_string();
    if code.len() != 6 || !code.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::Validation(
            "Ingresa el código de 6 dígitos que enviamos a tu correo.".to_string(),
        ));
    }
    Ok(code)
}

/// Validates a numeric PIN of 4 to 6 digits.
pub fn validate_pin(raw: &str) -> Result<String, AppError> {
    let pin = raw.trim().to_string();
    if pin.len() < 4 || pin.len() > 6 || !pin.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::Validation(
            "El PIN debe tener entre 4 y 6 dígitos numéricos.".to_string(),
        ));
    }
    Ok(pin)
}

/// Validates and normalizes user registration input.
pub fn validate_register_input(input: RegisterInput) -> Result<RegisterInput, AppError> {
    let username = validate_username(&input.username)?;
    let email = validate_email(&input.email)?;
    let pin = validate_pin(&input.pin)?;
    let trimmed_salon = input.salon_name.trim();
    let salon_name = if trimmed_salon.is_empty() {
        "Mi Agenda".to_string()
    } else if trimmed_salon.chars().count() > 60 {
        return Err(AppError::Validation(
            "El nombre del salón no puede superar los 60 caracteres.".to_string(),
        ));
    } else {
        trimmed_salon.to_string()
    };

    Ok(RegisterInput {
        username,
        email,
        pin,
        salon_name,
    })
}

/// Validates and normalizes login input (accepts username or email).
pub fn validate_login_input(input: LoginInput) -> Result<LoginInput, AppError> {
    let identifier = input.identifier.trim().to_lowercase();
    let pin = input.pin.trim().to_string();
    if identifier.is_empty() || pin.is_empty() {
        return Err(AppError::Validation(
            "Ingresa tu usuario o correo y tu PIN.".to_string(),
        ));
    }
    Ok(LoginInput { identifier, pin })
}

/// Validates and normalizes email update input.
pub fn validate_update_email_input(input: UpdateEmailInput) -> Result<UpdateEmailInput, AppError> {
    let email = validate_email(&input.email)?;
    let current_pin = input.current_pin.trim().to_string();
    if current_pin.is_empty() {
        return Err(AppError::Validation(
            "Ingresa tu PIN actual para confirmar el cambio.".to_string(),
        ));
    }
    Ok(UpdateEmailInput { email, current_pin })
}
