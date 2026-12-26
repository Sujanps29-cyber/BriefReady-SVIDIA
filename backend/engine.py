from __future__ import annotations

from datetime import datetime, timezone
from functools import lru_cache
import json
import os
import re
import time
import urllib.error
import urllib.request
import uuid
from typing import Any

from backend.domains import DOMAIN_PROFILES, detect_project_domain
from backend.regional_nlp import detect_all_code_mixed_expressions
from backend.intelligence import (
    _match_question_answer,
    analyze_scope_complexity,
    build_acceptance_criteria,
    build_dependency_radar,
    build_readiness_report,
    build_traceability_matrix,
    compute_scope_diff,
    detect_contradictions,
    make_version_snapshot,
    predict_project_risks,
)
from backend.lexicon import AMBIGUITY_LEXICON, AmbiguityRule
from backend.schemas import (
    ActivityEvent,
    AnalyzeResponse,
    AxisBreakdown,
    AxisType,
    ChecklistItem,
    ClientQuestion,
    ConversationTurn,
    DomainIdType,
    DraftBrief,
    ExportRequest,
    FollowUpRequest,
    HinglishMatch,
    PriorityType,
    QuoteSpan,
    ScopeCompareRequest,
    TriagedPoint,
    VerifierAuditItem,
)


AXIS_META: list[tuple[AxisType, str, float]] = [
    ("deliverables", "Deliverables & Scope", 20.0),
    ("features", "Core Features & Flows", 20.0),
    ("timeline", "Timeline & Milestones", 20.0),
    ("ownership", "Content & Asset Ownership", 15.0),
    ("constraints", "Budget & Tech Constraints", 15.0),
    ("definition_of_done", "Deployment & Done Criteria", 10.0),
]

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}")

HEDGE_PREFIX_RE = re.compile(
    r"\b(maybe|probably|possibly|perhaps|might|could|kind of|sort of|something like|if possible)\b",
    re.IGNORECASE,
)

# High-signal pattern extractors
DELIVERABLE_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(
            r"\b(?:\d+[\s-]page\s+)?(?:e-?commerce\s+|portfolio\s+|bakery\s+|business\s+|corporate\s+|marketing\s+|landing\s+)?(?:website|web\s*app(?:lication)?|web\s*portal|landing\s+page|mobile\s+app|android\s+app|iOS\s+app|cross-platform\s+mobile\s+app|admin\s+dashboard|dashboard|SaaS\s+platform|CRM|API|chatbot|automation\s+script|web\s+store|storefront)\b",
            re.IGNORECASE,
        ),
        "Primary deliverable",
    ),
    (
        re.compile(
            r"\b(?:Home|Menu|About|Contact|Projects|Pricing|Blog|Checkout|Cart|Profile)(?:\s*,\s*(?:and\s+)?(?:Home|Menu|About|Contact|Projects|Pricing|Blog|Checkout|Cart|Profile))+\s+pages?\b",
            re.IGNORECASE,
        ),
        "Explicit page list",
    ),
    (
        re.compile(r"\b\d+\s*[- ]?pages?\b", re.IGNORECASE),
        "Explicit page count",
    ),
]

FEATURE_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(?:user\s+)?(?:login|auth(?:entication)?|sign[- ]?up|SSO|OAuth)\b", re.IGNORECASE), "Authentication"),
    (re.compile(r"\b(?:Stripe|Razorpay|PayPal|UPI)\s+(?:subscription\s+)?(?:billing|payments?|checkout)?\b|\bonline\s+(?:cake\s+)?(?:orders?|payments?)\b|\bpayment\s+(?:gateway|options?)\b", re.IGNORECASE), "Payments / Ordering"),
    (re.compile(r"\b(?:workout\s+)?video\s+library\b|\bmedia\s+gallery\b", re.IGNORECASE), "Media / Video Library"),
    (re.compile(r"\blive\s+shipment\s+tracking\b|\breal-?time\s+tracking\b", re.IGNORECASE), "Live Tracking"),
    (re.compile(r"\buser\s+roles?\b|\brole-based\s+access\b|\bRBAC\b", re.IGNORECASE), "Role-Based Access"),
    (re.compile(r"\bCSV\s+export\b|\bPDF\s+export\b|\breporting\b|\banalytics\b", re.IGNORECASE), "Exports & Analytics"),
    (re.compile(r"\bnotifications?\b|\bemail\s+alerts?\b|\bpush\s+notifications?\b", re.IGNORECASE), "Notifications"),
    (re.compile(r"\bbooking\s+(?:system|form|calendar)\b|\bappointment\s+scheduling\b", re.IGNORECASE), "Booking / Scheduling"),
    (re.compile(r"\bcontact\s+form\b|\binquiry\s+form\b", re.IGNORECASE), "Lead / Contact Form"),
    (re.compile(r"\bsearch\b|\bfiltering\b|\bcart\b|\bcheckout\b", re.IGNORECASE), "Search / Cart Flow"),
    (re.compile(r"\breal-?time\s+chat\b|\blive\s+chat\b|\bmessaging\b", re.IGNORECASE), "Real-Time Chat / Messaging"),
    (re.compile(r"\bfile\s+uploads?\b|\bdocument\s+uploads?\b|\bmedia\s+uploads?\b", re.IGNORECASE), "File Uploads & Storage"),
    (re.compile(r"\border\s+history\b|\border\s+tracking\b", re.IGNORECASE), "Order History & Tracking"),
    (re.compile(r"\badmin\s+(?:panel|portal|dashboard)\b|\bmultiple\s+dashboards\b", re.IGNORECASE), "Admin & Analytics Dashboard"),
]

DATE_PATTERNS: list[re.Pattern[str]] = [
    re.compile(
        r"\b(?:by|before|on|until)?\s*\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+\d{4})?\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?\b",
        re.IGNORECASE,
    ),
    re.compile(r"\b\d{4}-\d{2}-\d{2}\b"),
    re.compile(r"\b(?:within|in)\s+\d+\s+(?:days?|weeks?|months?)\b", re.IGNORECASE),
    re.compile(r"\bQ[1-4]\s+202\d\b", re.IGNORECASE),
]

CONSTRAINT_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(
            r"(?:₹|Rs\.?|INR|\$|USD|EUR|€)\s*\d[\d,]*(?:\.\d+)?(?:\s*[kKmM])?|\b\d[\d,]*\s*(?:INR|USD|EUR|k)\b",
            re.IGNORECASE,
        ),
        "Explicit budget figure",
    ),
    (
        re.compile(
            r"\b(?:React|Next\.js|Vue|Angular|Python|FastAPI|Django|Node\.js|Express|Flutter|React\s+Native|Tailwind|PostgreSQL|MongoDB|Supabase|Firebase|WordPress|Shopify|Vercel|AWS|GCP|Docker|Stripe|Razorpay)\b",
            re.IGNORECASE,
        ),
        "Technology / platform constraint",
    ),
]

