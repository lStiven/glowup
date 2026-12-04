mod common;

use serde_json::json;

use common::TestApp;

#[tokio::test]
async fn full_appointment_lifecycle_and_client_deduplication() {
    let app = TestApp::new();
    let token = app.register("carmen", "2580", "Salón Carmen").await;

    // Create two appointments for same client with accent difference
    let (s1, b1) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "María José López",
                "clientPhone": "3001234567",
                "date": "2026-12-05",
                "time": "14:30",
                "services": ["Tinte / Color", "Cepillado"],
                "notes": "Tono 7.1 sin amoníaco"
            })),
            Some(&token),
        )
        .await;
    assert_eq!(s1, 201);
    let appt1_id = b1["appointment"]["id"].as_str().unwrap().to_string();
    assert_eq!(b1["appointment"]["status"], "pending");

    let (s2, _) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Maria Jose Lopez",
                "clientPhone": "300 123 4567",
                "date": "2026-12-12",
                "time": "09:00",
                "services": ["Corte"]
            })),
            Some(&token),
        )
        .await;
    assert_eq!(s2, 201);

    // List by range
    let (ls, lb) = app
        .request(
            "GET",
            "/appointments?from=2026-12-01&to=2026-12-10",
            None,
            Some(&token),
        )
        .await;
    assert_eq!(ls, 200);
    assert_eq!(lb["appointments"].as_array().unwrap().len(), 1);
    assert_eq!(lb["appointments"][0]["id"], appt1_id);

    // Reschedule
    let (us, ub) = app
        .request(
            "PUT",
            &format!("/appointments/{appt1_id}"),
            Some(json!({
                "clientName": "María José López",
                "clientPhone": "3001234567",
                "date": "2026-12-06",
                "time": "10:00",
                "services": ["Tinte / Color"],
                "notes": "Movida al domingo"
            })),
            Some(&token),
        )
        .await;
    assert_eq!(us, 200);
    assert_eq!(ub["appointment"]["date"], "2026-12-06");
    assert_eq!(ub["appointment"]["time"], "10:00");

    // Patch status
    let (ps, pb) = app
        .request(
            "PATCH",
            &format!("/appointments/{appt1_id}/status"),
            Some(json!({ "status": "completed" })),
            Some(&token),
        )
        .await;
    assert_eq!(ps, 200);
    assert_eq!(pb["appointment"]["status"], "completed");

    // Clients deduplicated with visitCount == 2 and lastVisitDate kept at the latest date (2026-12-12)
    let (cs, cb) = app.request("GET", "/clients", None, Some(&token)).await;
    assert_eq!(cs, 200);
    let clients = cb["clients"].as_array().unwrap();
    assert_eq!(clients.len(), 1);
    assert_eq!(clients[0]["visitCount"], 2);
    assert_eq!(clients[0]["lastVisitDate"], "2026-12-12");

    // Delete
    let (ds, _) = app
        .request(
            "DELETE",
            &format!("/appointments/{appt1_id}"),
            None,
            Some(&token),
        )
        .await;
    assert_eq!(ds, 200);
}

