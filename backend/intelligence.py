"""Advanced Scope Intelligence Engines for BriefReady (Capabilities #1–#14).

Preserves the strict Evidence Contract: every extracted statement, contradiction,
dependency trigger, risk, and multi-turn resolution retains exact verbatim source quotes.
"""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any

from backend.domains import DOMAIN_PROFILES
from backend.schemas import (
    AcceptanceCriterion,
    ActivityEvent,
    AnalyzeResponse,
    AxisBreakdown,
    BriefVersionSnapshot,
    ChecklistItem,
    ClientQuestion,
    ContradictionItem,
    ConversationTurn,
    DependencyEdge,
    DependencyItem,
    DependencyNode,
    DependencyRadarReport,
    DomainAssessment,
    DraftBrief,
    ProjectRiskItem,
    ReadinessReport,
    ScopeChangeDiff,
    ScopeComplexityReport,
    TraceabilityRow,
    TriagedPoint,
)


# ============================================================
# 2. CONTRADICTION DETECTION ENGINE
# ============================================================

SIMPLE_SCOPE_RE = re.compile(
    r"\b(?:simple\s+(?:1|one)[- ]page\s+(?:website|site)|one[- ]page\s+(?:website|site)|simple\s+website|basic\s+landing\s+page|minimal\s+static\s+site)\b",
    re.IGNORECASE,
)
HEAVY_SCOPE_RE = re.compile(
    r"\b(?:multiple\s+dashboards?|admin\s+dashboard|user\s+roles?|all\s+features\s+should\s+be\s+there|sab\s+kuch|multi-?vendor|RBAC|role-based\s+access)\b",
    re.IGNORECASE,
)
MOBILE_RE = re.compile(r"\b(?:mobile\s+app(?:lication)?|android\s+app|iOS\s+app|flutter|react\s+native)\b", re.IGNORECASE)
DESKTOP_ONLY_RE = re.compile(r"\b(?:desktop[- ]only|only\s+(?:for\s+)?desktop|PC[- ]only|browser\s+extension\s+only)\b", re.IGNORECASE)
LOW_BUDGET_RE = re.compile(
    r"\b(?:tight\s+budget|low\s+budget|kam\s+budget|cheap|minimal\s+budget|sasta)\b|(?:₹|Rs\.?|INR)\s*(?:[1-9]\d{2,3}|1\d{4}|20000)\b|\$\s*(?:[1-4]\d{2})\b",
    re.IGNORECASE,
)
RUSH_RE = re.compile(
    r"\b(?:tomorrow|within\s+[12]\s+days?|in\s+24\s+hours?|in\s+48\s+hours?|aaj\s+hi|kal\s+tak)\b",
    re.IGNORECASE,
)


