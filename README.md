# BriefReady — Evidence-Grounded Brief & Ambiguity Intelligence
**Team SVIDIA · CodeWarriors India 2026 (Round 2 — The Build)**

BriefReady transforms unstructured client chat and email requests into verified, editable project briefs, deliverables checklists, and copy-ready client questions—without ever inventing assumptions as facts.

## Core Capabilities Built
1. **Two-Pass Deterministic Substring Verification Gate (`backend/engine.py`)**: Every `Confirmed` or `Unclear` requirement is strictly verified against verbatim source substrings (`[start:end]` character offsets), backed by an LRU response cache. Unanchored claims are rejected or locked as `To be confirmed`.
2. **MongoDB Atlas Database & Secure Auth (`backend/database.py`, `backend/auth.py`)**: Salted PBKDF2-HMAC-SHA256 Sign Up / Sign In sessions and saved brief history persisted to **MongoDB Atlas** (`MONGO_URI`), with automatic zero-crash local SQLite fallback when running without an Atlas URI.
3. **168-Rule Ambiguity & Weasel-Word Lexicon (`backend/lexicon.py`)**: Flags subjective terms (*"modern"*, *"simple"*, *"quickly"*, *"ASAP"*, *"tight budget"*) and maps each to the unsettled engineering decision and clarifying question.
4. **Interactive 3-Pane Triage Studio (`WorkspaceView.jsx`)**:
   - Immutable original request with bidirectional click-to-highlight quote spans
   - Real-time telemetry strip (Words, Ambiguity Density %, P0 Blockers, Verifier Speed, Cloud Sync) & dynamic Clarity Score recomputation
   - Editable Draft Brief & Deliverables Checklist (`Confirmed` vs `To be confirmed` locks)
   - Prioritized (`P0` / `P1` / `P2`) Client Question Composer with 1-click Copy (WhatsApp / Email / Plain), Copy Markdown Brief, and JSON download
   - Optional local PII Scrubber (masks emails & phone numbers) + Browser/Cloud Draft Ledger
5. **Scroll-Reactive WebGL2 Particle Backdrop & Code-Split 3D Three.js Verifier Lab (`ParticleFieldBackdrop.jsx`, `VerifierCoreScene.jsx`)**: 20,384-particle morphing sculpture across 6 scroll stages plus lazy-loaded interactive 3D pipeline inspection.

## MongoDB Atlas Setup
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Paste your MongoDB Atlas connection string into `MONGO_URI` inside `.env` (and optionally `MONGO_DB_NAME=briefready_svidia`).
3. If `MONGO_URI` is left blank, BriefReady automatically falls back to `data/briefready_local.db` (SQLite) so the app always runs cleanly.

## Quick Local Run
### Backend (FastAPI)
```bash
python -m venv .venv
.venv\Scripts\activate   # Windows (or source .venv/bin/activate on Linux/macOS)
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8000
```

### Frontend (React + Vite + Three.js)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. (When `frontend/dist` is built via `npm run build`, FastAPI also serves the full app at `http://localhost:8000`.)

### Automated Tests
```bash
python -m pytest backend/tests/test_engine.py -v
```

## Team SVIDIA
- **SUJAN PS** (Team Lead) — `sujanps2909@gmail.com`
- **SHASHANK S** (#2)
- **VARUN SHETTY**
- **VIJAY DR**
- **SUSHANTH SHETTY**
- **SHASHANK S** (#6)
