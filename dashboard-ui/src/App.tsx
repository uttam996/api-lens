import React, { useEffect, useState, useCallback, useRef } from 'react';
import { StatsPanel } from './components/StatsPanel';
import { Filters } from './components/Filters';
import { LogEntry, LogTable } from './components/LogTable';
import { LogDetail } from './components/LogDetail';
import { Settings } from './components/Settings';
import { Triggers } from './components/Triggers';
import { 
  Activity, 
  LayoutDashboard, 
  List, 
  Settings as SettingsIcon, 
  LogOut, 
  Clock,
  Zap,
  ChevronRight,
  Database,
  ArrowRight,
  Fingerprint,
  Moon,
  Sun,
  Bell,
  CheckCircle2,
  AlertTriangle,
  XCircle as LucideXCircle
} from 'lucide-react';

function App() {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('api-lens-theme') === 'dark');
  const [currentView, setCurrentView] = useState<'dashboard' | 'logs' | 'settings' | 'triggers'>('dashboard');
  const [stats, setStats] = useState<Record<string, any> | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [recentLogs, setRecentLogs] = useState<LogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthRequired, setIsAuthRequired] = useState(false);
  const [authHeader, setAuthHeader] = useState(localStorage.getItem('api-lens-auth') || '');
  const [config, setConfig] = useState<any>(null);
  
  const [filters, setFilters] = useState<{ page: number; limit: number; [key: string]: string | number }>({ page: 1, limit: 50 });
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null);
  const [notifications, setNotifications] = useState<{ id: string; message: string; type: 'success' | 'error' | 'info' }[]>([]);
  const [modal, setModal] = useState<{
    isOpen: boolean;
    type: 'alert' | 'confirm' | 'input';
    title: string;
    message?: string;
    placeholder?: string;
    value: string;
    onConfirm: (value?: any) => void;
    onCancel: () => void;
  }>({
    isOpen: false,
    type: 'alert',
    title: '',
    value: '',
    onConfirm: () => {},
    onCancel: () => {}
  });

  useEffect(() => {
    (window as any).input = (title: string, placeholder: string = '', defaultValue: string = '') => {
      return new Promise((resolve) => {
        setModal({
          isOpen: true,
          type: 'input',
          title,
          placeholder,
          value: defaultValue,
          onConfirm: (val) => resolve(val),
          onCancel: () => resolve(null)
        });
      });
    };

    (window as any).confirm = (message: string, title: string = 'Confirm Action') => {
      return new Promise((resolve) => {
        setModal({
          isOpen: true,
          type: 'confirm',
          title,
          message,
          value: '',
          onConfirm: () => resolve(true),
          onCancel: () => resolve(false)
        });
      });
    };

    (window as any).alert = (message: string, title: string = 'Notification') => {
      return new Promise((resolve) => {
        setModal({
          isOpen: true,
          type: 'alert',
          title,
          message,
          value: '',
          onConfirm: () => resolve(true),
          onCancel: () => resolve(true)
        });
      });
    };
  }, []);

  const addNotification = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setNotifications(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 5000);
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('api-lens-theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('api-lens-theme', 'light');
    }
  }, [darkMode]);

  const getApiBase = useCallback(() => {
    const path = window.location.pathname;
    return path.endsWith('/') ? path.slice(0, -1) : path;
  }, []);

  const fetchWithAuth = useCallback(async (url: string, options: RequestInit = {}) => {
    const headers: Record<string, string> = (options.headers as Record<string, string>) || {};
    if (authHeader) headers['Authorization'] = authHeader;
    
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
      setIsAuthRequired(true);
      throw new Error('Unauthorized');
    }
    return res;
  }, [authHeader]);

  const fetchConfig = useCallback(async () => {
    try {
      const res = await fetchWithAuth(`${getApiBase()}/api/config`);
      const data = await res.json();
      setConfig(data);
    } catch (e: any) {
      if (e.message !== 'Unauthorized') console.error('Failed to fetch config', e);
    }
  }, [getApiBase, fetchWithAuth]);

  const fetchStats = useCallback(async () => {
    try {
      const queryParams = new URLSearchParams();
      if (filters.fromDate) queryParams.append('from', String(filters.fromDate));
      if (filters.toDate) queryParams.append('to', String(filters.toDate));
      if (filters.service) queryParams.append('service', String(filters.service));
      
      const res = await fetchWithAuth(`${getApiBase()}/api/stats?${queryParams.toString()}`);
      const data = await res.json();
      setStats(data);
    } catch (e: any) {
      if (e.message !== 'Unauthorized') {
        console.error(e);
        setError(`Failed to connect to backend`);
      }
    }
  }, [filters, getApiBase, fetchWithAuth]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      Object.entries(filters).forEach(([key, val]: [string, string | number]) => {
        if (val) queryParams.append(key, String(val));
      });

      const res = await fetchWithAuth(`${getApiBase()}/api/logs?${queryParams.toString()}`);
      const data = await res.json();
      setLogs(data.logs || []);
      setTotal(data.total || 0);
    } catch (e: any) {
      if (e.message !== 'Unauthorized') setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [filters, getApiBase, fetchWithAuth]);

  const fetchRecent = useCallback(async () => {
    try {
      const res = await fetchWithAuth(`${getApiBase()}/api/logs?limit=10&page=1`);
      const data = await res.json();
      setRecentLogs(data.logs || []);
    } catch (e) {
      console.error(e);
    }
  }, [getApiBase, fetchWithAuth]);

  // Polling for real-time updates
  useEffect(() => {
    if (isAuthRequired || !authHeader) return;

    const intervalMs = config?.refreshIntervalMs || 30000;
    const interval = setInterval(() => {
      fetchStats();
      fetchRecent();
      if (currentView === 'logs' && filters.page === 1) {
        fetchLogs();
      }
    }, intervalMs);

    return () => clearInterval(interval);
  }, [isAuthRequired, authHeader, config, fetchStats, fetchRecent, fetchLogs, currentView, filters.page]);

  const saveConfig = useCallback(async (newConfig: any) => {
    try {
      await fetchWithAuth(`${getApiBase()}/api/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newConfig)
      });
      await fetchConfig();
    } catch (e) {
      console.error(e);
    }
  }, [getApiBase, fetchWithAuth, fetchConfig]);

  const flushQueue = useCallback(async () => {
    try {
      await fetchWithAuth(`${getApiBase()}/api/flush`, { method: 'POST' });
      await fetchStats();
    } catch (e) {
      console.error(e);
    }
  }, [getApiBase, fetchWithAuth, fetchStats]);

  const purgeLogs = useCallback(async (days: number) => {
    try {
      await fetchWithAuth(`${getApiBase()}/api/logs?days=${days}`, { method: 'DELETE' });
      await (window as any).alert(`All logs older than ${days} days have been successfully purged from the database.`, 'Purge Successful');
      fetchStats();
      fetchLogs();
    } catch (e) {
      console.error(e);
    }
  }, [getApiBase, fetchWithAuth, fetchStats, fetchLogs]);

  const repartitionLogs = useCallback(async () => {
    try {
      const res = await fetchWithAuth(`${getApiBase()}/api/repartition`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        await (window as any).alert(`Repartitioning complete. Moved ${data.moved || 0} documents to their new storage partitions.`, 'Migration Complete');
        fetchStats();
        fetchLogs();
      } else {
        await (window as any).alert(`Error during repartitioning: ${data.error || 'Unknown error'}`, 'Migration Failed');
      }
    } catch (e: any) {
      console.error(e);
      await (window as any).alert(`Failed to trigger repartitioning: ${e.message}`, 'Connection Error');
    }
  }, [getApiBase, fetchWithAuth, fetchStats, fetchLogs]);

  const handleExport = useCallback(() => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(logs, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `api-lens-logs-${new Date().toISOString()}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
    addNotification('Logs exported as JSON', 'success');
  }, [logs, addNotification]);

  useEffect(() => {
    if (!isAuthRequired) {
      fetchConfig();
      fetchStats();
      fetchLogs();
      fetchRecent();
    }
  }, [fetchStats, fetchLogs, fetchConfig, fetchRecent, isAuthRequired]);

  const handleLogin = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const user = formData.get('username') as string;
    const pass = formData.get('password') as string;
    const basicAuth = 'Basic ' + btoa(`${user}:${pass}`);
    setAuthHeader(basicAuth);
    localStorage.setItem('api-lens-auth', basicAuth);
    setIsAuthRequired(false);
    setError(null);
  };

  const handleLogout = () => {
    setAuthHeader('');
    localStorage.removeItem('api-lens-auth');
    setIsAuthRequired(true);
    setStats(null);
    setLogs([]);
  };

  if (isAuthRequired) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#020617] flex items-center justify-center p-6 font-sans transition-colors duration-500">
        <div className="max-w-md w-full bg-white dark:bg-[#0f172a] rounded-[32px] shadow-2xl border border-slate-200 dark:border-slate-800 p-12 space-y-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-600/10 blur-[60px] -mr-10 -mt-10" />
          <div className="text-center space-y-4">
            <div className="w-16 h-16 bg-slate-900 dark:bg-blue-600 rounded-2xl mx-auto flex items-center justify-center text-white font-black text-3xl shadow-xl">L</div>
            <div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">API Lens</h2>
              <p className="text-slate-400 text-[10px] font-black mt-1 uppercase tracking-[0.2em]">Authentication Gateway</p>
            </div>
          </div>
          <form className="space-y-4" onSubmit={handleLogin}>
            <input name="username" type="text" required className="w-full px-6 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 outline-none transition-all font-medium" placeholder="Username" />
            <input name="password" type="password" required className="w-full px-6 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 outline-none transition-all font-medium" placeholder="Password" />
            <button type="submit" className="w-full bg-slate-900 dark:bg-blue-600 hover:bg-black dark:hover:bg-blue-700 text-white font-bold py-4 rounded-2xl shadow-lg transition-all transform active:scale-[0.98] uppercase tracking-widest text-[11px]">Authorize Access</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-[#020617] text-slate-900 dark:text-slate-100 font-sans flex transition-colors duration-500">
      {/* Sidebar - Pro Navigation */}
      <aside className="w-64 border-r border-slate-100 dark:border-slate-800 flex-shrink-0 flex flex-col sticky top-0 h-screen z-30 bg-white dark:bg-[#020617]">
        <div className="p-8 pb-12 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-slate-900 dark:bg-blue-600 rounded-lg flex items-center justify-center text-white font-black text-xl shadow-lg">L</div>
            <span className="text-sm font-black text-slate-900 dark:text-white tracking-tighter uppercase">API Lens</span>
          </div>
        </div>
        
        <nav className="flex-1 px-4 space-y-1">
          {[
            { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
            { id: 'logs', label: 'Traffic Hub', icon: List },
            { id: 'triggers', label: 'Triggers', icon: Bell },
            { id: 'settings', label: 'Control', icon: SettingsIcon }
          ].map(item => (
            <button 
              key={item.id}
              onClick={() => setCurrentView(item.id as any)}
              className={`w-full flex items-center gap-3 px-4 py-3 text-[13px] font-bold rounded-xl transition-all ${
                currentView === item.id 
                  ? 'text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800 shadow-sm' 
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <item.icon size={18} className={currentView === item.id ? 'text-blue-600' : ''} />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="p-6 mt-auto space-y-4">
          <button 
            onClick={() => setDarkMode(!darkMode)}
            className="w-full flex items-center gap-3 px-4 py-3 text-[11px] font-black text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-all uppercase tracking-widest"
          >
            {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            {darkMode ? 'Light Theme' : 'Midnight Theme'}
          </button>
          
          <div className="h-[1px] bg-slate-100 dark:bg-slate-800 mx-2" />
          
          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 text-[11px] font-black text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 rounded-xl transition-all uppercase tracking-widest"
          >
            <LogOut size={16} /> Exit Suite
          </button>
        </div>
      </aside>

      {/* Main Glassmorphic Container */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto bg-slate-50/30 dark:bg-[#020617] relative scroll-smooth">
        <header className="px-10 py-8 flex items-center justify-between sticky top-0 z-20 bg-white/80 dark:bg-[#020617]/80 backdrop-blur-md border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <div className="h-10 w-[1px] bg-slate-200 dark:bg-slate-700" />
            <div>
              <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight uppercase">
                {currentView}
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Real-time Node.js Observability</p>
                <span className="text-slate-200 dark:text-slate-700">•</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-black text-slate-500 uppercase tracking-tighter">Polling Mode</span>
                </div>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="flex flex-col text-right">
              <span className="text-[9px] font-black text-slate-300 dark:text-slate-600 uppercase tracking-widest">Instance</span>
              <span className="text-xs font-black text-slate-600 dark:text-slate-400 uppercase tracking-tighter">{config?.serviceName || 'API-LENS'}</span>
            </div>
            <div className="w-10 h-10 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 dark:text-slate-500 text-xs font-black">
               AD
            </div>
          </div>
        </header>

        <main className="p-10 space-y-12 max-w-[1400px] w-full mx-auto">
          {currentView === 'dashboard' ? (
            <>
              <section className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                <StatsPanel stats={stats} />
              </section>

              <section className="animate-in fade-in slide-in-from-bottom-2 duration-700 delay-100">
                <div className="flex items-center justify-between mb-6 px-1">
                  <div className="flex items-center gap-2">
                    <Fingerprint size={16} className="text-blue-600" />
                    <h3 className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em]">Latest Transactions</h3>
                  </div>
                  <button onClick={() => setCurrentView('logs')} className="text-[11px] font-black text-blue-600 hover:text-blue-700 uppercase tracking-widest flex items-center gap-1.5 transition-all">
                    Full Hub <ArrowRight size={14} />
                  </button>
                </div>
                <LogTable logs={recentLogs} onRowClick={setSelectedLog} tableId="recent" />
              </section>
            </>
          ) : currentView === 'logs' ? (
            <section className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <Activity size={16} className="text-blue-600" />
                  <h3 className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em]">Traffic Hub Explorer</h3>
                </div>
                <button 
                  onClick={handleExport}
                  className="flex items-center gap-2 text-[10px] font-black bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-white px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 transition-all shadow-sm"
                >
                  <Database size={14} />
                  Export JSON
                </button>
              </div>
              <Filters filters={filters} setFilters={setFilters} />

              <div className="relative">
                {loading && (
                  <div className="absolute inset-0 bg-white/40 dark:bg-black/40 z-10 flex items-center justify-center rounded-xl backdrop-blur-[2px]">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-10 h-10 border-2 border-slate-900/10 dark:border-white/10 border-t-blue-600 rounded-full animate-spin" />
                      <span className="text-[10px] font-black text-slate-900 dark:text-white tracking-widest uppercase">Fetching Stream...</span>
                    </div>
                  </div>
                )}
                <LogTable logs={logs} onRowClick={setSelectedLog} tableId="explorer" />
              </div>

              {/* Minimal Pagination */}
              <div className="flex items-center justify-between bg-white dark:bg-[#0f172a] px-8 py-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
                <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                  Found <span className="text-slate-900 dark:text-white">{total.toLocaleString()}</span> entries • Page {filters.page}
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    disabled={filters.page <= 1}
                    onClick={() => setFilters(prev => ({ ...prev, page: prev.page - 1 }))}
                    className="px-5 py-2.5 text-[10px] font-black bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white disabled:opacity-30 hover:border-slate-900 dark:hover:border-blue-500 transition-all uppercase tracking-widest"
                  >
                    Prev
                  </button>
                  <button 
                    disabled={filters.page * (filters.limit as number) >= total}
                    onClick={() => setFilters(prev => ({ ...prev, page: prev.page + 1 }))}
                    className="px-5 py-2.5 text-[10px] font-black bg-slate-900 dark:bg-blue-600 text-white rounded-lg disabled:opacity-30 hover:bg-black dark:hover:bg-blue-700 transition-all uppercase tracking-widest"
                  >
                    Next
                  </button>
                </div>
              </div>
            </section>
          ) : currentView === 'triggers' ? (
            <Triggers getApiBase={getApiBase} fetchWithAuth={fetchWithAuth} onNotify={addNotification} />
          ) : (
            <Settings config={config} onSave={saveConfig} onPurge={purgeLogs} onFlush={flushQueue} onRepartition={repartitionLogs} onNotify={addNotification} />
          )}
        </main>
      </div>

      {/* Notifications Toast */}
      <div className="fixed bottom-10 right-10 z-[100] flex flex-col gap-3 pointer-events-none">
        {notifications.map(n => (
          <div key={n.id} className={`flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl border pointer-events-auto animate-in slide-in-from-right-10 duration-300 ${
            n.type === 'success' ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-100 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-400' :
            n.type === 'error' ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-100 dark:border-rose-900/50 text-rose-800 dark:text-rose-400' :
            'bg-blue-50 dark:bg-blue-950/40 border-blue-100 dark:border-blue-900/50 text-blue-800 dark:text-blue-400'
          }`}>
            {n.type === 'success' ? <CheckCircle2 size={18} /> : n.type === 'error' ? <LucideXCircle className="text-rose-500" size={18} /> : <Activity size={18} />}
            <span className="text-sm font-bold tracking-tight">{n.message}</span>
            <button onClick={() => setNotifications(prev => prev.filter(x => x.id !== n.id))} className="ml-2 opacity-50 hover:opacity-100 transition-opacity">
              <LogOut size={14} className="rotate-45" />
            </button>
          </div>
        ))}
      </div>

      {selectedLog && (
        <>
          <div className="fixed inset-0 bg-slate-900/40 dark:bg-black/60 backdrop-blur-[2px] z-40" onClick={() => setSelectedLog(null)} />
          <LogDetail log={selectedLog} onClose={() => setSelectedLog(null)} />
        </>
      )}

      {/* Global Modern Modal */}
      {modal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/40 dark:bg-black/60 backdrop-blur-[4px] z-[1000] flex items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-white dark:bg-[#0f172a] rounded-[32px] shadow-[0_32px_128px_-16px_rgba(0,0,0,0.3)] border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-8 duration-300">
            <div className="p-8 pb-4">
              <div className="flex items-center gap-4 mb-6">
                <div className={`p-3 rounded-2xl ${
                  modal.type === 'alert' ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40' :
                  modal.type === 'confirm' ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/40' :
                  'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40'
                }`}>
                  {modal.type === 'alert' ? <Bell size={24} /> :
                   modal.type === 'confirm' ? <AlertTriangle size={24} /> :
                   <Fingerprint size={24} />}
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight leading-none">{modal.title}</h3>
                  <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">System Security Interaction</p>
                </div>
              </div>
              
              {modal.message && (
                <p className="text-sm font-medium text-slate-600 dark:text-slate-400 leading-relaxed px-1">
                  {modal.message}
                </p>
              )}

              {modal.type === 'input' && (
                <div className="mt-4 relative group">
                  <input 
                    autoFocus
                    type="text"
                    className="w-full bg-slate-50 dark:bg-slate-900/50 border-2 border-slate-100 dark:border-slate-800 rounded-2xl px-6 py-4 text-sm font-bold text-slate-700 dark:text-white outline-none focus:border-blue-600 dark:focus:border-blue-500 transition-all shadow-inner"
                    placeholder={modal.placeholder}
                    value={modal.value}
                    onChange={e => setModal({...modal, value: e.target.value})}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        modal.onConfirm(modal.value);
                        setModal({...modal, isOpen: false});
                      }
                      if (e.key === 'Escape') {
                        modal.onCancel();
                        setModal({...modal, isOpen: false});
                      }
                    }}
                  />
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 dark:text-slate-600 pointer-events-none group-focus-within:text-blue-500 transition-colors">
                    <ChevronRight size={18} />
                  </div>
                </div>
              )}
            </div>

            <div className="p-8 pt-6 flex gap-3">
              {(modal.type === 'confirm' || modal.type === 'input') && (
                <button 
                  onClick={() => {
                    modal.onCancel();
                    setModal({...modal, isOpen: false});
                  }}
                  className="flex-1 py-4 rounded-2xl text-[11px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all border border-transparent"
                >
                  Cancel
                </button>
              )}
              <button 
                onClick={() => {
                  modal.onConfirm(modal.type === 'input' ? modal.value : true);
                  setModal({...modal, isOpen: false});
                }}
                className={`flex-[1.5] py-4 rounded-2xl text-[11px] font-black uppercase tracking-widest text-white transition-all shadow-xl active:scale-[0.98] ${
                  modal.type === 'alert' ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20' :
                  modal.type === 'confirm' ? 'bg-slate-900 dark:bg-blue-600 hover:bg-black dark:hover:bg-blue-700 shadow-slate-900/20' :
                  'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
                }`}
              >
                {modal.type === 'alert' ? 'Got it' : 
                 modal.type === 'confirm' ? 'Confirm Action' : 
                 'Proceed'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