def detect_contradictions(text: str, triaged_points: list[TriagedPoint]) -> list[ContradictionItem]:
    """Cross-clause contradiction detector anchored strictly to verbatim conflicting spans."""
    contradictions: list[ContradictionItem] = []

    # 1. Simple / 1-Page Website vs Dashboards / User Roles / All Features
    m_simple = SIMPLE_SCOPE_RE.search(text)
    m_heavy = HEAVY_SCOPE_RE.search(text)
    if m_simple and m_heavy:
        contradictions.append(
            ContradictionItem(
                id=f"con-{len(contradictions) + 1}",
                title="Scope Scale Contradiction: Minimal Site vs. Multi-Role/Dashboard Complexity",
                severity="high",
                quote_a=m_simple.group(0),
                span_a=f"[{m_simple.start()}:{m_simple.end()}]",
                quote_b=m_heavy.group(0),
                span_b=f"[{m_heavy.start()}:{m_heavy.end()}]",
                explanation=(
                    f'"{m_simple.group(0)}" implies a lightweight static layout, which directly conflicts '
                    f'with "{m_heavy.group(0)}" requiring authentication, state management, and role permissions.'
                ),
                clarification_question=(
                    f'You asked for both "{m_simple.group(0)}" and "{m_heavy.group(0)}" — should v1 launch as a simple site first, or do you need the full multi-role application?'
                ),
            )
        )

    # 2. Mobile Application vs Desktop-Only Functionality
    m_mob = MOBILE_RE.search(text)
    m_desk = DESKTOP_ONLY_RE.search(text)
    if m_mob and m_desk:
        contradictions.append(
            ContradictionItem(
                id=f"con-{len(contradictions) + 1}",
                title="Target Platform Conflict: Mobile App vs. Desktop-Only",
                severity="high",
                quote_a=m_mob.group(0),
                span_a=f"[{m_mob.start()}:{m_mob.end()}]",
                quote_b=m_desk.group(0),
                span_b=f"[{m_desk.start()}:{m_desk.end()}]",
                explanation=(
                    f'The request asks for "{m_mob.group(0)}" while also specifying "{m_desk.group(0)}". '
                    "These target incompatible form factors unless separate client builds are intended."
                ),
                clarification_question=(
                    f'Could you clarify whether this should be built as "{m_mob.group(0)}" (iOS/Android) or restricted to "{m_desk.group(0)}"?'
                ),
            )
        )

    # 3. Low / Fixed Budget vs High Feature Complexity
    m_budget = LOW_BUDGET_RE.search(text)
    confirmed_features = [p for p in triaged_points if p.axis == "features" and p.status == "confirmed"]
    if m_budget and (len(confirmed_features) >= 3 or m_heavy):
        feat_quote = m_heavy.group(0) if m_heavy else (confirmed_features[0].quote or "multiple features")
        feat_span = (
            f"[{m_heavy.start()}:{m_heavy.end()}]"
            if m_heavy
            else f"[{confirmed_features[0].span_start}:{confirmed_features[0].span_end}]"
        )
        contradictions.append(
            ContradictionItem(
                id=f"con-{len(contradictions) + 1}",
                title="Budget vs. Scope Tension",
                severity="medium",
                quote_a=m_budget.group(0),
                span_a=f"[{m_budget.start()}:{m_budget.end()}]",
                quote_b=feat_quote,
                span_b=feat_span,
                explanation=(
                    f'Budget constraint "{m_budget.group(0)}" is paired with complex capabilities '
                    f'({len(confirmed_features)} confirmed features including "{feat_quote}"), risking under-scoped MVP delivery.'
                ),
                clarification_question=(
                    f'Given "{m_budget.group(0)}", which subset of features (around "{feat_quote}") is mandatory for Phase 1 vs. Phase 2?'
                ),
            )
        )

    # 4. Two Different Delivery Deadlines
    date_points = [
        p for p in triaged_points
        if p.axis == "timeline" and p.status == "confirmed" and p.quote and p.span_start is not None
    ]
    unique_dates: list[TriagedPoint] = []
    seen_d: set[str] = set()
    for dp in date_points:
        norm = (dp.quote or "").lower().strip()
        if norm not in seen_d:
            seen_d.add(norm)
            unique_dates.append(dp)
    if len(unique_dates) >= 2:
        a, b = unique_dates[0], unique_dates[1]
        contradictions.append(
            ContradictionItem(
                id=f"con-{len(contradictions) + 1}",
                title="Conflicting Delivery Deadlines Stated",
                severity="high",
                quote_a=a.quote or "",
                span_a=f"[{a.span_start}:{a.span_end}]",
                quote_b=b.quote or "",
                span_b=f"[{b.span_start}:{b.span_end}]",
                explanation=(
                    f'Two distinct delivery timelines appear in the same request: "{a.quote}" and "{b.quote}".'
                ),
                clarification_question=(
                    f'You mentioned both "{a.quote}" and "{b.quote}" — which date is the final launch deadline vs. an interim milestone?'
                ),
            )
        )

    # 5. Ultra-Short Deadline vs Complex System
    m_rush = RUSH_RE.search(text)
    if m_rush and (len(confirmed_features) >= 2 or m_heavy):
        q_b = m_heavy.group(0) if m_heavy else (confirmed_features[0].quote or "multi-feature scope")
        sp_b = (
            f"[{m_heavy.start()}:{m_heavy.end()}]"
            if m_heavy
            else f"[{confirmed_features[0].span_start}:{confirmed_features[0].span_end}]"
        )
        contradictions.append(
            ContradictionItem(
                id=f"con-{len(contradictions) + 1}",
                title="Unrealistic Timeline vs. Multi-Feature Scope",
                severity="high",
                quote_a=m_rush.group(0),
                span_a=f"[{m_rush.start()}:{m_rush.end()}]",
                quote_b=q_b,
                span_b=sp_b,
                explanation=(
                    f'Ultra-short turnaround "{m_rush.group(0)}" conflicts with building and testing "{q_b}" securely.'
                ),
                clarification_question=(
                    f'Can we stage a clickable prototype by "{m_rush.group(0)}" and schedule full "{q_b}" testing separately?'
                ),
            )
        )

    return contradictions


# ============================================================
# 3. HIDDEN TECHNICAL DEPENDENCY RADAR
# ============================================================

