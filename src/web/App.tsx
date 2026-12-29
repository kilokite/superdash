import { useCallback, useEffect, useMemo, useState } from 'react';
import { AddPanelDialog } from '@/components/AddPanelDialog';
import { AgentDocDialog } from '@/components/AgentDocDialog';
import { EmptyState } from '@/components/EmptyState';
import { LoginView } from '@/components/LoginView';
import { Overview } from '@/components/Overview';
import { PanelView } from '@/components/PanelView';
import { PasswordDialog } from '@/components/PasswordDialog';
import { Sidebar } from '@/components/Sidebar';
import { TaskSheet } from '@/components/TaskSheet';
import { TopBar } from '@/components/TopBar';
import {
  api,
  DEFAULT_PROMPT_CONFIG,
  type PanelInfo,
  type PromptConfig,
  type SystemInfo,
  type TaskRecord,
} from '@/lib/api';

export function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(true);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [authSource, setAuthSource] = useState<'config' | 'env' | 'none'>('none');
  const [system, setSystem] = useState<SystemInfo | null>(null);
  const [panels, setPanels] = useState<PanelInfo[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [promptConfig, setPromptConfig] = useState<PromptConfig>(DEFAULT_PROMPT_CONFIG);
  const [activeView, setActiveView] = useState<'overview' | string>('overview');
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
      const [sys, pRes, tRes, promptRes] = await Promise.all([
        api.getSystem(),
        api.getPanels(),
        api.getTasks(),
        api.getPromptConfig().catch(() => ({ config: DEFAULT_PROMPT_CONFIG })),
      ]);
      setSystem(sys);
      setPanels(pRes.panels);
      setTasks(tRes.tasks);
      setPromptConfig(promptRes.config);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        setAuthenticated(false);
      }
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
    });
    es.addEventListener('task_updated', () => {
      loadTasks();
      loadPanels();
    });
    es.addEventListener('tasks_cleared', () => {
      loadTasks();
    });

    const sysTimer = setInterval(() => {
      api.getSystem().then(setSystem).catch(() => {});
    }, 6000);

    return () => {
      es.close();
      clearInterval(sysTimer);
    };
  }, [authReady, authenticated, loadAll, loadPanels, loadTasks]);

  useEffect(() => {
    if (activeView !== 'overview' && panels.length > 0 && !panels.some((p) => p.id === activeView)) {
      setActiveView('overview');
    } else if (activeView !== 'overview' && panels.length === 0) {
      setActiveView('overview');
    }
  }, [activeView, panels]);

  const activePanel = useMemo(
    () => (activeView === 'overview' ? null : panels.find((p) => p.id === activeView) || null),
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
    } finally {
      setScanning(false);
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setAuthenticated(false);
  };

  if (!authReady) {
    return <div className="h-screen w-screen bg-white" />;
  }

  if (!authenticated) {
    return <LoginView onSuccess={() => setAuthenticated(true)} />;
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white text-[#111114]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(true)}
        system={system}
        panels={panels}
        tasks={tasks}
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
          runningTasks={runningTasks}
          onOpenTasks={(id) => handleOpenTasks(id, runningTasks.length > 0 ? 'running' : 'all')}
          onOpenAgentDoc={() => setAgentDocOpen(true)}
          onOpenAddPanel={() => setAddPanelOpen(true)}
          onRescan={handleRescan}
          onReloadPanel={() => setPanelReloadKey((k) => k + 1)}
          scanning={scanning}
        />

        {activePanel ? (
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
