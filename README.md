# BriefReady — Evidence-Grounded Project Scope Intelligence Platform

**Team SVIDIA** · CodeWarriors India 2026 (Round 3 — Final Product)

- **Live Deployed Product:** https://briefready-svidia.onrender.com
- **Public Source Code:** https://github.com/Sujanps29-cyber/BriefReady-SVIDIA
- **Database:** MongoDB Atlas (`Cluster0`, AWS `AP_SOUTH_1`) with automatic SQLite & browser offline fallbacks

BriefReady turns vague, informal WhatsApp, email, Slack, and code-mixed Indian client messages into **verified, quote-anchored engineering briefs** — separating confirmed facts from unclear phrasing and missing decisions without ever inventing unstated budgets, timelines, or features.

### Zero-Login Judging & Optional Demo Account

- **Open Guest Access (Zero Login Required):** Judges can open https://briefready-svidia.onrender.com and click **Open Brief Studio →** or **Analyze & Open Studio →** immediately — every feature works without creating an account, OTP verification, or mandatory Terms & Conditions checkboxes.
- **Optional Judge Demo Account (Displayed on Sign-In Page):**
  - **Email:** `demo@briefready.app`
  - **Password:** `Demo@2026`
  - Click **Fill Demo** on the Sign-In card for 1-click sign-in and cross-session brief history sync.

---

## The Three Committed Round 3 Improvements (All Shipped)

1. **Shareable Client Clarification & Sign-Off Links**
   - Generate a unique token-protected URL (`/?share=<token>`) directly from BriefReady Studio — zero client login required.
   - Clients answer open `P0`/`P1`/`P2` questions, resolve flagged contradictions, and approve/sign off scope.
   - Every reply passes through the **Two-Pass Substring Verifier Gate**, updates the MongoDB Atlas/SQLite brief record, appends a timestamped approval audit trail, and syncs back into Studio in 1 click.

2. **Expanded Regional Code-Mixed NLP Engine (5 Indian Languages)**
   - Preserves **Hinglish (Hindi-English)** and adds curated phrase packs for **Kannada-English (Kanglish)**, **Tamil-English (Tanglish)**, **Telugu-English (Tenglish)**, and **Marathi-English (Minglish)** (`backend/regional_nlp.py`).
   - Always preserves exact verbatim `[start:end]` source quotes inside evidence records; normalized English meanings appear separately alongside crisp English clarification questions.

3. **Direct Intake Webhooks & Sprint-Board Handover Sync (Jira, Linear & Notion)**
   - **Intake Webhook (`POST /api/webhooks/intake`)** ingests forwarded WhatsApp/Email/Slack messages, analyzes them, logs events in the live **Intake Inbox**, and auto-creates shareable client links.
   - **Sprint-Board Sync (`POST /api/integrations/export`)** builds ready-to-import payloads for **Jira Cloud** (ADF JSON + CSV), **Linear** (GraphQL mutations), and **Notion** (Pages/Blocks API JSON), plus an SSRF-protected outbound HTTPS push option (`POST /api/integrations/push`).

---

## Complete Feature Set

- **Two-Pass Deterministic Substring Verifier Gate** enforcing verbatim `[start:end]` quote citations (`0%` silent assumptions)
- **168-Term Ambiguity Lexicon** + **PII Scrubber** (masks emails/phones before inference)
- **Multi-Turn Conversation Intelligence** merging client replies and auto-resolving open questions only with concrete evidence
- **Cross-Clause Contradiction Detection Engine** with Clause A vs Clause B quotes and Resolve/Dismiss history
- **Hidden Technical Dependency Radar** with an interactive 3-column **SVG Dependency Graph**
- **Domain-Adaptive Analysis** across **9 project domains** with auto-detection + manual rubric override
- **Smart Scope & Complexity Analyzer** (no invented costs or timelines)
- **Intelligent Definition of Done Generator** (`Pending` by default; never auto-verified)
- **Scope Change Detection & Diff** comparing revised requests side-by-side
- **9-Factor Smart Project Readiness Report** with live dynamic recalculation
- **Client Question Quality Intelligence** (deduplication, topic grouping, blocker flags, reorder, WhatsApp/Email/Plain export)
- **Heuristic Project Risk Prediction** (`is_heuristic=True`)
- **Advanced Brief Version Control** (snapshots, diff, restore, chronological timeline)
- **Developer Handover Generator** (Markdown, JSON, Print/PDF)
- **Feature Traceability Matrix (`REQ-01+`)** with 1-click **Locate Quote →** jump to Studio
- **Wide Crystal-Clear 3D Three.js Verifier Lab & 3D Dependency Orbit** with pure WebGL `1024px` sprite labels and full-width architecture table below the canvas
- **Optional PBKDF2 Auth + MongoDB Atlas Sync** (Guest mode stays open for zero-barrier judging) + **React ErrorBoundary**

---

## Architecture

```text
Raw Client Message (English / 5 Regional Code-Mixed Packs / Webhook)
   │
   ▼
[ Optional PII Scrubber ] ──► [ Pass 1: Offset Indexer + 168 Lexicon + 9 Domain Rubrics ]
                                    │
                                    ▼
                         [ Pass 2: Deterministic Substring Verifier Gate ]
                           ├── Confirmed (EXACT / HINGLISH_MATCH) ──► Brief, DoD, Traceability, Jira/Linear/Notion
                           ├── Unclear / Conflict / Missing       ──► P0/P1 Questions, Share Link Sign-Off
                           └── Unanchored Claims                  ──► BLOCKED (Locked: To be confirmed)
```

