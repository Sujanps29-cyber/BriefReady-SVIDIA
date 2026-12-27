from __future__ import annotations

from fastapi.testclient import TestClient

from backend.engine import analyze_project_request, verify_quote_span
from backend.main import app


client = TestClient(app)


def test_official_vague_example_zero_hallucination() -> None:
    res = analyze_project_request("Build a modern website quickly.")
    assert res.clarity_score < 40
    # Confirmed deliverable must quote 'website' verbatim
    confirmed = [p for p in res.triaged_points if p.status == "confirmed"]
    assert any("website" in (p.quote or "").lower() for p in confirmed)
    # Vague words 'modern' and 'quickly' must be flagged as unclear with exact quotes
    unclear_terms = {
        (p.vague_term or "").lower()
        for p in res.triaged_points
        if p.status == "unclear"
    }
    assert "modern" in unclear_terms
    assert "quickly" in unclear_terms
    # Missing fields must stay strictly 'To be confirmed'
    assert res.draft_brief.timeline == "To be confirmed"
    assert res.draft_brief.content_and_ownership == "To be confirmed"
    assert res.draft_brief.constraints_and_budget == "To be confirmed"
    assert any(c.status == "to_be_confirmed" for c in res.deliverables_checklist)
    assert len(res.client_questions) >= 3


def test_verifier_gate_rejects_unanchored_quotes() -> None:
    assert verify_quote_span("Build a modern website quickly.", "5-page React site") is None
    matched = verify_quote_span("Build a modern website quickly.", "MODERN   website")
    assert matched is not None
    assert matched[0] == "modern website"
    assert matched[3] == "NORMALIZED_MATCH"


def test_rich_request_and_pii_scrubber() -> None:
    raw = (
        "Hi Sujan, reach me at priya@example.in or +91 9876543210. "
        "We need a 4-page portfolio website (Home, Projects, About, Contact) by 10th February. "
        "I will provide all project photos and text. Budget is ₹45,000 and deploy it on Vercel."
    )
    res = analyze_project_request(raw, scrub_pii=True)
    assert res.pii_masked_count == 2
    assert "[REDACTED_EMAIL]" in res.processed_request
    assert "[REDACTED_PHONE]" in res.processed_request
    assert res.clarity_score >= 65
    assert "10th February" in res.draft_brief.timeline
    assert "Vercel" in res.draft_brief.constraints_and_budget


def test_http_endpoints_end_to_end() -> None:
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["team"] == "SVIDIA"

    s = client.get("/api/samples")
    assert s.status_code == 200
    assert len(s.json()["samples"]) >= 5

    a = client.post(
        "/api/analyze",
        json={"raw_request": "Build a modern website quickly.", "scrub_pii": False},
    )
    assert a.status_code == 200
    data = a.json()
    assert data["draft_brief"]["timeline"] == "To be confirmed"

    e = client.post(
        "/api/export",
        json={
            "original_request": data["original_request"],
            "clarity_score": data["clarity_score"],
            "draft_brief": data["draft_brief"],
            "triaged_points": data["triaged_points"],
            "deliverables_checklist": data["deliverables_checklist"],
            "client_questions": data["client_questions"],
            "channel_format": "whatsapp",
        },
    )
    assert e.status_code == 200
    assert "Verified Project Brief" in e.json()["markdown"]


def test_auth_and_brief_persistence_lifecycle() -> None:
    import uuid

    test_email = f"judge-{uuid.uuid4().hex[:6]}@svidia.test"
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test Judge",
            "email": test_email,
            "password": "password123",
            "role": "Agency Lead",
        },
    )
    assert reg.status_code == 200
    token = reg.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={"full_name": "Dup", "email": test_email, "password": "password123"},
    )
    assert dup.status_code == 409

    # /api/auth/me works
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["user"]["email"] == test_email

    # Login works
    login = client.post(
        "/api/auth/login",
        json={"email": test_email, "password": "password123"},
    )
    assert login.status_code == 200

    # Analyzing while signed in persists to DB
    a = client.post(
        "/api/analyze",
        json={"raw_request": "Build a modern website quickly.", "scrub_pii": False},
        headers=headers,
    )
    assert a.status_code == 200
    brief_id = a.json()["analysis_id"]

    listed = client.get("/api/briefs", headers=headers)
    assert listed.status_code == 200
    assert any(b["analysis_id"] == brief_id for b in listed.json()["briefs"])

    # Delete brief
    dl = client.delete(f"/api/briefs/{brief_id}", headers=headers)
    assert dl.status_code == 200
    assert dl.json()["deleted"] is True

    # Logout invalidates session
    out = client.post("/api/auth/logout", headers=headers)
    assert out.status_code == 200
    me_after = client.get("/api/auth/me", headers=headers)
    assert me_after.status_code == 401


