# NVIDIA Multi-Model AI Integration

## Primary Provider: NVIDIA API Catalog / NIM

NVIDIA is configured as the **primary AI provider** using NVIDIA's OpenAI-compatible inference API:

- **Base URL**: `https://integrate.api.nvidia.com/v1`
- **Authentication**: `Authorization: Bearer <NVIDIA_API_KEY>`
- **Endpoints Used**:
  - `GET /v1/models` — Live catalog discovery
  - `POST /v1/chat/completions` — Chat inference

### Default & Supported NVIDIA Models

| Model ID | Family | Role |
|---|---|---|
| `nvidia/nemotron-3-super-120b-a12b` | Nemotron 3 | Default primary model |
| `nvidia/nemotron-3-ultra-550b-a55b` | Nemotron 3 | High-reasoning flagship |
| `nvidia/nemotron-3-nano-30b-a3b` | Nemotron 3 | Low-latency fallback |
| `nvidia/llama-3.3-nemotron-super-49b-v1.5` | Llama-Nemotron | Balanced conversational fallback |
| `nvidia/llama-3.1-nemotron-70b-instruct` | Llama-Nemotron | Conversational instruct |
| `nvidia/llama-3.1-nemotron-nano-8b-v1` | Llama-Nemotron | Fast lightweight model |
| `meta/llama-3.3-70b-instruct` | Llama | NVIDIA-hosted Llama fallback |

## Fallback & Secondary Providers

All providers implement `AIProvider` (`backend/src/providers/ai.provider.ts`):

1. `nvidia.provider.ts` (Primary)
2. `openai.provider.ts` (`OPENAI_API_KEY`)
3. `gemini.provider.ts` (`GEMINI_API_KEY`)
4. `deepseek.provider.ts` (`DEEPSEEK_API_KEY`)
5. `python.provider.ts` (`PYTHON_AI_URL` + `PYTHON_AI_API_KEY`)

### Reliability Behavior
- **Timeouts**: Enforced via `AbortController` (`timeoutMs` configurable in `ai_settings`).
- **Exponential Backoff**: Retries transient 429/5xx/network errors (`maxRetries` up to 3).
- **No Blind Auth Retries**: HTTP 401/403 credential errors fail immediately for that provider and move to the next configured fallback (or return `401 AI_INVALID_CREDENTIALS` on direct tests).

## Multilingual Support (English, Tagalog/Filipino, Bisaya/Cebuano)

`backend/src/services/language.service.ts` scores incoming text across lexical and phrase markers for:
- **English (`en`)**
- **Filipino / Tagalog (`tl`)**
- **Bisaya / Cebuano (`ceb`)**
- **Mixed (`mixed` — Taglish / Bislish)**

When `personality.replyInSameLanguage` is enabled, the router instructs the active NVIDIA model to respond naturally in the detected language while maintaining persistent conversation context loaded from Firebase Firestore.