---

## Key API Endpoints (26 REST Endpoints + SPA Fallback)

| Method & Route | Description |
|---|---|
| `GET /api/ping` | Zero-DB fast keep-alive probe (`{"ok": true}`) |
| `GET /api/health` | Service status, lexicon count, regional language count & MongoDB Atlas ping |
| `GET /api/samples` / `/api/domains` / `/api/languages` | Sample briefs (English + 5 regional), 9 domain rubrics, 5 language packs |
| `POST /api/analyze` | Core Two-Pass analysis with optional `scrub_pii` and `domain_override` |
| `POST /api/analyze/follow-up` | Multi-turn client reply verification & question auto-resolution |
| `POST /api/analyze/compare` | Side-by-side scope diff & creep warnings |
| `POST /api/share` · `GET /api/share/{token}` · `POST /api/share/{token}/respond` · `GET /api/share/{token}/sync` | Token-protected client clarification & sign-off lifecycle |
| `POST /api/webhooks/intake` · `GET /api/webhooks/intake` | Direct message intake webhook & recent inbox |
| `POST /api/integrations/export` · `POST /api/integrations/push` | Jira / Linear / Notion exporters & SSRF-protected HTTPS push |
| `POST /api/export` · `POST /api/export/handover` | Markdown / JSON brief & developer handover exports |
| `POST /api/auth/*` · `GET/POST/DEL /api/briefs` | PBKDF2 authentication & MongoDB Atlas saved brief CRUD |

---

## Clone & Run Locally

### Prerequisites
- Python `3.11+` (tested on `3.13`)
- Node.js `18+` / `npm`

### 1. Clone & Set Up Backend
```bash
git clone https://github.com/Sujanps29-cyber/BriefReady-SVIDIA.git
cd BriefReady-SVIDIA

python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r backend/requirements.txt
```

### 2. Optional Environment Variables
Copy `.env.example` to `.env`:
```env
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority&appName=BriefReady
MONGO_DB_NAME=briefready_svidia
GEMINI_API_KEY=   # Optional; deterministic engine runs offline without this key
```
*(If `MONGO_URI` is left blank, the app automatically falls back to local SQLite at `data/briefready_local.db`.)*

### 3. Build Frontend & Start Unified Server
```bash
cd frontend
npm install
npm run build
cd ..

python -m uvicorn backend.main:app --reload --port 8000
```
Open **http://127.0.0.1:8000**.

*(For hot-reload frontend development, run `npm run dev` inside `frontend/` alongside Uvicorn on port `8000`.)*

---

## Automated Testing

```bash
python -m pytest backend/tests/test_engine.py -v
```
All **19 automated tests** cover zero-hallucination triage, substring gate rejection, PII scrubbing, auth/brief CRUD, public demo judge account login, all 5 regional code-mixed languages (with strict verbatim quote checks), contradiction detection & unrelated isolation, dependency radar graph, 9 domain rubrics, multi-turn follow-up resolution, scope diff & handover export, RFC-3986 MongoDB URI sanitization, `/api/ping` & empty-input guards (analyze, follow-up, compare), shareable client links & duplicate sign-off idempotency, webhook intake, Jira/Linear/Notion exports, SSRF protection, path-traversal blocking, and sanitized `/api/health` responses.

---

## Eliminating Render Free-Tier Cold Starts

Render's **Free** web service plan sleeps after 15 minutes of inactivity, displaying Render's *"Application loading / Service waking up"* screen for ~30–50 seconds on the next request. Code inside a sleeping container cannot wake itself up, so this repository includes:

1. **Zero-DB fast endpoint:** `GET /api/ping` responds in `<1 ms` without touching MongoDB.
2. **GitHub Actions keep-alive workflow:** [`.github/workflows/keepalive.yml`](.github/workflows/keepalive.yml) pings `https://briefready-svidia.onrender.com/api/ping` every 10 minutes automatically.
3. **Recommended for 100% zero-sleep during judging:** Add a free **5-minute HTTP monitor** at [UptimeRobot](https://uptimerobot.com) or [cron-job.org](https://cron-job.org) targeting `https://briefready-svidia.onrender.com/api/ping` (or upgrade Render to Starter for native always-on compute).

---

## Team SVIDIA

| Member | Role |
|---|---|
| **SUJAN PS** *(Team Lead)* | Architecture, Two-Pass Verifier Gate, MongoDB Atlas, GitHub & Render Ops |
| **SHASHANK S** | NLP & Ambiguity Lexicon, 5-Language Regional Code-Mixed Engine & Contradictions |
| **VARUN SHETTY** | FastAPI Backend, Auth Sessions, Shareable Client Links & Intake Webhooks |
| **VIJAY DR** | 3-Pane Studio UX, Traceability Matrix, Version Control, Share Portal & Handover UI |
| **SUSHANTH SHETTY** | Wide 3D Three.js Lab & Dependency Orbit, SVG Radar Graph & Automated QA |

---

## Roadmap

- Native OAuth connectors for one-click Jira Cloud, Linear, and Notion workspace syncing
- Direct WhatsApp Business API & Gmail/Slack forwarding bots backed by signed webhooks
- Team RBAC workspaces with multi-member brief review & comment threads
- Benchmark evaluation dataset across 200+ anonymized regional Indian client briefs
