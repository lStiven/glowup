use async_trait::async_trait;
use aws_sdk_dynamodb::operation::transact_write_items::TransactWriteItemsError;
use aws_sdk_dynamodb::types::{
    AttributeValue, Delete, Put, ReturnValue, TransactWriteItem, Update,
};
use aws_sdk_dynamodb::Client as DynamoClient;
use std::collections::HashMap;

use crate::models::{
    AppError, Appointment, AppointmentStatus, Client, RecoveryChallenge, ServiceItem, UserAccount,
};

#[async_trait]
pub trait SalonRepository: Send + Sync {
    async fn create_user(&self, user: &UserAccount) -> Result<(), AppError>;
    async fn find_user_by_username(&self, username: &str) -> Result<Option<UserAccount>, AppError>;
    async fn find_user_by_email(&self, email: &str) -> Result<Option<UserAccount>, AppError>;
    async fn update_user_email(
        &self,
        username: &str,
        user_id: &str,
        old_email: Option<&str>,
        new_email: &str,
        updated_at: &str,
    ) -> Result<(), AppError>;
    async fn update_user_pin(
        &self,
        username: &str,
        user_id: &str,
        new_pin_hash: &str,
        updated_at: &str,
    ) -> Result<(), AppError>;

    async fn get_recovery_challenge(
        &self,
        email: &str,
    ) -> Result<Option<RecoveryChallenge>, AppError>;
    async fn save_recovery_challenge(&self, challenge: &RecoveryChallenge) -> Result<(), AppError>;
    async fn increment_recovery_attempts(&self, email: &str) -> Result<u32, AppError>;
    async fn delete_recovery_challenge(&self, email: &str) -> Result<(), AppError>;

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

    async fn list_services(&self, user_id: &str) -> Result<Vec<ServiceItem>, AppError>;
    async fn get_service(&self, user_id: &str, id: &str) -> Result<Option<ServiceItem>, AppError>;
    async fn save_service(&self, user_id: &str, service: &ServiceItem) -> Result<(), AppError>;
    async fn delete_service(&self, user_id: &str, id: &str) -> Result<(), AppError>;
}

pub struct DynamoSalonRepository {
    client: DynamoClient,
    table_name: String,
}

fn appt_pk(user_id: &str) -> String {
    format!("USER#{user_id}#APPT")
}

