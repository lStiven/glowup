use chrono::{SecondsFormat, Utc};
use uuid::Uuid;

use crate::models::{
    conflict_error_message, find_conflicting_appointment, normalize_name, normalize_phone_digits,
    AppError, Appointment, AppointmentInput, AppointmentStatus, Client, ClientInput, UserAccount,
};
use crate::repo::SalonRepository;

pub struct SalonService<R: SalonRepository> {
    repo: R,
}

impl<R: SalonRepository> SalonService<R> {
    pub fn new(repo: R) -> Self {
        Self { repo }
    }

    pub async fn register_user(
        &self,
        username: &str,
        salon_name: &str,
        pin_hash: &str,
    ) -> Result<UserAccount, AppError> {
        let now = now_iso();
        let user = UserAccount {
            id: Uuid::new_v4().to_string(),
            username: username.to_string(),
            salon_name: salon_name.to_string(),
            pin_hash: pin_hash.to_string(),
            created_at: now.clone(),
            updated_at: now,
        };
        self.repo.create_user(&user).await?;
        Ok(user)
    }

    pub async fn find_user_by_username(
        &self,
        username: &str,
    ) -> Result<Option<UserAccount>, AppError> {
        self.repo.find_user_by_username(username).await
    }

    pub async fn list_appointments(
        &self,
        user_id: &str,
        from_date: &str,
        to_date: &str,
    ) -> Result<Vec<Appointment>, AppError> {
        self.repo
            .list_appointments(user_id, from_date, to_date)
            .await
    }

    pub async fn create_appointment(
        &self,
        user_id: &str,
        input: AppointmentInput,
    ) -> Result<Appointment, AppError> {
        let status = input.status.unwrap_or(AppointmentStatus::Pending);
        if !input.allow_overlap && status != AppointmentStatus::Cancelled {
            self.ensure_no_conflict(user_id, &input.date, &input.time, None)
                .await?;
        }

        let now = now_iso();
        let client = self
            .upsert_client_from_appointment(
                user_id,
                &input.client_name,
                &input.client_phone,
                &input.date,
                &input.services,
                true,
            )
            .await?;

        let appt = Appointment {
            id: Uuid::new_v4().to_string(),
            client_id: Some(client.id),
            client_name: input.client_name,
            client_phone: input.client_phone,
            date: input.date,
            time: input.time,
            services: input.services,
            duration: input.duration,
            price: input.price,
            notes: input.notes,
            status,
            created_at: now.clone(),
            updated_at: now,
        };

        self.repo.save_appointment(user_id, &appt).await?;
        Ok(appt)
    }

    pub async fn update_appointment(
        &self,
        user_id: &str,
        id: &str,
        input: AppointmentInput,
    ) -> Result<Appointment, AppError> {
        let existing = self.require_appointment(user_id, id).await?;
        let next_status = input.status.unwrap_or(existing.status);
        if !input.allow_overlap && next_status != AppointmentStatus::Cancelled {
            self.ensure_no_conflict(user_id, &input.date, &input.time, Some(id))
                .await?;
        }

        let client = self
            .upsert_client_from_appointment(
                user_id,
                &input.client_name,
                &input.client_phone,
                &input.date,
                &input.services,
                false,
            )
            .await?;

        let updated = Appointment {
            id: existing.id,
            client_id: Some(client.id),
            client_name: input.client_name,
            client_phone: input.client_phone,
            date: input.date,
            time: input.time,
            services: input.services,
            duration: input.duration,
            price: input.price,
            notes: input.notes,
            status: next_status,
            created_at: existing.created_at,
            updated_at: now_iso(),
        };

        self.repo.save_appointment(user_id, &updated).await?;
        Ok(updated)
    }

    pub async fn update_appointment_status(
        &self,
        user_id: &str,
        id: &str,
        status: AppointmentStatus,
    ) -> Result<Appointment, AppError> {
        let mut appt = self.require_appointment(user_id, id).await?;
        if appt.status == AppointmentStatus::Cancelled && status != AppointmentStatus::Cancelled {
            self.ensure_no_conflict(user_id, &appt.date, &appt.time, Some(id))
                .await?;
        }

        appt.status = status;
        appt.updated_at = now_iso();
        self.repo.save_appointment(user_id, &appt).await?;
        Ok(appt)
    }