#[tokio::test]
async fn appointment_overlap_requires_at_least_one_hour_gap() {
    let app = TestApp::new();
    let token_ana = app.register("ana", "1111", "Salón Ana").await;
    let token_lucia = app.register("lucia", "2222", "Salón Lucía").await;

    // Ana books 10:00
    let (s1, b1) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Doña Carmen",
                "date": "2026-12-15",
                "time": "10:00",
                "services": ["Corte"]
            })),
            Some(&token_ana),
        )
        .await;
    assert_eq!(s1, 201);
    let appt_10_id = b1["appointment"]["id"].as_str().unwrap().to_string();

    // Less than 1 hour before or after -> 409 Conflict
    for conflicting_time in ["09:01", "09:30", "10:00", "10:30", "10:59"] {
        let (sc, _) = app
            .request(
                "POST",
                "/appointments",
                Some(json!({
                    "clientName": "Otro Cliente",
                    "date": "2026-12-15",
                    "time": conflicting_time,
                    "services": ["Cepillado"]
                })),
                Some(&token_ana),
            )
            .await;
        assert_eq!(sc, 409, "Expected 409 conflict for {conflicting_time}");
    }

    // Exact 1-hour gap before (09:00) and after (11:00) -> 201 Created
    let (s_before, _) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Sofía",
                "date": "2026-12-15",
                "time": "09:00",
                "services": ["Manicure"]
            })),
            Some(&token_ana),
        )
        .await;
    assert_eq!(s_before, 201);

    let (s_after, b_after) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Valeria",
                "date": "2026-12-15",
                "time": "11:00",
                "services": ["Peinado"]
            })),
            Some(&token_ana),
        )
        .await;
    assert_eq!(s_after, 201);
    let appt_11_id = b_after["appointment"]["id"].as_str().unwrap().to_string();

    // Editing the 10:00 appointment in place does not conflict with itself
    let (s_edit_self, _) = app
        .request(
            "PUT",
            &format!("/appointments/{appt_10_id}"),
            Some(json!({
                "clientName": "Doña Carmen",
                "date": "2026-12-15",
                "time": "10:00",
                "services": ["Corte", "Cepillado"]
            })),
            Some(&token_ana),
        )
        .await;
    assert_eq!(s_edit_self, 200);

    // Cancelling the 11:00 appointment frees that slot
    let (s_cancel, _) = app
        .request(
            "PATCH",
            &format!("/appointments/{appt_11_id}/status"),
            Some(json!({ "status": "cancelled" })),
            Some(&token_ana),
        )
        .await;
    assert_eq!(s_cancel, 200);

    let (s_rebook, _) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Lucía",
                "date": "2026-12-15",
                "time": "11:00",
                "services": ["Tinte / Color"]
            })),
            Some(&token_ana),
        )
        .await;
    assert_eq!(s_rebook, 201);

    // Reactivating the cancelled 11:00 appointment now conflicts -> 409
    let (s_reactivate, _) = app
        .request(
            "PATCH",
            &format!("/appointments/{appt_11_id}/status"),
            Some(json!({ "status": "pending" })),
            Some(&token_ana),
        )
        .await;
    assert_eq!(s_reactivate, 409);

    // Another user (Lucia) can book 10:00 on the exact same date without conflict
    let (s_other_user, _) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Cliente de Lucía",
                "date": "2026-12-15",
                "time": "10:00",
                "services": ["Corte"]
            })),
            Some(&token_lucia),
        )
        .await;
    assert_eq!(s_other_user, 201);
}

#[tokio::test]
async fn optional_service_price_duration_and_allow_overlap_confirmation() {
    let app = TestApp::new();
    let token = app.register("marta.glow", "1234", "Salón Marta").await;

    // Minimal appointment: no services required, with optional duration & price
    let (s_min, b_min) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Carla Ramírez",
                "date": "2026-12-20",
                "time": "10:00",
                "duration": "1 h",
                "price": 35000
            })),
            Some(&token),
        )
        .await;
    assert_eq!(s_min, 201);
    assert_eq!(b_min["appointment"]["services"], json!([]));
    assert_eq!(b_min["appointment"]["duration"], "1 h");
    assert_eq!(b_min["appointment"]["price"], 35000);

    // Booking at 10:50 without allowOverlap returns 409
    let (s_conflict, _) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Elena Soto",
                "date": "2026-12-20",
                "time": "10:50"
            })),
            Some(&token),
        )
        .await;
    assert_eq!(s_conflict, 409);

    // Confirming with allowOverlap: true succeeds (201)
    let (s_confirmed, b_confirmed) = app
        .request(
            "POST",
            "/appointments",
            Some(json!({
                "clientName": "Elena Soto",
                "date": "2026-12-20",
                "time": "10:50",
                "allowOverlap": true
            })),
            Some(&token),
        )
        .await;
    assert_eq!(s_confirmed, 201);
    assert_eq!(b_confirmed["appointment"]["time"], "10:50");
}