def test_hinglish_code_mixed_intelligence_preserves_quotes() -> None:
    raw = (
        "Website jaldi chahiye. Thoda modern look hona chahiye. "
        "Payment option bhi add karna hai. Budget abhi fix nahi hai. "
        "Simple website chahiye but all features should be there."
    )
    res = analyze_project_request(raw)
    assert len(res.hinglish_matches) >= 4
    # Every Hinglish match must preserve the exact verbatim quote in the original string
    for hm in res.hinglish_matches:
        assert raw[hm.span_start : hm.span_end] == hm.original_quote
        assert hm.original_quote in res.processed_request
    # Payment option confirmed as Hinglish feature with original quote preserved
    confirmed_quotes = " ".join((p.quote or "") for p in res.triaged_points if p.status == "confirmed")
    assert "Payment option" in confirmed_quotes
    # All points claiming Hinglish quotes must exist verbatim in original text
    for pt in res.triaged_points:
        if pt.quote:
            assert pt.quote.lower() in raw.lower()
    # Clarification questions must be readable English without unformatted placeholders
    assert any("timeline" in q.question.lower() or "date" in q.question.lower() for q in res.client_questions)
    assert all("{" not in q.question and "}" not in q.question for q in res.client_questions)


def test_contradiction_detection_and_unrelated_isolation() -> None:
    conflict_text = (
        "We need a simple one-page website on a tight budget of ₹15,000, ready within 5 days. "
        "Users need multiple dashboards, user roles, real-time chat, online payments, "
        "and a desktop-only layout for our mobile app."
    )
    res = analyze_project_request(conflict_text)
    assert len(res.contradictions) >= 2
    for c in res.contradictions:
        assert c.quote_a.lower() in conflict_text.lower()
        assert c.quote_b.lower() in conflict_text.lower()
        assert c.clarification_question

    # Unrelated clean statement must NOT produce false contradictions
    clean = (
        "Build a clean 4-page architecture portfolio website (Home, Projects, About, Contact) "
        "before 10th February. We will supply all photos and deploy on Vercel."
    )
    clean_res = analyze_project_request(clean)
    assert len(clean_res.contradictions) == 0


def test_hidden_dependency_radar_and_graph() -> None:
    raw = (
        "Build a web platform with user login, online payments, file uploads, "
        "real-time chat, location tracking, and an admin dashboard."
    )
    res = analyze_project_request(raw)
    radar = res.dependency_radar
    assert len(radar.items) >= 5
    assert radar.total_mandatory >= 10
    assert radar.total_optional >= 5
    assert len(radar.nodes) > len(radar.items)
    assert len(radar.edges) >= radar.total_mandatory
    feature_names = {item.feature for item in radar.items}
    assert any("Payment" in f for f in feature_names)
    assert any("Chat" in f for f in feature_names)
    assert any("File" in f for f in feature_names)


def test_domain_adaptive_analysis_and_manual_override() -> None:
    dom_resp = client.get("/api/domains")
    assert dom_resp.status_code == 200
    assert len(dom_resp.json()["domains"]) == 9

    ai_text = "Build an AI RAG chatbot using LLM embeddings and vector database with document uploads."
    ai_res = analyze_project_request(ai_text)
    assert ai_res.domain_assessment.detected_domain == "ai_ml_project"
    assert ai_res.domain_assessment.active_domain == "ai_ml_project"

    overridden = analyze_project_request(ai_text, domain_override="saas_application")
    assert overridden.domain_assessment.detected_domain == "ai_ml_project"
    assert overridden.domain_assessment.active_domain == "saas_application"
    assert "SaaS" in overridden.domain_assessment.domain_label


