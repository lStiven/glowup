use async_trait::async_trait;
use aws_sdk_dynamodb::types::AttributeValue;
use aws_sdk_dynamodb::Client as DynamoClient;
use std::collections::HashMap;

use crate::models::{AppError, Appointment, AppointmentStatus, Client, UserAccount};

#[async_trait]
pub trait SalonRepository: Send + Sync {
    async fn create_user(&self, user: &UserAccount) -> Result<(), AppError>;
    async fn find_user_by_username(&self, username: &str) -> Result<Option<UserAccount>, AppError>;

    async fn list_appointments(
        &self,
        user_id: &str,
        from_date: &str,
        to_date: &str,
    ) -> Result<Vec<Appointment>, AppError>;
    async fn get_appointment(
        &self,
        user_id: &str,
        id: &str,
    ) -> Result<Option<Appointment>, AppError>;
    async fn save_appointment(&self, user_id: &str, appt: &Appointment) -> Result<(), AppError>;
    async fn delete_appointment(&self, user_id: &str, id: &str) -> Result<(), AppError>;

    async fn list_clients(&self, user_id: &str) -> Result<Vec<Client>, AppError>;
    async fn get_client(&self, user_id: &str, id: &str) -> Result<Option<Client>, AppError>;
    async fn save_client(&self, user_id: &str, client: &Client) -> Result<(), AppError>;
    async fn delete_client(&self, user_id: &str, id: &str) -> Result<(), AppError>;
}

pub struct DynamoSalonRepository {
    client: DynamoClient,
    table_name: String,
}

fn appt_pk(user_id: &str) -> String {
    format!("USER#{user_id}#APPT")
}

fn client_pk(user_id: &str) -> String {
    format!("USER#{user_id}#CLIENT")
}

impl DynamoSalonRepository {
    pub fn new(client: DynamoClient, table_name: String) -> Self {
        Self { client, table_name }
    }
}

#[async_trait]
impl SalonRepository for DynamoSalonRepository {
    async fn create_user(&self, user: &UserAccount) -> Result<(), AppError> {
        let result = self
            .client
            .put_item()
            .table_name(&self.table_name)
            .set_item(Some(user_to_item(user)))
            .condition_expression("attribute_not_exists(PK)")
            .send()
            .await;

        match result {
            Ok(_) => Ok(()),
            Err(err) => {
                if let Some(service_err) = err.as_service_error() {
                    if service_err.is_conditional_check_failed_exception() {
                        return Err(AppError::Conflict(
                            "Ese nombre de usuario ya está registrado. Elige otro.".to_string(),
                        ));
                    }
                }
                Err(AppError::Internal(format!(
                    "DynamoDB put_item error: {err}"
                )))
            }
        }
    }

    async fn find_user_by_username(&self, username: &str) -> Result<Option<UserAccount>, AppError> {
        let res = self
            .client
            .get_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S("USER".to_string()))
            .key("SK", AttributeValue::S(format!("USERNAME#{username}")))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB get_item error: {e}")))?;

        match res.item() {
            Some(item) => Ok(Some(item_to_user(item)?)),
            None => Ok(None),
        }
    }

    async fn list_appointments(
        &self,
        user_id: &str,
        from_date: &str,
        to_date: &str,
    ) -> Result<Vec<Appointment>, AppError> {
        let res = self
            .client
            .query()
            .table_name(&self.table_name)
            .index_name("GSI1")
            .key_condition_expression("GSI1PK = :pk AND GSI1SK BETWEEN :from AND :to")
            .expression_attribute_values(":pk", AttributeValue::S(appt_pk(user_id)))
            .expression_attribute_values(":from", AttributeValue::S(format!("DATE#{from_date}")))
            .expression_attribute_values(
                ":to",
                AttributeValue::S(format!("DATE#{to_date}#TIME#99:99#ID#~")),
            )
            .scan_index_forward(true)
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB query error: {e}")))?;

        let mut list = Vec::new();
        for item in res.items() {
            list.push(item_to_appointment(item)?);
        }
        Ok(list)
    }

    async fn get_appointment(
        &self,
        user_id: &str,
        id: &str,
    ) -> Result<Option<Appointment>, AppError> {
        let res = self
            .client
            .get_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S(appt_pk(user_id)))
            .key("SK", AttributeValue::S(format!("ID#{id}")))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB get_item error: {e}")))?;

        match res.item() {
            Some(item) => Ok(Some(item_to_appointment(item)?)),
            None => Ok(None),
        }
    }

    async fn save_appointment(&self, user_id: &str, appt: &Appointment) -> Result<(), AppError> {
        self.client
            .put_item()
            .table_name(&self.table_name)
            .set_item(Some(appointment_to_item(user_id, appt)))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB put_item error: {e}")))?;
        Ok(())
    }

    async fn delete_appointment(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        self.client
            .delete_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S(appt_pk(user_id)))
            .key("SK", AttributeValue::S(format!("ID#{id}")))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB delete_item error: {e}")))?;
        Ok(())
    }

    async fn list_clients(&self, user_id: &str) -> Result<Vec<Client>, AppError> {
        let res = self
            .client
            .query()
            .table_name(&self.table_name)
            .key_condition_expression("PK = :pk")
            .expression_attribute_values(":pk", AttributeValue::S(client_pk(user_id)))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB query error: {e}")))?;

        let mut clients = Vec::new();
        for item in res.items() {
            clients.push(item_to_client(item)?);
        }
        Ok(clients)
    }

    async fn get_client(&self, user_id: &str, id: &str) -> Result<Option<Client>, AppError> {
        let res = self
            .client
            .get_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S(client_pk(user_id)))
            .key("SK", AttributeValue::S(format!("ID#{id}")))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB get_item error: {e}")))?;

        match res.item() {
            Some(item) => Ok(Some(item_to_client(item)?)),
            None => Ok(None),
        }
    }

    async fn save_client(&self, user_id: &str, client: &Client) -> Result<(), AppError> {
        self.client
            .put_item()
            .table_name(&self.table_name)
            .set_item(Some(client_to_item(user_id, client)))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB put_item error: {e}")))?;
        Ok(())
    }

    async fn delete_client(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        self.client
            .delete_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S(client_pk(user_id)))
            .key("SK", AttributeValue::S(format!("ID#{id}")))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB delete_item error: {e}")))?;
        Ok(())
    }
}

