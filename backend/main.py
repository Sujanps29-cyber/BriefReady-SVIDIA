from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import re
import secrets

from fastapi import FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.auth import (
    authenticate_user,
    ensure_demo_account,
    get_session_user,
    register_user,
    revoke_session,
)
from backend.database import (
    create_shared_brief,
    delete_user_brief,
    get_shared_brief,
    init_database,
    list_intake_events,
    list_user_briefs,
    log_audit_event,
    ping_database,
    save_intake_event,
    save_user_brief,
    update_shared_brief,
)
from backend.domains import DOMAIN_PROFILES
from backend.engine import (
    analyze_follow_up_turn,
    analyze_project_request,
    compare_brief_revisions,
    export_markdown_brief,
    format_questions_bundle,
)
from backend.integrations import build_integration_export, push_outbound_webhook
from backend.intelligence import export_handover_markdown
from backend.lexicon import AMBIGUITY_LEXICON, LEXICON_COUNT, SAMPLE_REQUESTS
from backend.regional_nlp import REGIONAL_RULES, SUPPORTED_LANGUAGES
from backend.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    ExportRequest,
    FollowUpRequest,
    IntegrationExportRequest,
    IntegrationPushRequest,
    SaveBriefInput,
    ScopeCompareRequest,
    ShareCreateRequest,
    ShareRespondRequest,
    UserLoginInput,
    UserRegisterInput,
    WebhookIntakeRequest,
)

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
init_database()
ensure_demo_account()

PROJECT_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"

app = FastAPI(
    title="BriefReady API — Team SVIDIA",
    description=(
        "Evidence-grounded client brief & ambiguity intelligence backend with "
        "MongoDB Atlas persistence, PBKDF2 auth sessions, and Two-Pass Verification Gate."
    ),
    version="3.0.0",
)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_static_cache_headers(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path.startswith("/assets/"):
        response.headers.setdefault("Cache-Control", "public, max-age=31536000, immutable")
    elif path.startswith("/auth-gallery/"):
        response.headers.setdefault("Cache-Control", "public, max-age=604800, immutable")
    return response


def _extract_bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


@app.get("/api/ping")
def ping_fast() -> dict[str, object]:
    """Zero-DB ultra-fast keep-alive probe for uptime monitors & Render health checks."""
    return {"ok": True, "service": "briefready-svidia", "version": "3.0.0"}


@app.get("/api/health")
def health_check() -> dict[str, object]:
    db_status = ping_database()
    return {
        "status": "online",
        "service": "BriefReady Verifier Engine",
        "team": "SVIDIA",
        "round": "Round 3 — Final Product",
        "lexicon_terms": LEXICON_COUNT,
        "regional_languages": len(SUPPORTED_LANGUAGES),
        "samples_count": len(SAMPLE_REQUESTS),
        "database": db_status,
    }


@app.get("/api/languages")
def get_supported_languages() -> dict[str, object]:
    return {
        "languages": SUPPORTED_LANGUAGES,
        "regional_rule_count": len(REGIONAL_RULES),
    }


@app.get("/api/samples")
def get_samples() -> dict[str, object]:
    return {"samples": SAMPLE_REQUESTS}


@app.get("/api/domains")
def get_domains() -> dict[str, object]:
    return {
        "domains": [
            {
                "id": k,
                "label": prof.label,
                "expected_deliverables": prof.expected_deliverables,
                "missing_checks": prof.missing_checks,
            }
            for k, prof in DOMAIN_PROFILES.items()
        ]
    }


@app.get("/api/lexicon")
def get_lexicon_preview() -> dict[str, object]:
    return {
        "count": LEXICON_COUNT,
        "sample_terms": [
            {
                "term": r.term,
                "axis": r.axis,
                "priority": r.priority,
                "unsettled_decision": r.unsettled_decision,
            }
            for r in AMBIGUITY_LEXICON[:24]
        ],
    }


# ---------------- Authentication (MongoDB Atlas + SQLite fallback) ----------------

@app.post("/api/auth/register")
def auth_register(payload: UserRegisterInput) -> dict[str, object]:
    if not EMAIL_RE.match(payload.email.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid email address.",
        )
    try:
        return register_user(
            full_name=payload.full_name,
            email=payload.email,
            password=payload.password,
            role=payload.role,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@app.post("/api/auth/login")
def auth_login(payload: UserLoginInput) -> dict[str, object]:
    try:
        return authenticate_user(email=payload.email, password=payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc


@app.get("/api/auth/me")
def auth_me(authorization: str | None = Header(default=None)) -> dict[str, object]:
    token = _extract_bearer(authorization)
    user = get_session_user(token)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or invalid.")
    return {"user": user, "database": ping_database()}


@app.post("/api/auth/logout")
def auth_logout(authorization: str | None = Header(default=None)) -> dict[str, object]:
    revoke_session(_extract_bearer(authorization))
    return {"ok": True}


# ---------------- Core BriefReady Analysis & Export ----------------

@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze_endpoint(
    payload: AnalyzeRequest,
    authorization: str | None = Header(default=None),
) -> AnalyzeResponse:
    if len(payload.raw_request.strip()) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter at least 3 non-whitespace characters of a client project request.",
        )
    result = analyze_project_request(
        raw_request=payload.raw_request,
        scrub_pii=payload.scrub_pii,
        channel_format=payload.channel_format,
        domain_override=payload.domain_override,
    )
    user = get_session_user(_extract_bearer(authorization))
    if user:
        save_user_brief(user["id"], result.model_dump())
        log_audit_event(
            "brief_analyzed",
            user_id=user["id"],
            email=user.get("email"),
            details={"analysis_id": result.analysis_id, "clarity_score": result.clarity_score},
        )
    return result


@app.post("/api/analyze/follow-up", response_model=AnalyzeResponse)
def follow_up_endpoint(payload: FollowUpRequest) -> AnalyzeResponse:
    if len(payload.client_reply.strip()) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter at least 2 non-whitespace characters for the client reply.",
        )
    return analyze_follow_up_turn(payload)


@app.post("/api/analyze/compare", response_model=AnalyzeResponse)
def compare_scope_endpoint(payload: ScopeCompareRequest) -> AnalyzeResponse:
    if len(payload.revised_request.strip()) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter at least 3 non-whitespace characters for the revised request.",
        )
    return compare_brief_revisions(payload)


