# Medora

An AI-assisted hospital registration and appointment system, built as an academic prototype. A patient chats with Medora in Thai or English, registers, finds a doctor and books a real appointment. Hospital staff see that booking straight away in their dashboard.

All hospital, doctor and patient data is fictional. Medora does not diagnose, recommend treatment, triage emergencies or take payments.

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, Lucide |
| Backend | Python, FastAPI, Pydantic, SQLAlchemy, Alembic |
| Records | PostgreSQL 16: the only source of patients, slots and bookings |
| Knowledge graph | Neo4j 5, Cypher |
| AI | OpenAI chat completions with strict tool calling, plus retrieval over hospital knowledge |

## Run it

You need Docker Desktop. An OpenAI API key is needed for the real AI; without one, use option B.

```bash
cp .env.example .env
```

**Option A, real GPT:** put your key in `.env` as `OPENAI_API_KEY=...`, then run:

```bash
docker compose up --build
```

**Option B, no key:** in `.env`, uncomment the two lines under "Option B", then run:

```bash
docker compose --profile stub up --build
```

Option B uses a keyword stand-in instead of an AI model. It exercises the whole workflow, but it only understands simple phrasing, and the chat shows a banner saying so. See `data/synthetic/test_conversations.json` for phrasing that works.

Then open:

| What | Where |
|---|---|
| Medora | http://localhost:8081 |
| API docs | http://localhost:8001/api/docs |
| Neo4j browser | http://localhost:7474 (user `neo4j`, password in `.env`) |

The first start takes a few minutes. The database migrates and seeds itself.

### Demo accounts

The password for all of them is `Medora123!`.

| Role | Email | Log in at |
|---|---|---|
| Administrator | admin@medora.example.com | /staff/login |
| Staff | staff@medora.example.com | /staff/login |
| Patient | patient001@example.com to patient005@example.com | /login |

## The acceptance walkthrough

1. Open http://localhost:8081 and choose **Create account**. Accept the privacy notice.
2. Choose **Register with Medora** and give your details in chat. Press **Confirm** to receive a patient ID.
3. Ask "I want an appointment with a heart specialist", or the same in Thai: "ฉันอยากนัดหมอหัวใจ".
4. Pick a time, check the summary, and press **Confirm**. You get an appointment slip with an appointment ID.
5. In a private window, log in at /staff/login as staff. The booking is in **Appointments** and the **Dashboard** counts.

## Run without Docker

You need Python 3.12 or later, Node 22, and PostgreSQL. Neo4j is optional: without it, Medora uses a labelled PostgreSQL fallback.

```bash
# In PostgreSQL, once:
#   CREATE ROLE medora LOGIN PASSWORD 'medora' CREATEDB;
#   CREATE DATABASE medora OWNER medora;
#   CREATE DATABASE medora_test OWNER medora;

cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
alembic upgrade head
python -m scripts.seed
uvicorn app.main:app --port 8000
```

Without a key, also run `uvicorn scripts.offline_llm_stub:app --port 9100` in a second terminal, and set `OPENAI_BASE_URL=http://localhost:9100/v1` and `OPENAI_MODEL=medora-offline-stub` before starting the backend.

```bash
cd frontend
npm install
npm run dev     # http://localhost:5173
```

To start again with fresh data and a new 6-week schedule, run `python -m scripts.seed --reset`. Seeded slots run for 6 weeks from the seed date. An administrator can add more from **Doctors > Schedule**.

## Tests

```bash
cd backend && pytest                    # needs the medora_test database
cd frontend && npm test
cd frontend && node e2e/acceptance.cjs  # needs Playwright and a running stack
```

### The two checks to run on your machine

These could not run where Medora was built. Results so far are in [docs/testing/TEST_REPORT.md](docs/testing/TEST_REPORT.md).

**Real GPT evaluation.** This runs the 20 scripted conversations against your model and writes `docs/testing/evaluation-gpt.json`. It costs a small amount of API credit, and it wipes `medora_test`.

```bash
cd backend && OPENAI_API_KEY=sk-... python -m scripts.evaluate
```

**Real Neo4j.** With the Compose stack running, this runs the graph tests against Neo4j itself. Note that it replaces the graph with the contents of `medora_test`, so run `docker compose restart backend` afterwards.

```bash
cd backend && NEO4J_TEST_URI=bolt://localhost:7687 NEO4J_PASSWORD=medora-graph pytest tests/test_knowledge_graph.py
```

## How it stays safe

- **The AI only asks.** It has 11 controlled tools. The backend validates every request and takes the patient's identity from the login, never from the model.
- **Nothing is saved on the model's word.** `create_appointment`, `cancel_appointment`, `reschedule_appointment` and `register_patient` only prepare a summary. The change runs when the patient presses Confirm or replies with a plain yes. That path is backend code, and the model has no tool that reaches it.
- **Success messages come from the database.** The backend writes them after the commit. A reply guard replaces any model text that claims an outcome or quotes an ID that no record supports.
- **Double booking is stopped by PostgreSQL.** A partial unique index allows one non-cancelled appointment per slot, behind row locks and idempotency keys.
- **Neo4j says who, PostgreSQL says when.** The graph holds no availability.

## Project layout

```
backend/app/ai/               orchestrator, tools, confirmation gate, retrieval, prompts
backend/app/knowledge_graph/  Cypher queries, sync, PostgreSQL fallback
backend/app/services/         booking engine, patients, validation, audit, settings
backend/app/api/routes/       REST endpoints
backend/migrations/           Alembic migrations
backend/scripts/              seed, synthetic data, offline stub, evaluation, API docs
backend/tests/                pytest suite
frontend/src/                 pages, layouts, components, contexts, services
frontend/e2e/                 browser acceptance run
data/synthetic/               departments, doctors, patients, FAQs, 20 test conversations
data/knowledge_base/          hospital documents in English and Thai
docs/                         architecture, ER diagram, API reference, test report
```
