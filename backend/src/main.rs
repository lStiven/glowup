use std::env;
use std::sync::Arc;

use aws_sdk_dynamodb::Client as DynamoClient;
use lambda_http::{run, service_fn, Error};

use mi_agenda_backend::handler::{route_request, HandlerConfig};
use mi_agenda_backend::mailer::GmailEmailSender;
use mi_agenda_backend::repo::DynamoSalonRepository;
use mi_agenda_backend::services::SalonService;

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
        .without_time()
        .init();

    let table_name = env::var("TABLE_NAME").expect("TABLE_NAME environment variable must be set");
    let token_secret =
        env::var("TOKEN_SECRET").unwrap_or_else(|_| "default-dev-secret".to_string());
    let allowed_origin = env::var("ALLOWED_ORIGIN").unwrap_or_else(|_| "*".to_string());
    let gmail_user = env::var("GMAIL_USER").unwrap_or_default();
    let gmail_app_password = env::var("GMAIL_APP_PASSWORD").unwrap_or_default();

    let aws_cfg = aws_config::load_from_env().await;
    let dynamo = DynamoClient::new(&aws_cfg);
    let mailer = Arc::new(GmailEmailSender::new(gmail_user, gmail_app_password));
    let service = Arc::new(SalonService::new(
        DynamoSalonRepository::new(dynamo, table_name),
        mailer,
    ));
    let config = Arc::new(HandlerConfig {
        token_secret,
        allowed_origin,
    });

    run(service_fn(move |req| {
        let service = Arc::clone(&service);
        let config = Arc::clone(&config);
        async move { Ok::<_, Error>(route_request(req, service.as_ref(), config.as_ref()).await) }
    }))
    .await
}
