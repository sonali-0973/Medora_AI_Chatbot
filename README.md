# Medora – AI Hospital Registration & Appointment System

Medora is an AI-assisted hospital registration and appointment management system developed as an academic project. It provides a bilingual chatbot that helps patients communicate with the hospital, complete registration, find suitable doctors, check appointment availability, and manage their appointments.

The system also provides a staff portal where hospital staff can manage patient information, doctors, departments, and appointments.

**Project Type:** AI Course Project  
**Application:** Hospital Registration and Appointment Management  
**Languages:** English and Thai

---

## 1. Project Objectives

The main objective of Medora is to simplify hospital registration and appointment booking through a conversational interface.

The project aims to:

- Provide an accessible bilingual hospital chatbot.
- Simplify patient registration through conversations.
- Help patients discover doctors and hospital departments.
- Allow patients to check available appointment slots and book appointments.
- Provide hospital staff with a centralized management dashboard.
- Apply controlled AI interactions with backend validation and user confirmation.

## 2. Main Features

### Patient Portal
- Patient registration through an AI chatbot.
- English and Thai language support.
- Doctor and department discovery.
- Appointment availability checking.
- Appointment booking with confirmation.
- Appointment cancellation and rescheduling.
- Patient profile and appointment history.

### Staff Portal
- Staff and administrator authentication.
- Patient information management.
- Doctor and department management.
- Appointment management.
- Appointment calendar and dashboard.
- Hospital service and bed management.

### AI Chatbot
- Natural-language interaction using OpenAI.
- Controlled function calling for hospital operations.
- Hospital information retrieval using TF-IDF.
- Bilingual responses in English and Thai.
- Backend validation before database operations.

## 3. Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| UI Styling | Tailwind CSS |
| Backend | Python, FastAPI |
| Database | PostgreSQL 16 |
| Knowledge Graph | Neo4j 5 |
| AI Integration | OpenAI SDK |
| Information Retrieval | TF-IDF, Scikit-learn |
| ORM | SQLAlchemy |
| Database Migration | Alembic |
| Containerization | Docker, Docker Compose |

## 4. System Architecture

Medora follows a layered architecture that separates the frontend, backend, AI processing, and data storage.

### Architecture Components

**Frontend**
- Patient website
- Staff portal
- Chat interface
- Appointment and management dashboards

**Backend**
- Authentication and authorization
- API endpoints
- Input validation
- Appointment and registration services
- Confirmation and database operations

**AI Layer**
- OpenAI chat completion
- Controlled tool calling
- Conversation orchestration
- Hospital information retrieval

**Data Layer**
- PostgreSQL for patient records, doctors, departments, appointments, and availability.
- Neo4j for relationships between hospitals, departments, doctors, specializations, and services.

### Patient Appointment Workflow

1. Patient accesses the Medora website.
2. Patient registers or logs into their account.
3. Patient communicates with the chatbot.
4. The AI identifies the patient's request and uses the appropriate backend tools.
5. The system retrieves hospital information, doctors, and available appointment slots.
6. Patient selects an appointment time.
7. Backend prepares an appointment summary.
8. Patient reviews and confirms the booking.
9. Backend validates and saves the appointment in PostgreSQL.
10. The confirmed appointment becomes available in the staff dashboard.

## 5. Data Sources

Medora uses team-generated synthetic hospital data for development, demonstration, and testing.

| Dataset | Records |
|---|---:|
| Hospital departments | 20 |
| Doctors | 23 |
| Specializations | 24 |
| Hospital services | 25 |
| Fictional patients | 100 |
| Hospital FAQs | 30 |
| Scripted test conversations | 20 |
| Sample appointments | 50 |

### Data Files

The project data is stored in the `data/` directory.

- `data/synthetic/hospital.json` – Departments, doctors, specializations, and services.
- `data/synthetic/patients.json` – Fictional patient information.
- `data/synthetic/faqs.json` – Bilingual hospital frequently asked questions.
- `data/synthetic/test_conversations.json` – Scripted conversations for testing.
- `data/knowledge_base/hospital.en.md` – English hospital information.
- `data/knowledge_base/hospital.th.md` – Thai hospital information.

**Data Privacy:** All patient and hospital demonstration records are fictional. No real patient medical records are used.

## 6. Responsible AI and Safety

AI is used as a supporting technology for the project, within the course requirement of a maximum 25% AI contribution.

The development team remains responsible for the main implementation, testing, technical decisions, and verification.

Medora applies several safety mechanisms:

