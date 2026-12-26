from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

Axis = Literal[
    "deliverables",
    "features",
    "timeline",
    "ownership",
    "constraints",
    "definition_of_done",
]
Priority = Literal["P0", "P1", "P2"]


@dataclass(frozen=True)
class AmbiguityRule:
    term: str
    axis: Axis
    priority: Priority
    unsettled_decision: str
    question_template: str


# Curated 160+ term Ambiguity & Weasel-Word Lexicon across 6 brief axes
AMBIGUITY_LEXICON: list[AmbiguityRule] = [
    # --- Aesthetic / Subjective Design Modifiers ---
    *[
        AmbiguityRule(
            term=w,
            axis="deliverables",
            priority="P1",
            unsettled_decision=f'Subjective visual style ("{w}") has no design references, layout system, or brand guide.',
            question_template=f'You mentioned "{w}" — could you share 2–3 reference links or brand guidelines so we align on the exact visual style?',
        )
        for w in [
            "modern",
            "clean",
            "sleek",
            "minimal",
            "minimalist",
            "nice",
            "good",
            "cool",
            "amazing",
            "awesome",
            "beautiful",
            "pretty",
            "attractive",
            "aesthetic",
            "trendy",
            "stylish",
            "fresh",
            "premium",
            "luxury",
            "professional",
            "polished",
            "catchy",
            "eye-catching",
            "impressive",
            "classy",
            "elegant",
            "vibrant",
            "wow",
            "stunning",
            "futuristic",
            "contemporary",
            "corporate",
            "friendly",
            "playful",
            "bold",
        ]
    ],
    # --- Unquantified Complexity / Simplicity ---
    *[
        AmbiguityRule(
            term=w,
            axis="features",
            priority="P0",
            unsettled_decision=f'Complexity modifier ("{w}") does not specify exact workflows, user roles, or edge cases.',
            question_template=f'When you say "{w}", which exact user actions and screens are essential for launch versus nice-to-have?',
        )
        for w in [
            "simple",
            "basic",
            "standard",
            "normal",
            "regular",
            "lightweight",
            "straightforward",
            "easy",
            "user-friendly",
            "intuitive",
            "seamless",
            "smooth",
            "smart",
            "intelligent",
            "automated",
            "dynamic",
            "interactive",
            "rich",
            "full",
            "complete",
            "end-to-end",
            "comprehensive",
            "robust",
            "powerful",
            "advanced",
            "next-gen",
            "scalable",
            "flexible",
            "customizable",
            "modular",
            "all-in-one",
            "everything",
            "full-featured",
        ]
    ],
    # --- Vague Timeline / Urgency Expressions ---
    *[
        AmbiguityRule(
            term=w,
            axis="timeline",
            priority="P0",
            unsettled_decision=f'Relative time phrase ("{w}") gives no calendar target date or milestone deadline.',
            question_template=f'What exact target launch date or week does "{w}" mean for your team?',
        )
        for w in [
            "quickly",
            "quick",
            "asap",
            "a.s.a.p",
            "soon",
            "urgent",
            "urgently",
            "fast",
            "rapidly",
            "immediately",
            "right away",
            "at the earliest",
            "early",
            "shortly",
            "in a bit",
            "few days",
            "couple of days",
            "few weeks",
            "couple of weeks",
            "next week",
            "this week",
            "this month",
            "next month",
            "before launch",
            "before event",
            "on priority",
            "tight timeline",
            "shortly after",
            "whenever ready",
            "flexible timeline",
            "no rush",
        ]
    ],
    # --- Unquantified Scope / Quantity Hedges ---
    *[
        AmbiguityRule(
            term=w,
            axis="deliverables",
            priority="P0",
            unsettled_decision=f'Quantity hedge ("{w}") leaves exact page, screen, or module count undefined.',
            question_template=f'Could you confirm the exact list of pages or screens instead of "{w}"?',
        )
        for w in [
            "few",
            "some",
            "several",
            "multiple",
            "various",
            "many",
            "couple",
            "handful",
            "etc",
            "and all",
            "and more",
            "and stuff",
            "things like that",
            "similar",
            "something like",
            "kind of",
            "sort of",
            "maybe",
            "probably",
            "possibly",
            "around",
            "roughly",
            "approximately",
            "approx",
            "at least",
            "or so",
            "plus",
            "whatever is needed",
            "usual",
            "typical",
        ]
    ],
    # --- Budget / Constraints Hedges ---
    *[
        AmbiguityRule(
            term=w,
            axis="constraints",
            priority="P1",
            unsettled_decision=f'Constraint phrase ("{w}") states no concrete budget range, tech stack, or hosting limit.',
            question_template=f'You mentioned "{w}" — do you have a specific budget range, preferred tech stack, or hosting constraint?',
        )
        for w in [
            "cheap",
            "affordable",
            "budget-friendly",
            "low cost",
            "low-cost",
            "economical",
            "reasonable",
            "cost-effective",
            "minimal budget",
            "tight budget",
            "startup budget",
            "open",
            "open to suggestions",
            "best stack",
            "best tech",
            "latest tech",
            "anything works",
            "you decide",
            "up to you",
            "high performance",
            "secure",
            "fast loading",
            "seo friendly",
            "mobile friendly",
        ]
    ],
    # --- Ownership / Handoff / Done Hedges ---
    *[
        AmbiguityRule(
            term=w,
            axis="ownership",
            priority="P1",
            unsettled_decision=f'Responsibility phrase ("{w}") leaves content, asset, or deployment ownership unclear.',
            question_template=f'Regarding "{w}" — will your team supply the final copy, images, and credentials, or should we handle them?',
        )
        for w in [
            "we have some",
            "partial content",
            "draft content",
            "will share later",
            "send later",
            "ready soon",
            "help with content",
            "handle everything",
            "take care of it",
            "deploy",
            "live",
            "launch",
            "ready to go",
            "production ready",
            "finished",
        ]
    ],
]

