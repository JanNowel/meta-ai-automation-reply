# Personal Messenger Autonomous AI Assistant

NVIDIA-Powered Multi-Model AI Automation System with **Firebase Cloud Firestore**, React + TypeScript Dashboard, Node.js/Express Backend, and Python FastAPI Microservice.

> **Important Compliance Notice — Personal Facebook Messenger**:
> Meta does **not** offer an official Messenger API for personal Facebook profiles (only Facebook Business Pages and Instagram Professional accounts have official APIs). This system **never** scrapes private inboxes, extracts browser cookies, automates login challenges, asks for your Facebook password, or silently substitutes a Business Page chatbot. Direct personal Messenger auto-sending is transparently blocked by the `PersonalMessengerComplianceAdapter` while preserving the complete, production-ready NVIDIA AI engine, Firebase persistence, automation safeguards, and a clearly labeled local Mock Development Simulator.

## Key Features

- **NVIDIA-First Multi-Model AI**: Primary integration with NVIDIA API Catalog / NIM (`https://integrate.api.nvidia.com/v1`, Nemotron 3 & Llama-Nemotron models) plus modular fallbacks (`openai`, `gemini`, `deepseek`, and `python` FastAPI).
- **Firebase Cloud Firestore Database**: Full `firebase-admin` repository layer with locked-down `firestore.rules`, composite `firestore.indexes.json`, transactional idempotency keys, and offline `503 DATABASE_UNAVAILABLE` handling.
- **Multilingual Intelligence**: Automatic detection and contextual replies in **English**, **Filipino/Tagalog**, **Bisaya/Cebuano**, and mixed conversational variants with persistent Firestore memory.
- **Autonomous Safeguards**: Transactional duplicate incoming/outgoing prevention, delivery verification before retry, per-contact hourly loop limits, blocked contacts, enable/disable toggle, and instant Emergency Stop kill-switch.
- **Real-Time Dashboard**: Responsive React + TypeScript + Vite + Tailwind CSS + shadcn/ui interface with authenticated Socket.IO updates.

## Documentation

- [System Architecture](docs/architecture.md)
- [Installation & Deployment Guide](docs/installation.md)
- [NVIDIA Multi-Model AI Integration](docs/ai-integration.md)
- [Personal Messenger Compliance & Connector Guide](docs/messaging-integration.md)
- [REST API & Socket.IO Documentation](docs/api-documentation.md)
- [Development Status](DEVELOPMENT_STATUS.md)

## Quick Start

```bash
cp .env.example .env
npm run install:all
npm run dev:backend
npm run dev:frontend
```

See [docs/installation.md](docs/installation.md) for Firebase Firestore credentials/emulator setup, NVIDIA API key configuration, Python FastAPI service startup, and test commands.