- AI can request controlled backend functions but cannot directly modify database records.
- Patient identity is obtained from the authenticated session.
- Registration and appointment changes require patient confirmation.
- Backend validation checks submitted information.
- PostgreSQL enforces appointment slot constraints to prevent double booking.
- Successful operations are reported only after database confirmation.

**Project Limitations:** Medora is an administrative hospital assistant, not a medical diagnosis or treatment system. It does not provide clinical diagnosis, treatment recommendations, or emergency triage.

## 7. Installation and Setup

### Prerequisites

- Docker Desktop
- Docker Compose
- OpenAI API key (for real AI functionality)

### Step 1: Clone the Repository

```bash
git clone https://github.com/sonali-0973/Medora_AI_Chatbot.git

cd Medora_AI_Chatbot
```

### Step 2: Configure Environment Variables

Create the environment file:

```bash
cp .env.example .env
```

Open `.env` and configure the required values.

For real AI functionality:

```env
OPENAI_API_KEY=your_openai_api_key
```

Keep your API key private and never commit your `.env` file.

### Step 3: Start the Application

```bash
docker compose up --build
```

Docker Compose starts the following services:

- PostgreSQL database
- Neo4j knowledge graph
- FastAPI backend
- React frontend

The database is automatically migrated and seeded with demonstration data during initialization.

### Step 4: Access Medora

| Service | URL |
|---|---|
| Medora Website | http://localhost:8081 |
| Backend API Documentation | http://localhost:8001/api/docs |
| Neo4j Browser | http://localhost:7474 |

### Optional: Run Without an OpenAI API Key

Medora includes an offline keyword-based stand-in for testing the workflow without an OpenAI API key.

Configure the two `OPENAI_BASE_URL` and `OPENAI_MODEL` settings in `.env` as described in `.env.example`, then run:

```bash
docker compose --profile stub up --build
```

This mode tests the workflow but does not provide actual AI language understanding.

## 8. Demo Accounts

The project includes fictional accounts for demonstration.

**Default demo password:** `Medora123!`

| User Role | Email |
|---|---|
| Administrator | admin@medora.example.com |
| Staff | staff@medora.example.com |
| Patient | patient001@example.com |
| Patient | patient002@example.com |
| Patient | patient003@example.com |
| Patient | patient004@example.com |
| Patient | patient005@example.com |

Staff and administrator accounts use `/staff/login`. Patient accounts use `/login`.

These credentials are for local demonstration only. Replace them before any real deployment.

## 9. Testing and Evaluation

Testing covers the main application workflows, backend operations, and frontend functionality.

According to the project's test report:

| Test Area | Result |
|---|---|
| Backend automated tests | 135/135 passed |
| Frontend unit tests | 5/5 passed |
| Browser acceptance tests | 18/18 passed |
| Scripted conversations | 20/20 passed using offline AI stand-in |
| Concurrent booking test | 1 successful booking, 19 rejected |
| Direct SQL double-booking test | Rejected |

**Testing limitations:**

- Real GPT language understanding has not yet been fully evaluated.
- The Neo4j server integration has not yet been verified.
- Docker images have not yet been fully tested in the recorded test report.
- User satisfaction and manual workflow comparisons have not been measured.

For detailed results, see `docs/testing/TEST_REPORT.md`.

## 10. Project Structure

```text
Medora_AI_Chatbot/
│
├── backend/
│   ├── app/
│   │   ├── ai/                # AI orchestration and tools
│   │   ├── api/routes/        # API endpoints
│   │   ├── core/              # Configuration and security
│   │   ├── database/          # Database connection
│   │   ├── knowledge_graph/   # Neo4j integration and fallback
│   │   ├── models/            # Database models
│   │   ├── repositories/      # Data access
│   │   ├── schemas/           # Validation schemas
│   │   └── services/          # Business logic
│   │
│   ├── migrations/            # Alembic migrations
│   ├── scripts/               # Seeding and evaluation
│   ├── tests/                 # Backend tests
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   └── types/
│   └── package.json
│
├── data/
│   ├── synthetic/             # Fictional demonstration data
│   └── knowledge_base/        # English and Thai documents
│
├── docs/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   └── testing/
│
├── docker-compose.yml
├── .env.example
└── README.md
```

## 11. Future Improvements

Potential improvements beyond the current prototype include:

- Full evaluation of real AI performance in Thai and English.
- Improved emergency detection and clinical safety review.
- Enhanced patient privacy and data management controls.
- Real-time dashboard updates.
- Additional accessibility and usability testing.

---

**Medora – Making Hospital Registration and Appointment Booking Simpler Through AI.**

Developed as an academic AI project.
