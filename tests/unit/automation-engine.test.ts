import { beforeEach, describe, expect, it } from 'vitest';
import { MessagingRegistry } from '@backend/adapters/messaging.registry.js';
import { InMemoryFirestoreAdapter, setDatabaseForTests } from '@backend/config/firebase.js';
import { MessageModel, SettingsModel } from '@backend/models/repositories.js';
import type { AIGenerateRequest, AIProvider } from '@backend/providers/ai.provider.js';
import { AIRouterService } from '@backend/services/aiRouter.service.js';
import { AutomationEngineService } from '@backend/services/automationEngine.service.js';

function createMultilingualNvidiaStub(): AIProvider {
  return {
    id: 'nvidia',
    displayName: 'NVIDIA Stub',
    isConfigured: () => true,
    getBaseUrl: () => 'https://integrate.api.nvidia.com/v1',
    listModels: async () => [],
    checkHealth: async () => ({
      provider: 'nvidia',
      configured: true,
      healthy: true,
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      checkedAt: new Date().toISOString()
    }),
    generate: async (req: AIGenerateRequest) => {
      const system = req.messages.find((m) => m.role === 'system')?.content ?? '';
      const historyCount = req.messages.filter((m) => m.role !== 'system').length;
      let reply = `English reply (context=${historyCount})`;
      if (system.includes('Bisaya / Cebuano')) {
        reply = `Maayong adlaw bai! Nadawat nako imong mensahe. (context=${historyCount})`;
      } else if (system.includes('Filipino / Tagalog')) {
        reply = `Kumusta po! Natanggap ko ang mensahe mo. (context=${historyCount})`;
      }
      return {
        content: reply,
        provider: 'nvidia',
        modelId: req.modelId,
        latencyMs: 18
      };
    }
  };
}