DEPENDENCY_CATALOG: list[dict[str, Any]] = [
    {
        "id": "payments",
        "feature": "Online Payments & Checkout",
        "pattern": re.compile(
            r"\b(?:online\s+payments?|payment\s+options?|online\s+(?:cake\s+)?orders?|checkout|Stripe|Razorpay|PayPal|UPI|subscription\s+billing|payment\s+gateway)\b",
            re.IGNORECASE,
        ),
        "mandatory": [
            "Payment Gateway SDK & Merchant Account",
            "User / Order Identity & Auth",
            "Server-Side Webhook & Transaction Ledger",
        ],
        "optional": ["Automated GST/PDF Receipt Generator", "Refund & Retry Dashboard"],
        "missing_check": "Merchant gateway preference (Razorpay/Stripe/UPI), currency, and refund policy",
        "question": "Which payment gateway (Stripe, Razorpay, UPI) and merchant account will handle transactions, and how should failed/refunded orders work?",
    },
    {
        "id": "auth",
        "feature": "User Login & Accounts",
        "pattern": re.compile(r"\b(?:user\s+)?(?:login|auth(?:entication)?|sign[- ]?up|accounts?|OAuth|SSO)\b", re.IGNORECASE),
        "mandatory": [
            "Salted Password Hashing / OAuth2",
            "JWT / Cookie Session Management",
            "Password Reset & Email Verification",
        ],
        "optional": ["Two-Factor Authentication (2FA)", "Social Sign-In (Google/GitHub)"],
        "missing_check": "Auth method (email/password, OTP, Google OAuth) and session timeout policy",
        "question": "Should login use email/password, phone OTP, or Google OAuth, and do users need password-reset emails?",
    },
    {
        "id": "uploads",
        "feature": "File & Media Uploads",
        "pattern": re.compile(r"\b(?:file\s+uploads?|image\s+upload|video\s+(?:upload|library)|PDF\s+upload|attachments?|media\s+gallery)\b", re.IGNORECASE),
        "mandatory": [
            "Cloud Object Storage (S3 / R2 / Cloudinary)",
            "MIME Type & File-Size Validation",
            "Signed URL / Access Control Policy",
        ],
        "optional": ["Image Compression / CDN Caching", "Malware Scanning"],
        "missing_check": "Max file size, allowed formats, and storage bucket ownership",
        "question": "What file formats and max sizes should uploads support, and who owns the cloud storage bucket (S3/Cloudinary)?",
    },
    {
        "id": "realtime",
        "feature": "Real-Time Chat / Live Tracking",
        "pattern": re.compile(r"\b(?:real-?time\s+chat|live\s+chat|messaging|live\s+(?:shipment\s+)?tracking|real-?time\s+tracking|notifications?)\b", re.IGNORECASE),
        "mandatory": [
            "WebSockets / SSE Real-Time Channel",
            "Persistent Event / Message Store",
            "Reconnection & Offline Queue Handling",
        ],
        "optional": ["Push Notification Broker (FCM/OneSignal)", "Read Receipts & Typing Indicators"],
        "missing_check": "Concurrency expectations, message retention policy, and notification channels",
        "question": "For real-time updates/chat, do users also need browser/mobile push alerts and message history retention?",
    },
    {
        "id": "location",
        "feature": "Location Tracking & Maps",
        "pattern": re.compile(r"\b(?:location\s+tracking|GPS|maps?|geolocation|live\s+location|route\s+tracking)\b", re.IGNORECASE),
        "mandatory": [
            "OS / Browser Geolocation Permissions",
            "Maps & Geocoding API (Google Maps / Mapbox)",
            "Location Privacy & Consent Disclosure",
        ],
        "optional": ["Geofencing & ETA Alerts", "Offline Coordinate Caching"],
        "missing_check": "Maps API billing key ownership and foreground vs background GPS tracking",
        "question": "Does location tracking require background GPS or foreground check-ins only, and who provides the Maps API key?",
    },
    {
        "id": "admin_rbac",
        "feature": "Admin Dashboard & Roles",
        "pattern": re.compile(r"\b(?:admin\s+dashboard|multiple\s+dashboards?|user\s+roles?|RBAC|role-based\s+access|admin\s+panel|analytics)\b", re.IGNORECASE),
        "mandatory": [
            "Role-Based Access Control (RBAC) Middleware",
            "Protected Admin APIs & Audit Trail",
            "Filtered Pagination & Role Guardrails",
        ],
        "optional": ["CSV / PDF Report Exporter", "Impersonation / Support View"],
        "missing_check": "Exact list of user roles and per-role read/write permissions",
        "question": "Which exact roles (e.g., Super Admin, Staff, Customer) need separate permissions inside the dashboard?",
    },
    {
        "id": "ai_llm",
        "feature": "AI / Chatbot Intelligence",
        "pattern": re.compile(r"\b(?:AI|LLM|chatbot|RAG|machine\s+learning|OCR|smart\s+assistant)\b", re.IGNORECASE),
        "mandatory": [
            "Prompt Isolation & Output Validation Gate",
            "Rate Limiting & Fallback Handling",
            "Token Budget & PII Guardrails",
        ],
        "optional": ["Vector Knowledge Base (RAG)", "Human Escalation Handoff"],
        "missing_check": "LLM provider ownership, latency/accuracy target, and offline fallback behavior",
        "question": "Which AI model/API key will be used, and what fallback behavior is required if the AI provider rate-limits?",
    },
]


def build_dependency_radar(text: str) -> DependencyRadarReport:
    items: list[DependencyItem] = []
    nodes: list[DependencyNode] = []
    edges: list[DependencyEdge] = []
    seen_dep_nodes: set[str] = set()
    total_mand = 0
    total_opt = 0

    for entry in DEPENDENCY_CATALOG:
        m = entry["pattern"].search(text)
        if not m:
            continue
        quote = m.group(0)
        fid = f"feat-{entry['id']}"
        nodes.append(
            DependencyNode(
                id=fid,
                label=entry["feature"],
                node_type="feature",
                source_quote=quote,
                client_decision_missing=False,
                rationale=f'Requested directly via quote "{quote}".',
            )
        )

        # Check whether the client already mentioned any of the dependency keywords
        missing_decisions: list[str] = [entry["missing_check"]]
        for dep in entry["mandatory"]:
            total_mand += 1
            did = f"dep-m-{re.sub(r'[^a-z0-9]+', '-', dep.lower()).strip('-')}"
            if did not in seen_dep_nodes:
                seen_dep_nodes.add(did)
                nodes.append(
                    DependencyNode(
                        id=did,
                        label=dep,
                        node_type="mandatory_dep",
                        parent_feature=entry["feature"],
                        source_quote=quote,
                        client_decision_missing=True,
                        rationale=f'Mandatory infrastructure required by "{entry["feature"]}".',
                    )
                )
            edges.append(DependencyEdge(source_id=fid, target_id=did, kind="mandatory"))

        for dep in entry["optional"]:
            total_opt += 1
            did = f"dep-o-{re.sub(r'[^a-z0-9]+', '-', dep.lower()).strip('-')}"
            if did not in seen_dep_nodes:
                seen_dep_nodes.add(did)
                nodes.append(
                    DependencyNode(
                        id=did,
                        label=dep,
                        node_type="optional_dep",
                        parent_feature=entry["feature"],
                        source_quote=quote,
                        client_decision_missing=True,
                        rationale=f'Recommended enhancement for "{entry["feature"]}".',
                    )
                )
            edges.append(DependencyEdge(source_id=fid, target_id=did, kind="optional"))

        items.append(
            DependencyItem(
                id=f"radar-{entry['id']}",
                feature=entry["feature"],
                source_quote=quote,
                mandatory_dependencies=list(entry["mandatory"]),
                optional_recommendations=list(entry["optional"]),
                missing_decisions=missing_decisions,
                targeted_question=entry["question"],
            )
        )

    return DependencyRadarReport(
        items=items,
        nodes=nodes,
        edges=edges,
        total_mandatory=total_mand,
        total_optional=total_opt,
    )