def test_multi_turn_follow_up_resolution_and_history() -> None:
    base = analyze_project_request("Build a modern website quickly.")
    assert base.clarity_score < 40

    follow = client.post(
        "/api/analyze/follow-up",
        json={
            "base_analysis": base.model_dump(),
            "turn_label": "WhatsApp Reply #2",
            "client_reply": (
                "We need Home, Menu, About, Contact pages with user login and Stripe payments by 25th January 2027. "
                "Our team provides all photos and copy. Budget is ₹80,000 and please deploy it on Vercel."
            ),
        },
    )
    assert follow.status_code == 200
    updated = follow.json()
    assert updated["clarity_score"] > base.clarity_score
    assert len(updated["conversation_turns"]) == 2
    assert len(updated["versions"]) == 2
    assert updated["scope_diff"]["score_delta"] > 0
    answered = [q for q in updated["client_questions"] if q["status"] == "answered"]
    assert len(answered) >= 2
    for q in answered:
        assert q["answered_by_quote"]
    assert any(p["newly_resolved"] is True and p["turn_index"] == 2 for p in updated["triaged_points"])

    # Vague follow-up must NEVER mark questions resolved without concrete evidence
    vague_follow = client.post(
        "/api/analyze/follow-up",
        json={
            "base_analysis": base.model_dump(),
            "turn_label": "Vague Reply",
            "client_reply": "Maybe later we will decide on something nice.",
        },
    )
    assert vague_follow.status_code == 200
    vf = vague_follow.json()
    assert len(vf["conversation_turns"][-1]["resolved_questions"]) == 0
    assert vf["clarity_score"] <= base.clarity_score


def test_scope_comparison_and_handover_export() -> None:
    base = analyze_project_request("Build a 4-page portfolio website (Home, Projects, About, Contact).")
    comp = client.post(
        "/api/analyze/compare",
        json={
            "base_analysis": base.model_dump(),
            "revised_request": (
                "Build a 4-page portfolio website with online payments, real-time chat, "
                "file uploads, and multi-tenant user roles."
            ),
        },
    )
    assert comp.status_code == 200
    cdata = comp.json()
    diff = cdata["scope_diff"]
    assert len(diff["added_requirements"]) >= 2
    assert len(diff["scope_creep_warnings"]) >= 1

    # Acceptance criteria must always start as Pending (never auto-verified)
    criteria = cdata["acceptance_criteria"]
    assert len(criteria) >= 2
    assert all(c["status"] == "Pending" for c in criteria)

    # Traceability Matrix & Heuristic Risks
    assert len(cdata["traceability_matrix"]) >= 2
    assert all(r["is_heuristic"] is True for r in cdata["risk_predictions"])
    assert "no costs" in cdata["complexity_report"]["estimation_disclaimer"].lower()

    # Handover export endpoint
    ho = client.post(
        "/api/export/handover",
        json={
            "original_request": cdata["original_request"],
            "clarity_score": cdata["clarity_score"],
            "draft_brief": cdata["draft_brief"],
            "triaged_points": cdata["triaged_points"],
            "deliverables_checklist": cdata["deliverables_checklist"],
            "client_questions": cdata["client_questions"],
            "domain_assessment": cdata["domain_assessment"],
            "contradictions": cdata["contradictions"],
            "dependency_radar": cdata["dependency_radar"],
            "acceptance_criteria": cdata["acceptance_criteria"],
            "risk_predictions": cdata["risk_predictions"],
            "traceability_matrix": cdata["traceability_matrix"],
            "complexity_report": cdata["complexity_report"],
        },
    )
    assert ho.status_code == 200
    hjson = ho.json()
    assert "Developer Project Handover" in hjson["markdown"]
    assert "Definition of Done" in hjson["markdown"]
    assert "Traceability Provenance" in hjson["markdown"]


def test_mongo_uri_sanitizer_handles_special_chars_safely() -> None:
    from pymongo.uri_parser import parse_uri
    from backend.database import _sanitize_mongo_uri

    host = "localhost:27017"
    scheme = "mongodb://"
    raw_special = f'  "{scheme}demo_user:P@ss#w0rd:1!@{host}/?retryWrites=true&w=majority"  '
    clean = _sanitize_mongo_uri(raw_special)
    parsed = parse_uri(clean)
    assert parsed["username"] == "demo_user"
    assert parsed["password"] == "P@ss#w0rd:1!"

    # Already escaped passwords must not be double-encoded
    pre_escaped = f"{scheme}demo_user:P%40ss%23word@{host}/?appName=Test"
    clean2 = _sanitize_mongo_uri(pre_escaped)
    parsed2 = parse_uri(clean2)
    assert parsed2["password"] == "P@ss#word"

    # Also verify mongodb+srv:// escaping without DNS lookup
    srv_raw = "mongodb+srv://" + "demo_user" + ":" + "a@b#c" + "@example.invalid/?appName=Test"
    assert _sanitize_mongo_uri(srv_raw) == "mongodb+srv://demo_user:a%40b%23c@example.invalid/?appName=Test"


