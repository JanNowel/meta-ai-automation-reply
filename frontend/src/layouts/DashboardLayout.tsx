import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  Bot,
  Cpu,
  Flame,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  OctagonAlert,
  Plug,
  ScrollText,
  Sliders,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ComplianceBanner } from '@/components/ComplianceBanner';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import type { AutomationSettings, MessagingStatus } from '@/types';

interface DashboardLayoutProps {
  socketConnected: boolean;
  messagingStatus: MessagingStatus | null;
  automationSettings: AutomationSettings | null;
  onEmergencyStop: () => Promise<void>;
}

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/conversations', label: 'Conversations', icon: MessageSquare },
  { to: '/models', label: 'NVIDIA AI Models', icon: Cpu },
  { to: '/messaging', label: 'Messaging Connector', icon: Plug },
  { to: '/automation', label: 'Automation Controls', icon: Sliders },
  { to: '/logs', label: 'Audit Logs', icon: ScrollText }
];

export function DashboardLayout({
  socketConnected,
  messagingStatus,
  automationSettings,
  onEmergencyStop
}: DashboardLayoutProps) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [stopping, setStopping] = useState(false);

  const handleStop = async () => {
    setStopping(true);
    try {
      await onEmergencyStop();
    } finally {
      setStopping(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-card transition-transform lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">Messenger AI</p>
              <p className="text-[11px] text-muted-foreground">NVIDIA NIM • Firebase</p>
            </div>
          </div>
          <button
            type="button"
            className="rounded p-1 text-muted-foreground hover:text-foreground lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-border p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              Firebase Firestore
            </span>
            <Badge variant="outline" className="text-[10px]">
              Server Admin
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium">{user?.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={logout} title="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-card/85 px-4 backdrop-blur lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-md p-2 text-muted-foreground hover:bg-accent lg:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={socketConnected ? 'default' : 'destructive'} className="gap-1">
                {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {socketConnected ? 'Live Socket' : 'Reconnecting'}
              </Badge>
              <Badge
                variant={
                  automationSettings?.emergencyStopped
                    ? 'destructive'
                    : automationSettings?.enabled
                      ? 'default'
                      : 'secondary'
                }
                className="gap-1"
              >
                <Activity className="h-3 w-3" />
                {automationSettings?.emergencyStopped
                  ? 'EMERGENCY STOPPED'
                  : automationSettings?.enabled
                    ? 'Automation ON'
                    : 'Automation OFF'}
              </Badge>
            </div>
          </div>

          <Button
            variant="destructive"
            size="sm"
            disabled={stopping || automationSettings?.emergencyStopped}
            onClick={() => void handleStop()}
            data-testid="emergency-stop-btn"
          >
            <OctagonAlert className="h-4 w-4" />
            <span className="hidden sm:inline">Emergency Stop</span>
          </Button>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <ComplianceBanner status={messagingStatus} />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
