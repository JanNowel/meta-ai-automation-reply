import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryFirestoreAdapter, setDatabaseForTests } from '@backend/config/firebase.js';
import { SettingsModel } from '@backend/models/repositories.js';
import {
  AIProviderError,
  type AIGenerateRequest,
  type AIGenerateResponse,
  type AIModelInfo,
  type AIProvider,
  type ProviderHealth
} from '@backend/providers/ai.provider.js';
import { NvidiaProvider } from '@backend/providers/nvidia.provider.js';
import { AIRouterService } from '@backend/services/aiRouter.service.js';
import { detectLanguage } from '@backend/services/language.service.js';

function createStubProvider(
  id: AIProvider['id'],
  impl: (req: AIGenerateRequest) => Promise<AIGenerateResponse>,
  configured = true
): AIProvider {
  return {
    id,
    displayName: id,
    isConfigured: () => configured,
    getBaseUrl: () => `https://stub.${id}.local`,
    listModels: async (): Promise<AIModelInfo[]> => [
      { id: `${id}-default`, name: `${id} default`, provider: id, family: id, available: configured }
    ],
    generate: impl,
    checkHealth: async (): Promise<ProviderHealth> => ({
      provider: id,
      configured,
      healthy: configured,
      baseUrl: `https://stub.${id}.local`,
      checkedAt: new Date().toISOString()
    })
  };
}

describe('Language Detection & NVIDIA Multi-Model AI Router', () => {
  let db: InMemoryFirestoreAdapter;

  beforeEach(() => {
    db = new InMemoryFirestoreAdapter();
    setDatabaseForTests(db);
    vi.restoreAllMocks();
  });

  it('Scenario 1 & 2: connects to NVIDIA API and generates response', async () => {
    process.env.NVIDIA_API_KEY = 'nvapi-test-valid-key';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Hello! NVIDIA Nemotron is ready.' } }],
          usage: { prompt_tokens: 12, completion_tokens: 7, total_tokens: 19 }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const provider = new NvidiaProvider();
    const res = await provider.generate({
      modelId: 'nvidia/nemotron-3-super-120b-a12b',
      messages: [{ role: 'user', content: 'Hello!' }]
    });

    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(res.provider).toBe('nvidia');
    expect(res.content).toContain('NVIDIA Nemotron');
  });

  it('Scenario 3 & 4: activates fallback NVIDIA model when primary NVIDIA model fails', async () => {
    await SettingsModel.saveAISettings({
      primaryProvider: 'nvidia',
      primaryModelId: 'nvidia/nemotron-3-super-120b-a12b',
      maxRetries: 0,
      fallbackChain: [{ provider: 'nvidia', modelId: 'nvidia/nemotron-3-nano-30b-a3b' }]
    });

    const nvidiaWithFallback = createStubProvider('nvidia', async (req) => {
      if (req.modelId === 'nvidia/nemotron-3-super-120b-a12b') {
        throw new AIProviderError('nvidia', req.modelId, 'Primary model overloaded', 503, true);
      }
      return {
        content: 'NVIDIA fallback model response succeeded',
        provider: 'nvidia',
        modelId: req.modelId,
        latencyMs: 25
      };
    });

    const router = new AIRouterService({
      nvidia: nvidiaWithFallback
    });

    const result = await router.generateWithFallback({
      messages: [{ role: 'user', content: 'Are you available?' }]
    });

    expect(result.fallbackUsed).toBe(true);
    expect(result.provider).toBe('nvidia');
    expect(result.modelId).toBe('nvidia/nemotron-3-nano-30b-a3b');
    expect(result.content).toBe('NVIDIA fallback model response succeeded');
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0]?.success).toBe(false);
    expect(result.attempts[1]?.success).toBe(true);
  });

  it('Scenario 5, 6, 7: accurately detects English, Tagalog, and Bisaya/Cebuano', () => {
    const en = detectLanguage('Hello! Are we still confirmed for the meeting tomorrow afternoon?');
    const tl = detectLanguage('Magandang umaga po! Kumusta ka? Pwede ba tayong mag-usap bukas?');
    const ceb = detectLanguage('Maayong buntag bai! Unsa oras ta magkita unya? Salamat kaayo gyud!');

    expect(en.language).toBe('en');
    expect(tl.language).toBe('tl');
    expect(ceb.language).toBe('ceb');
  });

  it('Scenario 14: surfaces invalid NVIDIA API credentials cleanly without silent masking', async () => {
    process.env.NVIDIA_API_KEY = 'nvapi-invalid-key';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Invalid API key' } }), { status: 401 })
    );

    const router = new AIRouterService({ nvidia: new NvidiaProvider() });
    await expect(
      router.generateWithFallback({
        messages: [{ role: 'user', content: 'Ping' }],
        preferredProvider: 'nvidia',
        preferredModelId: 'nvidia/nemotron-3-super-120b-a12b',
        allowFallback: false
      })
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'AI_INVALID_CREDENTIALS'
    });
  });
});