# ============================================================
# 7. INTELLIGENT DEFINITION OF DONE GENERATOR
# ============================================================

CRITERIA_RULES: list[tuple[re.Pattern[str], list[str]]] = [
    (
        re.compile(r"\b(?:login|auth(?:entication)?|sign[- ]?up|OAuth)\b", re.IGNORECASE),
        [
            "User can register with valid credentials and receive clear validation feedback.",
            "User can log in securely and maintain an authenticated session.",
            "Invalid credentials produce safe, non-leaking error messages.",
            "Passwords are never stored in plain text (salted hashing enforced).",
            "Unauthorized users cannot access protected routes or APIs.",
        ],
    ),
    (
        re.compile(r"\b(?:payment|Stripe|Razorpay|checkout|billing|orders?)\b", re.IGNORECASE),
        [
            "Successful sandbox checkout creates a verified order record via webhook.",
            "Failed or cancelled payments display clear recovery state without duplicate charges.",
            "Server verifies transaction signatures before marking payment confirmed.",
        ],
    ),
    (
        re.compile(r"\b(?:website|landing\s+page|portfolio|pages)\b", re.IGNORECASE),
        [
            "All confirmed pages render cleanly on mobile, tablet, and desktop viewports.",
            "Interactive navigation links, forms, and media assets load without console errors.",
            "Page titles, semantic structure, and deployment URL pass final walkthrough.",
        ],
    ),
    (
        re.compile(r"\b(?:dashboard|admin|tracking|analytics|CSV\s+export)\b", re.IGNORECASE),
        [
            "Dashboard metrics and charts accurately reflect underlying database state.",
            "Role permissions restrict admin actions strictly to authorized accounts.",
            "Filters and CSV/data exports handle empty and multi-page datasets cleanly.",
        ],
    ),
    (
        re.compile(r"\b(?:video\s+library|upload|media)\b", re.IGNORECASE),
        [
            "Uploaded or hosted media enforces type/size validation and streams reliably.",
            "Protected media assets cannot be accessed without authorized session permissions.",
        ],
    ),
]


def build_acceptance_criteria(
    triaged_points: list[TriagedPoint],
    domain: DomainAssessment,
) -> list[AcceptanceCriterion]:
    """Generates testable Pending acceptance criteria linked to confirmed requirements."""
    criteria: list[AcceptanceCriterion] = []
    seen_texts: set[str] = set()

    confirmed_reqs = [
        p for p in triaged_points
        if p.status == "confirmed" and p.axis in ("deliverables", "features", "definition_of_done")
    ]

    for req in confirmed_reqs:
        matched_any = False
        target_str = f"{req.title} {req.quote or ''}"
        for pat, crit_list in CRITERIA_RULES:
            if pat.search(target_str):
                matched_any = True
                for c_text in crit_list:
                    if c_text in seen_texts:
                        continue
                    seen_texts.add(c_text)
                    criteria.append(
                        AcceptanceCriterion(
                            id=f"ac-{len(criteria) + 1}",
                            requirement_id=req.id,
                            requirement_title=req.title,
                            source_quote=req.quote,
                            criterion=c_text,
                            status="Pending",
                        )
                    )
        if not matched_any and req.axis == "deliverables":
            fallback_c = f'Confirmed deliverable "{req.quote or req.title}" passes end-to-end functional walkthrough.'
            if fallback_c not in seen_texts:
                seen_texts.add(fallback_c)
                criteria.append(
                    AcceptanceCriterion(
                        id=f"ac-{len(criteria) + 1}",
                        requirement_id=req.id,
                        requirement_title=req.title,
                        source_quote=req.quote,
                        criterion=fallback_c,
                        status="Pending",
                    )
                )

    # Add domain baseline DoD criteria if no criteria were generated yet
    if not criteria:
        prof = DOMAIN_PROFILES[domain.active_domain]
        for c_text in prof.dod_criteria:
            criteria.append(
                AcceptanceCriterion(
                    id=f"ac-{len(criteria) + 1}",
                    requirement_id="domain-dod",
                    requirement_title=f"{prof.label} Standard DoD",
                    source_quote=None,
                    criterion=c_text,
                    status="Pending",
                )
            )

    return criteria


# ============================================================
# 6. SMART PROJECT SCOPE & COMPLEXITY ANALYZER
# ============================================================

