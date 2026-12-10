import { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Play, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { api } from '@/services/api';
import type { AIModelInfo, AISettings, ProviderHealth } from '@/types';

export function ModelsPage() {
  const [models, setModels] = useState<AIModelInfo[]>([]);
  const [providers, setProviders] = useState<ProviderHealth[]>([]);
  const [settings, setSettings] = useState<AISettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [testResult, setTestResult] = useState('');
  const [testing, setTesting] = useState(false);
  const [playgroundPrompt, setPlaygroundPrompt] = useState(
    'Kumusta ka? Pwede ba tayong mag-usap bukas ng umaga?'
  );
  const [playgroundReply, setPlaygroundReply] = useState('');
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    void Promise.all([
      api.ai.getModels().then((res) => {
        setModels(res.models);
        setProviders(res.providers);
      }),
      api.ai.getSettings().then((res) => setSettings(res.settings))
    ]);
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setSavedNotice('');
    try {
      const res = await api.ai.updateSettings({
        primaryProvider: settings.primaryProvider,
        primaryModelId: settings.primaryModelId,
        temperature: settings.temperature,
        maxTokens: settings.maxTokens,
        timeoutMs: settings.timeoutMs,
        maxRetries: settings.maxRetries,
        contextWindowMessages: settings.contextWindowMessages,
        personality: settings.personality
      });
      setSettings(res.settings);
      setSavedNotice('AI settings saved to Firebase Firestore.');
    } catch (err) {
      setSavedNotice(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!settings) return;
    setTesting(true);
    setTestResult('');
    try {
      const res = await api.ai.test({
        provider: settings.primaryProvider,
        modelId: settings.primaryModelId
      });
      setTestResult(`Connected (${res.latencyMs}ms): ${res.sampleResponse}`);
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : 'Connection test failed');
    } finally {
      setTesting(false);
    }
  };

  const handlePlayground = async () => {
    setGenerating(true);
    setPlaygroundReply('');
    try {
      const res = await api.ai.generate({ message: playgroundPrompt });
      setPlaygroundReply(
        `[${res.provider}/${res.modelId} • ${res.detectedLanguage.label} • ${res.latencyMs}ms${res.fallbackUsed ? ' • FALLBACK' : ''}]\n\n${res.content}`
      );
    } catch (err) {
      setPlaygroundReply(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">NVIDIA Multi-Model AI Configuration</h1>
        <p className="text-sm text-muted-foreground">
          NVIDIA API Catalog / NIM is configured as the primary inference provider with automatic fallback.
        </p>
      </div>

      {settings && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-primary" />
                Primary Model & Routing Parameters
              </CardTitle>
              <CardDescription>Select active NVIDIA or fallback model and tune reliability parameters.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Primary Model</label>
                <select
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={`${settings.primaryProvider}::${settings.primaryModelId}`}
                  onChange={(e) => {
                    const [provider, modelId] = e.target.value.split('::');
                    if (provider && modelId) {
                      setSettings({
                        ...settings,
                        primaryProvider: provider as AISettings['primaryProvider'],
                        primaryModelId: modelId
                      });
                    }
                  }}
                >
                  {models.map((m) => (
                    <option key={`${m.provider}::${m.id}`} value={`${m.provider}::${m.id}`}>
                      [{m.provider.toUpperCase()}] {m.name} ({m.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Temperature</label>
                  <Input
                    type="number"
                    step="0.1"
                    min={0}
                    max={2}
                    value={settings.temperature}
                    onChange={(e) => setSettings({ ...settings, temperature: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Max Tokens</label>
                  <Input
                    type="number"
                    min={32}
                    max={4096}
                    value={settings.maxTokens}
                    onChange={(e) => setSettings({ ...settings, maxTokens: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Timeout (ms)</label>
                  <Input
                    type="number"
                    min={1000}
                    max={120000}
                    value={settings.timeoutMs}
                    onChange={(e) => setSettings({ ...settings, timeoutMs: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Context Window (msgs)</label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    value={settings.contextWindowMessages}
                    onChange={(e) =>
                      setSettings({ ...settings, contextWindowMessages: Number(e.target.value) })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Assistant Personality & Multilingual Rules
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    value={settings.personality.assistantName}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        personality: { ...settings.personality, assistantName: e.target.value }
                      })
                    }
                    placeholder="Assistant Name"
                  />
                  <select
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                    value={settings.personality.tone}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        personality: {
                          ...settings.personality,
                          tone: e.target.value as AISettings['personality']['tone']
                        }
                      })
                    }
                  >
                    <option value="friendly">Friendly</option>
                    <option value="professional">Professional</option>
                    <option value="casual">Casual</option>
                    <option value="concise">Concise</option>
                  </select>
                </div>
                <Textarea
                  value={settings.personality.customInstructions}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      personality: { ...settings.personality, customInstructions: e.target.value }
                    })
                  }
                />
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    Mirror sender language (English / Tagalog / Bisaya)
                  </span>
                  <Switch
                    checked={settings.personality.replyInSameLanguage}
                    onCheckedChange={(checked) =>
                      setSettings({
                        ...settings,
                        personality: { ...settings.personality, replyInSameLanguage: checked }
                      })
                    }
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button onClick={() => void handleSave()} disabled={saving}>
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Settings'}
                </Button>
                <Button variant="secondary" onClick={() => void handleTest()} disabled={testing}>
                  <Play className="h-4 w-4" />
                  {testing ? 'Testing...' : 'Test Primary Model'}
                </Button>
              </div>

              {savedNotice && <p className="text-xs text-primary">{savedNotice}</p>}
              {testResult && (
                <div className="rounded-md border border-border bg-background p-3 text-xs">
                  {testResult}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Live Multilingual Inference Playground
                </CardTitle>
                <CardDescription>
                  Test English, Tagalog/Filipino, and Bisaya/Cebuano responses with automatic fallback routing.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  value={playgroundPrompt}
                  onChange={(e) => setPlaygroundPrompt(e.target.value)}
                  placeholder="Enter a test message in English, Tagalog, or Bisaya..."
                />
                <Button onClick={() => void handlePlayground()} disabled={generating} className="w-full">
                  {generating ? 'Generating with NVIDIA NIM...' : 'Generate AI Reply'}
                </Button>
                {playgroundReply && (
                  <pre className="whitespace-pre-wrap rounded-lg border border-border bg-background p-3 text-xs">
                    {playgroundReply}
                  </pre>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Fallback Chain & Provider Status</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {providers.map((p) => (
                  <div
                    key={p.provider}
                    className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold uppercase">{p.provider}</span>
                    <Badge variant={p.healthy ? 'default' : 'destructive'}>
                      {p.healthy ? 'Ready' : p.lastError || 'Unavailable'}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