LEXICON_COUNT = len(AMBIGUITY_LEXICON)


SAMPLE_REQUESTS: list[dict[str, str]] = [
    {
        "id": "modern-website-quickly",
        "title": "Official Example · Modern Website",
        "tag": "Ultra-Vague",
        "text": "Build a modern website quickly.",
    },
    {
        "id": "bakery-whatsapp",
        "title": "Bakery Shop · WhatsApp DM",
        "tag": "Chat Request",
        "text": (
            "Hi team, can you build a modern website quickly for our new bakery business? "
            "We need Home, Menu, and Contact pages, and maybe online cake orders too. "
            "We want it clean and mobile friendly on a tight budget."
        ),
    },
    {
        "id": "fitness-app-email",
        "title": "Fitness MVP · Detailed Email",
        "tag": "Mixed Clarity",
        "text": (
            "Hello, we need a cross-platform mobile app for our fitness coaching studio by 15th January 2027. "
            "Confirmed features: user login with email, workout video library, and Stripe subscription billing. "
            "Our trainer team will provide all workout videos and copy, and our budget cap is ₹1,80,000. "
            "Make the UI sleek and intuitive, and let us know what else you need to start."
        ),
    },
    {
        "id": "saas-portal-vague",
        "title": "B2B SaaS · Dashboard Request",
        "tag": "Missing DoD",
        "text": (
            "Hey, looking for someone to create a scalable admin dashboard for our logistics startup ASAP. "
            "It should show live shipment tracking, user roles, CSV export, and notifications. "
            "Tech stack is open to suggestions—just keep it fast, secure, and user-friendly."
        ),
    },
    {
        "id": "portfolio-pii-test",
        "title": "Consultant · Contains PII",
        "tag": "PII Scrub Demo",
        "text": (
            "Hi Sujan, this is Priya Sharma (priya.sharma@studioexample.in, +91 9876543210). "
            "I need a simple 4-page architecture portfolio website (Home, Projects, About, Contact) "
            "launched before 10th February. I will provide all project photos and text. "
            "Please keep the layout minimal and modern and deploy it on Vercel."
        ),
    },
    {
        "id": "hinglish-ecommerce-dm",
        "title": "D2C Fashion · Hinglish WhatsApp",
        "tag": "Hinglish + Deps",
        "text": (
            "Bhai website jaldi chahiye for our ethnic wear store. Thoda modern look hona chahiye. "
            "Payment option bhi add karna hai and user login with order history. "
            "Budget abhi fix nahi hai, simple website chahiye but all features should be there."
        ),
    },
    {
        "id": "contradictory-saas-request",
        "title": "FinTech · Conflicting Brief",
        "tag": "Contradictions + Radar",
        "text": (
            "We need a simple one-page website on a tight budget of ₹15,000, ready within 5 days. "
            "Users must have multi-tenant user roles, multiple dashboards, real-time chat, "
            "file uploads, online payments, and an admin panel with full RBAC analytics. "
            "Keep it desktop-only on mobile app."
        ),
    },
    {
        "id": "kanglish-bakery-dm",
        "title": "Bengaluru Bakery · Kannada-English",
        "tag": "Kanglish NLP",
        "text": (
            "Namaskara team, website bega beku for our bakery shop. Channagide modern look irbeku. "
            "Payment option kuda haakbeku and login add maadbeku. "
            "Budget innu fix aagilla, ella features irbeku. Content naavu kodthini."
        ),
    },
    {
        "id": "tanglish-store-dm",
        "title": "Chennai Store · Tamil-English",
        "tag": "Tanglish NLP",
        "text": (
            "Bro website seekiram venum for our clothing store. Nalla modern look irukkanum. "
            "Payment option add pannanum and login venum. "
            "Budget innum fix pannala, ella features irukkanum. Photos apram anuppuren."
        ),
    },
    {
        "id": "tenglish-clinic-dm",
        "title": "Hyderabad Clinic · Telugu-English",
        "tag": "Tenglish NLP",
        "text": (
            "Hi sir, website twaraga kavali for our clinic booking. Manchi modern look undali. "
            "Payment option add cheyali and admin panel kavali. "
            "Budget inka fix avvaledu, anni features undali. Content memu isthamu."
        ),
    },
    {
        "id": "minglish-cafe-dm",
        "title": "Pune Cafe · Marathi-English",
        "tag": "Minglish NLP",
        "text": (
            "Hi, website lavkar pahije for our cafe orders. Changla modern look hava. "
            "Payment option add karaycha aahe and login pahije. "
            "Budget ajun fix nahiye, sagale features have. Content amhi deu."
        ),
    },
]