@app.post("/api/export/handover")
def export_handover_endpoint(payload: ExportRequest) -> JSONResponse:
    handover_md = export_handover_markdown(payload)
    return JSONResponse(
        {
            "markdown": handover_md,
            "json_bundle": payload.model_dump(),
        }
    )


@app.post("/api/export")
def export_endpoint(payload: ExportRequest) -> JSONResponse:
    markdown = export_markdown_brief(payload)
    questions = format_questions_bundle(payload.client_questions)
    return JSONResponse(
        {
            "markdown": markdown,
            "questions": questions,
            "selected_questions": questions.get(payload.channel_format, questions["whatsapp"]),
        }
    )


# ---------------- Round 3 Improvement #1: Shareable Client Links ----------------

@app.post("/api/share")
def create_share_link(
    payload: ShareCreateRequest,
    request: Request,
) -> dict[str, object]:
    token = secrets.token_urlsafe(18)
    now_iso = datetime.now(timezone.utc).isoformat()
    base_url = str(request.base_url).rstrip("/")
    doc = {
        "token": token,
        "status": "awaiting_client",
        "client_name": payload.client_name.strip() or "Client",
        "project_title": payload.project_title.strip() or payload.analysis.domain_assessment.domain_label,
        "builder_note": payload.builder_note.strip(),
        "analysis": payload.analysis.model_dump(),
        "responses": [],
        "sign_off": None,
        "audit_trail": [
            {
                "timestamp": now_iso,
                "actor": "Builder",
                "action": "Share Link Created",
                "detail": f"Created token-protected clarification link for {payload.client_name.strip() or 'Client'}.",
            }
        ],
    }
    saved = create_shared_brief(token, doc)
    return {
        "token": token,
        "share_path": f"/?share={token}",
        "share_url": f"{base_url}/?share={token}",
        "status": saved["status"],
        "storage": saved["storage"],
        "created_at_utc": saved["created_at_utc"],
    }


@app.get("/api/share/{token}")
def fetch_shared_brief(token: str) -> dict[str, object]:
    clean = token.strip()
    if not clean or len(clean) < 6:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid share link token.")
    doc = get_shared_brief(clean)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="This clarification link was not found or has expired.")
    return doc


