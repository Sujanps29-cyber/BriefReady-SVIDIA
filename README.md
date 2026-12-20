# BriefReady — Evidence-Grounded Brief & Ambiguity Intelligence
**Team SVIDIA · CodeWarriors India 2026 (Round 2 — The Build)**

BriefReady transforms unstructured client chat and email requests into verified, editable project briefs, deliverables checklists, and copy-ready client questions—without ever inventing assumptions as facts.

## Core Capabilities Built
1. **Two-Pass Deterministic Substring Verification Gate (`backend/engine.py`)**: Every `Confirmed` or `Unclear` requirement is strictly verified against verbatim source substrings (`[start:end]` character offsets). Unanchored claims are rejected or locked as `To be confirmed`.
2. **160+ Term Ambiguity & Weasel-Word Lexicon (`backend/lexicon.py`)**: Flags subjective terms (*"modern"*, *"simple"*, *"quickly"*, *"ASAP"*, *"tight budget"*) and maps each to the unsettled engineering decision and clarifying question.
3. **Interactive 3-Pane Triage Studio (`WorkspaceView.jsx`)**:
   - Immutable original request with bidirectional click-to-highlight quote spans
   - Editable triaged requirements (`Confirmed` / `Unclear` / `Missing` + manual status overrides)
   - Editable Draft Brief & Deliverables Checklist (`Confirmed` vs `To be confirmed` locks)
   - Prioritized (`P0` / `P1` / `P2`) Client Question Composer with 1-click Copy (WhatsApp / Email / Plain), Copy Markdown Brief, and JSON download
   - Optional local PII Scrubber (masks emails & phone numbers) + Browser Draft Ledger (`localStorage`)
4. **Scroll-Reactive WebGL2 Particle Backdrop & 3D Three.js Verifier Lab (`ParticleFieldBackdrop.jsx`, `VerifierCoreScene.jsx`)**: 20,384-particle morphing sculpture across 6 scroll stages plus interactive 3D pipeline inspection.
5. **6-Axis Scope Clarity Waterfall & Substring Provenance Audit (`ProvenanceExplainerView.jsx`)**: Visualizes axis readiness scores and every verifier gate audit decision.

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
