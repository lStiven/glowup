mod common;

use serde_json::json;

use common::TestApp;

async fn create_service(app: &TestApp, token: &str, name: &str, price: u64) -> String {
    let (status, body) = app
        .request(
            "POST",
            "/services",
            Some(json!({ "name": name, "price": price })),
            Some(token),
        )
        .await;
    assert_eq!(status, 201, "{body}");
    body["service"]["id"].as_str().unwrap().to_string()
}

#[tokio::test]
async fn catalog_requires_a_valid_token() {
    let app = TestApp::new();
    let (no_token, _) = app.request("GET", "/services", None, None).await;
    assert_eq!(no_token, 401);
    let (bad_token, _) = app
        .request("GET", "/services", None, Some("token.manipulado"))
        .await;
    assert_eq!(bad_token, 401);
}

#[tokio::test]
async fn each_user_only_sees_and_touches_their_own_catalog() {
    let app = TestApp::new();
    let ana = app.register("ana", "1111", "Salón Ana").await;
    let lucia = app.register("lucia", "2222", "Salón Lucía").await;

    let tinte_ana = create_service(&app, &ana, "Tinte", 100_000).await;
    // Lucía can use the same name with a different price: catalogs are independent.
    create_service(&app, &lucia, "Tinte", 80_000).await;

    let (_, ana_list) = app.request("GET", "/services", None, Some(&ana)).await;
    assert_eq!(ana_list["services"].as_array().unwrap().len(), 1);
    assert_eq!(ana_list["services"][0]["price"], 100_000);

    let (_, lucia_list) = app.request("GET", "/services", None, Some(&lucia)).await;
    assert_eq!(lucia_list["services"][0]["price"], 80_000);

    let (put_status, _) = app
        .request(
            "PUT",
            &format!("/services/{tinte_ana}"),
            Some(json!({ "name": "Robado", "price": 1 })),
            Some(&lucia),
        )
        .await;
    assert_eq!(put_status, 404);
    let (del_status, _) = app
        .request(
            "DELETE",
            &format!("/services/{tinte_ana}"),
            None,
            Some(&lucia),
        )
        .await;
    assert_eq!(del_status, 404);

    let (_, still) = app.request("GET", "/services", None, Some(&ana)).await;
    assert_eq!(still["services"][0]["name"], "Tinte");
    assert_eq!(still["services"][0]["price"], 100_000);
}

#[tokio::test]
async fn rejects_invalid_names_and_prices() {
    let app = TestApp::new();
    let token = app.register("ana", "1111", "Salón Ana").await;

    for payload in [
        json!({ "name": "   ", "price": 1000 }),
        json!({ "name": "a".repeat(61), "price": 1000 }),
        json!({ "name": "Corte", "price": 100_000_001u64 }),
        json!({ "name": "Corte", "price": -5 }),
        // Commas would split the name into two services in the appointment form.
        json!({ "name": "Corte, secado", "price": 1000 }),
    ] {
        let (status, _) = app
            .request("POST", "/services", Some(payload.clone()), Some(&token))
            .await;
        assert_eq!(status, 400, "{payload}");
    }

    let (_, list) = app.request("GET", "/services", None, Some(&token)).await;
    assert!(list["services"].as_array().unwrap().is_empty());
}

#[tokio::test]
async fn duplicate_names_ignore_accents_case_and_spaces() {
    let app = TestApp::new();
    let token = app.register("ana", "1111", "Salón Ana").await;
    let manicura = create_service(&app, &token, "Manicura", 30_000).await;
    create_service(&app, &token, "Peinado Élite", 50_000).await;

    let (status, _) = app
        .request(
            "POST",
            "/services",
            Some(json!({ "name": "  peinado   elite ", "price": 10 })),
            Some(&token),
        )
        .await;
    assert_eq!(status, 409);

    // Renaming onto an existing name is rejected, but saving itself with a new price is fine.
    let (rename_status, _) = app
        .request(
            "PUT",
            &format!("/services/{manicura}"),
            Some(json!({ "name": "PEINADO ÉLITE", "price": 30_000 })),
            Some(&token),
        )
        .await;
    assert_eq!(rename_status, 409);
    let (same_status, body) = app
        .request(
            "PUT",
            &format!("/services/{manicura}"),
            Some(json!({ "name": "manicura", "price": 35_000 })),
            Some(&token),
        )
        .await;
    assert_eq!(same_status, 200, "{body}");
    assert_eq!(body["service"]["price"], 35_000);
}

#[tokio::test]
async fn unknown_service_ids_return_404_and_zero_price_is_allowed() {
    let app = TestApp::new();
    let token = app.register("ana", "1111", "Salón Ana").await;
    let (put, _) = app
        .request(
            "PUT",
            "/services/no-existe",
            Some(json!({ "name": "Corte", "price": 1000 })),
            Some(&token),
        )
        .await;
    assert_eq!(put, 404);
    let (del, _) = app
        .request("DELETE", "/services/no-existe", None, Some(&token))
        .await;
    assert_eq!(del, 404);

    let (status, body) = app
        .request(
            "POST",
            "/services",
            Some(json!({ "name": "Cortesía" })),
            Some(&token),
        )
        .await;
    assert_eq!(status, 201);
    assert_eq!(body["service"]["price"], 0);
}

#[tokio::test]
async fn appointment_price_is_independent_from_catalog_changes() {
    let app = TestApp::new();
    let token = app.register("ana", "1111", "Salón Ana").await;
    let tinte = create_service(&app, &token, "Tinte", 100_000).await;

    // Special price for one client (120k) while the catalog says 100k.
    let (status, created) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Doña Rosa",
                "date": "2026-12-10",
                "time": "10:00",
                "services": ["Tinte"],
                "price": 120_000
            })),
            Some(&token),
        )
        .await;
    assert_eq!(status, 201);

    // Changing and then deleting the catalog entry never rewrites history.
    let (_, _) = app
        .request(
            "PUT",
            &format!("/services/{tinte}"),
            Some(json!({ "name": "Tinte", "price": 150_000 })),
            Some(&token),
        )
        .await;
    let (del, _) = app
        .request("DELETE", &format!("/services/{tinte}"), None, Some(&token))
        .await;
    assert_eq!(del, 200);

    let (_, list) = app
        .request(
            "GET",
            "/appointments?from=2026-12-01&to=2026-12-31",
            None,
            Some(&token),
        )
        .await;
    assert_eq!(list["appointments"][0]["id"], created["appointment"]["id"]);
    assert_eq!(list["appointments"][0]["price"], 120_000);
    assert_eq!(list["appointments"][0]["services"], json!(["Tinte"]));
}
