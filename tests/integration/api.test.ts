import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import type supertest from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@backend/app.js';
import { InMemoryFirestoreAdapter, setDatabaseForTests } from '@backend/config/firebase.js';
import { aiRouterService } from '@backend/services/aiRouter.service.js';
import { messagingRegistry } from '@backend/adapters/messaging.registry.js';
import type { AIProvider } from '@backend/providers/ai.provider.js';

const requireFromBackend = createRequire(new URL('../../backend/package.json', import.meta.url));
const request = requireFromBackend('supertest') as typeof supertest;

const mockNvidiaProvider: AIProvider = {
  id: 'nvidia',
  displayName: 'NVIDIA Stub',
  isConfigured: () => true,
  getBaseUrl: () => 'https://integrate.api.nvidia.com/v1',
  listModels: async () => [
    {
      id: 'nvidia/nemotron-3-super-120b-a12b',
      name: 'NVIDIA Nemotron 3 Super',
      provider: 'nvidia',
      family: 'Nemotron 3',
      available: true
    }
  ],
  checkHealth: async () => ({
    provider: 'nvidia',
    configured: true,
    healthy: true,
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    checkedAt: new Date().toISOString()
  }),
  generate: async (req) => ({
    content: 'NVIDIA API reply verified.',
    provider: 'nvidia',
    modelId: req.modelId,
    latencyMs: 12
  })
};