describe('Autonomous Automation Engine', () => {
  let db: InMemoryFirestoreAdapter;
  let registry: MessagingRegistry;
  let engine: AutomationEngineService;

  beforeEach(async () => {
    db = new InMemoryFirestoreAdapter();
    setDatabaseForTests(db);
    registry = new MessagingRegistry();
    await registry.connectProvider('mock-dev');
    const router = new AIRouterService({ nvidia: createMultilingualNvidiaStub() });
    engine = new AutomationEngineService(router, registry);

    await SettingsModel.saveAutomationSettings({
      enabled: true,
      emergencyStopped: false,
      allowMockAutoSend: true,
      blockedContactIds: []
    });
  });

  it('Scenario 5, 6, 7 & 8: handles EN/TL/CEB conversations and retrieves Firebase conversation memory', async () => {
    const first = await engine.processIncomingEvent({
      eventId: 'evt_mem_1',
      senderId: 'user_ana',
      senderName: 'Ana',
      content: 'Hello, can we schedule a meeting tomorrow?',
      channel: 'mock-dev',
      isSimulated: true,
      receivedAt: new Date().toISOString()
    });

    expect(first.status).toBe('simulated_replied');
    expect(first.outboundMessage?.detectedLanguage).toBe('en');
    expect(first.outboundMessage?.content).toContain('context=1');

    const second = await engine.processIncomingEvent({
      eventId: 'evt_mem_2',
      senderId: 'user_ana',
      senderName: 'Ana',
      content: 'Salamat po! Kumusta ka naman bukas?',
      channel: 'mock-dev',
      isSimulated: true,
      receivedAt: new Date().toISOString()
    });

    expect(second.status).toBe('simulated_replied');
    expect(second.outboundMessage?.detectedLanguage).toBe('tl');
    expect(second.outboundMessage?.content).toContain('context=3');

    const third = await engine.processIncomingEvent({
      eventId: 'evt_mem_3',
      senderId: 'user_ana',
      senderName: 'Ana',
      content: 'Maayong gabii bai! Unsa oras ta magkita ugma?',
      channel: 'mock-dev',
      isSimulated: true,
      receivedAt: new Date().toISOString()
    });

    expect(third.status).toBe('simulated_replied');
    expect(third.outboundMessage?.detectedLanguage).toBe('ceb');
    expect(third.outboundMessage?.content).toContain('context=5');

    const stored = await MessageModel.listByConversation(first.conversation!.id);
    expect(stored).toHaveLength(6);
  });

  it('Scenario 9 & 10: prevents duplicate incoming events and duplicate outgoing replies', async () => {
    const event = {
      eventId: 'evt_dup_001',
      senderId: 'user_ben',
      senderName: 'Ben',
      content: 'Hello there!',
      channel: 'mock-dev' as const,
      isSimulated: true,
      receivedAt: new Date().toISOString()
    };

    const first = await engine.processIncomingEvent(event);
    const duplicate = await engine.processIncomingEvent(event);

    expect(first.status).toBe('simulated_replied');
    expect(duplicate.status).toBe('duplicate_ignored');
    expect(registry.getMockAdapter().getSentLog()).toHaveLength(1);
  });

  it('Scenario 11: ignores blocked contacts', async () => {
    await SettingsModel.saveAutomationSettings({ blockedContactIds: ['blocked_user_99'] });

    const res = await engine.processIncomingEvent({
      eventId: 'evt_blocked_1',
      senderId: 'blocked_user_99',
      senderName: 'Spammer',
      content: 'Hello!',
      channel: 'mock-dev',
      isSimulated: true,
      receivedAt: new Date().toISOString()
    });

    expect(res.status).toBe('blocked_contact');
    expect(res.outboundMessage).toBeUndefined();
  });

  it('Scenario 12: does not reply when automation is disabled', async () => {
    await SettingsModel.saveAutomationSettings({ enabled: false });

    const res = await engine.processIncomingEvent({
      eventId: 'evt_disabled_1',
      senderId: 'user_carl',
      senderName: 'Carl',
      content: 'Hey, are you online?',
      channel: 'mock-dev',
      isSimulated: true,
      receivedAt: new Date().toISOString()
    });

    expect(res.status).toBe('automation_disabled');
    expect(res.outboundMessage).toBeUndefined();
  });

  it('Scenario 13: halts processing when emergency stop is active', async () => {
    await SettingsModel.saveAutomationSettings({
      enabled: false,
      emergencyStopped: true,
      emergencyStopReason: 'Safety audit'
    });

    const res = await engine.processIncomingEvent({
      eventId: 'evt_estop_1',
      senderId: 'user_dana',
      senderName: 'Dana',
      content: 'Need help asap',
      channel: 'mock-dev',
      isSimulated: true,
      receivedAt: new Date().toISOString()
    });

    expect(res.status).toBe('emergency_stopped');
    expect(res.outboundMessage).toBeUndefined();
  });

  it('Scenario 16: handles unavailable messaging connector and blocks personal-messenger auto-send honestly', async () => {
    await registry.disconnectActive();
    const offline = await engine.processIncomingEvent({
      eventId: 'evt_offline_1',
      senderId: 'user_elena',
      senderName: 'Elena',
      content: 'Hello?',
      channel: 'mock-dev',
      isSimulated: true,
      receivedAt: new Date().toISOString()
    });
    expect(offline.status).toBe('connector_unavailable');

    const compliance = await engine.processIncomingEvent({
      eventId: 'evt_personal_1',
      senderId: 'user_fb',
      senderName: 'Personal Contact',
      content: 'Hello!',
      channel: 'personal-messenger',
      isSimulated: false,
      receivedAt: new Date().toISOString()
    });
    expect(compliance.status).toBe('blocked_unauthorized_channel');
    expect(compliance.outboundMessage?.status).toBe('blocked_unauthorized_channel');
  });

  it('Scenario 17: tracks messaging delivery failures and never blindly resends when status is unknown', async () => {
    registry.getMockAdapter().setForceUnknownDelivery(true);

    const failed = await engine.processIncomingEvent({
      eventId: 'evt_fail_1',
      senderId: 'user_frank',
      senderName: 'Frank',
      content: 'Confirming delivery',
      channel: 'mock-dev',
      isSimulated: true,
      simulateDeliveryFailure: true,
      receivedAt: new Date().toISOString()
    });

    expect(failed.status).toBe('delivery_failed');
    expect(failed.outboundMessage?.status).toBe('failed');
    expect(failed.reason).toContain('unknown');
    expect(registry.getMockAdapter().getSentLog()).toHaveLength(0);
  });
});
