import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { useRealtimeSocket } from '@/hooks/useRealtimeSocket';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { AutomationPage } from '@/pages/AutomationPage';
import { ConversationsPage } from '@/pages/ConversationsPage';
import { LoginPage } from '@/pages/LoginPage';
import { LogsPage } from '@/pages/LogsPage';
import { MessagingPage } from '@/pages/MessagingPage';
import { ModelsPage } from '@/pages/ModelsPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { api } from '@/services/api';
import type { AutomationSettings, MessagingStatus } from '@/types';

function AuthenticatedApp() {
  const { user, token, loading } = useAuth();
  const [messagingStatus, setMessagingStatus] = useState<MessagingStatus | null>(null);
  const [automationSettings, setAutomationSettings] = useState<AutomationSettings | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadGlobalState = useCallback(async () => {
    if (!token) return;
    try {
      const [msgRes, autoRes] = await Promise.all([
        api.messaging.getStatus(),
        api.automation.getSettings()
      ]);
      setMessagingStatus(msgRes.status);
      setAutomationSettings(autoRes.settings);
    } catch {
      return;
    }
  }, [token]);

  useEffect(() => {
    void loadGlobalState();
  }, [loadGlobalState]);

  const handleRealtimeEvent = useCallback(
    (event: string, payload: unknown) => {
      if (event === 'messaging:connection_status') {
        setMessagingStatus(payload as MessagingStatus);
      }
      if (event === 'automation:enabled' || event === 'automation:disabled') {
        setAutomationSettings(payload as AutomationSettings);
      }
      setRefreshKey((k) => k + 1);
    },
    []
  );

  const { connected, events } = useRealtimeSocket(token, handleRealtimeEvent);

  const handleEmergencyStop = async () => {
    const res = await api.automation.emergencyStop('Quick emergency stop from dashboard header');
    setAutomationSettings(res.settings);
    setRefreshKey((k) => k + 1);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Restoring authenticated session...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route
        element={
          <DashboardLayout
            socketConnected={connected}
            messagingStatus={messagingStatus}
            automationSettings={automationSettings}
            onEmergencyStop={handleEmergencyStop}
          />
        }
      >
        <Route
          index
          element={
            <OverviewPage
              messagingStatus={messagingStatus}
              automationSettings={automationSettings}
              realtimeEvents={events}
              refreshKey={refreshKey}
            />
          }
        />
        <Route path="conversations" element={<ConversationsPage refreshKey={refreshKey} />} />
        <Route path="models" element={<ModelsPage />} />
        <Route
          path="messaging"
          element={<MessagingPage onStatusUpdated={() => void loadGlobalState()} />}
        />
        <Route
          path="automation"
          element={<AutomationPage onUpdated={() => void loadGlobalState()} />}
        />
        <Route path="logs" element={<LogsPage refreshKey={refreshKey} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