fn service_pk(user_id: &str) -> String {
    format!("USER#{user_id}#SERVICE")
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
        let user_put = Put::builder()
            .table_name(&self.table_name)
            .set_item(Some(user_to_item(user)))
            .condition_expression("attribute_not_exists(PK)")
            .build()
            .map_err(|e| AppError::Internal(format!("DynamoDB Put build error: {e}")))?;

        let mut tx_items = vec![TransactWriteItem::builder().put(user_put).build()];

        if let Some(email) = user.email.as_deref().filter(|e| !e.is_empty()) {
            let email_put = Put::builder()
                .table_name(&self.table_name)
                .set_item(Some(email_index_item(user, email)))
                .condition_expression("attribute_not_exists(PK)")
                .build()
                .map_err(|e| AppError::Internal(format!("DynamoDB Put build error: {e}")))?;
            tx_items.push(TransactWriteItem::builder().put(email_put).build());
        }

        let result = self
            .client
            .transact_write_items()
            .set_transact_items(Some(tx_items))
            .send()
            .await;

        match result {
            Ok(_) => Ok(()),
            Err(err) => {
                if is_transaction_conditional_conflict(err.as_service_error()) {
                    return Err(AppError::Conflict(
                        "Ese usuario o correo ya está registrado. Prueba con otro o recupera tu cuenta."
                            .to_string(),
                    ));
                }
                Err(AppError::Internal(format!(
                    "DynamoDB transact_write_items error: {err}"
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

    async fn find_user_by_email(&self, email: &str) -> Result<Option<UserAccount>, AppError> {
        let res = self
            .client
            .get_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S("USER_EMAIL".to_string()))
            .key("SK", AttributeValue::S(format!("EMAIL#{email}")))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB get_item error: {e}")))?;

        let Some(item) = res.item() else {
            return Ok(None);
        };
        let Some(username) = item
            .get("username")
            .and_then(|v| v.as_s().ok())
            .map(|s| s.as_str())
            .filter(|s| !s.is_empty())
        else {
            return Ok(None);
        };

        self.find_user_by_username(username).await
    }

    async fn update_user_email(
        &self,
        username: &str,
        user_id: &str,
        old_email: Option<&str>,
        new_email: &str,
        updated_at: &str,
    ) -> Result<(), AppError> {
        let mut email_item = HashMap::new();
        email_item.insert("PK".into(), AttributeValue::S("USER_EMAIL".into()));
        email_item.insert("SK".into(), AttributeValue::S(format!("EMAIL#{new_email}")));
        email_item.insert("entityType".into(), AttributeValue::S("USER_EMAIL".into()));
        email_item.insert("userId".into(), AttributeValue::S(user_id.to_string()));
        email_item.insert("username".into(), AttributeValue::S(username.to_string()));
        email_item.insert("email".into(), AttributeValue::S(new_email.to_string()));
        email_item.insert(
            "createdAt".into(),
            AttributeValue::S(updated_at.to_string()),
        );

        let put_new = Put::builder()
            .table_name(&self.table_name)
            .set_item(Some(email_item))
            .condition_expression("attribute_not_exists(PK)")
            .build()
            .map_err(|e| AppError::Internal(format!("DynamoDB Put build error: {e}")))?;

        let update_user = Update::builder()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S("USER".into()))
            .key("SK", AttributeValue::S(format!("USERNAME#{username}")))
            .update_expression("SET email = :email, updatedAt = :updatedAt")
            .condition_expression("attribute_exists(PK) AND id = :userId")
            .expression_attribute_values(":email", AttributeValue::S(new_email.to_string()))
            .expression_attribute_values(":updatedAt", AttributeValue::S(updated_at.to_string()))
            .expression_attribute_values(":userId", AttributeValue::S(user_id.to_string()))
            .build()
            .map_err(|e| AppError::Internal(format!("DynamoDB Update build error: {e}")))?;

        let mut tx_items = vec![
            TransactWriteItem::builder().put(put_new).build(),
            TransactWriteItem::builder().update(update_user).build(),
        ];

        if let Some(prev) = old_email.filter(|e| !e.is_empty() && *e != new_email) {
            let del_old = Delete::builder()
                .table_name(&self.table_name)
                .key("PK", AttributeValue::S("USER_EMAIL".into()))
                .key("SK", AttributeValue::S(format!("EMAIL#{prev}")))
                .build()
                .map_err(|e| AppError::Internal(format!("DynamoDB Delete build error: {e}")))?;
            tx_items.push(TransactWriteItem::builder().delete(del_old).build());
        }

        let result = self
            .client
            .transact_write_items()
            .set_transact_items(Some(tx_items))
            .send()
            .await;

        match result {
            Ok(_) => Ok(()),
            Err(err) => {
                if is_transaction_conditional_conflict(err.as_service_error()) {
                    return Err(AppError::Conflict(
                        "No fue posible asociar ese correo. Verifica que no esté en uso en otra cuenta."
                            .to_string(),
                    ));
                }
                Err(AppError::Internal(format!(
                    "DynamoDB update_user_email error: {err}"
                )))
            }
        }
    }

    async fn update_user_pin(
        &self,
        username: &str,
        user_id: &str,
        new_pin_hash: &str,
        updated_at: &str,
    ) -> Result<(), AppError> {
        let result = self
            .client
            .update_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S("USER".into()))
            .key("SK", AttributeValue::S(format!("USERNAME#{username}")))
            .update_expression("SET pinHash = :pinHash, updatedAt = :updatedAt")
            .condition_expression("attribute_exists(PK) AND id = :userId")
            .expression_attribute_values(":pinHash", AttributeValue::S(new_pin_hash.to_string()))
            .expression_attribute_values(":updatedAt", AttributeValue::S(updated_at.to_string()))
            .expression_attribute_values(":userId", AttributeValue::S(user_id.to_string()))
            .send()
            .await;

        match result {
            Ok(_) => Ok(()),
            Err(err) => {
                if let Some(service_err) = err.as_service_error() {
                    if service_err.is_conditional_check_failed_exception() {
                        return Err(AppError::NotFound("No se encontró la cuenta.".to_string()));
                    }
                }
                Err(AppError::Internal(format!(
                    "DynamoDB update_user_pin error: {err}"
                )))
            }
        }
    }

    async fn get_recovery_challenge(
        &self,
        email: &str,
    ) -> Result<Option<RecoveryChallenge>, AppError> {
        let res = self
            .client
            .get_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S("RECOVERY".to_string()))
            .key("SK", AttributeValue::S(format!("EMAIL#{email}")))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB get_item error: {e}")))?;

        match res.item() {
            Some(item) => Ok(Some(item_to_recovery_challenge(item))),
            None => Ok(None),
        }
    }

    async fn save_recovery_challenge(&self, challenge: &RecoveryChallenge) -> Result<(), AppError> {
        self.client
            .put_item()
            .table_name(&self.table_name)
            .set_item(Some(recovery_challenge_to_item(challenge)))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB put_item error: {e}")))?;
        Ok(())
    }

    async fn increment_recovery_attempts(&self, email: &str) -> Result<u32, AppError> {
        let result = self
            .client
            .update_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S("RECOVERY".to_string()))
            .key("SK", AttributeValue::S(format!("EMAIL#{email}")))
            .update_expression("ADD attempts :one")
            .condition_expression("attribute_exists(PK)")
            .expression_attribute_values(":one", AttributeValue::N("1".to_string()))
            .return_values(ReturnValue::AllNew)
            .send()
            .await;

        match result {
            Ok(out) => {
                let attempts = out
                    .attributes()
                    .and_then(|attrs| attrs.get("attempts"))
                    .and_then(|v| v.as_n().ok())
                    .and_then(|n| n.parse::<u32>().ok())
                    .unwrap_or(1);
                Ok(attempts)
            }
            Err(err) => {
                if let Some(service_err) = err.as_service_error() {
                    if service_err.is_conditional_check_failed_exception() {
                        return Ok(u32::MAX);
                    }
                }
                Err(AppError::Internal(format!(
                    "DynamoDB increment_recovery_attempts error: {err}"
                )))
            }
        }
    }

    async fn delete_recovery_challenge(&self, email: &str) -> Result<(), AppError> {
        self.client
            .delete_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S("RECOVERY".to_string()))
            .key("SK", AttributeValue::S(format!("EMAIL#{email}")))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB delete_item error: {e}")))?;
        Ok(())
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

    async fn list_services(&self, user_id: &str) -> Result<Vec<ServiceItem>, AppError> {
        let res = self
            .client
            .query()
            .table_name(&self.table_name)
            .key_condition_expression("PK = :pk")
            .expression_attribute_values(":pk", AttributeValue::S(service_pk(user_id)))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB query error: {e}")))?;

        Ok(res.items().iter().map(item_to_service).collect())
    }

    async fn get_service(&self, user_id: &str, id: &str) -> Result<Option<ServiceItem>, AppError> {
        let res = self
            .client
            .get_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S(service_pk(user_id)))
            .key("SK", AttributeValue::S(format!("ID#{id}")))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB get_item error: {e}")))?;

        Ok(res.item().map(item_to_service))
    }

    async fn save_service(&self, user_id: &str, service: &ServiceItem) -> Result<(), AppError> {
        self.client
            .put_item()
            .table_name(&self.table_name)
            .set_item(Some(service_to_item(user_id, service)))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB put_item error: {e}")))?;
        Ok(())
    }

    async fn delete_service(&self, user_id: &str, id: &str) -> Result<(), AppError> {
        self.client
            .delete_item()
            .table_name(&self.table_name)
            .key("PK", AttributeValue::S(service_pk(user_id)))
            .key("SK", AttributeValue::S(format!("ID#{id}")))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("DynamoDB delete_item error: {e}")))?;
        Ok(())
    }
}