    pub async fn delete_appointment(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        let _ = self.require_appointment(user_id, id).await?;
        self.repo.delete_appointment(user_id, id).await
    }

    pub async fn list_clients(&self, user_id: &str) -> Result<Vec<Client>, AppError> {
        let mut clients = self.repo.list_clients(user_id).await?;
        clients.sort_by(|a, b| {
            b.visit_count
                .cmp(&a.visit_count)
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });
        Ok(clients)
    }

    pub async fn create_client(
        &self,
        user_id: &str,
        input: ClientInput,
    ) -> Result<Client, AppError> {
        let now = now_iso();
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
        self.repo.save_client(user_id, &client).await?;
        Ok(client)
    }

    pub async fn update_client(
        &self,
        user_id: &str,
        id: &str,
        input: ClientInput,
    ) -> Result<Client, AppError> {
        let mut client = self.require_client(user_id, id).await?;
        client.name = input.name;
        client.phone = input.phone;
        client.notes = input.notes;
        client.updated_at = now_iso();
        self.repo.save_client(user_id, &client).await?;
        Ok(client)
    }

    pub async fn delete_client(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        let _ = self.require_client(user_id, id).await?;
        self.repo.delete_client(user_id, id).await
    }

    async fn require_appointment(&self, user_id: &str, id: &str) -> Result<Appointment, AppError> {
        self.repo
            .get_appointment(user_id, id)
            .await?
            .ok_or_else(|| AppError::NotFound("No se encontró la cita solicitada.".to_string()))
    }

    async fn require_client(&self, user_id: &str, id: &str) -> Result<Client, AppError> {
        self.repo
            .get_client(user_id, id)
            .await?
            .ok_or_else(|| AppError::NotFound("No se encontró el cliente solicitado.".to_string()))
    }

    async fn ensure_no_conflict(
        &self,
        user_id: &str,
        date: &str,
        time: &str,
        ignore_id: Option<&str>,
    ) -> Result<(), AppError> {
        let same_day = self.repo.list_appointments(user_id, date, date).await?;
        if let Some(conflict) = find_conflicting_appointment(&same_day, date, time, ignore_id) {
            return Err(AppError::Conflict(conflict_error_message(conflict)));
        }
        Ok(())
    }

    async fn upsert_client_from_appointment(
        &self,
        user_id: &str,
        name: &str,
        phone: &str,
        visit_date: &str,
        services: &[String],
        increment_visit: bool,
    ) -> Result<Client, AppError> {
        let existing_clients = self.repo.list_clients(user_id).await?;
        let norm_name = normalize_name(name);
        let norm_phone = normalize_phone_digits(phone);
        let now = now_iso();

        let matched = existing_clients.into_iter().find(|c| {
            let c_phone = normalize_phone_digits(&c.phone);
            if norm_phone.len() >= 7 && c_phone.len() >= 7 && c_phone == norm_phone {
                return true;
            }
            normalize_name(&c.name) == norm_name
        });

        let client = if let Some(existing) = matched {
            let should_update_last = existing
                .last_visit_date
                .as_deref()
                .map(|d| visit_date >= d)
                .unwrap_or(true);

            Client {
                id: existing.id,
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
                visit_count: if increment_visit {
                    existing.visit_count.saturating_add(1)
                } else {
                    existing.visit_count.max(1)
                },
                last_visit_date: if should_update_last {
                    Some(visit_date.to_string())
                } else {
                    existing.last_visit_date
                },
                last_services: if should_update_last {
                    Some(services.to_vec())
                } else {
                    existing.last_services
                },
                created_at: existing.created_at,
                updated_at: now,
            }
        } else {
            Client {
                id: Uuid::new_v4().to_string(),
                name: name.to_string(),
                phone: phone.to_string(),
                notes: String::new(),
                visit_count: 1,
                last_visit_date: Some(visit_date.to_string()),
                last_services: Some(services.to_vec()),
                created_at: now.clone(),
                updated_at: now,
            }
        };

        self.repo.save_client(user_id, &client).await?;
        Ok(client)
    }
}

fn now_iso() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}
