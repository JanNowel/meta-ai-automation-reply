import { useEffect, useState } from 'react';
import { Activity, Cpu, Database, MessageSquare, Plug, Radio, Send } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '@/services/api';
import type {
  AutomationSettings,
  Conversation,
  MessagingStatus,
  ProviderHealth,
  RealtimeEventItem
} from '@/types';

interface OverviewPageProps {
  messagingStatus: MessagingStatus | null;
  automationSettings: AutomationSettings | null;
  realtimeEvents: RealtimeEventItem[];
  refreshKey: number;
}

export function OverviewPage({
  messagingStatus,
  automationSettings,
  realtimeEvents,
  refreshKey
}: OverviewPageProps) {
  const [providers, setProviders] = useState<ProviderHealth[]>([]);
  const [primaryModel, setPrimaryModel] = useState('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [dbHealth, setDbHealth] = useState<{ connected: boolean; mode: string; projectId: string } | null>(
    null
  );
  const [simSender, setSimSender] = useState('Juan Dela Cruz');
  const [simText, setSimText] = useState('Maayong buntag bai! Unsa oras ta magkita unya?');
  const [simResult, setSimResult] = useState('');
  const [simLoading, setSimLoading] = useState(false);

  useEffect(() => {
    void Promise.all([
      api.ai.getModels().then((res) => {
        setProviders(res.providers);
        setPrimaryModel(`${res.primaryProvider} / ${res.primaryModelId}`);
      }),
      api.conversations.list().then((res) => setConversations(res.conversations)),
      api.health()
        .then((res) => setDbHealth(res.database))
        .catch(() => setDbHealth({ connected: false, mode: 'firestore', projectId: 'offline' }))
    ]);
  }, [refreshKey]);

  const runQuickSimulation = async () => {
    setSimLoading(true);
    setSimResult('');
    try {
      const res = await api.messaging.injectMockIncoming({
        senderId: simSender.toLowerCase().replace(/\s+/g, '_'),
        senderName: simSender,
        content: simText
      });
      setSimResult(
        `[${res.result.status}] ${res.result.outboundMessage?.content || res.result.reason || 'Processed'}`
      );
    } catch (err) {
      setSimResult(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Operations Overview</h1>
        <p className="text-sm text-muted-foreground">
          Real-time telemetry for NVIDIA NIM inference, Firebase Firestore persistence, and messaging compliance.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Primary AI Model</CardTitle>
            <Cpu className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="truncate text-sm font-semibold">{primaryModel || 'Loading...'}</p>
            <p className="mt-1 text-xs text-muted-foreground">NVIDIA-first automatic fallback</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Firebase Firestore</CardTitle>
            <Database className="h-4 w-4 text-amber-400" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Badge variant={dbHealth?.connected ? 'default' : 'destructive'}>
                {dbHealth?.connected ? 'Connected' : 'Disconnected'}
              </Badge>
              <span className="text-xs text-muted-foreground">{dbHealth?.mode || 'firestore'}</span>
            </div>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              Project: {dbHealth?.projectId || 'unconfigured'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Messaging Channel</CardTitle>
            <Plug className="h-4 w-4 text-sky-400" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Badge variant={messagingStatus?.connected ? 'default' : 'destructive'}>
                {messagingStatus?.connected ? 'Connected' : 'Blocked / Offline'}
              </Badge>
              {messagingStatus?.isMock && <Badge variant="warning">MOCK</Badge>}
            </div>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {messagingStatus?.provider || 'personal-messenger'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Stored Conversations</CardTitle>
            <MessageSquare className="h-4 w-4 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{conversations.length}</p>
            <p className="text-xs text-muted-foreground">
              Automation:{' '}
              {automationSettings?.emergencyStopped
                ? 'Emergency Stopped'
                : automationSettings?.enabled
                  ? 'Enabled'
                  : 'Disabled'}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              AI Provider Health Matrix
            </CardTitle>
            <CardDescription>Live availability across NVIDIA NIM and fallback providers.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {providers.map((p) => (
              <div
                key={p.provider}
                className="flex items-center justify-between rounded-lg border border-border bg-background/60 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium uppercase">{p.provider}</p>
                  <p className="truncate text-xs text-muted-foreground">{p.lastError || p.baseUrl}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={p.configured ? 'outline' : 'secondary'}>
                    {p.configured ? 'Configured' : 'Unset'}
                  </Badge>
                  <Badge variant={p.healthy ? 'default' : 'destructive'}>
                    {p.healthy ? 'Healthy' : 'Offline'}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Send className="h-4 w-4 text-amber-400" />
              Quick Mock Event Simulator
              <Badge variant="warning">DEV SIMULATION ONLY</Badge>
            </CardTitle>
            <CardDescription>
              Test multilingual detection (English, Tagalog, Bisaya) and automation rules without claiming real Facebook delivery.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Simulated Contact Name</label>
              <Input value={simSender} onChange={(e) => setSimSender(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Incoming Message (EN / TL / CEB)</label>
              <Input value={simText} onChange={(e) => setSimText(e.target.value)} />
            </div>
            <Button onClick={() => void runQuickSimulation()} disabled={simLoading} className="w-full">
              {simLoading ? 'Processing Pipeline...' : 'Inject Mock Development Event'}
            </Button>
            {simResult && (
              <div className="rounded-md border border-border bg-background p-3 text-xs text-foreground">
                {simResult}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-primary" />
            Real-Time Socket.IO Event Feed
          </CardTitle>
          <CardDescription>Updates live without refreshing the page.</CardDescription>
        </CardHeader>
        <CardContent>
          {realtimeEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Waiting for real-time events (messages, model updates, automation toggles, connector status)...
            </p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {realtimeEvents.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-1 rounded-lg border border-border bg-background/60 p-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{item.event}</Badge>
                    <span className="truncate font-mono text-muted-foreground">
                      {JSON.stringify(item.payload).slice(0, 120)}
                    </span>
                  </div>
                  <span className="shrink-0 text-muted-foreground">
                    {new Date(item.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