def analyze_scope_complexity(
    text: str,
    triaged_points: list[TriagedPoint],
    dep_radar: DependencyRadarReport,
    contradictions: list[ContradictionItem],
    domain: DomainAssessment,
) -> ScopeComplexityReport:
    confirmed_feats = [p for p in triaged_points if p.axis == "features" and p.status == "confirmed"]
    constraints = [p for p in triaged_points if p.axis == "constraints" and p.status == "confirmed"]
    unresolved = [p for p in triaged_points if p.status in ("unclear", "missing")]
    unclear_pts = [p for p in triaged_points if p.status == "unclear"]
    missing_pts = [p for p in triaged_points if p.status == "missing"]

    integrations = len(
        set(
            re.findall(
                r"\b(?:Stripe|Razorpay|PayPal|OAuth|SSO|Google\s+Maps|Firebase|Supabase|AWS|Vercel|Gemini|OpenAI|WebSockets)\b",
                text,
                re.IGNORECASE,
            )
        )
    ) + sum(1 for d in dep_radar.items if d.id in ("payments", "location", "ai_llm"))

    security_surface = sum(
        1 for d in dep_radar.items if d.id in ("auth", "payments", "admin_rbac", "uploads")
    )
    role_hits = len(set(re.findall(r"\b(?:admin|staff|trainer|customer|user|client|vendor|manager)\b", text, re.IGNORECASE)))
    estimated_roles = max(1, role_hits)

    # Heuristic structural score (never fake currency or days!)
    structural_pts = (
        len(confirmed_feats) * 2
        + dep_radar.total_mandatory
        + integrations * 2
        + security_surface * 2
        + len(contradictions) * 3
    )
    if structural_pts >= 18:
        level = "Enterprise-Grade"
    elif structural_pts >= 10:
        level = "High"
    elif structural_pts >= 4:
        level = "Moderate"
    else:
        level = "Low"

    total_pts = max(1, len(triaged_points))
    confirmed_all = sum(1 for p in triaged_points if p.status == "confirmed")
    completeness = int(round((confirmed_all / total_pts) * 100))

    creep_indicators: list[str] = []
    if re.search(r"\b(?:all\s+features|sab\s+kuch|etc|and\s+more|maybe|plus)\b", text, re.IGNORECASE):
        creep_indicators.append("Open-ended scope hedges ('maybe', 'etc.', 'all features') create unbounded delivery expectations.")
    if contradictions:
        creep_indicators.append(f"{len(contradictions)} cross-clause contradiction(s) signal misaligned complexity expectations.")
    if dep_radar.total_mandatory >= 4:
        creep_indicators.append(f"{dep_radar.total_mandatory} hidden technical dependencies not explicitly scoped in original request.")

    high_risk = [
        *[f"Contradiction: {c.title}" for c in contradictions],
        *[f"Hidden dependency unconfirmed: {d.feature} -> {', '.join(d.mandatory_dependencies[:2])}" for d in dep_radar.items],
    ]
    missing_tech = [
        *[d.missing_decisions[0] for d in dep_radar.items if d.missing_decisions],
        *[p.title for p in missing_pts[:4]],
    ]
    next_actions = []
    if contradictions:
        next_actions.append(f"Resolve {len(contradictions)} detected scope contradiction(s) before quoting.")
    if unclear_pts:
        next_actions.append(f"Send prioritized P0/P1 questions to clarify {len(unclear_pts)} vague phrase(s).")
    if dep_radar.items:
        next_actions.append(f"Confirm technical choices for {len(dep_radar.items)} implicit dependency area(s).")
    if not next_actions:
        next_actions.append(f"Review generated {domain.domain_label} Acceptance Criteria and export Handover Brief.")

    return ScopeComplexityReport(
        complexity_level=level,  # type: ignore[arg-type]
        completeness_pct=completeness,
        feature_count=len(confirmed_feats),
        integration_count=integrations,
        dependency_count=dep_radar.total_mandatory,
        security_surface_count=security_surface,
        estimated_role_count=estimated_roles,
        unresolved_count=len(unresolved),
        delivery_constraint_count=len(constraints),
        scope_creep_indicators=creep_indicators,
        high_risk_requirements=high_risk[:6],
        missing_technical_decisions=list(dict.fromkeys(missing_tech))[:6],
        recommended_next_actions=next_actions,
    )


# ============================================================
# 11. PROJECT RISK PREDICTION ENGINE (RULE-BASED)
# ============================================================

