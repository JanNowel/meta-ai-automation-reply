import { useEffect, useState } from 'react';
import { OctagonAlert, Plus, ShieldBan, Sliders, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { api } from '@/services/api';
import type { AutomationSettings } from '@/types';

export function AutomationPage({ onUpdated }: { onUpdated: () => void }) {
  const [settings, setSettings] = useState<AutomationSettings | null>(null);
  const [newBlockedId, setNewBlockedId] = useState('');
  const [stopReason, setStopReason] = useState('Manual safety halt');
  const [notice, setNotice] = useState('');

  const load = async () => {
    const res = await api.automation.getSettings();
    setSettings(res.settings);
  };

  useEffect(() => {
    void load();
  }, []);

  const toggleEnabled = async (enable: boolean) => {
    const res = enable ? await api.automation.enable() : await api.automation.disable();
    setSettings(res.settings);
    onUpdated();
  };

  const triggerEmergencyStop = async () => {
    const res = await api.automation.emergencyStop(stopReason);
    setSettings(res.settings);
    setNotice('Emergency stop activated. All autonomous replies are halted.');
    onUpdated();
  };

  const saveSettings = async (patch: Partial<AutomationSettings>) => {
    const res = await api.automation.updateSettings(patch);
    setSettings(res.settings);
    setNotice('Automation settings saved to Firebase Firestore.');
    onUpdated();
  };

  const addBlockedContact = async () => {
    if (!settings || !newBlockedId.trim()) return;
    const updatedList = Array.from(new Set([...settings.blockedContactIds, newBlockedId.trim()]));
    setNewBlockedId('');
    await saveSettings({ blockedContactIds: updatedList });
  };

  const removeBlockedContact = async (id: string) => {
    if (!settings) return;
    await saveSettings({ blockedContactIds: settings.blockedContactIds.filter((c) => c !== id) });
  };

  if (!settings) {
    return <p className="text-sm text-muted-foreground">Loading automation settings...</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Autonomous Engine Controls</h1>
        <p className="text-sm text-muted-foreground">
          Manage autonomous replies, duplicate/loop protection, blocked contacts, and emergency stop overrides.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-primary" />
              Master Automation Switch & Safeguards
            </CardTitle>
            <CardDescription>Persisted in Firebase Firestore and synchronized via Socket.IO.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border bg-background/60 p-3.5">
              <div>
                <p className="text-sm font-medium">Autonomous Reply Processing</p>
                <p className="text-xs text-muted-foreground">
                  Generate and dispatch replies when an authorized connector (or enabled mock) is active.
                </p>
              </div>
              <Switch
                checked={settings.enabled && !settings.emergencyStopped}
                onCheckedChange={(v) => void toggleEnabled(v)}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-background/60 p-3.5">
              <div>
                <p className="text-sm font-medium">Allow Mock Simulator Auto-Reply</p>
                <p className="text-xs text-muted-foreground">
                  Permit simulated outbound replies in the local Mock Dev Simulator only.
                </p>
              </div>
              <Switch
                checked={settings.allowMockAutoSend}
                onCheckedChange={(v) => void saveSettings({ allowMockAutoSend: v })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Max Replies / Contact / Hour</label>
                <Input
                  type="number"
                  min={1}
                  max={200}
                  value={settings.maxRepliesPerContactPerHour}
                  onChange={(e) =>
                    setSettings({ ...settings, maxRepliesPerContactPerHour: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Reply Delay (ms)</label>
                <Input
                  type="number"
                  min={0}
                  max={30000}
                  value={settings.autoReplyDelayMs}
                  onChange={(e) => setSettings({ ...settings, autoReplyDelayMs: Number(e.target.value) })}
                />
              </div>
            </div>

            <Button
              onClick={() =>
                void saveSettings({
                  maxRepliesPerContactPerHour: settings.maxRepliesPerContactPerHour,
                  autoReplyDelayMs: settings.autoReplyDelayMs
                })
              }
            >
              Save Safeguard Limits
            </Button>

            {notice && <p className="text-xs text-primary">{notice}</p>}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="border-destructive/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-300">
                <OctagonAlert className="h-4 w-4" />
                Emergency Stop Kill-Switch
              </CardTitle>
              <CardDescription>
                Immediately halts all autonomous AI generation and outbound sending across all channels.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge variant={settings.emergencyStopped ? 'destructive' : 'outline'}>
                  {settings.emergencyStopped ? 'ACTIVE — HALTED' : 'Standby'}
                </Badge>
                {settings.emergencyStopReason && (
                  <span className="text-xs text-muted-foreground">{settings.emergencyStopReason}</span>
                )}
              </div>
              <Input
                value={stopReason}
                onChange={(e) => setStopReason(e.target.value)}
                placeholder="Reason for emergency stop"
              />
              <Button variant="destructive" className="w-full" onClick={() => void triggerEmergencyStop()}>
                Trigger Emergency Stop Now
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldBan className="h-4 w-4 text-amber-400" />
                Blocked Contacts
              </CardTitle>
              <CardDescription>Contacts listed here will never receive automated replies.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={newBlockedId}
                  onChange={(e) => setNewBlockedId(e.target.value)}
                  placeholder="Enter contact ID (e.g. contact_123)"
                />
                <Button variant="secondary" onClick={() => void addBlockedContact()}>
                  <Plus className="h-4 w-4" />
                  Block
                </Button>
              </div>
              <div className="space-y-1.5">
                {settings.blockedContactIds.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No contacts are currently blocked.</p>
                ) : (
                  settings.blockedContactIds.map((id) => (
                    <div
                      key={id}
                      className="flex items-center justify-between rounded-md border border-border bg-background/50 px-3 py-1.5 text-xs"
                    >
                      <span className="font-mono">{id}</span>
                      <Button variant="ghost" size="sm" onClick={() => void removeBlockedContact(id)}>
                        <Trash2 className="h-3.5 w-3.5 text-red-400" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
