mod common;

use serde_json::json;

use common::TestApp;

#[tokio::test]
async fn strict_multi_user_isolation_prevents_cross_tenant_access() {
    let app = TestApp::new();
    let token_ana = app.register("ana", "1111", "Salón Ana").await;
    let token_lucia = app.register("lucia", "2222", "Salón Lucía").await;

    // Ana creates an appointment (which also creates a client)
    let (s_create, b_create) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Doña Rosa",
                "clientPhone": "3109998877",
                "date": "2026-12-10",
                "time": "11:00",
                "services": ["Corte"]
            })),
            Some(&token_ana),
        )
        .await;
    assert_eq!(s_create, 201);
    let ana_appt_id = b_create["appointment"]["id"].as_str().unwrap().to_string();
    let ana_client_id = b_create["appointment"]["clientId"]
        .as_str()
        .unwrap()
        .to_string();

    // Lucia sees zero appointments and zero clients
    let (s_la, b_la) = app
        .request(
            "GET",
            "/appointments?from=2026-12-01&to=2026-12-31",
            None,
            Some(&token_lucia),
        )
        .await;
    assert_eq!(s_la, 200);
    assert!(b_la["appointments"].as_array().unwrap().is_empty());

    let (s_lc, b_lc) = app
        .request("GET", "/clients", None, Some(&token_lucia))
        .await;
    assert_eq!(s_lc, 200);
    assert!(b_lc["clients"].as_array().unwrap().is_empty());

    // Lucia cannot update, patch, or delete Ana's appointment even if she knows the exact ID
    let (s_put_appt, _) = app
        .request(
            "PUT",
            &format!("/appointments/{ana_appt_id}"),
            Some(json!({
                "clientName": "Robada",
                "clientPhone": "3000000000",
                "date": "2026-12-10",
                "time": "12:00",
                "services": ["Corte"]
            })),
            Some(&token_lucia),
        )
        .await;
    assert_eq!(s_put_appt, 404);

    let (s_patch_appt, _) = app
        .request(
            "PATCH",
            &format!("/appointments/{ana_appt_id}/status"),
            Some(json!({ "status": "cancelled" })),
            Some(&token_lucia),
        )
        .await;
    assert_eq!(s_patch_appt, 404);

    let (s_del_appt, _) = app
        .request(
            "DELETE",
            &format!("/appointments/{ana_appt_id}"),
            None,
            Some(&token_lucia),
        )
        .await;
    assert_eq!(s_del_appt, 404);

    // Lucia cannot update or delete Ana's client even if she knows the exact ID
    let (s_put_client, _) = app
        .request(
            "PUT",
            &format!("/clients/{ana_client_id}"),
            Some(json!({ "name": "Hack", "phone": "000" })),
            Some(&token_lucia),
        )
        .await;
    assert_eq!(s_put_client, 404);

    let (s_del_client, _) = app
        .request(
            "DELETE",
            &format!("/clients/{ana_client_id}"),
            None,
            Some(&token_lucia),
        )
        .await;
    assert_eq!(s_del_client, 404);

    // Lucia creates an appointment with the exact same client name & phone -> isolated from Ana
    let (s_lucia_appt, _) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Doña Rosa",
                "clientPhone": "3109998877",
                "date": "2026-12-11",
                "time": "15:00",
                "services": ["Cepillado"]
            })),
            Some(&token_lucia),
        )
        .await;
    assert_eq!(s_lucia_appt, 201);

    // Ana still has only 1 visit for her Doña Rosa and only her own 1 appointment
    let (_, b_ana_clients) = app.request("GET", "/clients", None, Some(&token_ana)).await;
    let ana_clients = b_ana_clients["clients"].as_array().unwrap();
    assert_eq!(ana_clients.len(), 1);
    assert_eq!(ana_clients[0]["visitCount"], 1);
}