@app.post("/api/share/{token}/respond")
def respond_shared_brief(token: str, payload: ShareRespondRequest) -> dict[str, object]:
    clean = token.strip()
    doc = get_shared_brief(clean)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="This clarification link was not found.")

    current_analysis = AnalyzeResponse.model_validate(doc["analysis"])
    now_iso = datetime.now(timezone.utc).isoformat()

    # Combine general reply text + individual question answers into one verifiable turn
    reply_chunks: list[str] = []
    if payload.answer_text.strip():
        reply_chunks.append(payload.answer_text.strip())
    for qid, ans in payload.question_answers.items():
        if ans and ans.strip():
            reply_chunks.append(ans.strip())

    combined_reply = " ".join(reply_chunks).strip()
    resolved_count = 0
    if combined_reply:
        before_clarity = current_analysis.clarity_score
        updated_analysis = analyze_follow_up_turn(
            FollowUpRequest(
                base_analysis=current_analysis,
                client_reply=combined_reply,
                turn_label=f"Client Link Reply ({payload.responder_name.strip()})",
                scrub_pii=False,
            )
        )
        if updated_analysis.conversation_turns:
            resolved_count = len(updated_analysis.conversation_turns[-1].resolved_questions)
        current_analysis = updated_analysis
        doc.setdefault("audit_trail", []).append(
            {
                "timestamp": now_iso,
                "actor": payload.responder_name.strip(),
                "action": "Submitted Verified Clarifications",
                "detail": f"Clarity {before_clarity}% -> {current_analysis.clarity_score}% ({resolved_count} question(s) auto-resolved via Substring Gate).",
            }
        )

    # Record client contradiction resolution notes cleanly
    if payload.contradiction_resolutions:
        for cid, note in payload.contradiction_resolutions.items():
            if not note or not note.strip():
                continue
            for contra in current_analysis.contradictions:
                if contra.id == cid:
                    contra.status = "resolved"
                    contra.resolution_note = f"{payload.responder_name.strip()}: {note.strip()}"
                    doc.setdefault("audit_trail", []).append(
                        {
                            "timestamp": now_iso,
                            "actor": payload.responder_name.strip(),
                            "action": f"Resolved Conflict ({cid})",
                            "detail": note.strip(),
                        }
                    )

    if payload.approve_sign_off:
        sign_note = payload.sign_off_note.strip() or "Approved deliverables scope and verified brief."
        prev_sign = doc.get("sign_off") or {}
        is_duplicate_sign = (
            doc.get("status") == "signed_off"
            and prev_sign.get("approved_by") == payload.responder_name.strip()
            and prev_sign.get("note") == sign_note
            and not combined_reply
            and not payload.contradiction_resolutions
        )
        if not is_duplicate_sign:
            doc["status"] = "signed_off"
            doc["sign_off"] = {
                "approved_by": payload.responder_name.strip(),
                "approved_at_utc": now_iso,
                "note": sign_note,
            }
            doc.setdefault("audit_trail", []).append(
                {
                    "timestamp": now_iso,
                    "actor": payload.responder_name.strip(),
                    "action": "Signed Off Brief",
                    "detail": sign_note,
                }
            )
    elif combined_reply or payload.contradiction_resolutions:
        if doc.get("status") != "signed_off":
            doc["status"] = "client_replied"

    if combined_reply:
        doc.setdefault("responses", []).append(
            {
                "responder_name": payload.responder_name.strip(),
                "submitted_at_utc": now_iso,
                "message": combined_reply,
                "resolved_questions_count": resolved_count,
                "clarity_after": current_analysis.clarity_score,
            }
        )

    doc["analysis"] = current_analysis.model_dump()
    saved = update_shared_brief(clean, doc)
    return saved


@app.get("/api/share/{token}/sync")
def sync_shared_brief(token: str) -> dict[str, object]:
    doc = get_shared_brief(token.strip())
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Share link not found.")
    return {
        "token": doc["token"],
        "status": doc["status"],
        "sign_off": doc.get("sign_off"),
        "responses_count": len(doc.get("responses", [])),
        "audit_trail": doc.get("audit_trail", []),
        "analysis": doc["analysis"],
        "storage": doc.get("storage", "sqlite_fallback"),
    }


# ---------------- Round 3 Improvement #3: Intake Webhooks & Sprint Sync ----------------

