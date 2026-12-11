# MOST DCBT Research Portal

Production web application for managing participant invitations, informed consent, sequential Google Forms completion, progress tracking, and research administration for the **MOST DCBT** research study at **Masinde Muliro University of Science and Technology (MMUST), Kenya**.

---

## Architecture Overview

- **Frontend (`frontend/`)**: React 19, Vite, TypeScript (strict), Tailwind CSS, React Router, Lucide icons.
- **Backend (`backend/`)**: Node.js, Express.js, TypeScript (strict), Zod validation, Helmet, CORS, CSRF double-submit protection, Argon2id password hashing, HTTP-only JWT cookie authentication, RBAC (`super_admin`, `research_admin`, `analyst`).
- **Database (`PostgreSQL 16`)**: Raw parameterized SQL via `pg` (no ORM), SQL migrations, transactional submission verification, strict separation between `participant_contacts` (PII) and `participants` / `questionnaire_submissions`.
- **Google Forms Integration (`google-apps-script/`)**: Standalone Google Apps Script monitoring all 4 Google Forms via `onFormSubmit` triggers and sending HMAC-SHA256 signed notifications to `POST /api/integrations/google-forms/submission`.
- **Email System**: Provider abstraction supporting **SMTP** (`nodemailer`) and **Gmail API OAuth2** (`google-auth-library`), with configurable batch sizes, daily quota enforcement, retries with backoff, test email previewing, and full delivery logs.
- **Infrastructure (`docker-compose.yml`, `nginx/`)**: Dockerized frontend, backend, PostgreSQL (internal network only), and Nginx reverse proxy with Let's Encrypt HTTPS.

---

## Local Development Setup

### Prerequisites
- Node.js `22+` and npm `10+`
- Docker & Docker Compose (or PostgreSQL 16 locally)

### 1. Start Isolated Development PostgreSQL

```bash
docker compose -f docker-compose.dev.yml up -d
```

This starts PostgreSQL 16 on `127.0.0.1:5433` (`most_dcbt_portal`).

### 2. Configure Environment

```bash
cp .env.example .env
```

For local development against `docker-compose.dev.yml`, update `DATABASE_URL` in `.env` (or `backend/.env`):

```env
DATABASE_URL=postgresql://most_dcbt_user:most_dcbt_dev_password@localhost:5433/most_dcbt_portal
```

### 3. Install Dependencies, Migrate, and Seed

```bash
cd backend
npm install
npm run migrate
npm run seed
```

```bash
cd ../frontend
npm install
```

### 4. Run Backend and Frontend

In terminal 1:
```bash
cd backend
npm run dev
```

In terminal 2:
```bash
cd frontend
npm run dev
```

- Participant & Admin UI: `http://localhost:5173`
- Admin Login: `http://localhost:5173/admin/login`
- Backend Health Check: `http://localhost:4000/api/health`

---

## Running Automated Tests

### Backend Integration & Unit Tests (requires dev PostgreSQL running on port 5433 or `TEST_DATABASE_URL`)

```bash
cd backend
npm test
```

### Frontend Component & UI Tests

```bash
cd frontend
npm test
```

---

## Documentation & Operational Checklists

- [Production VPS Deployment Guide](docs/DEPLOYMENT_VPS.md)
- [Google Forms & Apps Script Setup Guide](google-apps-script/SETUP_AND_TESTING_GUIDE.md)
- [Google Account & Forms Setup Checklist](docs/GOOGLE_FORMS_CHECKLIST.md)
- [Email Configuration Checklist](docs/EMAIL_CONFIGURATION_CHECKLIST.md)
- [Security, Data Protection, Withdrawal & Backup Guide](docs/SECURITY_AND_DATA_PROTECTION.md)