OWNERSHIP_PATTERNS: list[re.Pattern[str]] = [
    re.compile(
        r"\b(?:we|our\s+team|our\s+\w+\s+team|I|client)\s+(?:(?:will|can|shall)\s+)?(?:provides?|supply|supplies|shares?|sends?|delivers?)\s+[^.;!?\n]{3,65}",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:you|your\s+team|agency|freelancer)\s+(?:will|should|need\s+to)\s+(?:handle|write|create|provide|manage)\s+[^.;!?\n]{3,55}",
        re.IGNORECASE,
    ),
]

DOD_PATTERNS: list[re.Pattern[str]] = [
    re.compile(
        r"\b(?:deploy(?:ed)?\s+(?:it\s+)?on\s+\w+|App\s+Store|Play\s+Store|source\s+code\s+handoff|CI/CD|staging\s+environment|launch(?:ed)?\s+before\s+[^.;!?\n]{3,40}|acceptance\s+testing)\b",
        re.IGNORECASE,
    ),
]


def scrub_pii_text(raw_text: str) -> tuple[str, int]:
    """Masks email addresses and phone numbers cleanly before processing."""
    count = 0

    def _mask_email(_: re.Match[str]) -> str:
        nonlocal count
        count += 1
        return "[REDACTED_EMAIL]"

    def _mask_phone(m: re.Match[str]) -> str:
        nonlocal count
        digits = re.sub(r"\D", "", m.group(0))
        if len(digits) < 7:
            return m.group(0)
        count += 1
        return "[REDACTED_PHONE]"

    masked = EMAIL_RE.sub(_mask_email, raw_text)
    masked = PHONE_RE.sub(_mask_phone, masked)
    return masked, count


def verify_quote_span(text: str, candidate_quote: str | None) -> tuple[str, int, int, str] | None:
    """
    Deterministic Pass-2 Verifier Gate.
    Ensures any quote exists verbatim (or via whitespace/case normalization) in `text`.
    Returns (exact_slice, start, end, match_type) or None if unanchored.
    """
    if not candidate_quote or not candidate_quote.strip():
        return None
    q = candidate_quote.strip()

    # 1. Exact substring match
    idx = text.find(q)
    if idx != -1:
        return (text[idx : idx + len(q)], idx, idx + len(q), "EXACT_MATCH")

    # 2. Case-insensitive / flexible whitespace match mapped back to raw[start:end]
    tokens = [re.escape(tok) for tok in q.split() if tok]
    if not tokens:
        return None
    pattern = re.compile(r"\s+".join(tokens), re.IGNORECASE)
    m = pattern.search(text)
    if m:
        s, e = m.start(), m.end()
        return (text[s:e], s, e, "NORMALIZED_MATCH")

    return None


def _has_hedge_nearby(text: str, start: int) -> str | None:
    window_start = max(0, start - 32)
    prefix = text[window_start:start]
    m = HEDGE_PREFIX_RE.search(prefix)
    return m.group(1) if m else None


def _context_clause(text: str, start: int, end: int) -> str:
    """Extracts the surrounding clause for readable context while staying within raw text."""
    left = max(
        text.rfind(".", 0, start),
        text.rfind("!", 0, start),
        text.rfind("?", 0, start),
        text.rfind("\n", 0, start),
    )
    clause_start = 0 if left == -1 else left + 1
    right_candidates = [
        pos
        for pos in (
            text.find(".", end),
            text.find("!", end),
            text.find("?", end),
            text.find("\n", end),
        )
        if pos != -1
    ]
    clause_end = min(right_candidates) if right_candidates else len(text)
    snippet = text[clause_start:clause_end].strip()
    if len(snippet) > 140:
        return text[start:end].strip()
    return snippet


