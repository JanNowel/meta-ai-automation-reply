# Personal Facebook Messenger Integration & Compliance Report

## Official Meta Policy Investigation (2026)

**Finding: Meta does NOT provide an official Messenger API for personal Facebook profiles.**

- Meta's official Messenger Platform API (`graph.facebook.com`) is strictly limited to **Facebook Business Pages** and **Instagram Professional accounts**.
- Personal Facebook profile inboxes have **no official Graph API scopes, webhooks, or Send API endpoints**.
- Meta prohibits scraping private inboxes, extracting browser cookies (`c_user`, `xs`), automating login/checkpoint challenges, or using unauthorized session-emulation tools against personal accounts, and actively enforces account suspension for such violations.

## Compliance Guarantees Implemented in This System

This project strictly obeys all security and platform rules:
1. **No silent substitution**: We do **not** silently replace personal profile Messenger with a Facebook Business Page chatbot.
2. **Zero credential harvesting**: The system never requests your Facebook password, 2FA codes, or browser cookies.
3. **No deceptive status**: The `PersonalMessengerComplianceAdapter` always reports `connected: false`, `authorized: false`, and `canAutoSend: false`, and surfaces a clear compliance banner across the dashboard.
4. **Honest simulation separation**: Mock development events are strictly tagged `isSimulated: true` and labeled `NOT REAL FACEBOOK MESSENGER` in API responses, Firestore records, and the UI.

## Implemented Modular Messaging Adapters

| Adapter ID | Purpose | Real Personal FB Auto-Send? |
|---|---|---|
| `personal-messenger` | Compliance guard representing the target personal Messenger profile. Ready for an official Meta API if Meta ever introduces one. | **No** (Blocked by Meta policy) |
| `facebook-page` | **Official Meta Facebook Page Messenger API** (explicitly enabled by user). Uses Graph API `/me/messages` + `X-Hub-Signature-256` verification + `is_echo` loop protection. | **Page Inbox Only** (Separate from Personal Profile) |
| `mock-dev` | Local development simulator for testing NVIDIA AI generation, EN/TL/CEB detection, memory, duplicate prevention, and failure recovery. | **No** (Local simulation only) |
| `authorized-webhook` | Optional compliant webhook connector with HMAC-SHA256 verification (`X-Webhook-Signature`) for user-authorized channels. | **No** (Custom authorized channel only) |

## Delivery Reliability Rule

Before retrying any outbound send whose prior result is unknown (`deliveryUnknown: true`), `AutomationEngineService.deliverSafely` queries `adapter.verifyDeliveryStatus(idempotencyKey)`. If delivery cannot be confirmed as unsent, the engine records the failure and **never retries blindly**, preventing duplicate messages.
