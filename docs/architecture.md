# System Architecture

## Overview

The **Personal Messenger Autonomous AI Assistant** is a modular, NVIDIA-first multi-model automation platform backed by **Firebase Cloud Firestore** (requested database replacement for MongoDB), an Express.js + TypeScript backend, a Python FastAPI custom AI microservice, and a real-time React + TypeScript dashboard.

```mermaid
flowchart LR
    UI["React + Vite Dashboard (Socket.IO Client)"] <-->|JWT REST + Socket.IO| API["Node.js / Express / TS Backend"]
    API <-->|firebase-admin SDK| DB["Firebase Cloud Firestore"]
    API -->|Primary NIM OpenAI-Compatible API| NV["NVIDIA API Catalog / NIM"]
    API -->|Fallback Providers| FB["OpenAI / Gemini / DeepSeek"]
    API -->|Authenticated X-API-Key HTTP| PY["Python FastAPI Custom AI Service"]
    API <-->|MessagingAdapter Interface| MSG["Personal Messenger Guard / Mock Simulator / Authorized Webhook"]
```

## Core Components

### 1. Database Layer — Firebase Cloud Firestore
All persistent data is stored in **Firebase Cloud Firestore** via `firebase-admin` (`backend/src/config/firebase.ts` and `backend/src/models/repositories.ts`).
- **Security**: `firestore.rules` blocks all direct client reads/writes (`allow read, write: if false`). Every read and write flows strictly through the authenticated Express backend.
- **Collections**:
  - `users`: Dashboard accounts with `bcryptjs` password hashes and RBAC roles (`admin`, `operator`).
  - `conversations`: Contact threads, channel type, `isSimulated` flag, detected language, and block status.
  - `messages`: Inbound and outbound messages, model telemetry (`provider`, `modelId`, `fallbackUsed`, `latencyMs`), delivery receipts, and error diagnostics.
  - `settings`: Singleton documents `ai_settings` and `automation_settings`.
  - `idempotency_keys`: Transactional lock records created inside Firestore transactions (`db.runTransaction`) to guarantee duplicate incoming events and duplicate outgoing replies never occur.
  - `logs`: Redacted structured audit, error, and security logs.
- **Offline Handling**: When Firestore is disconnected or unconfigured, the backend returns HTTP `503 DATABASE_UNAVAILABLE` and fails `/api/health` cleanly rather than corrupting state.

### 2. NVIDIA-First Multi-Model AI Router
- Primary provider: `NvidiaProvider` targeting `https://integrate.api.nvidia.com/v1`.
- Secondary providers: `OpenAIProvider`, `GeminiProvider`, `DeepSeekProvider`, and `PythonProvider`.
- Every provider implements `AIProvider` (`backend/src/providers/ai.provider.ts`).
- `AIRouterService` enforces per-request timeouts (`AbortController`), exponential backoff retries for transient failures (never retrying 401/403 credential failures), and ordered fallback across configured models.

### 3. Multilingual Conversation Intelligence
- `language.service.ts` detects **English (`en`)**, **Filipino/Tagalog (`tl`)**, **Bisaya/Cebuano (`ceb`)**, and **Mixed (`mixed`)** messages.
- `conversationIntelligence.service.ts` loads recent Firestore message history per conversation, injects the customizable assistant personality and language directive, and sanitizes outputs before storage or delivery.

### 4. Compliant Messaging Connector Architecture
- `MessagingAdapter` isolates the AI & automation engine from channel specifics.
- `PersonalMessengerComplianceAdapter` enforces honesty about Meta's lack of an official Personal Profile Messenger API.
- `MockMessagingAdapter` supports local end-to-end testing with explicit `isSimulated: true` flags and delivery verification.
- `AuthorizedWebhookAdapter` supports user-authorized custom bridges with HMAC-SHA256 verification.

### 5. Real-Time Dashboard Synchronization
- Authenticated Socket.IO connections (`socketHub.ts`) validate the dashboard JWT during handshake and broadcast all 10 operational events live to connected clients.
