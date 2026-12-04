use lambda_http::{Body, Request, Response};
use serde_json::json;

use super::{json_response, parse_body};
use crate::models::{validate_service_input, AppError, ServiceItemInput};
use crate::repo::SalonRepository;
use crate::services::SalonService;

/// Routes `/services` (per-user price catalog). Returns `None` when the route is not ours.
pub(super) async fn handle_catalog<R: SalonRepository>(
    method: &str,
    path: &str,
    req: &Request,
    user_id: &str,
    service: &SalonService<R>,
    origin: &str,
) -> Result<Option<Response<Body>>, AppError> {
    if path == "/services" {
        return match method {
            "GET" => {
                let services = service.list_services(user_id).await?;
                Ok(Some(json_response(
                    200,
                    json!({ "services": services }),
                    origin,
                )))
            }
            "POST" => {
                let input = validate_service_input(parse_body::<ServiceItemInput>(req)?)?;
                let created = service.create_service(user_id, input).await?;
                Ok(Some(json_response(
                    201,
                    json!({ "service": created }),
                    origin,
                )))
            }
            _ => Ok(None),
        };
    }

    let Some(id) = path.strip_prefix("/services/") else {
        return Ok(None);
    };
    if id.is_empty() || id.contains('/') {
        return Ok(None);
    }

    match method {
        "PUT" => {
            let input = validate_service_input(parse_body::<ServiceItemInput>(req)?)?;
            let updated = service.update_service(user_id, id, input).await?;
            Ok(Some(json_response(
                200,
                json!({ "service": updated }),
                origin,
            )))
        }
        "DELETE" => {
            service.delete_service(user_id, id).await?;
            Ok(Some(json_response(
                200,
                json!({ "deleted": true, "id": id }),
                origin,
            )))
        }
        _ => Ok(None),
    }
}