@app.post("/api/webhooks/intake")
def webhook_intake(payload: WebhookIntakeRequest, request: Request) -> dict[str, object]:
    clean_body = payload.body.strip()
    if len(clean_body) < 3:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Webhook message body is too short.")

    full_text = f"{payload.subject.strip()}. {clean_body}".strip() if payload.subject.strip() else clean_body
    analysis = analyze_project_request(
        raw_request=full_text,
        scrub_pii=payload.scrub_pii,
        channel_format="whatsapp" if payload.channel == "whatsapp" else "email",
        domain_override=payload.domain_override,
    )

    share_info = None
    if payload.auto_create_share_link:
        token = secrets.token_urlsafe(18)
        now_iso = datetime.now(timezone.utc).isoformat()
        base_url = str(request.base_url).rstrip("/")
        share_doc = {
            "token": token,
            "status": "awaiting_client",
            "client_name": payload.sender.strip() or "Client",
            "project_title": payload.subject.strip() or analysis.domain_assessment.domain_label,
            "builder_note": f"Auto-created from {payload.channel.upper()} intake webhook.",
            "analysis": analysis.model_dump(),
            "responses": [],
            "sign_off": None,
            "audit_trail": [
                {
                    "timestamp": now_iso,
                    "actor": f"{payload.channel.upper()} Webhook",
                    "action": "Brief Ingested & Share Link Generated",
                    "detail": f"From {payload.sender.strip() or 'Client'} ({analysis.clarity_score}% initial clarity).",
                }
            ],
        }
        create_shared_brief(token, share_doc)
        share_info = {"token": token, "share_path": f"/?share={token}", "share_url": f"{base_url}/?share={token}"}

    event = save_intake_event(
        {
            "channel": payload.channel,
            "sender": payload.sender.strip() or "Client",
            "subject": payload.subject.strip() or f"{payload.channel.title()} Project Request",
            "body_preview": clean_body[:200],
            "clarity_score": analysis.clarity_score,
            "domain": analysis.domain_assessment.domain_label,
            "share_path": share_info["share_path"] if share_info else None,
            "analysis": analysis.model_dump(),
        }
    )
    return {
        "ok": True,
        "event_id": event["id"],
        "storage": event["storage"],
        "share": share_info,
        "analysis": analysis.model_dump(),
    }


@app.get("/api/webhooks/intake")
def get_intake_events() -> dict[str, object]:
    return {"events": list_intake_events(limit=25)}


@app.post("/api/integrations/export")
def export_sprint_board(payload: IntegrationExportRequest) -> JSONResponse:
    bundle = build_integration_export(
        analysis=payload.analysis,
        target=payload.target,
        workspace_key=payload.workspace_key,
    )
    return JSONResponse(bundle)


@app.post("/api/integrations/push")
def push_sprint_board(payload: IntegrationPushRequest) -> JSONResponse:
    bundle = build_integration_export(
        analysis=payload.analysis,
        target=payload.target,
        workspace_key=payload.workspace_key,
    )
    try:
        result = push_outbound_webhook(payload.webhook_url, bundle["payload"])
        return JSONResponse({**result, "target": payload.target, "issue_count": bundle["issue_count"]})
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


# ---------------- User Saved Briefs (MongoDB Atlas / SQLite) ----------------

@app.get("/api/briefs")
def get_saved_briefs(authorization: str | None = Header(default=None)) -> dict[str, object]:
    user = get_session_user(_extract_bearer(authorization))
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in required to access saved briefs.")
    return {"briefs": list_user_briefs(user["id"])}


@app.post("/api/briefs")
def upsert_saved_brief(
    body: SaveBriefInput,
    authorization: str | None = Header(default=None),
) -> dict[str, object]:
    user = get_session_user(_extract_bearer(authorization))
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in required to save briefs.")
    saved = save_user_brief(user["id"], body.payload)
    return {"ok": True, "id": saved["id"], "storage": saved["storage"]}


@app.delete("/api/briefs/{brief_id}")
def remove_saved_brief(
    brief_id: str,
    authorization: str | None = Header(default=None),
) -> dict[str, object]:
    user = get_session_user(_extract_bearer(authorization))
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in required.")
    deleted = delete_user_brief(user["id"], brief_id)
    return {"ok": True, "deleted": deleted}


if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    DIST_ROOT = FRONTEND_DIST.resolve()
    assets_dir = DIST_ROOT / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API endpoint not found.")
        if full_path:
            try:
                candidate = (DIST_ROOT / full_path).resolve()
            except (OSError, ValueError):
                candidate = DIST_ROOT / "__invalid__"
            if candidate.is_relative_to(DIST_ROOT) and candidate.exists() and candidate.is_file():
                headers = None
                if full_path.startswith("auth-gallery/"):
                    headers = {"Cache-Control": "public, max-age=604800, immutable"}
                elif full_path.startswith("assets/"):
                    headers = {"Cache-Control": "public, max-age=31536000, immutable"}
                return FileResponse(candidate, headers=headers)
        return FileResponse(DIST_ROOT / "index.html", headers={"Cache-Control": "no-cache"})
