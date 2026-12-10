import { useEffect, useState } from 'react';
import { RefreshCw, ScrollText } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/services/api';
import type { LogEntry } from '@/types';

export function LogsPage({ refreshKey }: { refreshKey: number }) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [level, setLevel] = useState<string>('');
  const [selected, setSelected] = useState<LogEntry | null>(null);

  const load = async () => {
    const res = await api.logs.list(level || undefined);
    setLogs(res.logs);
  };

  useEffect(() => {
    void load();
  }, [level, refreshKey]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Structured Audit & Error Logs</h1>
          <p className="text-sm text-muted-foreground">
            Redacted operational, AI routing, messaging, and security logs stored in Firebase Firestore.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
          >
            <option value="">All Levels</option>
            <option value="info">Info</option>
            <option value="warn">Warning</option>
            <option value="error">Error</option>
            <option value="security">Security</option>
          </select>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-primary" />
              Recent Entries ({logs.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[600px] overflow-y-auto">
            {logs.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No logs recorded yet.</p>
            ) : (
              logs.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelected(entry)}
                  className={`w-full rounded-lg border p-3 text-left text-xs transition-colors ${
                    selected?.id === entry.id
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-background/50 hover:bg-accent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          entry.level === 'error' || entry.level === 'security'
                            ? 'destructive'
                            : entry.level === 'warn'
                              ? 'warning'
                              : 'outline'
                        }
                      >
                        {entry.level}
                      </Badge>
                      <span className="font-mono text-muted-foreground">{entry.category}</span>
                    </div>
                    <span className="text-muted-foreground">
                      {new Date(entry.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-foreground">{entry.message}</p>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Log Inspector</CardTitle>
          </CardHeader>
          <CardContent>
            {!selected ? (
              <p className="text-sm text-muted-foreground">Select a log entry to inspect its redacted JSON context.</p>
            ) : (
              <pre className="max-h-[560px] overflow-auto rounded-lg border border-border bg-background p-3 text-xs">
                {JSON.stringify(selected, null, 2)}
              </pre>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