fn user_to_item(user: &UserAccount) -> HashMap<String, AttributeValue> {
    let mut m = HashMap::new();
    m.insert("PK".into(), AttributeValue::S("USER".into()));
    m.insert(
        "SK".into(),
        AttributeValue::S(format!("USERNAME#{}", user.username)),
    );
    m.insert("entityType".into(), AttributeValue::S("USER".into()));
    m.insert("id".into(), AttributeValue::S(user.id.clone()));
    m.insert("username".into(), AttributeValue::S(user.username.clone()));
    m.insert(
        "salonName".into(),
        AttributeValue::S(user.salon_name.clone()),
    );
    m.insert("pinHash".into(), AttributeValue::S(user.pin_hash.clone()));
    m.insert(
        "createdAt".into(),
        AttributeValue::S(user.created_at.clone()),
    );
    m.insert(
        "updatedAt".into(),
        AttributeValue::S(user.updated_at.clone()),
    );
    m
}

fn item_to_user(item: &HashMap<String, AttributeValue>) -> Result<UserAccount, AppError> {
    let get_s = |k: &str| -> String {
        item.get(k)
            .and_then(|v| v.as_s().ok())
            .cloned()
            .unwrap_or_default()
    };

    Ok(UserAccount {
        id: get_s("id"),
        username: get_s("username"),
        salon_name: {
            let s = get_s("salonName");
            if s.is_empty() {
                "Mi Agenda".to_string()
            } else {
                s
            }
        },
        pin_hash: get_s("pinHash"),
        created_at: get_s("createdAt"),
        updated_at: get_s("updatedAt"),
    })
}

fn appointment_to_item(user_id: &str, appt: &Appointment) -> HashMap<String, AttributeValue> {
    let pk = appt_pk(user_id);
    let mut m = HashMap::new();
    m.insert("PK".into(), AttributeValue::S(pk.clone()));
    m.insert("SK".into(), AttributeValue::S(format!("ID#{}", appt.id)));
    m.insert("GSI1PK".into(), AttributeValue::S(pk));
    m.insert(
        "GSI1SK".into(),
        AttributeValue::S(format!(
            "DATE#{}#TIME#{}#ID#{}",
            appt.date, appt.time, appt.id
        )),
    );
    m.insert("entityType".into(), AttributeValue::S("APPOINTMENT".into()));
    m.insert("userId".into(), AttributeValue::S(user_id.to_string()));
    m.insert("id".into(), AttributeValue::S(appt.id.clone()));
    if let Some(cid) = &appt.client_id {
        m.insert("clientId".into(), AttributeValue::S(cid.clone()));
    }
    m.insert(
        "clientName".into(),
        AttributeValue::S(appt.client_name.clone()),
    );
    m.insert(
        "clientPhone".into(),
        AttributeValue::S(appt.client_phone.clone()),
    );
    m.insert("date".into(), AttributeValue::S(appt.date.clone()));
    m.insert("time".into(), AttributeValue::S(appt.time.clone()));
    m.insert(
        "services".into(),
        AttributeValue::L(
            appt.services
                .iter()
                .cloned()
                .map(AttributeValue::S)
                .collect(),
        ),
    );
    m.insert("notes".into(), AttributeValue::S(appt.notes.clone()));
    if let Some(duration) = &appt.duration {
        m.insert("duration".into(), AttributeValue::S(duration.clone()));
    }
    if let Some(price) = appt.price {
        m.insert("price".into(), AttributeValue::N(price.to_string()));
    }
    m.insert(
        "status".into(),
        AttributeValue::S(appt.status.as_str().to_string()),
    );
    m.insert(
        "createdAt".into(),
        AttributeValue::S(appt.created_at.clone()),
    );
    m.insert(
        "updatedAt".into(),
        AttributeValue::S(appt.updated_at.clone()),
    );
    m
}

