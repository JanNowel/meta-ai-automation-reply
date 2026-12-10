# REST API & Socket.IO Documentation

Base URL: `http://localhost:5000/api`

All protected endpoints require:
`Authorization: Bearer <JWT_TOKEN>`

## Health

- `GET /api/health` — Returns backend, Firebase Firestore connectivity (`200` or `503`), and active messaging adapter status.

## Authentication

- `POST /api/auth/register` — Register a dashboard user (`{ name, email, password }`). First user becomes `admin`.
- `POST /api/auth/login` — Authenticate and receive a JWT (`{ email, password }`).
- `GET /api/auth/me` — Get current authenticated user profile.

## AI Management (NVIDIA Primary)

- `GET /api/ai/models` — List available NVIDIA & fallback models plus live provider health.
- `POST /api/ai/generate` — Generate a contextual multilingual reply (`{ message, conversationId?, provider?, modelId?, systemPrompt?, temperature?, maxTokens? }`).
- `POST /api/ai/test` — Directly test a provider/model connection without fallback (`{ provider?, modelId?, prompt? }`).
- `GET /api/ai/settings` — Retrieve `ai_settings` from Firebase Firestore.
- `PUT /api/ai/settings` — Update primary model, fallback chain, retries, timeout, and assistant personality.

## Messaging Connector

- `GET /api/messaging/status` — Active messaging adapter status + all available adapters.
- `POST /api/messaging/connect` — Switch/connect adapter (`{ provider: "personal-messenger" | "mock-dev" | "authorized-webhook", webhookUrl? }`).
- `POST /api/messaging/disconnect` — Disconnect active adapter.
- `POST /api/messaging/test` — Run connector diagnostics test.
- `GET /api/messaging/diagnostics` — Detailed Meta compliance report, capabilities, and recent errors.
- `POST /api/messaging/mock/incoming` — Inject a **development mock event** (`{ senderId, senderName, content, eventId?, simulateDeliveryFailure? }`). Always tagged `isSimulated: true`.
- `POST /api/messaging/webhook` — Receive an HMAC-SHA256 signed webhook event (`X-Webhook-Signature`).

## Conversations

- `GET /api/conversations` — List conversations ordered by `lastMessageAt` descending.
- `GET /api/conversations/:id` — Get single conversation metadata.
- `GET /api/conversations/:id/messages` — Retrieve full ordered message history.
- `DELETE /api/conversations/:id` — Delete conversation and batch-delete its messages from Firestore.

## Automation Engine

- `GET /api/automation/settings` — Retrieve `automation_settings`.
- `PUT /api/automation/settings` — Update blocked contacts, rate limits, delay, language filters, and mock auto-send flag.
- `POST /api/automation/enable` — Enable autonomous processing (clears emergency stop).
- `POST /api/automation/disable` — Disable autonomous processing.
- `POST /api/automation/emergency-stop` — Immediately halt all autonomous activity (`{ reason? }`).

## Audit Logs

- `GET /api/logs` — List redacted structured logs (`?level=info|warn|error|security&limit=100`).
- `GET /api/logs/:id` — Fetch a single log record.

## Python FastAPI Service (`http://localhost:8000`)

Requires `X-API-Key: <PYTHON_AI_API_KEY>` when configured.
- `GET /health`
- `GET /api/models`
- `POST /api/generate`

## Socket.IO Events (Authenticated)

Pass `{ auth: { token: "<JWT_TOKEN>" } }` on connection.

- `conversation:new`
- `message:received`
- `message:generated`
- `message:sent`
- `message:failed`
- `ai:model_changed`
- `ai:provider_status`
- `automation:enabled`
- `automation:disabled`
- `messaging:connection_status`