fn is_transaction_conditional_conflict(service_err: Option<&TransactWriteItemsError>) -> bool {
    let Some(TransactWriteItemsError::TransactionCanceledException(tx_err)) = service_err else {
        return false;
    };
    tx_err
        .cancellation_reasons()
        .iter()
        .any(|r| r.code() == Some("ConditionalCheckFailed"))
}

fn email_index_item(user: &UserAccount, email: &str) -> HashMap<String, AttributeValue> {
    let mut m = HashMap::new();
    m.insert("PK".into(), AttributeValue::S("USER_EMAIL".into()));
    m.insert("SK".into(), AttributeValue::S(format!("EMAIL#{email}")));
    m.insert("entityType".into(), AttributeValue::S("USER_EMAIL".into()));
    m.insert("userId".into(), AttributeValue::S(user.id.clone()));
    m.insert("username".into(), AttributeValue::S(user.username.clone()));
    m.insert("email".into(), AttributeValue::S(email.to_string()));
    m.insert(
        "createdAt".into(),
        AttributeValue::S(user.created_at.clone()),
    );
    m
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
    if let Some(email) = user.email.as_deref().filter(|e| !e.is_empty()) {
        m.insert("email".into(), AttributeValue::S(email.to_string()));
    }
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
        email: item
            .get("email")
            .and_then(|v| v.as_s().ok())
            .cloned()
            .filter(|e| !e.trim().is_empty()),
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

fn recovery_challenge_to_item(challenge: &RecoveryChallenge) -> HashMap<String, AttributeValue> {
    let mut m = HashMap::new();
    m.insert("PK".into(), AttributeValue::S("RECOVERY".into()));
    m.insert(
        "SK".into(),
        AttributeValue::S(format!("EMAIL#{}", challenge.email)),
    );
    m.insert("entityType".into(), AttributeValue::S("RECOVERY".into()));
    m.insert("email".into(), AttributeValue::S(challenge.email.clone()));
    m.insert(
        "userId".into(),
        AttributeValue::S(challenge.user_id.clone()),
    );
    m.insert(
        "username".into(),
        AttributeValue::S(challenge.username.clone()),
    );
    m.insert(
        "codeHash".into(),
        AttributeValue::S(challenge.code_hash.clone()),
    );
    if let Some(nonce) = &challenge.reset_nonce {
        m.insert("resetNonce".into(), AttributeValue::S(nonce.clone()));
    }
    m.insert(
        "attempts".into(),
        AttributeValue::N(challenge.attempts.to_string()),
    );
    m.insert(
        "createdAtMs".into(),
        AttributeValue::N(challenge.created_at_ms.to_string()),
    );
    m.insert(
        "expiresAtMs".into(),
        AttributeValue::N(challenge.expires_at_ms.to_string()),
    );
    m.insert("ttl".into(), AttributeValue::N(challenge.ttl.to_string()));
    m
}

fn item_to_recovery_challenge(item: &HashMap<String, AttributeValue>) -> RecoveryChallenge {
    let get_s = |k: &str| -> String {
        item.get(k)
            .and_then(|v| v.as_s().ok())
            .cloned()
            .unwrap_or_default()
    };
    let get_i64 = |k: &str| -> i64 {
        item.get(k)
            .and_then(|v| v.as_n().ok())
            .and_then(|n| n.parse::<i64>().ok())
            .unwrap_or(0)
    };
    let attempts = item
        .get("attempts")
        .and_then(|v| v.as_n().ok())
        .and_then(|n| n.parse::<u32>().ok())
        .unwrap_or(0);

    RecoveryChallenge {
        email: get_s("email"),
        user_id: get_s("userId"),
        username: get_s("username"),
        code_hash: get_s("codeHash"),
        reset_nonce: item
            .get("resetNonce")
            .and_then(|v| v.as_s().ok())
            .cloned()
            .filter(|s| !s.is_empty()),
        attempts,
        created_at_ms: get_i64("createdAtMs"),
        expires_at_ms: get_i64("expiresAtMs"),
        ttl: get_i64("ttl"),
    }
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

fn service_to_item(user_id: &str, service: &ServiceItem) -> HashMap<String, AttributeValue> {
    let mut m = HashMap::new();
    m.insert("PK".into(), AttributeValue::S(service_pk(user_id)));
    m.insert("SK".into(), AttributeValue::S(format!("ID#{}", service.id)));
    m.insert("entityType".into(), AttributeValue::S("SERVICE".into()));
    m.insert("userId".into(), AttributeValue::S(user_id.to_string()));
    m.insert("id".into(), AttributeValue::S(service.id.clone()));
    m.insert("name".into(), AttributeValue::S(service.name.clone()));
    m.insert("price".into(), AttributeValue::N(service.price.to_string()));
    m.insert(
        "createdAt".into(),
        AttributeValue::S(service.created_at.clone()),
    );
    m.insert(
        "updatedAt".into(),
        AttributeValue::S(service.updated_at.clone()),
    );
    m
}

fn item_to_service(item: &HashMap<String, AttributeValue>) -> ServiceItem {
    let get_s = |k: &str| -> String {
        item.get(k)
            .and_then(|v| v.as_s().ok())
            .cloned()
            .unwrap_or_default()
    };
    ServiceItem {
        id: get_s("id"),
        name: get_s("name"),
        price: item
            .get("price")
            .and_then(|v| v.as_n().ok())
            .and_then(|n| n.parse::<u64>().ok())
            .unwrap_or(0),
        created_at: get_s("createdAt"),
        updated_at: get_s("updatedAt"),
    }
}