fn item_to_appointment(item: &HashMap<String, AttributeValue>) -> Result<Appointment, AppError> {
    let get_s = |k: &str| -> String {
        item.get(k)
            .and_then(|v| v.as_s().ok())
            .cloned()
            .unwrap_or_default()
    };

    let services = item
        .get("services")
        .and_then(|v| v.as_l().ok())
        .map(|list| {
            list.iter()
                .filter_map(|av| av.as_s().ok().cloned())
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    let status_str = get_s("status");
    let status = status_str
        .parse::<AppointmentStatus>()
        .unwrap_or(AppointmentStatus::Pending);

    Ok(Appointment {
        id: get_s("id"),
        client_id: item.get("clientId").and_then(|v| v.as_s().ok()).cloned(),
        client_name: get_s("clientName"),
        client_phone: get_s("clientPhone"),
        date: get_s("date"),
        time: get_s("time"),
        services,
        duration: item
            .get("duration")
            .and_then(|v| v.as_s().ok())
            .cloned()
            .filter(|d| !d.trim().is_empty()),
        price: item
            .get("price")
            .and_then(|v| v.as_n().ok())
            .and_then(|n| n.parse::<u64>().ok()),
        notes: get_s("notes"),
        status,
        created_at: get_s("createdAt"),
        updated_at: get_s("updatedAt"),
    })
}

fn client_to_item(user_id: &str, client: &Client) -> HashMap<String, AttributeValue> {
    let mut m = HashMap::new();
    m.insert("PK".into(), AttributeValue::S(client_pk(user_id)));
    m.insert("SK".into(), AttributeValue::S(format!("ID#{}", client.id)));
    m.insert("entityType".into(), AttributeValue::S("CLIENT".into()));
    m.insert("userId".into(), AttributeValue::S(user_id.to_string()));
    m.insert("id".into(), AttributeValue::S(client.id.clone()));
    m.insert("name".into(), AttributeValue::S(client.name.clone()));
    m.insert("phone".into(), AttributeValue::S(client.phone.clone()));
    m.insert("notes".into(), AttributeValue::S(client.notes.clone()));
    m.insert(
        "visitCount".into(),
        AttributeValue::N(client.visit_count.to_string()),
    );
    if let Some(d) = &client.last_visit_date {
        m.insert("lastVisitDate".into(), AttributeValue::S(d.clone()));
    }
    if let Some(srvs) = &client.last_services {
        m.insert(
            "lastServices".into(),
            AttributeValue::L(srvs.iter().cloned().map(AttributeValue::S).collect()),
        );
    }
    m.insert(
        "createdAt".into(),
        AttributeValue::S(client.created_at.clone()),
    );
    m.insert(
        "updatedAt".into(),
        AttributeValue::S(client.updated_at.clone()),
    );
    m
}

fn item_to_client(item: &HashMap<String, AttributeValue>) -> Result<Client, AppError> {
    let get_s = |k: &str| -> String {
        item.get(k)
            .and_then(|v| v.as_s().ok())
            .cloned()
            .unwrap_or_default()
    };

    let visit_count = item
        .get("visitCount")
        .and_then(|v| v.as_n().ok())
        .and_then(|n| n.parse::<u32>().ok())
        .unwrap_or(0);

    let last_services = item
        .get("lastServices")
        .and_then(|v| v.as_l().ok())
        .map(|list| {
            list.iter()
                .filter_map(|av| av.as_s().ok().cloned())
                .collect::<Vec<_>>()
        });

    Ok(Client {
        id: get_s("id"),
        name: get_s("name"),
        phone: get_s("phone"),
        notes: get_s("notes"),
        visit_count,
        last_visit_date: item
            .get("lastVisitDate")
            .and_then(|v| v.as_s().ok())
            .cloned(),
        last_services,
        created_at: get_s("createdAt"),
        updated_at: get_s("updatedAt"),
    })
}