def test_round3_fast_ping_and_empty_input_guard() -> None:
    p = client.get("/api/ping")
    assert p.status_code == 200
    assert p.json()["ok"] is True

    bad = client.post("/api/analyze", json={"raw_request": "     "})
    assert bad.status_code == 400


def test_round3_regional_code_mixed_nlp_all_five_languages() -> None:
    langs = client.get("/api/languages")
    assert langs.status_code == 200
    assert len(langs.json()["languages"]) == 5

    samples = {
        "Kannada-English": "Website bega beku. Channagide modern look irbeku. Payment option haakbeku. Budget innu fix aagilla.",
        "Tamil-English": "Website seekiram venum. Nalla modern look irukkanum. Payment option add pannanum. Budget innum fix pannala.",
        "Telugu-English": "Website twaraga kavali. Manchi modern look undali. Payment option add cheyali. Budget inka fix avvaledu.",
        "Marathi-English": "Website lavkar pahije. Changla modern look hava. Payment option add karaycha aahe. Budget ajun fix nahiye.",
    }
    for expected_lang, text in samples.items():
        res = analyze_project_request(text)
        found_langs = {m.language for m in res.hinglish_matches}
        assert expected_lang in found_langs, f"Expected {expected_lang}, got {found_langs}"
        for m in res.hinglish_matches:
            # Strict quote preservation & no unformatted placeholders
            assert text[m.span_start : m.span_end] == m.original_quote
            assert "{" not in m.english_question and "}" not in m.english_question


def test_round3_shareable_client_link_and_sign_off_lifecycle() -> None:
    base = analyze_project_request("Build a modern website quickly.")
    created = client.post(
        "/api/share",
        json={
            "analysis": base.model_dump(),
            "client_name": "Anita Rao",
            "project_title": "Studio Website",
            "builder_note": "Please confirm timeline and payment gateway.",
        },
    )
    assert created.status_code == 200
    token = created.json()["token"]
    assert created.json()["share_path"].startswith("/?share=")

    # Invalid token returns clean 404
    missing = client.get("/api/share/nonexistent-token-12345")
    assert missing.status_code == 404

    fetched = client.get(f"/api/share/{token}")
    assert fetched.status_code == 200
    assert fetched.json()["status"] == "awaiting_client"

    # Vague response must not resolve questions or falsely raise clarity
    vague_resp = client.post(
        f"/api/share/{token}/respond",
        json={
            "responder_name": "Anita Rao",
            "answer_text": "Maybe we will confirm next time.",
        },
    )
    assert vague_resp.status_code == 200
    assert vague_resp.json()["responses"][-1]["resolved_questions_count"] == 0

    # Concrete reply + sign-off updates record, audit trail, and sync endpoint
    real_resp = client.post(
        f"/api/share/{token}/respond",
        json={
            "responder_name": "Anita Rao",
            "answer_text": "We need Home, About, Contact pages with Stripe payments by 28th January 2027. Our team provides photos and text. Budget is ₹75,000, deploy on Vercel.",
            "approve_sign_off": True,
            "sign_off_note": "Approved scope for v1 build.",
        },
    )
    assert real_resp.status_code == 200
    rdoc = real_resp.json()
    assert rdoc["status"] == "signed_off"
    assert rdoc["sign_off"]["approved_by"] == "Anita Rao"
    assert rdoc["analysis"]["clarity_score"] > base.clarity_score

    synced = client.get(f"/api/share/{token}/sync")
    assert synced.status_code == 200
    assert synced.json()["status"] == "signed_off"
    assert len(synced.json()["audit_trail"]) >= 3


