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
