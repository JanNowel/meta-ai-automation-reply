import { AlertTriangle, ShieldAlert, Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { MessagingStatus } from '@/types';

export function ComplianceBanner({ status }: { status: MessagingStatus | null }) {
  if (!status) return null;

  if (status.isMock) {
    return (
      <div className="mb-5 flex flex-col gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <div className="flex flex-wrap items-center gap-2 font-semibold text-amber-200">
              <span>Mock Development Simulator Active</span>
              <Badge variant="warning">NOT REAL FACEBOOK MESSENGER</Badge>
            </div>
            <p className="mt-1 text-xs text-amber-100/80">{status.complianceNotice}</p>
          </div>
        </div>
      </div>
    );
  }

  if (status.provider === 'personal-messenger') {
    return (
      <div className="mb-5 flex flex-col gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-4 text-sm text-red-100">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <div>
            <div className="flex flex-wrap items-center gap-2 font-semibold text-red-200">
              <span>Personal Facebook Messenger API Limitation</span>
              <Badge variant="destructive">OFFICIAL API UNAVAILABLE</Badge>
            </div>
            <p className="mt-1 text-xs text-red-100/85">{status.complianceNotice}</p>
          </div>
        </div>
      </div>
    );
  }

  if (status.provider === 'facebook-page') {
    return (
      <div className="mb-5 flex items-start gap-3 rounded-xl border border-sky-500/35 bg-sky-500/10 p-4 text-xs text-sky-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
        <div>
          <div className="flex flex-wrap items-center gap-2 font-semibold text-sky-200">
            <span>Official Facebook Page Messenger API Active</span>
            <Badge variant={status.connected ? 'default' : 'secondary'}>
              {status.connected ? 'PAGE CONNECTED' : 'AWAITING META CREDENTIALS'}
            </Badge>
          </div>
          <p className="mt-1 text-sky-100/85">{status.complianceNotice}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-5 flex items-start gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 p-4 text-xs text-sky-100">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
      <p>{status.complianceNotice}</p>
    </div>
  );
}
