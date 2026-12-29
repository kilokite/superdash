import { useEffect } from 'react';
import type { PanelInfo } from '@/lib/api';

interface PanelViewProps {
  panel: PanelInfo;
  reloadKey: number;
  onOpenTasks: (taskId?: string) => void;
  onRefreshShell: () => void;
}

export function PanelView({ panel, reloadKey, onOpenTasks, onRefreshShell }: PanelViewProps) {
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const msg = e.data as { type?: string; taskId?: string } | null;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'superdash:openTasks') {
        onOpenTasks(msg.taskId);
      } else if (msg.type === 'superdash:refresh') {
        onRefreshShell();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onOpenTasks, onRefreshShell]);

  return (
    <div className="sd-view-enter flex flex-1 flex-col overflow-hidden bg-white">
      <iframe
        key={`${panel.id}-${reloadKey}`}
        src={`/p/${encodeURIComponent(panel.id)}/`}
        title={panel.name}
        className="h-full w-full flex-1 border-0 bg-white"
      />
    </div>
  );
}
