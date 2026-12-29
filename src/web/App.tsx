import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AddPanelDialog } from '@/components/AddPanelDialog';
import { AgentDocDialog } from '@/components/AgentDocDialog';
import { BrandSplash } from '@/components/BrandMark';
import { EmptyState } from '@/components/EmptyState';
import { LoginView } from '@/components/LoginView';
import { Overview } from '@/components/Overview';
import { PanelView } from '@/components/PanelView';
import { PasswordDialog } from '@/components/PasswordDialog';
import { SchedulesView } from '@/components/SchedulesView';
import { Sidebar } from '@/components/Sidebar';
import { TaskSheet } from '@/components/TaskSheet';
import { TopBar } from '@/components/TopBar';
import { Toaster } from '@/components/ui/sonner';
import {
  api,
  DEFAULT_PROMPT_CONFIG,
  type PanelInfo,
  type PromptConfig,
  type ScheduleItem,
  type SystemInfo,
  type TaskRecord,
} from '@/lib/api';

declare global {
  interface Window {
    __SD_BOOT_START__?: number;
  }
}

export function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(true);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [authSource, setAuthSource] = useState<'config' | 'env' | 'none'>('none');
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [postLoginSplash, setPostLoginSplash] = useState<'none' | 'show' | 'fading'>('none');
  const postLoginStartRef = useRef<number>(0);

  const [system, setSystem] = useState<SystemInfo | null>(null);
  const [panels, setPanels] = useState<PanelInfo[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [scheduleTimezone, setScheduleTimezone] = useState<string>('Asia/Shanghai');
  const [promptConfig, setPromptConfig] = useState<PromptConfig>(DEFAULT_PROMPT_CONFIG);
  const [activeView, setActiveView] = useState<'overview' | 'schedules' | string>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [taskSheetOpen, setTaskSheetOpen] = useState(false);
  const [taskSheetFilter, setTaskSheetFilter] = useState<'all' | 'running' | 'completed'>('all');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [agentDocOpen, setAgentDocOpen] = useState(false);
  const [addPanelOpen, setAddPanelOpen] = useState(false);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [panelReloadKey, setPanelReloadKey] = useState(0);
  const [scanning, setScanning] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [sys, pRes, tRes, sRes, promptRes] = await Promise.all([
        api.getSystem(),
        api.getPanels(),
        api.getTasks(),
        api.getSchedules().catch(() => ({ schedules: [], timezone: 'Asia/Shanghai', serverTime: '' })),
        api.getPromptConfig().catch(() => ({ config: DEFAULT_PROMPT_CONFIG })),
      ]);
      setSystem(sys);
      setPanels(pRes.panels);
      setTasks(tRes.tasks);
      setSchedules(sRes.schedules);
      if (sRes.timezone) setScheduleTimezone(sRes.timezone);
      setPromptConfig(promptRes.config);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        setAuthenticated(false);
      }
    } finally {
      setInitialLoaded(true);
    }
  }, []);

  const loadTasks = useCallback(async () => {
    try {
      const tRes = await api.getTasks();
      setTasks(tRes.tasks);
    } catch {
      // ignore
    }
  }, []);

  const loadPanels = useCallback(async () => {
    try {
      const pRes = await api.getPanels();
      setPanels(pRes.panels);
    } catch {
      // ignore
    }
  }, []);

  const loadSchedules = useCallback(async () => {
    try {
      const sRes = await api.getSchedules();
      setSchedules(sRes.schedules);
      if (sRes.timezone) setScheduleTimezone(sRes.timezone);
    } catch {
      // ignore
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await api.getAuth();
      setAuthEnabled(res.authEnabled);
      setAuthSource(res.authSource);
      setAuthenticated(res.authenticated);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    refreshAuth().catch(() => {
      setAuthReady(true);
    });
  }, [refreshAuth]);

  useEffect(() => {
    if (!authReady || !authenticated) return;
    loadAll();

    const es = new EventSource('/api/events');
    es.addEventListener('panels_changed', () => {
      loadPanels();
      loadSchedules();
    });
    es.addEventListener('task_updated', () => {
      loadTasks();
      loadPanels();
      loadSchedules();
    });
    es.addEventListener('tasks_cleared', () => {
      loadTasks();
    });
    es.addEventListener('schedules_changed', () => {
      loadSchedules();
    });

    const sysTimer = setInterval(() => {
      api.getSystem().then(setSystem).catch(() => {});
    }, 6000);

    return () => {
      es.close();
      clearInterval(sysTimer);
    };
  }, [authReady, authenticated, loadAll, loadPanels, loadSchedules, loadTasks]);

  // Smoothly dismiss the initial full-screen white SVG boot splash once auth & panels are ready
  const bootReady = authReady && (!authenticated || initialLoaded);

  useEffect(() => {
    if (!bootReady) return;
    const splash = document.getElementById('sd-boot-splash');
    if (!splash || splash.dataset.dismissed === '1') return;

    const bootStart = window.__SD_BOOT_START__ ?? 0;
    const elapsed = Math.max(0, performance.now() - bootStart);
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minVisibleMs = prefersReduced ? 100 : 1220;
    const waitMs = Math.max(0, minVisibleMs - elapsed);

    let removeTimer: number | undefined;
    const fadeTimer = window.setTimeout(() => {
      splash.dataset.dismissed = '1';
      splash.classList.add('sd-splash-out');
      removeTimer = window.setTimeout(() => {
        splash.remove();
      }, 400);
    }, waitMs);

    return () => {
      window.clearTimeout(fadeTimer);
      if (removeTimer !== undefined) window.clearTimeout(removeTimer);
    };
  }, [bootReady]);

  // Smoothly dismiss the post-login full-screen white SVG splash once panels load
  useEffect(() => {
    if (postLoginSplash !== 'show' || !initialLoaded) return;
    const elapsed = Math.max(0, performance.now() - postLoginStartRef.current);
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minVisibleMs = prefersReduced ? 100 : 1180;
    const waitMs = Math.max(0, minVisibleMs - elapsed);

    const fadeTimer = window.setTimeout(() => {
      setPostLoginSplash('fading');
    }, waitMs);

    return () => window.clearTimeout(fadeTimer);
  }, [postLoginSplash, initialLoaded]);

  useEffect(() => {
    if (postLoginSplash !== 'fading') return;
    const clearTimer = window.setTimeout(() => {
      setPostLoginSplash('none');
    }, 400);
    return () => window.clearTimeout(clearTimer);
  }, [postLoginSplash]);

  useEffect(() => {
    if (activeView === 'overview' || activeView === 'schedules') return;
    if (panels.length > 0 && !panels.some((p) => p.id === activeView)) {
      setActiveView('overview');
    } else if (panels.length === 0) {
      setActiveView('overview');
    }
  }, [activeView, panels]);

  const activePanel = useMemo(
    () =>
      activeView === 'overview' || activeView === 'schedules'
        ? null
        : panels.find((p) => p.id === activeView) || null,
    [activeView, panels]
  );

  const runningTasks = useMemo(() => tasks.filter((t) => t.status === 'running'), [tasks]);

  const handleOpenTasks = useCallback(
    (taskId?: string, initialTab: 'all' | 'running' | 'completed' = 'all') => {
      if (taskId) setSelectedTaskId(taskId);
      setTaskSheetFilter(initialTab);
      setTaskSheetOpen(true);
    },
    []
  );

  const handleSavePromptConfig = useCallback(async (next: PromptConfig) => {
    const res = await api.savePromptConfig(next);
    setPromptConfig(res.config);
  }, []);

  const handleRescan = async () => {
    setScanning(true);
    try {
      const res = await api.rescanPanels();
      setPanels(res.panels);
      await loadSchedules();
    } finally {
      setScanning(false);
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setInitialLoaded(false);
    setPostLoginSplash('none');
    setAuthenticated(false);
  };

  if (!authReady) {
    return <div className="h-screen w-screen bg-white" />;
  }

  if (!authenticated) {
    return (
      <LoginView
        onSuccess={() => {
          setInitialLoaded(false);
          postLoginStartRef.current = performance.now();
          setPostLoginSplash('show');
          setAuthenticated(true);
        }}
      />
    );
  }

  if (!initialLoaded) {
    return (
      <div className="h-screen w-screen bg-white">
        {postLoginSplash !== 'none' && <BrandSplash fading={postLoginSplash === 'fading'} />}
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white text-[#111114]">
      {postLoginSplash !== 'none' && <BrandSplash fading={postLoginSplash === 'fading'} />}

      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(true)}
        system={system}
        panels={panels}
        tasks={tasks}
        schedules={schedules}
        activeView={activeView}
        onSelectView={setActiveView}
        runningTasks={runningTasks}
        onOpenTasks={handleOpenTasks}
        onOpenAgentDoc={() => setAgentDocOpen(true)}
        onOpenPassword={() => setPasswordDialogOpen(true)}
      />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-white">
        <TopBar
          sidebarCollapsed={sidebarCollapsed}
          onExpandSidebar={() => setSidebarCollapsed(false)}
          system={system}
          panelsCount={panels.length}
          activePanel={activePanel}
          isSchedulesView={activeView === 'schedules'}
          schedulesEnabledCount={schedules.filter((s) => s.enabled).length}
          schedulesTotalCount={schedules.length}
          scheduleTimezone={scheduleTimezone}
          runningTasks={runningTasks}
          onOpenTasks={(id) => handleOpenTasks(id, runningTasks.length > 0 ? 'running' : 'all')}
          onOpenAgentDoc={() => setAgentDocOpen(true)}
          onOpenAddPanel={() => setAddPanelOpen(true)}
          onRescan={handleRescan}
          onReloadPanel={() => setPanelReloadKey((k) => k + 1)}
          scanning={scanning}
        />

        {activeView === 'schedules' ? (
          <SchedulesView
            schedules={schedules}
            timezone={scheduleTimezone}
            onSchedulesChanged={loadSchedules}
            onSelectPanel={setActiveView}
            onOpenTasks={handleOpenTasks}
            onOpenAgentDoc={() => setAgentDocOpen(true)}
          />
        ) : activePanel ? (
          <PanelView
            key={activePanel.id}
            panel={activePanel}
            reloadKey={panelReloadKey}
            onOpenTasks={(id) => handleOpenTasks(id, 'running')}
            onRefreshShell={loadAll}
          />
        ) : panels.length === 0 ? (
          <EmptyState
            system={system}
            promptConfig={promptConfig}
            onSavePromptConfig={handleSavePromptConfig}
          />
        ) : (
          <Overview
            system={system}
            panels={panels}
            tasks={tasks}
            onSelectPanel={setActiveView}
            onOpenTasks={handleOpenTasks}
          />
        )}
      </main>

      <TaskSheet
        open={taskSheetOpen}
        onOpenChange={setTaskSheetOpen}
        panels={panels}
        tasks={tasks}
        selectedTaskId={selectedTaskId}
        initialFilter={taskSheetFilter}
        onSelectTask={setSelectedTaskId}
        onTasksChanged={loadTasks}
      />

      <AddPanelDialog
        open={addPanelOpen}
        onOpenChange={setAddPanelOpen}
        system={system}
        activePanel={activePanel}
        promptConfig={promptConfig}
        onSavePromptConfig={handleSavePromptConfig}
      />

      <AgentDocDialog
        open={agentDocOpen}
        onOpenChange={setAgentDocOpen}
        system={system}
        promptConfig={promptConfig}
      />

      <Toaster position="bottom-right" />

      <PasswordDialog
        open={passwordDialogOpen}
        onOpenChange={setPasswordDialogOpen}
        authEnabled={authEnabled}
        authSource={authSource}
        onChanged={() => {
          refreshAuth();
          loadAll();
        }}
        onLogout={handleLogout}
      />
    </div>
  );
}
