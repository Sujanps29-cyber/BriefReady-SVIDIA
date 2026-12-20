"""Domain-adaptive project classification, rubrics, deliverables, and readiness weights."""

from __future__ import annotations

from dataclasses import dataclass
import re

from backend.schemas import AxisType, DomainAssessment, DomainIdType


@dataclass(frozen=True)
class DomainProfile:
    id: DomainIdType
    label: str
    keywords: tuple[str, ...]
    expected_deliverables: tuple[str, ...]
    missing_checks: tuple[str, ...]
    dod_criteria: tuple[str, ...]
    domain_questions: tuple[str, ...]
    axis_weights: dict[AxisType, float]


DOMAIN_PROFILES: dict[DomainIdType, DomainProfile] = {
    "website_development": DomainProfile(
        id="website_development",
        label="Website Development",
        keywords=("website", "landing page", "portfolio", "brochure site", "webflow", "wordpress", "bakery", "pages"),
        expected_deliverables=("Responsive Web Pages", "Navigation & Contact Flow", "SEO Metadata & Hosting Setup"),
        missing_checks=("Exact page count & sitemap", "Copy & photography ownership", "Domain & SSL hosting target"),
        dod_criteria=("Responsive across mobile, tablet, and desktop", "All links, forms, and metadata validated", "Deployed to staging/production URL with SSL"),
        domain_questions=(
            "Which exact pages are needed (e.g., Home, About, Services, Contact) and what goes on each?",
            "Who owns the domain name, hosting account, and final text/images?",
        ),
        axis_weights={"deliverables": 20.0, "features": 18.0, "timeline": 20.0, "ownership": 17.0, "constraints": 15.0, "definition_of_done": 10.0},
    ),
    "saas_application": DomainProfile(
        id="saas_application",
        label="SaaS Applications",
        keywords=("saas", "multi-tenant", "subscription", "billing", "user roles", "portal", "web app", "tenant", "workspace"),
        expected_deliverables=("Multi-Role Web Application", "Authentication & Tenant Isolation", "Subscription Billing & Admin Controls"),
        missing_checks=("User role permissions matrix", "Subscription tiers & billing provider", "Onboarding & admin audit requirements"),
        dod_criteria=("Role-based access enforced on every protected API", "Billing webhooks tested in sandbox", "Automated test suite & deployment runbook delivered"),
        domain_questions=(
            "What distinct user roles (e.g., Admin, Team Member, Viewer) exist and what can each access?",
            "Are multi-tenant organizations and recurring subscription tiers required in v1?",
        ),
        axis_weights={"deliverables": 18.0, "features": 24.0, "timeline": 18.0, "ownership": 12.0, "constraints": 18.0, "definition_of_done": 10.0},
    ),
    "mobile_application": DomainProfile(
        id="mobile_application",
        label="Mobile Applications",
        keywords=("mobile app", "ios", "android", "flutter", "react native", "play store", "app store", "cross-platform"),
        expected_deliverables=("iOS & Android Client Builds", "Backend API & Push Infrastructure", "Store Submission Assets"),
        missing_checks=("Target OS (iOS, Android, or both)", "Offline behavior & push notifications", "App Store / Play Store developer accounts"),
        dod_criteria=("Tested on real iOS/Android viewports", "Push permissions and deep links verified", "Signed release build ready for store review"),
        domain_questions=(
            "Do you need both iOS and Android at launch, and do you already have Apple/Google Developer accounts?",
            "Does the app require offline mode, GPS permissions, or push notifications?",
        ),
        axis_weights={"deliverables": 20.0, "features": 22.0, "timeline": 18.0, "ownership": 14.0, "constraints": 16.0, "definition_of_done": 10.0},
    ),
    "ecommerce_platform": DomainProfile(
        id="ecommerce_platform",
        label="E-commerce Platforms",
        keywords=("ecommerce", "e-commerce", "store", "cart", "checkout", "orders", "cake orders", "catalog", "inventory", "shopify"),
        expected_deliverables=("Product Catalog & Filtering", "Cart & Secure Checkout", "Order & Inventory Management"),
        missing_checks=("SKU count & variant rules", "Payment gateway & shipping/tax rules", "Order status notification & refund workflow"),
        dod_criteria=("Cart, coupon, tax, and checkout flows tested end-to-end", "Payment webhook failures handled gracefully", "Admin can update stock and fulfill orders"),
        domain_questions=(
            "How many products/variants are in your initial catalog, and who will upload product photos & pricing?",
            "Which payment gateway, shipping zones, and tax/GST rules must be supported?",
        ),
        axis_weights={"deliverables": 20.0, "features": 22.0, "timeline": 16.0, "ownership": 16.0, "constraints": 16.0, "definition_of_done": 10.0},
    ),
    "ui_ux_branding": DomainProfile(
        id="ui_ux_branding",
        label="UI/UX and Branding",
        keywords=("ui/ux", "figma", "wireframe", "prototype", "branding", "logo", "design system", "mockup", "typography"),
        expected_deliverables=("Wireframes & User Flows", "High-Fidelity Figma Screens", "Design System & Style Guide"),
        missing_checks=("Number of key screens & breakpoints", "Existing brand assets vs new logo", "Clickable prototype & revision rounds"),
        dod_criteria=("Organized Figma file with reusable components", "WCAG contrast & typography tokens verified", "Exportable assets ready for engineering handoff"),
        domain_questions=(
            "How many unique screens/flows need high-fidelity Figma designs, and are desktop + mobile frames required?",
            "Do you already have a logo/color palette or should visual identity creation be included?",
        ),
        axis_weights={"deliverables": 24.0, "features": 16.0, "timeline": 18.0, "ownership": 18.0, "constraints": 14.0, "definition_of_done": 10.0},
    ),
    "ai_ml_project": DomainProfile(
        id="ai_ml_project",
        label="AI/ML Projects",
        keywords=("ai", "ml", "machine learning", "llm", "chatbot", "rag", "nlp", "recommendation", "prediction", "model", "ocr"),
        expected_deliverables=("Inference Pipeline / Model Service", "Evaluation Benchmark & Guardrails", "UI / API Integration Layer"),
        missing_checks=("Training/evaluation dataset availability", "Accuracy/latency targets & hallucination guardrails", "LLM/GPU API cost ownership"),
        dod_criteria=("Model evaluated on holdout test cases", "Fallback & rate-limit handling tested", "Prompt/model telemetry and safety filters active"),
        domain_questions=(
            "What dataset or knowledge base do you already have, and what measurable accuracy/latency threshold defines success?",
            "Who will cover external LLM/compute API keys, and what fallback is needed if AI inference fails?",
        ),
        axis_weights={"deliverables": 18.0, "features": 22.0, "timeline": 16.0, "ownership": 16.0, "constraints": 18.0, "definition_of_done": 10.0},
    ),
    "automation_system": DomainProfile(
        id="automation_system",
        label="Automation Systems",
        keywords=("automation", "workflow", "scraper", "cron", "webhook", "zapier", "n8n", "bot", "sync", "pipeline"),
        expected_deliverables=("Automated Workflow Scripts", "Trigger & Error-Retry Logic", "Execution Logs & Alerting"),
        missing_checks=("Source/target API credentials & rate limits", "Run schedule / trigger events", "Failure notification channel & retry policy"),
        dod_criteria=("Idempotent execution without duplicate records", "Rate-limit and transient failure retries verified", "Clear run logs & failure alerts operational"),
        domain_questions=(
            "Which exact tools/APIs are connected, and do you already have API credentials and permission scopes?",
            "What should happen when an external API fails or rate-limits—retry queue, Slack alert, or email?",
        ),
        axis_weights={"deliverables": 18.0, "features": 22.0, "timeline": 18.0, "ownership": 14.0, "constraints": 18.0, "definition_of_done": 10.0},
    ),
    "dashboard_analytics": DomainProfile(
        id="dashboard_analytics",
        label="Dashboard and Analytics Projects",
        keywords=("dashboard", "analytics", "charts", "kpi", "metrics", "reporting", "csv export", "admin dashboard", "logistics"),
        expected_deliverables=("Interactive KPI & Chart Views", "Data Ingestion / Query Layer", "Filtering & CSV/PDF Exports"),
        missing_checks=("Exact KPIs & chart types required", "Data sources & refresh frequency", "User role access & export formats"),
        dod_criteria=("All charts match verified query aggregates", "Date/segment filters handle empty states cleanly", "Exports validated across large datasets"),
        domain_questions=(
            "Which exact KPIs, charts, and filters must appear on the dashboard, and where does the live data originate?",
            "How frequently must metrics refresh (real-time streaming vs hourly/daily) and who can export data?",
        ),
        axis_weights={"deliverables": 20.0, "features": 22.0, "timeline": 18.0, "ownership": 14.0, "constraints": 16.0, "definition_of_done": 10.0},
    ),
    "custom_software": DomainProfile(
        id="custom_software",
        label="Custom Software Development",
        keywords=("custom software", "erp", "crm", "internal tool", "desktop", "enterprise", "system", "platform"),
        expected_deliverables=("Core Software Modules", "Database & Auth Layer", "Deployment & Documentation"),
        missing_checks=("Core user workflows & integration specs", "Deployment environment (cloud vs on-prem)", "Maintenance & acceptance sign-off criteria"),
        dod_criteria=("End-to-end integration tests passing", "Security & backup procedures documented", "Production deployment & walkthrough complete"),
        domain_questions=(
            "What are the top 3 end-to-end workflows this software must automate or replace?",
            "Where will the system be hosted and what compliance, backup, or uptime guarantees are expected?",
        ),
        axis_weights={"deliverables": 20.0, "features": 20.0, "timeline": 18.0, "ownership": 14.0, "constraints": 18.0, "definition_of_done": 10.0},
    ),
}


