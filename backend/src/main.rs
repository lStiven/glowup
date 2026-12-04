mod auth;
mod handler;
mod models;
mod repo;

use std::env;
use std::sync::Arc;

use aws_sdk_dynamodb::Client as DynamoClient;
use lambda_http::{run, service_fn, Error};

use crate::handler::{route_request, HandlerConfig};
use crate::repo::DynamoSalonRepository;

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

    let aws_cfg = aws_config::load_from_env().await;
    let dynamo = DynamoClient::new(&aws_cfg);
    let repo = Arc::new(DynamoSalonRepository::new(dynamo, table_name));
    let config = Arc::new(HandlerConfig {
        token_secret,
        allowed_origin,
    });

    run(service_fn(move |req| {
        let repo = Arc::clone(&repo);
        let config = Arc::clone(&config);
        async move { Ok::<_, Error>(route_request(req, repo.as_ref(), config.as_ref()).await) }
    }))
    .await
}