describe('Backend REST API Integration (Supertest + Firebase Firestore Adapter)', () => {
  let db: InMemoryFirestoreAdapter;
  const app = createApp();
  let token = '';

  beforeEach(async () => {
    process.env.JWT_SECRET = 'integration-test-jwt-secret-32-chars';
    db = new InMemoryFirestoreAdapter();
    setDatabaseForTests(db);
    aiRouterService.setProvider(mockNvidiaProvider);
    messagingRegistry.getMockAdapter().resetForTests();

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Admin Tester',
      email: 'admin@test.local',
      password: 'Password123!'
    });
    token = reg.body.token as string;
  });

  it('Scenario 18: blocks unauthorized dashboard API access without JWT', async () => {
    const res = await request(app).get('/api/conversations');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');

    const badToken = await request(app)
      .get('/api/ai/models')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);
  });

  it('Scenario 1 & 2: lists NVIDIA models and generates responses via authenticated endpoints', async () => {
    const models = await request(app)
      .get('/api/ai/models')
      .set('Authorization', `Bearer ${token}`);
    expect(models.status).toBe(200);
    expect(models.body.primaryProvider).toBe('nvidia');

    const gen = await request(app)
      .post('/api/ai/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'Hello NVIDIA!' });
    expect(gen.status).toBe(200);
    expect(gen.body.provider).toBe('nvidia');
    expect(gen.body.content).toContain('NVIDIA API reply verified');
  });

  it('Scenario 15: returns 503 DATABASE_UNAVAILABLE when Firebase Firestore disconnects', async () => {
    db.setDisconnected(true);

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(503);
    expect(health.body.ok).toBe(false);
    expect(health.body.database.connected).toBe(false);

    const convs = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${token}`);
    expect(convs.status).toBe(503);
    expect(convs.body.error.code).toBe('DATABASE_UNAVAILABLE');
  });

  it('Scenario 16 & Compliance: never claims personal Facebook Messenger is connected', async () => {
    const connect = await request(app)
      .post('/api/messaging/connect')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'personal-messenger' });

    expect(connect.status).toBe(200);
    expect(connect.body.status.connected).toBe(false);
    expect(connect.body.status.canAutoSend).toBe(false);
    expect(connect.body.status.authorized).toBe(false);

    const diag = await request(app)
      .get('/api/messaging/diagnostics')
      .set('Authorization', `Bearer ${token}`);
    expect(diag.status).toBe(200);
    expect(diag.body.diagnostics.officialPersonalMessengerApiAvailable).toBe(false);
  });

  it('Runs full mock conversation lifecycle, automation controls, emergency stop, and logs', async () => {
    await request(app)
      .post('/api/messaging/connect')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'mock-dev' });

    await request(app)
      .put('/api/automation/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ allowMockAutoSend: true });

    await request(app)
      .post('/api/automation/enable')
      .set('Authorization', `Bearer ${token}`);

    const sim = await request(app)
      .post('/api/messaging/mock/incoming')
      .set('Authorization', `Bearer ${token}`)
      .send({
        eventId: 'api_evt_1',
        senderId: 'contact_ceb',
        senderName: 'Kuya Boy',
        content: 'Maayong buntag bai! Unsa oras ta magkita?'
      });

    expect(sim.status).toBe(200);
    expect(sim.body.isSimulated).toBe(true);
    expect(sim.body.result.status).toBe('simulated_replied');

    const convList = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${token}`);
    expect(convList.status).toBe(200);
    expect(convList.body.conversations).toHaveLength(1);
    const convId = convList.body.conversations[0].id as string;

    const msgs = await request(app)
      .get(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${token}`);
    expect(msgs.status).toBe(200);
    expect(msgs.body.messages).toHaveLength(2);

    const stop = await request(app)
      .post('/api/automation/emergency-stop')
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Integration test halt' });
    expect(stop.status).toBe(200);
    expect(stop.body.settings.emergencyStopped).toBe(true);

    const logs = await request(app)
      .get('/api/logs')
      .set('Authorization', `Bearer ${token}`);
    expect(logs.status).toBe(200);
    expect(logs.body.logs.length).toBeGreaterThan(0);

    const del = await request(app)
      .delete(`/api/conversations/${convId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(200);
    expect(del.body.deleted).toBe(true);
  });

  it('Verifies official Facebook Page Messenger webhook challenge, HMAC signature, echo skip, and Graph API reply', async () => {
    process.env.META_VERIFY_TOKEN = 'test-verify-token-123';
    process.env.META_APP_SECRET = 'test-meta-app-secret-456';
    process.env.META_PAGE_ACCESS_TOKEN = 'test-page-token-789';

    const verifyOk = await request(app)
      .get('/api/messaging/facebook-page/webhook')
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': 'test-verify-token-123',
        'hub.challenge': 'challenge_xyz'
      });
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.text).toBe('challenge_xyz');

    const verifyFail = await request(app)
      .get('/api/messaging/facebook-page/webhook')
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': 'wrong-token',
        'hub.challenge': 'challenge_xyz'
      });
    expect(verifyFail.status).toBe(403);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const bodyStr = typeof init?.body === 'string' ? init.body : '';
      if (url.includes('/me?fields=id,name')) {
        return new Response(JSON.stringify({ id: 'page_100', name: 'My AI Page' }), { status: 200 });
      }
      if (url.includes('/me/messages') && bodyStr.includes('typing_on')) {
        return new Response(JSON.stringify({ recipient_id: 'psid_01' }), { status: 200 });
      }
      if (url.includes('/me/messages')) {
        return new Response(JSON.stringify({ recipient_id: 'psid_01', message_id: 'm_reply_1' }), {
          status: 200
        });
      }
      return new Response(JSON.stringify({ first_name: 'Pedro', last_name: 'Cruz' }), { status: 200 });
    });

    const conn = await request(app)
      .post('/api/messaging/connect')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'facebook-page' });
    expect(conn.status).toBe(200);
    expect(conn.body.status.connected).toBe(true);

    await request(app)
      .post('/api/automation/enable')
      .set('Authorization', `Bearer ${token}`);

    const webhookPayload = {
      object: 'page',
      entry: [
        {
          id: 'page_100',
          messaging: [
            {
              sender: { id: 'page_100' },
              recipient: { id: 'psid_01' },
              message: { mid: 'm_echo_1', text: 'echo', is_echo: true }
            },
            {
              sender: { id: 'psid_01' },
              recipient: { id: 'page_100' },
              timestamp: Date.now(),
              message: { mid: 'm_in_001', text: 'Kumusta po! Available ka ba bukas?' }
            }
          ]
        }
      ]
    };

    const raw = JSON.stringify(webhookPayload);
    const sig = `sha256=${crypto.createHmac('sha256', 'test-meta-app-secret-456').update(raw).digest('hex')}`;

    const badSig = await request(app)
      .post('/api/messaging/facebook-page/webhook')
      .set('X-Hub-Signature-256', 'sha256=invalid')
      .send(webhookPayload);
    expect(badSig.status).toBe(401);

    const goodHook = await request(app)
      .post('/api/messaging/facebook-page/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', sig)
      .send(raw);

    expect(goodHook.status).toBe(200);
    expect(goodHook.body.processed).toBe(1);
    expect(goodHook.body.results[0].status).toBe('replied');
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    fetchSpy.mockRestore();
  });
});