def detect_project_domain(text: str, domain_override: DomainIdType | None = None) -> DomainAssessment:
    """Scores the 9 supported domains using keyword matching and returns suggested + active profile."""
    lower = text.lower()
    scores: list[tuple[DomainIdType, int, list[str]]] = []

    for dom_id, prof in DOMAIN_PROFILES.items():
        hits = [kw for kw in prof.keywords if re.search(rf"\b{re.escape(kw)}\b", lower)]
        score = len(hits) * 2
        # Extra boost for strong domain anchors
        if dom_id == "ecommerce_platform" and any(k in hits for k in ("ecommerce", "e-commerce", "checkout", "cart", "cake orders")):
            score += 3
        if dom_id == "dashboard_analytics" and any(k in hits for k in ("dashboard", "analytics", "csv export")):
            score += 3
        if dom_id == "mobile_application" and any(k in hits for k in ("mobile app", "ios", "android", "flutter", "react native")):
            score += 3
        if dom_id == "ai_ml_project" and any(k in hits for k in ("ai", "ml", "llm", "chatbot", "machine learning")):
            score += 3
        if dom_id == "saas_application" and any(k in hits for k in ("saas", "multi-tenant", "subscription", "user roles")):
            score += 2
        scores.append((dom_id, score, hits))

    scores.sort(key=lambda item: item[1], reverse=True)
    top_id, top_score, top_hits = scores[0]
    if top_score == 0:
        top_id = "website_development" if "site" in lower else "custom_software"
        top_hits = []

    active_id: DomainIdType = domain_override or top_id
    active_prof = DOMAIN_PROFILES[active_id]
    confidence = min(0.96, round(0.42 + top_score * 0.08, 2)) if top_score > 0 else 0.45

    reasons = (
        [f'Matched domain signals: {", ".join(top_hits[:5])}.']
        if top_hits
        else ["No explicit platform keyword found; defaulted cleanly based on general scope phrasing."]
    )
    if domain_override and domain_override != top_id:
        reasons.append(f"Manually overridden by user from auto-suggested {DOMAIN_PROFILES[top_id].label}.")

    return DomainAssessment(
        detected_domain=top_id,
        active_domain=active_id,
        domain_label=active_prof.label,
        confidence=confidence,
        detection_reasons=reasons,
        expected_deliverables=list(active_prof.expected_deliverables),
        domain_missing_checks=list(active_prof.missing_checks),
        domain_questions=list(active_prof.domain_questions),
    )