def predict_project_risks(
    triaged_points: list[TriagedPoint],
    contradictions: list[ContradictionItem],
    dep_radar: DependencyRadarReport,
) -> list[ProjectRiskItem]:
    risks: list[ProjectRiskItem] = []

    missing_axes = {p.axis: p for p in triaged_points if p.status == "missing"}
    unclear_pts = [p for p in triaged_points if p.status == "unclear"]

    for con in contradictions:
        risks.append(
            ProjectRiskItem(
                id=f"rsk-{len(risks) + 1}",
                category="Conflicting Functionality",
                severity="critical" if con.severity == "high" else "high",
                supporting_evidence=f'"{con.quote_a}" vs "{con.quote_b}"',
                potential_impact=con.explanation,
                recommended_mitigation=con.clarification_question,
            )
        )

    if "deliverables" in missing_axes:
        risks.append(
            ProjectRiskItem(
                id=f"rsk-{len(risks) + 1}",
                category="Undefined Deliverables",
                severity="critical",
                supporting_evidence=missing_axes["deliverables"].title,
                potential_impact="Team cannot estimate page count, UI structure, or sprint scope accurately.",
                recommended_mitigation="Lock exact deliverable and screen/page inventory before starting design or code.",
            )
        )

    timeline_unclear = [p for p in unclear_pts if p.axis == "timeline"]
    if "timeline" in missing_axes or timeline_unclear:
        ev = timeline_unclear[0].quote if timeline_unclear else "No target calendar date stated"
        risks.append(
            ProjectRiskItem(
                id=f"rsk-{len(risks) + 1}",
                category="Unrealistic / Unbounded Deadlines",
                severity="high",
                supporting_evidence=f'Timeline evidence: "{ev}"',
                potential_impact="Builder and client may assume incompatible launch dates, triggering late-stage rush.",
                recommended_mitigation="Confirm an exact calendar target date and milestone review schedule.",
            )
        )

    if any(d.id == "payments" for d in dep_radar.items):
        pay = next(d for d in dep_radar.items if d.id == "payments")
        risks.append(
            ProjectRiskItem(
                id=f"rsk-{len(risks) + 1}",
                category="Missing Payment Decisions",
                severity="high",
                supporting_evidence=f'Payment feature requested ("{pay.source_quote}") without gateway/webhook confirmation.',
                potential_impact="Gateway onboarding, KYC, webhook security, and failure handling can block launch.",
                recommended_mitigation=pay.targeted_question,
            )
        )

    if "ownership" in missing_axes:
        risks.append(
            ProjectRiskItem(
                id=f"rsk-{len(risks) + 1}",
                category="Unspecified Ownership",
                severity="medium",
                supporting_evidence="No copy, photography, logo, or credential owner stated.",
                potential_impact="Project delivery frequently stalls waiting on client content assets.",
                recommended_mitigation="Assign explicit asset & credential ownership dates in the signed brief.",
            )
        )

    if any(d.id in ("auth", "admin_rbac", "uploads") for d in dep_radar.items):
        sec_deps = [d.feature for d in dep_radar.items if d.id in ("auth", "admin_rbac", "uploads")]
        risks.append(
            ProjectRiskItem(
                id=f"rsk-{len(risks) + 1}",
                category="Missing Security & Access Specifications",
                severity="high",
                supporting_evidence=f"Security-sensitive features detected: {', '.join(sec_deps)}.",
                potential_impact="Weak RBAC, unvalidated uploads, or insecure auth flows create production vulnerabilities.",
                recommended_mitigation="Verify auth methods, role permission matrix, and storage validation criteria.",
            )
        )

    if len(unclear_pts) >= 2:
        risks.append(
            ProjectRiskItem(
                id=f"rsk-{len(risks) + 1}",
                category="Unclear Requirements Density",
                severity="medium",
                supporting_evidence=", ".join(f'"{p.quote}"' for p in unclear_pts[:4] if p.quote),
                potential_impact="Subjective adjectives cause design/UX rework cycles during client review.",
                recommended_mitigation="Obtain 2–3 concrete visual/product references before beginning implementation.",
            )
        )

    return risks


# ============================================================
# 9. SMART PROJECT READINESS REPORT
# ============================================================

def build_readiness_report(
    axis_breakdown: list[AxisBreakdown],
    contradictions: list[ContradictionItem],
    dep_radar: DependencyRadarReport,
    risks: list[ProjectRiskItem],
    questions: list[ClientQuestion],
    domain: DomainAssessment,
) -> ReadinessReport:
    raw_axis_sum = sum(ax.score for ax in axis_breakdown)
    open_contradictions = [c for c in contradictions if c.status == "open"]
    con_penalty = round(min(18.0, len(open_contradictions) * 6.0), 1)
    dep_penalty = round(min(10.0, len(dep_radar.items) * 2.5), 1)

    overall = max(0, min(100, int(round(raw_axis_sum - con_penalty - dep_penalty))))
    if overall >= 75 and not open_contradictions:
        label = "Strong Scope — Ready to Lock Brief"
    elif overall >= 40:
        label = "Partial Clarity — Clarify Highlighted Gaps"
    else:
        label = "Critical Gaps — Clarify Before Quoting"

    open_qs = [q for q in questions if q.status == "unanswered"]
    blockers = [
        *[f"Contradiction: {c.title}" for c in open_contradictions],
        *[f"P0 Blocker: {q.question}" for q in open_qs if q.priority == "P0"][:3],
    ]
    next_steps = []
    if open_contradictions:
        next_steps.append("Resolve conflicting clauses via the Contradiction Engine before quoting.")
    if open_qs:
        next_steps.append(f"Send top {min(4, len(open_qs))} prioritized question(s) to the client.")
    if dep_radar.items:
        next_steps.append("Confirm mandatory technical dependency choices (gateways, storage, auth).")
    if not next_steps:
        next_steps.append("Lock deliverables checklist and export Developer Handover Package.")

    explanation = (
        f"Base 6-axis clarity for {domain.domain_label} scored {round(raw_axis_sum, 1)}/100"
        + (f", minus {con_penalty} pts for {len(open_contradictions)} open contradiction(s)" if con_penalty else "")
        + (f", minus {dep_penalty} pts for {len(dep_radar.items)} unconfirmed technical dependency group(s)" if dep_penalty else "")
        + f" → Final Readiness: {overall}%."
    )

    return ReadinessReport(
        overall_score=overall,
        readiness_label=label,
        category_scores=axis_breakdown,
        contradiction_penalty=con_penalty,
        dependency_gap_penalty=dep_penalty,
        major_blockers=blockers,
        unresolved_questions_count=len(open_qs),
        technical_risks_count=sum(1 for r in risks if r.status == "open"),
        recommended_next_steps=next_steps,
        score_explanation=explanation,
    )


# ============================================================
# 14. FEATURE TRACEABILITY MATRIX
# ============================================================

