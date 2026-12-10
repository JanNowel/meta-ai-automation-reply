# Installation & Deployment Guide

## Prerequisites

- **Node.js** 20+ and **npm** 10+
- **Python** 3.11+ (for the `python-ai` FastAPI microservice)
- **Firebase Project** with Cloud Firestore enabled (or Firebase CLI for local Firestore Emulator)
- **NVIDIA API Key** from [build.nvidia.com](https://build.nvidia.com/)

## 1. Environment Configuration

Copy `.env.example` to `.env` in `messenger-ai-assistant/`:

```bash
cp .env.example .env
```

### Required Core Variables
- `JWT_SECRET`: Random string (at least 32 characters)
- `NVIDIA_API_KEY`: Your `nvapi-...` key from NVIDIA API Catalog
- `NVIDIA_MODEL_ID`: Defaults to `nvidia/nemotron-3-super-120b-a12b`

### Firebase Firestore Configuration (Choose One Method)

1. **Service Account JSON File (Recommended for Local Dev)**:
   - Download a service account key from Firebase Console -> Project Settings -> Service Accounts.
   - Save it outside git (never commit it) and set:
     - `FIREBASE_PROJECT_ID=your-project-id`
     - `FIREBASE_SERVICE_ACCOUNT_PATH=/absolute/path/to/serviceAccountKey.json`

2. **Inline Environment Variables (Recommended for Render / Cloud Hosting)**:
   - `FIREBASE_PROJECT_ID=your-project-id`
   - `FIREBASE_CLIENT_EMAIL=firebase-adminsdk-...@your-project-id.iam.gserviceaccount.com`
   - `FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"`

3. **Firebase Firestore Emulator (Local Development without Cloud Quota)**:
   - `FIREBASE_PROJECT_ID=demo-messenger-ai`
   - `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`
   - Run `firebase emulators:start --only firestore` from `messenger-ai-assistant/`.

Deploy Firestore rules and composite indexes to your Firebase project:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

## 2. Install Dependencies

```bash
npm run install:all
```

Install Python AI service dependencies:

```bash
cd python-ai
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

## 3. Run in Development

Start each service in its own terminal:

1. **Backend (port 5000)**:
   ```bash
   npm run dev:backend
   ```
2. **Frontend (port 5173)**:
   ```bash
   npm run dev:frontend
   ```
3. **Python FastAPI Service (port 8000)**:
   ```bash
   cd python-ai
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```

## 4. Running Tests & Type Checks

```bash
# TypeScript strict verification
npm run typecheck

# Unit & Supertest API integration tests (uses isolated in-memory Firestore test adapter)
npm test

# Playwright E2E tests (requires backend + frontend running)
npm --prefix tests exec playwright install chromium
npm run test:e2e
```

## 5. Production Deployment Checklist

- Set `NODE_ENV=production` and configure `FRONTEND_URL` to your HTTPS frontend origin.
- Provide a strong `JWT_SECRET` (32+ bytes) and store Firebase service account credentials in your platform secret manager.
- Build artifacts:
  ```bash
  npm run build:backend
  npm run build:frontend
  ```
- Deploy `backend/` on Node.js hosting (e.g., Render, Railway, Cloud Run), `python-ai/` as an internal authenticated FastAPI service, and `frontend/dist` on static/edge hosting (e.g., Vercel or Firebase Hosting).
- Keep `MESSAGING_ALLOW_MOCK_AUTOSEND=false` in production.
