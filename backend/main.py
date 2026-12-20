from __future__ import annotations

from pathlib import Path
import re

from fastapi import FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.auth import (
    authenticate_user,
    get_session_user,
    register_user,
    revoke_session,
)
from backend.database import (
    delete_user_brief,
    init_database,
    list_user_briefs,
    log_audit_event,
    ping_database,
    save_user_brief,
)
from backend.domains import DOMAIN_PROFILES
from backend.engine import (
    analyze_follow_up_turn,
    analyze_project_request,
    compare_brief_revisions,
    export_markdown_brief,
    format_questions_bundle,
)
from backend.intelligence import export_handover_markdown
from backend.lexicon import AMBIGUITY_LEXICON, LEXICON_COUNT, SAMPLE_REQUESTS
from backend.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    ExportRequest,
    FollowUpRequest,
    SaveBriefInput,
    ScopeCompareRequest,
    UserLoginInput,
    UserRegisterInput,
)

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
init_database()

PROJECT_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"

app = FastAPI(
    title="BriefReady API — Team SVIDIA",
    description=(
        "Evidence-grounded client brief & ambiguity intelligence backend with "
        "MongoDB Atlas persistence, PBKDF2 auth sessions, and Two-Pass Verification Gate."
    ),
    version="2.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _extract_bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


@app.get("/api/health")
def health_check() -> dict[str, object]:
    db_status = ping_database()
    return {
        "status": "online",
        "service": "BriefReady Verifier Engine",
        "team": "SVIDIA",
        "round": "Round 2 — The Build",
        "lexicon_terms": LEXICON_COUNT,
        "samples_count": len(SAMPLE_REQUESTS),
        "database": db_status,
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
    return analyze_follow_up_turn(payload)


@app.post("/api/analyze/compare", response_model=AnalyzeResponse)
def compare_scope_endpoint(payload: ScopeCompareRequest) -> AnalyzeResponse:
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
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