def build_traceability_matrix(
    triaged_points: list[TriagedPoint],
    questions: list[ClientQuestion],
    acceptance_criteria: list[AcceptanceCriterion],
    dep_radar: DependencyRadarReport,
    risks: list[ProjectRiskItem],
) -> list[TraceabilityRow]:
    rows: list[TraceabilityRow] = []
    for idx, pt in enumerate(triaged_points, start=1):
        req_id = f"REQ-{idx:02d}"
        q_ids = [
            q.id for q in questions
            if q.axis == pt.axis or (pt.quote and q.citation and pt.quote.lower() in q.citation.lower())
        ]
        ac_ids = [ac.id for ac in acceptance_criteria if ac.requirement_id == pt.id]
        dep_labels = [
            d.feature for d in dep_radar.items
            if pt.quote and d.source_quote.lower() in pt.quote.lower()
            or (pt.quote and pt.quote.lower() in d.source_quote.lower())
        ]
        risk_ids = [
            r.id for r in risks
            if pt.quote and pt.quote.lower() in r.supporting_evidence.lower()
            or (pt.status == "missing" and pt.axis in r.category.lower())
        ]
        rows.append(
            TraceabilityRow(
                requirement_id=req_id,
                original_quote=pt.quote,
                span_start=pt.span_start,
                span_end=pt.span_end,
                extracted_requirement=pt.title,
                axis=pt.axis,
                verification_status=pt.status,
                related_question_ids=q_ids[:4],
                related_criteria_ids=ac_ids[:5],
                related_dependencies=dep_labels,
                related_risk_ids=risk_ids[:3],
            )
        )
    return rows


# ============================================================
# 1 & 8 & 12. MULTI-TURN FOLLOW-UP + SCOPE DIFF + VERSIONING
# ============================================================

_TOPIC_KEYWORD_GROUPS: list[tuple[re.Pattern[str], re.Pattern[str]]] = [
    (
        re.compile(r"\b(?:payment|gateway|stripe|razorpay|upi|checkout|billing|refund|currency)\b", re.IGNORECASE),
        re.compile(r"\b(?:payment|stripe|razorpay|upi|checkout|billing|orders?)\b", re.IGNORECASE),
    ),
    (
        re.compile(r"\b(?:login|auth|password|oauth|otp|account)\b", re.IGNORECASE),
        re.compile(r"\b(?:login|auth|sign[- ]?up|oauth|sso|email)\b", re.IGNORECASE),
    ),
    (
        re.compile(r"\b(?:upload|storage|bucket|cloudinary|s3|media|file)\b", re.IGNORECASE),
        re.compile(r"\b(?:upload|video|media|file|attachments?)\b", re.IGNORECASE),
    ),
    (
        re.compile(r"\b(?:budget|rupees|inr|usd|cost|stack|hosting)\b", re.IGNORECASE),
        re.compile(r"\b(?:budget|₹|inr|usd|vercel|aws|stack|react|python|nextjs|next\.js)\b", re.IGNORECASE),
    ),
]


def _match_question_answer(q: ClientQuestion, reply_points: list[TriagedPoint]) -> TriagedPoint | None:
    """Matches an open question to the strongest newly verified confirmed point from the client's follow-up."""
    q_words = set(re.findall(r"[a-z]{4,}", q.question.lower()))
    best_pt: TriagedPoint | None = None
    best_score = 0

    for rp in reply_points:
        if rp.status != "confirmed" or not rp.quote:
            continue
        score = 0
        rp_text = f"{rp.title} {rp.quote}"
        for q_pat, r_pat in _TOPIC_KEYWORD_GROUPS:
            if q_pat.search(q.question) and r_pat.search(rp_text):
                score += 10
        r_words = set(re.findall(r"[a-z]{4,}", rp_text.lower()))
        score += len(q_words & r_words) * 3
        if rp.axis == q.axis:
            score += 2
        if score > best_score:
            best_score = score
            best_pt = rp

    return best_pt if best_score >= 2 else None


def compute_scope_diff(
    before: AnalyzeResponse,
    after: AnalyzeResponse,
) -> ScopeChangeDiff:
    before_conf = {p.title: p.quote or p.title for p in before.triaged_points if p.status == "confirmed"}
    after_conf = {p.title: p.quote or p.title for p in after.triaged_points if p.status == "confirmed"}

    added = [f"{t} (Cite: \"{q}\")" for t, q in after_conf.items() if t not in before_conf]
    removed = [f"{t} (Was: \"{q}\")" for t, q in before_conf.items() if t not in after_conf]
    modified: list[str] = []
    side_by_side: list[dict[str, str]] = []

    b_map = before.draft_brief.model_dump()
    a_map = after.draft_brief.model_dump()
    constraint_shifts: list[str] = []

    for field, label in [
        ("deliverables", "Deliverables"),
        ("key_features", "Features"),
        ("timeline", "Timeline"),
        ("content_and_ownership", "Ownership"),
        ("constraints_and_budget", "Budget & Constraints"),
        ("definition_of_done", "Definition of Done"),
    ]:
        old_val = b_map.get(field, "To be confirmed")
        new_val = a_map.get(field, "To be confirmed")
        if old_val != new_val:
            modified.append(f"{label}: {old_val} → {new_val}")
            if field in ("timeline", "content_and_ownership", "constraints_and_budget"):
                constraint_shifts.append(f"{label} updated from '{old_val}' to '{new_val}'.")
        side_by_side.append({"dimension": label, "before": old_val, "after": new_val})

    creep_warnings: list[str] = []
    if len(added) >= 3:
        creep_warnings.append(f"Scope expansion alert: {len(added)} new confirmed requirement(s) introduced.")
    if after.contradictions:
        creep_warnings.append(f"{len(after.contradictions)} contradiction(s) detected in combined scope.")

    delta = after.clarity_score - before.clarity_score
    summary = (
        f"Clarity shifted {before.clarity_score}% → {after.clarity_score}% ({delta:+d}%): "
        f"{len(added)} added, {len(removed)} removed, {len(modified)} brief dimension(s) updated."
    )

    return ScopeChangeDiff(
        before_score=before.clarity_score,
        after_score=after.clarity_score,
        score_delta=delta,
        added_requirements=added,
        removed_requirements=removed,
        modified_requirements=modified,
        constraint_shifts=constraint_shifts,
        scope_creep_warnings=creep_warnings,
        side_by_side=side_by_side,
        summary=summary,
    )