def test_round3_intake_webhooks_and_sprint_board_exports() -> None:
    intake = client.post(
        "/api/webhooks/intake",
        json={
            "channel": "whatsapp",
            "sender": "Karthik",
            "subject": "Bakery Ordering Site",
            "body": "Website bega beku with online payments, user login, and Home, Menu, Contact pages.",
            "auto_create_share_link": True,
        },
    )
    assert intake.status_code == 200
    idata = intake.json()
    assert idata["ok"] is True
    assert idata["share"]["token"]

    listed = client.get("/api/webhooks/intake")
    assert listed.status_code == 200
    assert any(ev["id"] == idata["event_id"] for ev in listed.json()["events"])

    analysis_dict = idata["analysis"]
    for target in ("jira", "linear", "notion"):
        exp = client.post(
            "/api/integrations/export",
            json={"analysis": analysis_dict, "target": target, "workspace_key": "SV"},
        )
        assert exp.status_code == 200
        ej = exp.json()
        assert ej["target"] == target
        assert ej["issue_count"] >= 1
        assert "payload" in ej
        if target == "jira":
            assert "Issue Type,Summary,Priority" in ej["csv"]

    # SSRF guard must reject localhost / http URLs
    ssrf_http = client.post(
        "/api/integrations/push",
        json={
            "analysis": analysis_dict,
            "target": "jira",
            "workspace_key": "SV",
            "webhook_url": "http://127.0.0.1:9999/hook",
        },
    )
    assert ssrf_http.status_code == 400
    ssrf_https_local = client.post(
        "/api/integrations/push",
        json={
            "analysis": analysis_dict,
            "target": "linear",
            "workspace_key": "SV",
            "webhook_url": "https://127.0.0.1/hook",
        },
    )
    assert ssrf_https_local.status_code == 400




def test_round3_demo_judge_account_login() -> None:
    from backend.auth import DEMO_JUDGE_EMAIL, DEMO_JUDGE_PASSWORD, ensure_demo_account

    ensure_demo_account()
    bad = client.post(
        "/api/auth/login",
        json={"email": DEMO_JUDGE_EMAIL, "password": "wrong-password"},
    )
    assert bad.status_code == 401

    ok = client.post(
        "/api/auth/login",
        json={"email": DEMO_JUDGE_EMAIL, "password": DEMO_JUDGE_PASSWORD},
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["user"]["email"] == DEMO_JUDGE_EMAIL
    assert body["user"]["role"] == "Hackathon Judge"
    token = body["token"]

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    briefs = client.get("/api/briefs", headers={"Authorization": f"Bearer {token}"})
    assert briefs.status_code == 200
    client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})


def test_round3_path_traversal_and_sanitized_health_cache() -> None:
    from backend.database import _classify_mongo_error
    from pymongo.errors import OperationFailure

    # Verify unknown /api/* returns 404, not SPA HTML
    missing_api = client.get("/api/does-not-exist-xyz")
    assert missing_api.status_code == 404

    # Verify encoded & raw path traversal never leaks backend source
    for bad_path in ("/../../backend/main.py", "/..%2f..%2fbackend%2fmain.py", "/../.env"):
        resp = client.get(bad_path)
        assert "def analyze_endpoint" not in resp.text
        assert "MONGO_URI=" not in resp.text

    # Verify Atlas error classifier strips shard hostnames and tracebacks
    sanitized = _classify_mongo_error(OperationFailure("bad auth : authentication failed shard-00-02.secret.mongodb.net"))
    assert "mongodb.net" not in sanitized
    assert "shard" not in sanitized
    assert "authentication failed" in sanitized.lower()


def test_round3_whitespace_guards_and_duplicate_signoff_idempotency() -> None:
    base = analyze_project_request("Build a 3-page cafe website with contact form.")
    base_dump = base.model_dump()

    bad_fu = client.post(
        "/api/analyze/follow-up",
        json={"base_analysis": base_dump, "client_reply": "     "},
    )
    assert bad_fu.status_code == 400

    bad_cmp = client.post(
        "/api/analyze/compare",
        json={"base_analysis": base_dump, "revised_request": "   "},
    )
    assert bad_cmp.status_code == 400

    created = client.post(
        "/api/share",
        json={"analysis": base_dump, "client_name": "Priya", "project_title": "Cafe Site"},
    )
    assert created.status_code == 200
    token = created.json()["token"]

    payload = {
        "responder_name": "Priya",
        "answer_text": "",
        "approve_sign_off": True,
        "sign_off_note": "Approved v1 scope.",
    }
    first = client.post(f"/api/share/{token}/respond", json=payload)
    assert first.status_code == 200
    second = client.post(f"/api/share/{token}/respond", json=payload)
    assert second.status_code == 200

    sign_entries = [
        ev for ev in second.json()["audit_trail"] if ev.get("action") == "Signed Off Brief"
    ]
    assert len(sign_entries) == 1
