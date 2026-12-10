import { useEffect, useState } from 'react';
import { CheckCircle, Plug, ShieldAlert, TestTube2, Unplug } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { api } from '@/services/api';
import type { MessagingDiagnostics, MessagingProviderId, MessagingStatus } from '@/types';

export function MessagingPage({ onStatusUpdated }: { onStatusUpdated: () => void }) {
  const [status, setStatus] = useState<MessagingStatus | null>(null);
  const [diagnostics, setDiagnostics] = useState<MessagingDiagnostics | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<MessagingProviderId>('personal-messenger');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [testNotice, setTestNotice] = useState('');
  const [simSenderId, setSimSenderId] = useState('mock_contact_01');
  const [simSenderName, setSimSenderName] = useState('Maria Clara');
  const [simMessage, setSimMessage] = useState('Hello! Are you free for a quick call later?');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [simOutput, setSimOutput] = useState('');

  const load = async () => {
    const [st, diag] = await Promise.all([api.messaging.getStatus(), api.messaging.diagnostics()]);
    setStatus(st.status);
    setSelectedProvider(st.status.provider);
    setDiagnostics(diag.diagnostics);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleConnect = async () => {
    await api.messaging.connect({
      provider: selectedProvider,
      webhookUrl: selectedProvider === 'authorized-webhook' && webhookUrl ? webhookUrl : undefined
    });
    await load();
    onStatusUpdated();
  };

  const handleDisconnect = async () => {
    await api.messaging.disconnect();
    await load();
    onStatusUpdated();
  };

  const handleTest = async () => {
    const res = await api.messaging.test();
    setTestNotice(`${res.ok ? 'OK' : 'BLOCKED/OFFLINE'}: ${res.message}`);
    setDiagnostics(res.diagnostics);
  };

  const handleSimulate = async () => {
    setSimOutput('Running mock pipeline...');
    try {
      const res = await api.messaging.injectMockIncoming({
        senderId: simSenderId,
        senderName: simSenderName,
        content: simMessage,
        simulateDeliveryFailure: simulateFailure
      });
      setSimOutput(JSON.stringify(res, null, 2));
    } catch (err) {
      setSimOutput(err instanceof Error ? err.message : 'Simulation error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Personal Messenger Connector & Compliance</h1>
        <p className="text-sm text-muted-foreground">
          Transparent integration status for Personal Facebook Messenger, Mock Development Simulator, and Authorized Webhooks.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plug className="h-4 w-4 text-primary" />
              Active Messaging Adapter
            </CardTitle>
            <CardDescription>
              Automatic replies only send on connected, authorized channels (or explicitly enabled local mock simulation).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Select Adapter</label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value as MessagingProviderId)}
              >
                <option value="personal-messenger">
                  Personal Facebook Messenger (Compliance Guard — Official API Unavailable)
                </option>
                <option value="facebook-page">
                  Facebook Page Messenger (Official Meta Graph API — Explicitly Enabled)
                </option>
                <option value="mock-dev">Mock Development Simulator (NOT Real Facebook Messenger)</option>
                <option value="authorized-webhook">Authorized Webhook Bridge (HMAC Verified)</option>
              </select>
            </div>

            {selectedProvider === 'facebook-page' && (
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-100 space-y-1.5">
                <p className="font-semibold text-sky-200">Meta Webhook Configuration</p>
                <p>
                  Callback URL:{' '}
                  <code className="rounded bg-background/70 px-1.5 py-0.5">
                    {'<YOUR_PUBLIC_HTTPS_URL>'}/api/messaging/facebook-page/webhook
                  </code>
                </p>
                <p className="text-sky-100/80">
                  Set <code>META_PAGE_ACCESS_TOKEN</code>, <code>META_APP_SECRET</code>, and{' '}
                  <code>META_VERIFY_TOKEN</code> in <code>.env</code>, then click Connect Adapter.
                </p>
              </div>
            )}

            {selectedProvider === 'authorized-webhook' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Outbound Webhook URL</label>
                <Input
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://your-authorized-bridge.example.com/send"
                />
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void handleConnect()}>
                <Plug className="h-4 w-4" />
                Connect Adapter
              </Button>
              <Button variant="secondary" onClick={() => void handleDisconnect()}>
                <Unplug className="h-4 w-4" />
                Disconnect
              </Button>
              <Button variant="outline" onClick={() => void handleTest()}>
                <TestTube2 className="h-4 w-4" />
                Run Diagnostics Test
              </Button>
            </div>

            {status && (
              <div className="rounded-lg border border-border bg-background/60 p-3.5 text-xs space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={status.connected ? 'default' : 'destructive'}>
                    {status.connected ? 'Connected' : 'Not Connected'}
                  </Badge>
                  <Badge variant={status.canAutoSend ? 'default' : 'secondary'}>
                    Auto-Send: {status.canAutoSend ? 'Permitted' : 'Blocked'}
                  </Badge>
                  {status.isMock && <Badge variant="warning">MOCK SIMULATOR</Badge>}
                </div>
                <p className="text-muted-foreground">{status.complianceNotice}</p>
                {status.lastError && !status.connected && (
                  <p className="rounded bg-destructive/15 px-2.5 py-1.5 text-red-300">
                    Error: {status.lastError}
                  </p>
                )}
              </div>
            )}

            {testNotice && (
              <div className="rounded-md border border-border bg-secondary/40 p-3 text-xs">{testNotice}</div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-red-400" />
              Meta Personal Messenger Policy & Security Diagnostics
            </CardTitle>
            <CardDescription>Verified compliance guarantees enforced by the backend.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <p className="text-muted-foreground">{diagnostics?.metaPolicySummary}</p>
            <div className="space-y-1.5">
              <p className="font-semibold text-foreground">Prohibited Patterns Strictly Avoided:</p>
              <ul className="space-y-1 text-muted-foreground">
                {diagnostics?.prohibitedMethodsAvoided.map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Mock Development Event Injector
            <Badge variant="warning">SIMULATED ONLY — NOT REAL FACEBOOK</Badge>
          </CardTitle>
          <CardDescription>
            Inject a simulated incoming message to verify automation, memory, multilingual replies, and delivery failure handling.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input value={simSenderId} onChange={(e) => setSimSenderId(e.target.value)} placeholder="Sender ID" />
            <Input
              value={simSenderName}
              onChange={(e) => setSimSenderName(e.target.value)}
              placeholder="Sender Name"
            />
          </div>
          <Input value={simMessage} onChange={(e) => setSimMessage(e.target.value)} placeholder="Message text" />
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Simulate outbound delivery failure</span>
            <Switch checked={simulateFailure} onCheckedChange={setSimulateFailure} />
          </div>
          <Button onClick={() => void handleSimulate()}>Send Mock Incoming Event</Button>
          {simOutput && (
            <pre className="max-h-60 overflow-auto rounded-lg border border-border bg-background p-3 text-xs">
              {simOutput}
            </pre>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