def make_version_snapshot(res: AnalyzeResponse, version_num: int, label: str, note: str) -> BriefVersionSnapshot:
    resolved_q = sum(1 for q in res.client_questions if q.status == "answered")
    return BriefVersionSnapshot(
        version_id=f"v{version_num}",
        label=label,
        timestamp=datetime.now(timezone.utc).strftime("%H:%M:%S UTC"),
        clarity_score=res.clarity_score,
        note=note,
        draft_brief=res.draft_brief,
        confirmed_items=[p.title for p in res.triaged_points if p.status == "confirmed"],
        unclear_items=[p.title for p in res.triaged_points if p.status == "unclear"],
        missing_items=[p.title for p in res.triaged_points if p.status == "missing"],
        resolved_questions_count=resolved_q,
    )


# ============================================================
# 13. SMART PROJECT HANDOVER GENERATOR
# ============================================================

def export_handover_markdown(req: Any) -> str:
    b = req.draft_brief
    confirmed = [p for p in req.triaged_points if p.status == "confirmed"]
    unclear = [p for p in req.triaged_points if p.status == "unclear"]
    open_qs = [q for q in req.client_questions if q.status == "unanswered"]

    lines: list[str] = [
        "# BriefReady — Developer Project Handover Specification",
        f"**Project Domain:** {req.domain_assessment.domain_label if req.domain_assessment else 'General Software'}",
        f"**Scope Clarity Score:** {req.clarity_score}%",
        "",
        "## 1. Project Overview & Source Provenance",
        f"- **Summary:** {b.project_summary}",
        f"- **Original Request (Quoted):** `\"{req.original_request}\"`",
        "",
        "## 2. Confirmed Objectives & Functional Requirements",
        *(
            [f"- **{p.title}** (`{p.axis}`) — Evidence: `\"{p.quote}\"` [{p.span_start}:{p.span_end}]" for p in confirmed]
            or ["- To be confirmed"]
        ),
        "",
        "## 3. Non-Functional & Technical Constraints",
        f"- **Budget / Stack Constraints:** {b.constraints_and_budget}",
        f"- **Timeline:** {b.timeline}",
        f"- **Content & Asset Ownership:** {b.content_and_ownership}",
        "",
        "## 4. Deliverables & Verification Checklist",
        *(
            [
                f"- [{'x' if c.checked else ' '}] **{c.title}** (`{'CONFIRMED' if c.status == 'confirmed' else 'To be confirmed'}`)"
                + (f' — Cite: `"{c.citation}"`' if c.citation else "")
                for c in req.deliverables_checklist
            ]
        ),
        "",
        "## 5. Hidden Technical Dependencies",
        *(
            [
                f"- **{d.feature}** (Cite: `\"{d.source_quote}\"`): Mandatory → {', '.join(d.mandatory_dependencies)}; Optional → {', '.join(d.optional_recommendations)}"
                for d in (req.dependency_radar.items if req.dependency_radar else [])
            ]
            or ["- No complex implicit dependencies flagged."]
        ),
        "",
        "## 6. Contradictions & Unclear Wording",
        *(
            [f"- **[CONFLICT · {c.severity.upper()}] {c.title}:** `\"{c.quote_a}\"` vs `\"{c.quote_b}\"` ({c.status})" for c in req.contradictions]
            + [f"- **[UNCLEAR] {p.title}:** Cite `\"{p.quote}\"` — {p.detail}" for p in unclear]
            or ["- None"]
        ),
        "",
        "## 7. Measurable Acceptance Criteria & Definition of Done",
        f"- **Deployment / Done Criteria:** {b.definition_of_done}",
        *(
            [
                f"- [{ac.status}] **{ac.requirement_title}:** {ac.criterion}"
                + (f' (Cite: `"{ac.source_quote}"`)' if ac.source_quote else "")
                for ac in req.acceptance_criteria
            ]
        ),
        "",
        "## 8. Project Risk Assessment (Heuristic)",
        *(
            [
                f"- **[{r.severity.upper()}] {r.category}:** {r.supporting_evidence} → Mitigation: {r.recommended_mitigation}"
                for r in req.risk_predictions
            ]
            or ["- No critical risks flagged."]
        ),
        "",
        "## 9. Open Client Questions",
        *(
            [f"{i}. **[{q.priority}] ({q.topic_group})** {q.question} — *Why:* {q.why_it_matters}" for i, q in enumerate(open_qs, start=1)]
            or ["- All questions resolved."]
        ),
        "",
        "## 10. Traceability Provenance Matrix",
        "| Req ID | Status | Axis | Requirement | Verbatim Evidence Quote | Dependencies |",
        "|---|---|---|---|---|---|",
        *(
            [
                f"| {row.requirement_id} | {row.verification_status.upper()} | `{row.axis}` | {row.extracted_requirement} | "
                + (f'`"{row.original_quote}"` [{row.span_start}:{row.span_end}]' if row.original_quote else "— (Missing Decision)")
                + f" | {', '.join(row.related_dependencies) or '—'} |"
                for row in req.traceability_matrix
            ]
            or ["| — | — | — | No requirements mapped | — | — |"]
        ),
    ]
    return "\n".join(lines)