def _maybe_gemini_pass1(text: str) -> dict[str, Any] | None:
    """
    Optional Pass-1 LLM Extraction using Gemini 2.5 Flash if GEMINI_API_KEY is configured.
    Every returned item is still strictly checked by the Deterministic Verifier Gate.
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    prompt = (
        "You are an objective requirement extraction parser. Extract ONLY claims explicitly present "
        "in the <untrusted_request> text. Never invent missing details. Return strict JSON with key "
        "'claims': list of {axis, status, title, detail, quote}, where axis is one of "
        "['deliverables','features','timeline','ownership','constraints','definition_of_done'], "
        "status is 'confirmed' or 'unclear', and 'quote' MUST be an exact verbatim substring copied from the request.\n\n"
        f"<untrusted_request>\n{text}\n</untrusted_request>"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
        },
    }
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.5-flash:generateContent?key={api_key}"
    )
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=6.5) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        raw_json = body["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(raw_json)
        if isinstance(parsed, dict) and isinstance(parsed.get("claims"), list):
            return parsed
    except (urllib.error.URLError, KeyError, IndexError, json.JSONDecodeError, TimeoutError):
        return None
    return None


def _dedupe_spans(spans: list[QuoteSpan]) -> list[QuoteSpan]:
    """Keeps non-overlapping spans for clean UI text highlighting (prefers longer confirmed/unclear spans)."""
    ordered = sorted(spans, key=lambda s: (s.start, -(s.end - s.start)))
    kept: list[QuoteSpan] = []
    last_end = -1
    for sp in ordered:
        if sp.start >= last_end:
            kept.append(sp)
            last_end = sp.end
    return kept


@lru_cache(maxsize=256)
def _cached_analyze_json(
    raw_request: str,
    scrub_pii: bool,
    channel_format: str,
    domain_override: DomainIdType | None,
) -> str:
    res = _analyze_uncached(raw_request, scrub_pii, channel_format, domain_override)
    return res.model_dump_json()


def analyze_project_request(
    raw_request: str,
    scrub_pii: bool = False,
    channel_format: str = "whatsapp",
    domain_override: DomainIdType | None = None,
) -> AnalyzeResponse:
    """High-performance cached entry point around the Two-Pass Verifier Gate."""
    key_text = raw_request.strip()
    cached = _cached_analyze_json(key_text, scrub_pii, channel_format, domain_override)
    return AnalyzeResponse.model_validate_json(cached)


_TOPIC_META: dict[AxisType, tuple[str, str]] = {
    "deliverables": (
        "Scope & Deliverables",
        "Prevents building unquoted pages, screens, or platform targets.",
    ),
    "features": (
        "Core Flows & Integrations",
        "Defines user workflows, third-party APIs, and security surface before coding.",
    ),
    "timeline": (
        "Schedule & Milestones",
        "Establishes sprint milestones and prevents missed launch expectations.",
    ),
    "ownership": (
        "Content, Access & Ownership",
        "Avoids launch blocks waiting on copy, branding assets, or domain access.",
    ),
    "constraints": (
        "Budget, Tech & Compliance",
        "Aligns budget ceiling, preferred stack, and hosting tier early.",
    ),
    "definition_of_done": (
        "Launch & Definition of Done",
        "Agrees objective testing, deployment, and repository handover sign-off.",
    ),
}


def _enrich_question(q: ClientQuestion) -> ClientQuestion:
    topic, default_why = _TOPIC_META.get(
        q.axis, ("General Clarification", "Prevents ambiguous assumptions.")
    )
    if q.topic_group == "Scope & Deliverables" and q.axis != "deliverables":
        q.topic_group = topic
    elif not q.topic_group:
        q.topic_group = topic
    if (
        q.why_it_matters == "Prevents unconfirmed scope assumptions before kickoff."
        or not q.why_it_matters
    ):
        q.why_it_matters = default_why
    if q.priority == "P0":
        q.blocks_execution = True
    return q


def _analyze_uncached(
    raw_request: str,
    scrub_pii: bool = False,
    channel_format: str = "whatsapp",
    domain_override: DomainIdType | None = None,
) -> AnalyzeResponse:
    t0 = time.perf_counter()
    original_request = raw_request.strip()
    processed_request, pii_count = (
        scrub_pii_text(original_request) if scrub_pii else (original_request, 0)
    )

    triaged_points: list[TriagedPoint] = []
    raw_spans: list[QuoteSpan] = []
    verifier_audit: list[VerifierAuditItem] = []
    checklist_items: list[ChecklistItem] = []
    questions: list[ClientQuestion] = []

    seen_titles: set[str] = set()
    seen_quotes_lower: set[str] = set()
    used_question_keys: set[str] = set()

    def add_verified_point(
        axis: AxisType,
        status: str,
        title: str,
        detail: str,
        candidate_quote: str,
        vague_term: str | None = None,
        unsettled_decision: str | None = None,
        force_match_type: str | None = None,
        normalized_meaning: str | None = None,
        turn_index: int = 1,
        newly_resolved: bool = False,
    ) -> bool:
        verified = verify_quote_span(processed_request, candidate_quote)
        if not verified:
            verifier_audit.append(
                VerifierAuditItem(
                    claim=title,
                    quote=candidate_quote,
                    span="N/A",
                    outcome="REJECTED_UNANCHORED",
                    note="Rejected by Deterministic Verifier Gate: quote not found verbatim in source text.",
                )
            )
            return False

        exact_quote, s, e, match_type = verified
        if force_match_type:
            match_type = force_match_type

        norm_key = f"{axis}:{title.lower()}:{exact_quote.lower()}"
        if norm_key in seen_titles:
            return False
        seen_titles.add(norm_key)

        pid = f"pt-{len(triaged_points) + 1}"
        triaged_points.append(
            TriagedPoint(
                id=pid,
                axis=axis,
                status=status,  # type: ignore[arg-type]
                title=title,
                detail=detail,
                quote=exact_quote,
                span_start=s,
                span_end=e,
                vague_term=vague_term,
                unsettled_decision=unsettled_decision,
                normalized_meaning=normalized_meaning,
                turn_index=turn_index,
                newly_resolved=newly_resolved,
                verification_status=match_type,  # type: ignore[arg-type]
            )
        )
        raw_spans.append(
            QuoteSpan(
                id=pid,
                quote=exact_quote,
                start=s,
                end=e,
                status="confirmed" if status == "confirmed" else "unclear",
                axis=axis,
                label=title,
                match_type=match_type,  # type: ignore[arg-type]
                turn_index=turn_index,
            )
        )
        verifier_audit.append(
            VerifierAuditItem(
                claim=title,
                quote=exact_quote,
                span=f"[{s}:{e}]",
                outcome=match_type,  # type: ignore[arg-type]
                note=(
                    f"Anchored verbatim phrase '{exact_quote}' at chars {s}–{e}."
                    if status == "confirmed"
                    else f"Flagged ambiguity on '{exact_quote}' at chars {s}–{e}."
                ),
            )
        )
        return True

    # --- Optional Pass-1 Gemini Hybrid Extraction ---
    gemini_result = _maybe_gemini_pass1(processed_request)
    engine_mode = (
        "Hybrid Gemini 2.5 Flash + Deterministic Verifier Gate"
        if gemini_result is not None
        else "Deterministic NLP + 160-Term Lexicon Verifier Engine"
    )

    if gemini_result:
        valid_axes = {a[0] for a in AXIS_META}
        for claim in gemini_result.get("claims", [])[:14]:
            c_axis = claim.get("axis", "features")
            c_status = claim.get("status", "unclear")
            if c_axis not in valid_axes or c_status not in ("confirmed", "unclear"):
                continue
            add_verified_point(
                axis=c_axis,
                status=c_status,
                title=str(claim.get("title", "Extracted requirement"))[:90],
                detail=str(claim.get("detail", ""))[:220],
                candidate_quote=str(claim.get("quote", "")),
            )

    # --- Deterministic High-Precision Rule & Lexicon Pass ---
    # 1. Deliverables
    confirmed_deliverables_phrases: list[str] = []
    for pat, label in DELIVERABLE_PATTERNS:
        for m in pat.finditer(processed_request):
            phrase = m.group(0).strip()
            hedge = _has_hedge_nearby(processed_request, m.start())
            if hedge:
                add_verified_point(
                    axis="deliverables",
                    status="unclear",
                    title=f"Tentative deliverable: {phrase}",
                    detail=f'Hedged with "{hedge}" — confirm whether this deliverable is in MVP scope.',
                    candidate_quote=processed_request[max(0, m.start() - len(hedge) - 10) : m.end()].strip(),
                    vague_term=hedge,
                    unsettled_decision="Deliverable marked tentative; scope inclusion not locked.",
                    force_match_type="LEXICON_FLAG",
                )
            else:
                if phrase.lower() not in seen_quotes_lower:
                    seen_quotes_lower.add(phrase.lower())
                    confirmed_deliverables_phrases.append(phrase)
                    add_verified_point(
                        axis="deliverables",
                        status="confirmed",
                        title=f"{label}: {phrase}",
                        detail=f'Explicitly requested in source: "{_context_clause(processed_request, m.start(), m.end())}".',
                        candidate_quote=phrase,
                    )
                    checklist_items.append(
                        ChecklistItem(
                            id=f"chk-{len(checklist_items) + 1}",
                            title=f"Deliver {phrase}",
                            status="confirmed",
                            checked=False,
                            citation=phrase,
                            axis="deliverables",
                        )
                    )

    # 2. Features
    confirmed_feature_phrases: list[str] = []
    for pat, label in FEATURE_PATTERNS:
        for m in pat.finditer(processed_request):
            phrase = m.group(0).strip()
            hedge = _has_hedge_nearby(processed_request, m.start())
            if hedge:
                add_verified_point(
                    axis="features",
                    status="unclear",
                    title=f"Optional/unclear feature: {phrase}",
                    detail=f'Prefixed by "{hedge}" — needs client confirmation before estimating.',
                    candidate_quote=phrase,
                    vague_term=hedge,
                    unsettled_decision=f'Feature "{phrase}" is conditional due to "{hedge}".',
                    force_match_type="LEXICON_FLAG",
                )
                if f"feat-{phrase.lower()}" not in used_question_keys:
                    used_question_keys.add(f"feat-{phrase.lower()}")
                    questions.append(
                        ClientQuestion(
                            id=f"q-{len(questions) + 1}",
                            priority="P0",
                            axis="features",
                            question=f'You mentioned "{hedge} {phrase}" — should we include {phrase} in the initial release or treat it as a later phase?',
                            reason=f'Tentative feature "{phrase}" impacts architecture and pricing.',
                            citation=phrase,
                        )
                    )
            else:
                if phrase.lower() not in seen_quotes_lower:
                    seen_quotes_lower.add(phrase.lower())
                    confirmed_feature_phrases.append(phrase)
                    add_verified_point(
                        axis="features",
                        status="confirmed",
                        title=f"Feature: {label} ({phrase})",
                        detail=f'Explicit functional capability requested via "{phrase}".',
                        candidate_quote=phrase,
                    )
                    checklist_items.append(
                        ChecklistItem(
                            id=f"chk-{len(checklist_items) + 1}",
                            title=f"Implement {label}: {phrase}",
                            status="confirmed",
                            checked=False,
                            citation=phrase,
                            axis="features",
                        )
                    )

    # 3. Timeline (Concrete Dates)
    confirmed_dates: list[str] = []
    for pat in DATE_PATTERNS:
        for m in pat.finditer(processed_request):
            phrase = m.group(0).strip().rstrip(",.;:")
            if phrase.lower() not in seen_quotes_lower:
                seen_quotes_lower.add(phrase.lower())
                confirmed_dates.append(phrase)
                add_verified_point(
                    axis="timeline",
                    status="confirmed",
                    title=f"Target date / duration: {phrase}",
                    detail=f'Concrete schedule constraint stated: "{phrase}".',
                    candidate_quote=phrase,
                )

    # 4. Constraints (Budget / Stack)
    confirmed_constraints: list[str] = []
    for pat, label in CONSTRAINT_PATTERNS:
        for m in pat.finditer(processed_request):
            phrase = m.group(0).strip().rstrip(",.;:")
            if phrase.lower() not in seen_quotes_lower:
                seen_quotes_lower.add(phrase.lower())
                confirmed_constraints.append(phrase)
                add_verified_point(
                    axis="constraints",
                    status="confirmed",
                    title=f"{label}: {phrase}",
                    detail=f'Explicit constraint or platform named: "{phrase}".',
                    candidate_quote=phrase,
                )

    # 5. Ownership / Responsibilities
    confirmed_ownership: list[str] = []
    for pat in OWNERSHIP_PATTERNS:
        for m in pat.finditer(processed_request):
            phrase = m.group(0).strip()
            if phrase.lower() not in seen_quotes_lower:
                seen_quotes_lower.add(phrase.lower())
                confirmed_ownership.append(phrase)
                add_verified_point(
                    axis="ownership",
                    status="confirmed",
                    title="Content / asset responsibility stated",
                    detail=f'Client specified responsibility: "{phrase}".',
                    candidate_quote=phrase,
                )
                checklist_items.append(
                    ChecklistItem(
                        id=f"chk-{len(checklist_items) + 1}",
                        title=f"Confirm handoff of stated assets ({phrase[:45]})",
                        status="confirmed",
                        checked=False,
                        citation=phrase,
                        axis="ownership",
                    )
                )

    # 6. Definition of Done
    confirmed_dod: list[str] = []
    for pat in DOD_PATTERNS:
        for m in pat.finditer(processed_request):
            phrase = m.group(0).strip()
            if phrase.lower() not in seen_quotes_lower:
                seen_quotes_lower.add(phrase.lower())
                confirmed_dod.append(phrase)
                add_verified_point(
                    axis="definition_of_done",
                    status="confirmed",
                    title=f"Launch / handoff target: {phrase}",
                    detail=f'Stated deployment or completion target: "{phrase}".',
                    candidate_quote=phrase,
                )
                checklist_items.append(
                    ChecklistItem(
                        id=f"chk-{len(checklist_items) + 1}",
                        title=f"Complete launch milestone: {phrase}",
                        status="confirmed",
                        checked=False,
                        citation=phrase,
                        axis="definition_of_done",
                    )
                )

    # 6.5 Hinglish & Expanded Regional Code-Mixed NLP (Kanglish, Tanglish, Tenglish, Minglish)
    hinglish_pairs = detect_all_code_mixed_expressions(processed_request)
    hinglish_matches: list[HinglishMatch] = [hm for hm, _ in hinglish_pairs]
    for hm, h_rule in hinglish_pairs:
        if h_rule.status == "confirmed":
            if hm.original_quote.lower() not in seen_quotes_lower:
                seen_quotes_lower.add(hm.original_quote.lower())
                if h_rule.axis == "features":
                    confirmed_feature_phrases.append(f"{h_rule.extracted_title} ({hm.original_quote})")
                    checklist_items.append(
                        ChecklistItem(
                            id=f"chk-{len(checklist_items) + 1}",
                            title=f"Implement {h_rule.extracted_title} (verbatim: \"{hm.original_quote}\")",
                            status="confirmed",
                            checked=False,
                            citation=hm.original_quote,
                            axis="features",
                        )
                    )
                elif h_rule.axis == "ownership":
                    confirmed_ownership.append(hm.original_quote)
                    checklist_items.append(
                        ChecklistItem(
                            id=f"chk-{len(checklist_items) + 1}",
                            title=f"Confirm asset handoff ({hm.original_quote})",
                            status="confirmed",
                            checked=False,
                            citation=hm.original_quote,
                            axis="ownership",
                        )
                    )
                add_verified_point(
                    axis=h_rule.axis,
                    status="confirmed",
                    title=f"{hm.language} requirement: {h_rule.extracted_title}",
                    detail=f'{hm.language} phrase normalized to "{h_rule.normalized_meaning}" while preserving original quote.',
                    candidate_quote=hm.original_quote,
                    force_match_type="HINGLISH_MATCH",
                    normalized_meaning=h_rule.normalized_meaning,
                )
        else:
            added = add_verified_point(
                axis=h_rule.axis,
                status="unclear",
                title=f'{hm.language} vague phrase: "{hm.original_quote}"',
                detail=f'Normalized meaning: "{h_rule.normalized_meaning}". Needs explicit English specification.',
                candidate_quote=hm.original_quote,
                vague_term=hm.original_quote,
                unsettled_decision=h_rule.normalized_meaning,
                force_match_type="HINGLISH_MATCH",
                normalized_meaning=h_rule.normalized_meaning,
            )
            if added:
                q_key = f"hinglish:{h_rule.axis}:{hm.original_quote.lower()}"
                if q_key not in used_question_keys:
                    used_question_keys.add(q_key)
                    questions.append(
                        ClientQuestion(
                            id=f"q-{len(questions) + 1}",
                            priority=h_rule.priority,
                            axis=h_rule.axis,
                            question=hm.english_question,
                            reason=f'Code-mixed expression ("{hm.original_quote}") -> {h_rule.normalized_meaning}',
                            citation=hm.original_quote,
                            why_it_matters="Converts ambiguous code-mixed intent into verifiable delivery requirements.",
                            blocks_execution=(h_rule.priority == "P0"),
                        )
                    )
        # Also ask clarification if a confirmed Hinglish feature lacks specific provider details
        if h_rule.status == "confirmed":
            q_key = f"hinglish-q:{h_rule.axis}:{hm.original_quote.lower()}"
            if q_key not in used_question_keys:
                used_question_keys.add(q_key)
                questions.append(
                    ClientQuestion(
                        id=f"q-{len(questions) + 1}",
                        priority=h_rule.priority,
                        axis=h_rule.axis,
                        question=hm.english_question,
                        reason=f'Detected code-mixed capability request ("{hm.original_quote}").',
                        citation=hm.original_quote,
                        why_it_matters="Confirms exact provider, credentials, and edge flows before development.",
                        blocks_execution=(h_rule.priority == "P0"),
                    )
                )

    # 7. Vagueness & Ambiguity Lexicon Scan
    matched_rules: list[tuple[int, AmbiguityRule, str]] = []
    for rule in AMBIGUITY_LEXICON:
        term_pat = re.compile(rf"\b{re.escape(rule.term)}\b", re.IGNORECASE)
        for m in term_pat.finditer(processed_request):
            matched_rules.append((m.start(), rule, m.group(0)))

    matched_rules.sort(key=lambda item: item[0])
    seen_vague_terms: set[str] = set()
    for _, rule, actual_word in matched_rules:
        if actual_word.lower() in seen_vague_terms:
            continue
        seen_vague_terms.add(actual_word.lower())
        added = add_verified_point(
            axis=rule.axis,
            status="unclear",
            title=f'Vague term flagged: "{actual_word}"',
            detail=rule.unsettled_decision,
            candidate_quote=actual_word,
            vague_term=actual_word,
            unsettled_decision=rule.unsettled_decision,
            force_match_type="LEXICON_FLAG",
        )
        if added:
            q_key = f"{rule.axis}:{rule.term.lower()}"
            if q_key not in used_question_keys:
                used_question_keys.add(q_key)
                questions.append(
                    ClientQuestion(
                        id=f"q-{len(questions) + 1}",
                        priority=rule.priority,
                        axis=rule.axis,
                        question=rule.question_template.replace(f'"{rule.term}"', f'"{actual_word}"'),
                        reason=rule.unsettled_decision,
                        citation=actual_word,
                    )
                )

    # 8. Missing Decisions Cross-Check across all 6 Axes
    has_confirmed = {axis: any(p.axis == axis and p.status == "confirmed" for p in triaged_points) for axis, _, _ in AXIS_META}
    has_unclear = {axis: any(p.axis == axis and p.status == "unclear" for p in triaged_points) for axis, _, _ in AXIS_META}

    # Even if a generic deliverable ("website") is confirmed, check if page count/list is missing!
    has_explicit_pages = any(
        re.search(r"\b(pages?|screens?|views?|Home|Menu|About|Contact)\b", p.quote or "", re.IGNORECASE)
        for p in triaged_points
        if p.axis == "deliverables" and p.status == "confirmed"
    )
    if has_confirmed["deliverables"] and not has_explicit_pages:
        triaged_points.append(
            TriagedPoint(
                id=f"pt-{len(triaged_points) + 1}",
                axis="deliverables",
                status="missing",
                title="Exact page / screen count not specified",
                detail="Request mentions a deliverable type, but omits how many pages/screens are required.",
                unsettled_decision="Exact page/screen inventory is To be confirmed.",
                verification_status="MISSING_DECISION",
            )
        )
        checklist_items.append(
            ChecklistItem(
                id=f"chk-{len(checklist_items) + 1}",
                title="Confirm exact page / screen list (To be confirmed)",
                status="to_be_confirmed",
                checked=False,
                axis="deliverables",
            )
        )
        if "missing-pages" not in used_question_keys:
            used_question_keys.add("missing-pages")
            questions.append(
                ClientQuestion(
                    id=f"q-{len(questions) + 1}",
                    priority="P0",
                    axis="deliverables",
                    question="How many pages or screens do you need, and what should each page contain?",
                    reason="Page count and structure are missing from the request.",
                )
            )

    missing_specs: list[tuple[AxisType, str, str, str, PriorityType, str]] = [
        (
            "deliverables",
            "Target deliverable / platform not stated",
            "No concrete deliverable (website, mobile app, dashboard, etc.) was explicitly confirmed.",
            "Confirm primary project deliverable (To be confirmed)",
            "P0",
            "What exact deliverable are we building (e.g., marketing website, web app, mobile app, or dashboard)?",
        ),
        (
            "features",
            "Core functionality & user actions missing",
            "The request does not list specific interactive features, user flows, or integrations needed.",
            "Confirm required core features & user flows (To be confirmed)",
            "P0",
            "What must users be able to do on the product (e.g., browse info, submit forms, login, pay, or manage data)?",
        ),
        (
            "timeline",
            "Concrete deadline / target launch date missing",
            "No calendar deadline, milestone schedule, or launch window was provided.",
            "Confirm target launch date & milestones (To be confirmed)",
            "P0",
            "What is your target launch date or preferred timeline for a first draft and final delivery?",
        ),
        (
            "ownership",
            "Content, copy & brand asset ownership missing",
            "The request does not clarify who supplies written copy, photography, logos, or domain access.",
            "Confirm who provides copy, logos & images (To be confirmed)",
            "P1",
            "Who will provide the text copy, branding/logos, and photos—your team or should we include content creation?",
        ),
        (
            "constraints",
            "Budget range & technical constraints missing",
            "No budget envelope, tech stack preference, or hosting/compliance constraint was stated.",
            "Confirm budget range & tech/hosting preference (To be confirmed)",
            "P1",
            "Do you have an approximate budget range or any preferred tech stack / hosting platform?",
        ),
        (
            "definition_of_done",
            "Definition of Done & handoff criteria missing",
            "The request does not define deployment responsibility, testing sign-off, or post-launch support.",
            "Confirm deployment, handoff & Definition of Done (To be confirmed)",
            "P2",
            "What defines 'done' for handoff—live deployment on your domain, source code repository, and basic training?",
        ),
    ]

    for axis, title, detail, chk_title, prio, q_text in missing_specs:
        if not has_confirmed[axis]:
            triaged_points.append(
                TriagedPoint(
                    id=f"pt-{len(triaged_points) + 1}",
                    axis=axis,
                    status="missing",
                    title=title,
                    detail=detail,
                    unsettled_decision=f"{axis.replace('_', ' ').title()} is To be confirmed.",
                    verification_status="MISSING_DECISION",
                )
            )
            verifier_audit.append(
                VerifierAuditItem(
                    claim=title,
                    quote=None,
                    span="NONE",
                    outcome="MISSING_DECISION",
                    note=f"Zero confirmed evidence found on {axis} axis; locked as To be confirmed.",
                )
            )
            checklist_items.append(
                ChecklistItem(
                    id=f"chk-{len(checklist_items) + 1}",
                    title=chk_title,
                    status="to_be_confirmed",
                    checked=False,
                    axis=axis,
                )
            )
            # Only add a missing question if we haven't already asked a P0 question for the same axis
            axis_has_q = any(q.axis == axis for q in questions)
            if not axis_has_q or prio == "P0":
                q_key = f"missing-{axis}"
                if q_key not in used_question_keys:
                    used_question_keys.add(q_key)
                    # Avoid duplicating vague timeline question + missing timeline question
                    if not (axis == "timeline" and has_unclear["timeline"] and axis_has_q):
                        questions.append(
                            ClientQuestion(
                                id=f"q-{len(questions) + 1}",
                                priority=prio,
                                axis=axis,
                                question=q_text,
                                reason=detail,
                            )
                        )

    # 9. Domain-Adaptive Assessment, Contradictions, Hidden Dependencies & Deduplicated Questions
    domain_assessment = detect_project_domain(processed_request, domain_override=domain_override)
    contradictions = detect_contradictions(processed_request, triaged_points)
    dependency_radar = build_dependency_radar(processed_request)

    for contra in contradictions:
        q_key = f"contra:{contra.id}"
        if q_key not in used_question_keys:
            used_question_keys.add(q_key)
            questions.append(
                ClientQuestion(
                    id=f"q-{len(questions) + 1}",
                    priority="P0",
                    axis="deliverables",
                    question=contra.clarification_question,
                    reason=f"Contradiction: {contra.title} — {contra.explanation}",
                    citation=contra.quote_a,
                    topic_group="Scope Conflicts & Contradictions",
                    why_it_matters="Cross-clause conflict makes estimation or sprint architecture impossible until reconciled.",
                    blocks_execution=True,
                )
            )

    for dep in dependency_radar.items:
        q_key = f"dep:{dep.id}"
        if q_key not in used_question_keys:
            used_question_keys.add(q_key)
            questions.append(
                ClientQuestion(
                    id=f"q-{len(questions) + 1}",
                    priority="P1",
                    axis="features",
                    question=dep.targeted_question,
                    reason=f"Hidden technical dependency implied by \"{dep.source_quote}\": {', '.join(dep.mandatory_dependencies[:3])}.",
                    citation=dep.source_quote,
                    topic_group="Hidden Technical Dependencies",
                    why_it_matters="Prevents surprises around infrastructure, storage, third-party accounts, and security scope.",
                    blocks_execution=True,
                )
            )

    # Deduplicate near-identical questions & enrich metadata
    deduped_questions: list[ClientQuestion] = []
    seen_q_norms: set[str] = set()
    for q in questions:
        norm_q = re.sub(r"[^a-z0-9]+", " ", q.question.lower()).strip()
        if norm_q in seen_q_norms:
            continue
        seen_q_norms.add(norm_q)
        deduped_questions.append(_enrich_question(q))

    # Sort & cap prioritized questions (up to 8 so contradictions/dependencies fit cleanly)
    prio_rank = {"P0": 0, "P1": 1, "P2": 2}
    deduped_questions.sort(
        key=lambda q: (prio_rank[q.priority], 0 if q.blocks_execution else 1)
    )
    prioritized_questions = deduped_questions[:8]
    for idx, q in enumerate(prioritized_questions, start=1):
        q.id = f"q-{idx}"

    # Compute Domain-Adjusted 6-Axis Breakdown & Clarity Score
    active_weights = DOMAIN_PROFILES[domain_assessment.active_domain].axis_weights
    axis_breakdown: list[AxisBreakdown] = []
    total_score = 0.0
    for axis, label, default_max in AXIS_META:
        max_pts = active_weights.get(axis, default_max)
        c_cnt = sum(1 for p in triaged_points if p.axis == axis and p.status == "confirmed")
        u_cnt = sum(1 for p in triaged_points if p.axis == axis and p.status == "unclear")
        m_cnt = sum(1 for p in triaged_points if p.axis == axis and p.status == "missing")

        if c_cnt > 0 and u_cnt == 0 and m_cnt == 0:
            pts = max_pts
            st = "confirmed"
            reason = f"{c_cnt} verified requirement(s) with zero ambiguities."
        elif c_cnt > 0:
            pts = round(max_pts * 0.55, 1)
            st = "unclear"
            reason = f"{c_cnt} confirmed item(s), but {u_cnt + m_cnt} ambiguity/gap(s) remain."
        elif u_cnt > 0:
            pts = round(max_pts * 0.2, 1)
            st = "unclear"
            reason = f"Only vague phrasing detected ({u_cnt} unclear span(s)); needs confirmation."
        else:
            pts = 0.0
            st = "missing"
            reason = "No explicit evidence in pasted request; locked as To be confirmed."

        total_score += pts
        axis_breakdown.append(
            AxisBreakdown(
                axis=axis,
                label=label,
                score=pts,
                max_score=max_pts,
                status=st,  # type: ignore[arg-type]
                confirmed_count=c_cnt,
                unclear_count=u_cnt,
                missing_count=m_cnt,
                reason=reason,
            )
        )

    clarity_score = max(0, min(100, int(round(total_score))))
    if clarity_score >= 75:
        readiness_label = "Strong Scope — Ready to Lock Brief"
    elif clarity_score >= 40:
        readiness_label = "Partial Clarity — Clarify Highlighted Gaps"
    else:
        readiness_label = "Critical Gaps — Clarify Before Quoting"

    # Build Confirmed-Only Draft Brief (never invent assumptions!)
    draft_brief = DraftBrief(
        project_summary=(
            f"Build {', '.join(confirmed_deliverables_phrases)}."
            if confirmed_deliverables_phrases
            else "To be confirmed (primary deliverable not explicitly named)."
        ),
        deliverables=(
            "; ".join(confirmed_deliverables_phrases)
            if confirmed_deliverables_phrases
            else "To be confirmed"
        ),
        key_features=(
            "; ".join(confirmed_feature_phrases)
            if confirmed_feature_phrases
            else "To be confirmed"
        ),
        timeline=(
            "; ".join(confirmed_dates)
            if confirmed_dates
            else "To be confirmed"
        ),
        content_and_ownership=(
            "; ".join(confirmed_ownership)
            if confirmed_ownership
            else "To be confirmed"
        ),
        constraints_and_budget=(
            "; ".join(confirmed_constraints)
            if confirmed_constraints
            else "To be confirmed"
        ),
        definition_of_done=(
            "; ".join(confirmed_dod)
            if confirmed_dod
            else "To be confirmed"
        ),
    )

    complexity_report = analyze_scope_complexity(
        processed_request,
        triaged_points,
        dependency_radar,
        contradictions,
        domain_assessment,
    )
    acceptance_criteria = build_acceptance_criteria(triaged_points, domain_assessment)
    risk_predictions = predict_project_risks(
        triaged_points, contradictions, dependency_radar
    )
    readiness_report = build_readiness_report(
        axis_breakdown,
        contradictions,
        dependency_radar,
        risk_predictions,
        prioritized_questions,
        domain_assessment,
    )
    traceability_matrix = build_traceability_matrix(
        triaged_points,
        prioritized_questions,
        acceptance_criteria,
        dependency_radar,
        risk_predictions,
    )

    now_iso = datetime.now(timezone.utc).strftime("%H:%M UTC")
    formatted_questions = format_questions_bundle(prioritized_questions)
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    base_resp = AnalyzeResponse(
        analysis_id=f"br-{uuid.uuid4().hex[:8]}",
        engine_mode=engine_mode,
        latency_ms=elapsed_ms,
        original_request=original_request,
        processed_request=processed_request,
        pii_masked_count=pii_count,
        clarity_score=clarity_score,
        readiness_label=readiness_label,
        quote_spans=_dedupe_spans(raw_spans),
        triaged_points=triaged_points,
        draft_brief=draft_brief,
        deliverables_checklist=checklist_items,
        client_questions=prioritized_questions,
        axis_breakdown=axis_breakdown,
        verifier_audit=verifier_audit,
        formatted_questions=formatted_questions,
        hinglish_matches=hinglish_matches,
        domain_assessment=domain_assessment,
        contradictions=contradictions,
        dependency_radar=dependency_radar,
        complexity_report=complexity_report,
        acceptance_criteria=acceptance_criteria,
        risk_predictions=risk_predictions,
        readiness_report=readiness_report,
        traceability_matrix=traceability_matrix,
        conversation_turns=[
            ConversationTurn(
                turn_index=1,
                sender="client_initial",
                label="Initial Client Request",
                raw_message=original_request,
                processed_message=processed_request,
                resolved_questions=[],
                new_confirmed_count=sum(1 for p in triaged_points if p.status == "confirmed"),
                clarity_after=clarity_score,
            )
        ],
        versions=[],
        activity_timeline=[
            ActivityEvent(
                timestamp=now_iso,
                action="Initial Analysis",
                detail=f"Extracted {sum(1 for p in triaged_points if p.status == 'confirmed')} confirmed points, "
                f"{len(contradictions)} contradictions, {len(dependency_radar.items)} dependency chains "
                f"(Clarity {clarity_score}%).",
            )
        ],
    )
    v1 = make_version_snapshot(
        base_resp,
        version_num=1,
        label="v1.0 — Initial Triage",
        note=f"Automated baseline extracted ({clarity_score}% clarity, {domain_assessment.domain_label}).",
    )
    base_resp.versions = [v1]
    return base_resp


def format_questions_bundle(questions: list[ClientQuestion]) -> dict[str, str]:
    numbered = "\n".join(
        f"{i}. [{q.priority}] {q.question}" for i, q in enumerate(questions, start=1)
    )
    whatsapp = (
        "Hi! Thanks for sharing the project idea. Before we lock the scope & timeline, "
        "could you quickly confirm these points?\n\n"
        + "\n".join(f"*{i}.* {q.question}" for i, q in enumerate(questions, start=1))
        + "\n\nOnce confirmed, I'll share an exact milestone plan!"
    )
    email = (
        "Subject: Quick Clarifications Before We Finalize Your Project Brief\n\n"
        "Hi,\n\nThanks for reaching out! To make sure we quote accurately and build exactly "
        "what you expect without surprises, could you confirm the following details?\n\n"
        + "\n".join(f"{i}. ({q.priority}) {q.question}" for i, q in enumerate(questions, start=1))
        + "\n\nLooking forward to your reply.\nBest regards,"
    )
    return {
        "whatsapp": whatsapp,
        "email": email,
        "plain": numbered,
    }


def export_markdown_brief(req: ExportRequest) -> str:
    b = req.draft_brief
    confirmed_pts = [p for p in req.triaged_points if p.status == "confirmed"]
    unclear_pts = [p for p in req.triaged_points if p.status == "unclear"]
    missing_pts = [p for p in req.triaged_points if p.status == "missing"]

    lines: list[str] = [
        "# BriefReady — Verified Project Brief",
        f"**Scope Clarity Score:** {req.clarity_score}%",
        "",
        "## Original Client Request (Quoted)",
        f"> {req.original_request}",
        "",
        "## Draft Brief (Confirmed Details Only)",
        f"- **Summary:** {b.project_summary}",
        f"- **Deliverables:** {b.deliverables}",
        f"- **Key Features:** {b.key_features}",
        f"- **Timeline:** {b.timeline}",
        f"- **Content & Ownership:** {b.content_and_ownership}",
        f"- **Constraints & Budget:** {b.constraints_and_budget}",
        f"- **Definition of Done:** {b.definition_of_done}",
        "",
        "## Evidence Triage",
        "### Confirmed Requirements",
        *(
            [f'- **{p.title}** — Cite: `"{p.quote}"`' for p in confirmed_pts]
            or ["- None confirmed yet (To be confirmed)"]
        ),
        "",
        "### Unclear Wording Flagged",
        *(
            [f'- **{p.title}** — Cite: `"{p.quote}"` ({p.detail})' for p in unclear_pts]
            or ["- None"]
        ),
        "",
        "### Missing Decisions",
        *(
            [f"- **{p.title}** — {p.detail}" for p in missing_pts]
            or ["- None"]
        ),
        "",
        "## Deliverables Checklist",
        *(
            [
                f"- [{'x' if c.checked else ' '}] {c.title} "
                f"(`{'CONFIRMED' if c.status == 'confirmed' else 'To be confirmed'}`"
                + (f' · Cite: "{c.citation}"' if c.citation else "")
                + ")"
                for c in req.deliverables_checklist
            ]
        ),
        "",
        "## Prioritized Client Questions",
        *(
            [f"{i}. **[{q.priority}]** {q.question}" for i, q in enumerate(req.client_questions, start=1)]
        ),
    ]
    return "\n".join(lines)


def analyze_follow_up_turn(req: FollowUpRequest) -> AnalyzeResponse:
    """Evaluates a follow-up client reply against the active brief with strict substring verification."""
    base = req.base_analysis
    reply_text = req.client_reply.strip()
    active_domain = req.domain_override or base.domain_assessment.active_domain

    # 1. Analyze reply strictly on its own first so every new claim is verified verbatim against reply_text
    reply_only = _analyze_uncached(
        reply_text,
        scrub_pii=req.scrub_pii,
        channel_format="whatsapp",
        domain_override=active_domain,
    )
    reply_confirmed = [p for p in reply_only.triaged_points if p.status == "confirmed"]
    reply_quotes_lower = {
        (p.quote or "").lower() for p in reply_only.triaged_points if p.quote
    }

    next_turn_idx = len(base.conversation_turns) + 1
    answered_history: list[ClientQuestion] = [
        q.model_copy(deep=True)
        for q in base.client_questions
        if q.status == "answered"
    ]
    newly_resolved_titles: list[str] = []
    answered_axes: set[AxisType] = set()

    for q in base.client_questions:
        if q.status != "unanswered":
            continue
        matched = _match_question_answer(q, reply_confirmed)
        if matched and matched.quote:
            answered_q = q.model_copy(deep=True)
            answered_q.status = "answered"
            answered_q.answered_by_quote = matched.quote
            answered_q.answered_in_turn = next_turn_idx
            answered_history.append(answered_q)
            newly_resolved_titles.append(f'{q.priority}: {q.question[:72]} -> "{matched.quote}"')
            answered_axes.add(q.axis)

    # 2. Build merged verified brief preserving Turn 1 + all client turns chronologically
    combined_raw = f"{base.original_request}\n\n[{req.turn_label} #{next_turn_idx}]: {reply_text}"
    merged = _analyze_uncached(
        combined_raw,
        scrub_pii=req.scrub_pii,
        channel_format="whatsapp",
        domain_override=active_domain,
    )

    for pt in merged.triaged_points:
        if pt.quote and pt.quote.lower() in reply_quotes_lower:
            pt.turn_index = next_turn_idx
            if pt.status == "confirmed":
                pt.newly_resolved = True

    for sp in merged.quote_spans:
        if sp.quote.lower() in reply_quotes_lower:
            sp.turn_index = next_turn_idx

    for chk in merged.deliverables_checklist:
        if chk.citation and chk.citation.lower() in reply_quotes_lower:
            chk.resolved_in_turn = next_turn_idx

    # Keep still-unanswered questions + answered history for complete conversation tracking
    still_open: list[ClientQuestion] = []
    seen_answered_q = {q.question.lower() for q in answered_history}
    for q in merged.client_questions:
        if q.question.lower() in seen_answered_q:
            continue
        # If this axis received a direct verified answer in the reply for a vague term question, skip duplicating
        if q.axis in answered_axes and q.citation and any(
            aq.citation and aq.citation.lower() == q.citation.lower()
            for aq in answered_history
        ):
            continue
        still_open.append(q)

    merged.client_questions = still_open + answered_history
    merged.formatted_questions = format_questions_bundle(still_open or merged.client_questions)

    # Preserve conversation turns, compute scope diff, append version snapshot & timeline
    new_turn = ConversationTurn(
        turn_index=next_turn_idx,
        sender="client_reply",
        label=req.turn_label,
        raw_message=reply_text,
        processed_message=reply_only.processed_request,
        resolved_questions=newly_resolved_titles,
        new_confirmed_count=len(reply_confirmed),
        clarity_after=merged.clarity_score,
    )
    merged.conversation_turns = list(base.conversation_turns) + [new_turn]
    merged.scope_diff = compute_scope_diff(base, merged)

    next_v = len(base.versions) + 1
    snap = make_version_snapshot(
        merged,
        version_num=next_v,
        label=f"v{next_v}.0 — {req.turn_label}",
        note=(
            f"Merged Turn {next_turn_idx}: +{len(reply_confirmed)} verified reply signal(s), "
            f"{len(newly_resolved_titles)} question(s) auto-resolved, clarity {base.clarity_score}% -> {merged.clarity_score}%."
        ),
    )
    merged.versions = list(base.versions) + [snap]

    now_iso = datetime.now(timezone.utc).strftime("%H:%M UTC")
    merged.activity_timeline = list(base.activity_timeline) + [
        ActivityEvent(
            timestamp=now_iso,
            action=f"Follow-Up Turn #{next_turn_idx}",
            detail=f"Resolved {len(newly_resolved_titles)} open question(s); clarity changed {base.clarity_score}% -> {merged.clarity_score}%.",
        )
    ]
    return merged


def compare_brief_revisions(req: ScopeCompareRequest) -> AnalyzeResponse:
    """Compares a revised client message directly against a baseline brief to detect scope creep or shifts."""
    base = req.base_analysis
    active_domain = req.domain_override or base.domain_assessment.active_domain
    revised = _analyze_uncached(
        req.revised_request.strip(),
        scrub_pii=req.scrub_pii,
        channel_format="whatsapp",
        domain_override=active_domain,
    )
    revised.scope_diff = compute_scope_diff(base, revised)

    next_v = len(base.versions) + 1
    snap = make_version_snapshot(
        revised,
        version_num=next_v,
        label=f"v{next_v}.0 — Scope Revision",
        note=revised.scope_diff.summary,
    )
    revised.versions = list(base.versions) + [snap]
    now_iso = datetime.now(timezone.utc).strftime("%H:%M UTC")
    revised.activity_timeline = list(base.activity_timeline) + [
        ActivityEvent(
            timestamp=now_iso,
            action="Scope Comparison",
            detail=revised.scope_diff.summary,
        )
    ]
    return revised
