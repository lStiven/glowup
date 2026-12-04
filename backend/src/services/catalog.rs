use uuid::Uuid;

use super::{now_iso, SalonService};
use crate::models::{normalize_name, AppError, ServiceItem, ServiceItemInput};
use crate::repo::SalonRepository;

impl<R: SalonRepository> SalonService<R> {
    pub async fn list_services(&self, user_id: &str) -> Result<Vec<ServiceItem>, AppError> {
        let mut services = self.repo.list_services(user_id).await?;
        services.sort_by_key(|s| normalize_name(&s.name));
        Ok(services)
    }

    pub async fn create_service(
        &self,
        user_id: &str,
        input: ServiceItemInput,
    ) -> Result<ServiceItem, AppError> {
        self.ensure_unique_service_name(user_id, &input.name, None)
            .await?;
        let now = now_iso();
        let service = ServiceItem {
            id: Uuid::new_v4().to_string(),
            name: input.name,
            price: input.price,
            created_at: now.clone(),
            updated_at: now,
        };
        self.repo.save_service(user_id, &service).await?;
        Ok(service)
    }

    pub async fn update_service(
        &self,
        user_id: &str,
        id: &str,
        input: ServiceItemInput,
    ) -> Result<ServiceItem, AppError> {
        let mut service = self.require_service(user_id, id).await?;
        self.ensure_unique_service_name(user_id, &input.name, Some(id))
            .await?;
        service.name = input.name;
        service.price = input.price;
        service.updated_at = now_iso();
        self.repo.save_service(user_id, &service).await?;
        Ok(service)
    }

    pub async fn delete_service(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        let _ = self.require_service(user_id, id).await?;
        self.repo.delete_service(user_id, id).await
    }

    async fn require_service(&self, user_id: &str, id: &str) -> Result<ServiceItem, AppError> {
        self.repo
            .get_service(user_id, id)
            .await?
            .ok_or_else(|| AppError::NotFound("No se encontró el servicio solicitado.".to_string()))
    }

    async fn ensure_unique_service_name(
        &self,
        user_id: &str,
        name: &str,
        ignore_id: Option<&str>,
    ) -> Result<(), AppError> {
        let wanted = normalize_name(name);
        let duplicated = self
            .repo
            .list_services(user_id)
            .await?
            .iter()
            .any(|s| Some(s.id.as_str()) != ignore_id && normalize_name(&s.name) == wanted);
        if duplicated {
            return Err(AppError::Conflict(
                "Ya tienes un servicio con ese nombre.".to_string(),
            ));
        }
        Ok(())
    }
}
