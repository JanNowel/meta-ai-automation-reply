import { useEffect, useState } from 'react';
import { Languages, Search, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '@/services/api';
import type { Conversation, MessageItem } from '@/types';

const LANG_LABEL: Record<string, string> = {
  en: 'English',
  tl: 'Tagalog',
  ceb: 'Bisaya',
  mixed: 'Mixed'
};

export function ConversationsPage({ refreshKey }: { refreshKey: number }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [search, setSearch] = useState('');
  const [loadingMessages, setLoadingMessages] = useState(false);

  const loadConversations = async () => {
    const res = await api.conversations.list();
    setConversations(res.conversations);
    if (!selectedId && res.conversations[0]) {
      setSelectedId(res.conversations[0].id);
    }
  };

  useEffect(() => {
    void loadConversations();
  }, [refreshKey]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    setLoadingMessages(true);
    api.conversations
      .getMessages(selectedId)
      .then((res) => setMessages(res.messages))
      .catch(() => setMessages([]))
      .finally(() => setLoadingMessages(false));
  }, [selectedId, refreshKey]);

  const handleDelete = async (id: string) => {
    await api.conversations.remove(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (selectedId === id) {
      setSelectedId(null);
      setMessages([]);
    }
  };

  const filtered = conversations.filter(
    (c) =>
      c.contactName.toLowerCase().includes(search.toLowerCase()) ||
      c.lastMessagePreview.toLowerCase().includes(search.toLowerCase())
  );

  const selectedConversation = conversations.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Conversations & Persistent Memory</h1>
        <p className="text-sm text-muted-foreground">
          Stored in Firebase Firestore with automatic English, Filipino/Tagalog, and Bisaya/Cebuano detection.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader className="pb-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search contacts or messages..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[600px] overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No conversations stored yet.</p>
            ) : (
              filtered.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedId(conv.id)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    selectedId === conv.id
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-background/50 hover:bg-accent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{conv.contactName}</span>
                    <div className="flex items-center gap-1">
                      <Badge variant="outline" className="text-[10px]">
                        {LANG_LABEL[conv.detectedLanguage] || conv.detectedLanguage}
                      </Badge>
                      {conv.isSimulated && (
                        <Badge variant="warning" className="text-[10px]">
                          MOCK
                        </Badge>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{conv.lastMessagePreview}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {conv.messageCount} msgs • {new Date(conv.lastMessageAt).toLocaleString()}
                  </p>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
            <div>
              <CardTitle>{selectedConversation?.contactName || 'Select a Conversation'}</CardTitle>
              {selectedConversation && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>Contact ID: {selectedConversation.contactId}</span>
                  <Badge variant="outline" className="gap-1">
                    <Languages className="h-3 w-3" />
                    {LANG_LABEL[selectedConversation.detectedLanguage] || selectedConversation.detectedLanguage}
                  </Badge>
                  {selectedConversation.isSimulated && (
                    <Badge variant="warning">SIMULATED DEVELOPMENT THREAD</Badge>
                  )}
                </div>
              )}
            </div>
            {selectedConversation && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => void handleDelete(selectedConversation.id)}
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
            )}
          </CardHeader>
          <CardContent className="p-5">
            {!selectedConversation ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                Select a conversation on the left to inspect its messages and AI metadata.
              </p>
            ) : loadingMessages ? (
              <p className="py-12 text-center text-sm text-muted-foreground">Loading messages...</p>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.direction === 'outbound' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm ${
                        msg.direction === 'outbound'
                          ? 'bg-primary/20 text-foreground border border-primary/30'
                          : 'bg-secondary text-foreground'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.content || '(No generated text)'}</p>
                      {msg.errorMessage && (
                        <p className="mt-1.5 text-xs text-red-300">Error: {msg.errorMessage}</p>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span>{msg.senderName}</span>
                      <span>•</span>
                      <span>{msg.status}</span>
                      {msg.modelId && (
                        <>
                          <span>•</span>
                          <span className="font-mono">{msg.provider}/{msg.modelId}</span>
                        </>
                      )}
                      {msg.fallbackUsed && <Badge variant="warning">Fallback</Badge>}
                      {msg.latencyMs !== undefined && <span>{msg.latencyMs}ms</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
