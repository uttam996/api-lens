import React, { useState, useEffect } from 'react';
import { 
  Save, 
  RotateCcw, 
  Zap, 
  Server, 
  ShieldCheck, 
  Settings as SettingsIcon,
  RefreshCcw,
  CheckCircle2,
  History,
  ToggleLeft,
  ToggleRight,
  Database,
  AlertCircle,
  Lock,
  Eye,
  EyeOff,
  Filter,
  Shield,
  FileText,
  Globe,
  User,
  Key,
  Trash2,
  Plus,
  Terminal,
  Activity,
  Clock
} from 'lucide-react';

interface SettingsProps {
  config: any;
  onSave: (newConfig: any) => Promise<void>;
  onPurge: (days: number) => Promise<void>;
  onFlush: () => Promise<void>;
  onRepartition: () => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function Settings({ config, onSave, onPurge, onFlush, onRepartition, onNotify }: SettingsProps) {
  const [localConfig, setLocalConfig] = useState(config);
  const [isSaving, setIsSaving] = useState(false);
  const [isFlushing, setIsFlushing] = useState(false);
  const [isRepartitioning, setIsRepartitioning] = useState(false);
  const [purgeDays, setPurgeDays] = useState(30);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    setLocalConfig(config);
  }, [config]);

  const handleSave = async () => {
    setIsSaving(true);
    await onSave(localConfig);
    setIsSaving(false);
    setSaveSuccess(true);
    onNotify('Settings saved successfully', 'success');
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handlePurge = async () => {
    if (await (window as any).confirm(`This will permanently delete logs older than ${purgeDays} days. Continue?`, 'Confirm Purge')) {
      onPurge(purgeDays);
      onNotify(`Logs older than ${purgeDays} days deleted`, 'info');
    }
  };

  const handleRepartition = async () => {
    if (await (window as any).confirm(`This will migrate your existing logs into new collections based on your current partitioning settings. This may take some time. Continue?`, 'Data Migration')) {
      setIsRepartitioning(true);
      await onRepartition();
      setIsRepartitioning(false);
      onNotify('Data migration complete', 'success');
    }
  };

  const toggleImmediate = () => {
    const updated = { ...localConfig };
    if (!updated.queue) updated.queue = { enabled: true };
    updated.queue.enabled = !updated.queue.enabled;
    setLocalConfig(updated);
  };

  if (!localConfig) return null;

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-2 duration-500 pb-20 font-sans max-w-6xl transition-colors">
      {/* Header Section */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 dark:bg-blue-500 rounded-lg text-white shadow-lg shadow-blue-200 dark:shadow-blue-900/20">
              <SettingsIcon size={20} />
            </div>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">System Settings</h2>
          </div>
          
          <button 
            onClick={() => {
              const updated = { ...localConfig, enabled: !localConfig.enabled };
              setLocalConfig(updated);
            }}
            className={`flex items-center gap-3 px-6 py-3 rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] transition-all border-2 ${
              localConfig.enabled !== false
                ? 'bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/50'
                : 'bg-rose-50/50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/50'
            }`}
          >
            {localConfig.enabled !== false ? <Activity size={16} /> : <Zap size={16} />}
            {localConfig.enabled !== false ? 'Monitoring is ON' : 'Monitoring is OFF'}
            {localConfig.enabled !== false ? <ToggleRight size={24} /> : <ToggleLeft size={24} />}
          </button>
        </div>
        <p className="text-slate-500 dark:text-slate-400 font-medium ml-1">Manage how your API logs are collected and stored.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Configuration Area */}
        <div className="lg:col-span-2 space-y-8">
          
          {/* Section: Collector Identity */}
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
            <div className="px-8 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30 flex items-center gap-3">
              <Server size={16} className="text-slate-400 dark:text-slate-500" />
              <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">App Information</h3>
            </div>
            <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Service Name</label>
                <input 
                  type="text"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 dark:text-slate-200 focus:ring-4 focus:ring-blue-500/5 outline-none transition-all"
                  value={localConfig.serviceName || ''}
                  placeholder="e.g. My-API-Service"
                  onChange={e => setLocalConfig({...localConfig, serviceName: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Environment</label>
                <input 
                  type="text"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 dark:text-slate-200 focus:ring-4 focus:ring-blue-500/5 outline-none transition-all"
                  value={localConfig.environment || ''}
                  placeholder="e.g. production"
                  onChange={e => setLocalConfig({...localConfig, environment: e.target.value})}
                />
              </div>
            </div>
          </div>

          {/* Section: Pipeline Optimization */}
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
            <div className="px-8 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Zap size={16} className="text-amber-500" />
                <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">Data Saving Mode</h3>
              </div>
              
              <button 
                onClick={toggleImmediate}
                className={`flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-tighter transition-all border ${
                  localConfig.queue?.enabled === false 
                    ? 'bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/50' 
                    : 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/50'
                }`}
              >
                {localConfig.queue?.enabled === false ? <ToggleLeft size={14} /> : <ToggleRight size={14} />}
                {localConfig.queue?.enabled === false ? 'Save Instantly' : 'Save in Batches'}
              </button>
            </div>

            <div className="p-8">
              {localConfig.queue?.enabled === false ? (
                <div className="bg-rose-50/50 dark:bg-rose-950/10 rounded-2xl p-6 border border-rose-100 dark:border-rose-900/30 flex gap-4">
                  <div className="p-3 bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 rounded-xl h-fit">
                    <AlertCircle size={20} />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-rose-900 dark:text-rose-400 uppercase tracking-tight">Direct Saving Active</h4>
                    <p className="text-xs text-rose-700 dark:text-rose-500 mt-1 font-medium leading-relaxed italic">
                      Every single request is saved to the database immediately. This might be slow for very busy websites.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between px-1">
                      <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Logs to wait for</label>
                      <span className="text-xs font-mono font-black text-blue-600 dark:text-blue-400">{localConfig.queue?.batchSize || 100} Logs</span>
                    </div>
                    <input 
                      type="range" min="1" max="1000" step="10"
                      className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-600"
                      value={localConfig.queue?.batchSize || 100}
                      onChange={e => {
                        const val = Number(e.target.value);
                        const updated = { ...localConfig };
                        if (!updated.queue) updated.queue = {};
                        updated.queue.batchSize = val;
                        setLocalConfig(updated);
                      }}
                    />
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium italic">Collect this many logs before saving them all at once.</p>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center justify-between px-1">
                      <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Max Wait Time</label>
                      <span className="text-xs font-mono font-black text-blue-600 dark:text-blue-400">{localConfig.queue?.flushIntervalMs || 5000}ms</span>
                    </div>
                    <input 
                      type="range" min="500" max="30000" step="500"
                      className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-600"
                      value={localConfig.queue?.flushIntervalMs || 5000}
                      onChange={e => {
                        const val = Number(e.target.value);
                        const updated = { ...localConfig };
                        if (!updated.queue) updated.queue = {};
                        updated.queue.flushIntervalMs = val;
                        setLocalConfig(updated);
                      }}
                    />
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium italic">Save logs if they have been waiting for this long.</p>
                  </div>
                </div>
              )}
            </div>

            <div className="px-8 pb-8 flex items-center justify-between">
              <button 
                onClick={async () => { setIsFlushing(true); await onFlush(); setIsFlushing(false); }}
                disabled={isFlushing || localConfig.queue?.enabled === false}
                className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 dark:bg-blue-600 hover:bg-black dark:hover:bg-blue-700 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-30"
              >
                <RefreshCcw className={isFlushing ? 'animate-spin' : ''} size={14} />
                Save Waiting Logs Now
              </button>
              <div className="flex items-center gap-2 text-[9px] font-bold text-slate-400 dark:text-slate-600 uppercase bg-slate-50 dark:bg-slate-900/50 px-2 py-1 rounded-md border border-slate-100 dark:border-slate-800 transition-colors">
                <Database size={10} /> Database: Online
              </div>
            </div>
          </div>

          {/* Section: Redis Queueing */}
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
            <div className="px-8 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Zap size={16} className="text-red-500" />
                <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">Performance Boost (Redis)</h3>
              </div>
              <button 
                onClick={() => {
                  const updated = { ...localConfig };
                  if (!updated.redis) updated.redis = { enabled: false };
                  updated.redis.enabled = !updated.redis.enabled;
                  setLocalConfig(updated);
                }}
                className={`flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-black uppercase transition-all border ${
                  localConfig.redis?.enabled
                    ? 'bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border-red-100 dark:border-red-900/50'
                    : 'bg-slate-50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-500 border-slate-100 dark:border-slate-800'
                }`}
              >
                {localConfig.redis?.enabled ? <ToggleRight size={14} /> : <ToggleLeft size={14} />}
                {localConfig.redis?.enabled ? 'Redis is ON' : 'Redis is OFF'}
              </button>
            </div>
            {localConfig.redis?.enabled && (
              <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-12">
                <div className="space-y-4">
                  <div className="flex items-center justify-between px-1">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Batch Size</label>
                    <span className="text-xs font-mono font-black text-red-600 dark:text-red-400">{localConfig.redis?.batchSize || 100} Logs</span>
                  </div>
                  <input 
                    type="range" min="1" max="5000" step="50"
                    className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-red-600"
                    value={localConfig.redis?.batchSize || 100}
                    onChange={e => {
                      const updated = { ...localConfig };
                      if (!updated.redis) updated.redis = {};
                      updated.redis.batchSize = Number(e.target.value);
                      setLocalConfig(updated);
                    }}
                  />
                </div>
                <div className="space-y-4">
                  <div className="flex items-center justify-between px-1">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Save Every</label>
                    <span className="text-xs font-mono font-black text-red-600 dark:text-red-400">{localConfig.redis?.flushIntervalMs || 5000}ms</span>
                  </div>
                  <input 
                    type="range" min="500" max="60000" step="500"
                    className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-red-600"
                    value={localConfig.redis?.flushIntervalMs || 5000}
                    onChange={e => {
                      const updated = { ...localConfig };
                      if (!updated.redis) updated.redis = {};
                      updated.redis.flushIntervalMs = Number(e.target.value);
                      setLocalConfig(updated);
                    }}
                  />
                </div>
              </div>
            )}
            {!localConfig.redis?.enabled && (
              <div className="p-8 text-center text-slate-400 text-[10px] font-bold uppercase tracking-widest">
                Redis is not active. Using computer memory for batching instead.
              </div>
            )}
          </div>

          {/* Section: Capture Protocol */}
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
            <div className="px-8 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30 flex items-center gap-3">
              <Eye size={16} className="text-blue-500" />
              <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">What to Log</h3>
            </div>
            <div className="p-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                { key: 'requestBody', label: 'Sent Data (Body)', icon: FileText },
                { key: 'responseBody', label: 'Received Data (Body)', icon: FileText },
                { key: 'requestHeaders', label: 'Extra Info (Headers)', icon: Key },
                { key: 'responseHeaders', label: 'Return Info (Headers)', icon: Key },
                { key: 'userAgent', label: 'Browser/App Info', icon: Globe },
                { key: 'ip', label: 'Visitor IP', icon: Shield },
                { key: 'userId', label: 'User Identity', icon: User },
              ].map(item => (
                <button
                  key={item.key}
                  onClick={() => {
                    const updated = { ...localConfig };
                    if (!updated.capture) updated.capture = {};
                    updated.capture[item.key] = updated.capture[item.key] === false ? true : false;
                    setLocalConfig(updated);
                  }}
                  className={`flex items-center justify-between p-4 rounded-xl border transition-all ${
                    localConfig.capture?.[item.key] !== false
                      ? 'bg-blue-50/50 dark:bg-blue-950/20 border-blue-100 dark:border-blue-900/50 text-blue-700 dark:text-blue-400'
                      : 'bg-slate-50 dark:bg-slate-900/50 border-slate-100 dark:border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <item.icon size={14} />
                    <span className="text-[10px] font-black uppercase tracking-tight">{item.label}</span>
                  </div>
                  {localConfig.capture?.[item.key] !== false ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
                </button>
              ))}
            </div>
          </div>

          {/* Section: Filtering & Privacy */}
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
            <div className="px-8 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30 flex items-center gap-3">
              <Filter size={16} className="text-amber-500" />
              <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">Hidden Data & Filters</h3>
            </div>
            <div className="p-8 space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                   <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Hide Sensitive Fields</label>
                   <p className="text-[9px] text-slate-500 dark:text-slate-400 font-medium px-1">Words to mask (e.g. password, token)</p>
                   <div className="flex flex-wrap gap-2">
                     {(localConfig.sensitiveFields || []).map((field: string, i: number) => (
                       <span key={i} className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                         {field}
                         <button onClick={() => {
                           const fields = [...(localConfig.sensitiveFields || [])];
                           fields.splice(i, 1);
                           setLocalConfig({ ...localConfig, sensitiveFields: fields });
                         }}><Trash2 size={10} className="hover:text-rose-500" /></button>
                       </span>
                     ))}
                     <button onClick={async () => {
                       const field = await (window as any).input('Hide Sensitive Field', 'e.g. password, token');
                       if (field) setLocalConfig({ ...localConfig, sensitiveFields: [...(localConfig.sensitiveFields || []), field] });
                     }} className="px-3 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-[10px] font-bold text-slate-400 hover:border-blue-500 hover:text-blue-500 transition-all">
                       + Custom Field
                     </button>
                   </div>
                   <div className="flex flex-wrap gap-2 mt-2">
                     {['password', 'token', 'authorization', 'secret', 'key', 'cookie', 'set-cookie', 'x-api-key'].map(f => (
                       !(localConfig.sensitiveFields || []).includes(f) && (
                         <button 
                           key={f}
                           onClick={() => setLocalConfig({ ...localConfig, sensitiveFields: [...(localConfig.sensitiveFields || []), f] })}
                           className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-900/50 text-[9px] font-bold text-slate-500 dark:text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 transition-all border border-slate-100 dark:border-slate-800"
                         >
                           + {f}
                         </button>
                       )
                     ))}
                   </div>
                </div>

                <div className="space-y-4">
                   <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Skip These Links</label>
                   <p className="text-[9px] text-slate-500 dark:text-slate-400 font-medium px-1">Paths to never log (e.g. /health)</p>
                   <div className="flex flex-wrap gap-2">
                     {(localConfig.excludePaths || []).map((path: string, i: number) => (
                       <span key={i} className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                         {path}
                         <button onClick={() => {
                           const paths = [...(localConfig.excludePaths || [])];
                           paths.splice(i, 1);
                           setLocalConfig({ ...localConfig, excludePaths: paths });
                         }}><Trash2 size={10} className="hover:text-rose-500" /></button>
                       </span>
                     ))}
                     <button onClick={async () => {
                       const path = await (window as any).input('Skip Link Path', 'e.g. /health');
                       if (path) setLocalConfig({ ...localConfig, excludePaths: [...(localConfig.excludePaths || []), path] });
                     }} className="px-3 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-[10px] font-bold text-slate-400 hover:border-blue-500 hover:text-blue-500 transition-all">
                       + Custom Link
                     </button>
                   </div>
                   <div className="flex flex-wrap gap-2 mt-2">
                     {['/health', '/metrics', '/favicon.ico', '/robots.txt', '/.env', '/admin', '/wp-admin'].map(p => (
                       !(localConfig.excludePaths || []).includes(p) && (
                         <button 
                           key={p}
                           onClick={() => setLocalConfig({ ...localConfig, excludePaths: [...(localConfig.excludePaths || []), p] })}
                           className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-900/50 text-[9px] font-bold text-slate-500 dark:text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 transition-all border border-slate-100 dark:border-slate-800"
                         >
                           + {p}
                         </button>
                       )
                     ))}
                   </div>
                </div>

                <div className="space-y-4">
                   <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Skip These Methods</label>
                   <p className="text-[9px] text-slate-500 dark:text-slate-400 font-medium px-1">Check methods you don't want to log</p>
                   <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800">
                     {['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'].map(m => (
                       <label key={m} className="flex items-center gap-2 cursor-pointer group">
                         <input 
                           type="checkbox"
                           className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 bg-white dark:bg-slate-800 transition-all cursor-pointer"
                           checked={(localConfig.excludeMethods || []).includes(m)}
                           onChange={e => {
                             const methods = [...(localConfig.excludeMethods || [])];
                             if (e.target.checked) {
                               if (!methods.includes(m)) methods.push(m);
                             } else {
                               const idx = methods.indexOf(m);
                               if (idx > -1) methods.splice(idx, 1);
                             }
                             setLocalConfig({ ...localConfig, excludeMethods: methods });
                           }}
                         />
                         <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 group-hover:text-blue-500 transition-colors uppercase">{m}</span>
                       </label>
                     ))}
                   </div>
                   
                   {/* Handle any custom methods already present but not in the common list */}
                   {localConfig.excludeMethods?.some((m: string) => !['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'].includes(m)) && (
                     <div className="flex flex-wrap gap-2 mt-2">
                       {localConfig.excludeMethods.filter((m: string) => !['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'].includes(m)).map((method: string, i: number) => (
                         <span key={i} className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 animate-in fade-in scale-in-95">
                           {method}
                           <button onClick={() => {
                             const methods = localConfig.excludeMethods.filter((m: string) => m !== method);
                             setLocalConfig({ ...localConfig, excludeMethods: methods });
                           }}><Trash2 size={10} className="hover:text-rose-500" /></button>
                         </span>
                       ))}
                     </div>
                   )}
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Max Text to Save</label>
                  <span className="text-xs font-mono font-black text-blue-600 dark:text-blue-400">{Math.round((localConfig.maxBodySize || 100000) / 1024)} KB</span>
                </div>
                <input 
                  type="range" min="1024" max="1048576" step="1024"
                  className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  value={localConfig.maxBodySize || 100000}
                  onChange={e => setLocalConfig({...localConfig, maxBodySize: Number(e.target.value)})}
                />
                <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium italic">If the text is bigger than this, it will be cut short.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Action Sidebar */}
        <div className="space-y-8">
          <div className="bg-slate-900 dark:bg-blue-600 rounded-3xl p-8 shadow-2xl text-white relative overflow-hidden transition-colors">
            <div className="relative z-10 space-y-6">
              <div className="flex items-center gap-3">
                <ShieldCheck size={20} className="text-blue-400 dark:text-blue-200" />
                <h3 className="text-sm font-black uppercase tracking-widest">Save Settings</h3>
              </div>
              <p className="text-xs text-slate-400 dark:text-blue-100 font-medium leading-relaxed">Apply these changes to your server immediately.</p>
              
              <button 
                onClick={handleSave}
                disabled={isSaving}
                className={`w-full py-4 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 transition-all transform active:scale-95 ${
                  saveSuccess ? 'bg-emerald-500' : 'bg-blue-600 dark:bg-slate-900 hover:bg-blue-700 dark:hover:bg-black shadow-xl'
                }`}
              >
                {isSaving ? <RefreshCcw className="animate-spin" size={16} /> : saveSuccess ? <CheckCircle2 size={16} /> : <Save size={16} />}
                {isSaving ? 'Saving...' : saveSuccess ? 'Saved!' : 'Apply Now'}
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0f172a] rounded-2xl p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-6 transition-colors">
            <div className="flex items-center gap-3">
              <RefreshCcw size={18} className="text-blue-600" />
              <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">Organize Data</h3>
            </div>
            <div className="space-y-4">
              <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wide px-1">
                Move logs to their correct folders:
              </p>
              <button 
                onClick={handleRepartition}
                disabled={isRepartitioning}
                className="w-full py-3.5 bg-blue-50 dark:bg-blue-950/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border border-blue-100 dark:border-blue-900/50 flex items-center justify-center gap-2"
              >
                {isRepartitioning ? <RefreshCcw size={14} className="animate-spin" /> : <Database size={14} />}
                {isRepartitioning ? 'Moving...' : 'Start Moving Data'}
              </button>
              <p className="text-[9px] text-slate-400 dark:text-slate-500 font-medium italic leading-relaxed">
                Use this after you change how data is grouped (Partitioning).
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0f172a] rounded-2xl p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-6 transition-colors">
            <div className="flex items-center gap-3">
              <History size={18} className="text-rose-600" />
              <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">Cleanup Old Logs</h3>
            </div>
            <div className="space-y-4">
              <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wide px-1">Delete logs older than (Days):</p>
              <div className="flex items-center gap-4 bg-slate-50 dark:bg-slate-900 p-2 rounded-xl border border-slate-100 dark:border-slate-800 transition-colors">
                <input 
                  type="number" 
                  className="bg-transparent text-lg font-black text-slate-800 dark:text-slate-200 w-full text-center focus:outline-none"
                  value={purgeDays}
                  onChange={e => setPurgeDays(Number(e.target.value))}
                />
              </div>
              <button 
                onClick={handlePurge}
                className="w-full py-3.5 bg-rose-50 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-900/30 text-rose-600 dark:text-rose-400 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border border-rose-100 dark:border-rose-900/50"
              >
                Delete Now
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0f172a] rounded-2xl p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-6 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Clock size={18} className="text-emerald-600" />
                <h3 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">Auto Cleanup</h3>
              </div>
              <button 
                onClick={() => {
                  const updated = { ...localConfig };
                  if (!updated.expiry) updated.expiry = { enabled: true };
                  updated.expiry.enabled = !updated.expiry.enabled;
                  setLocalConfig(updated);
                }}
                className={`flex items-center gap-2 px-2 py-1 rounded-full text-[8px] font-black uppercase transition-all ${
                  localConfig.expiry?.enabled
                    ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50'
                    : 'bg-slate-50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-500 border border-slate-100 dark:border-slate-800'
                }`}
              >
                {localConfig.expiry?.enabled ? <ToggleRight size={14} /> : <ToggleLeft size={14} />}
                {localConfig.expiry?.enabled ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Keep logs for</label>
                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">{localConfig.expiry?.ttlDays || 30} Days</span>
              </div>
              <input 
                type="range" min="1" max="365" step="1"
                className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                value={localConfig.expiry?.ttlDays || 30}
                onChange={e => {
                  const updated = { ...localConfig };
                  if (!updated.expiry) updated.expiry = {};
                  updated.expiry.ttlDays = Number(e.target.value);
                  setLocalConfig(updated);
                }}
              />
              <div className="space-y-2 pt-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">How to cleanup</label>
                <select 
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl px-4 py-2 text-[10px] font-bold text-slate-700 dark:text-slate-200 outline-none transition-colors"
                  value={localConfig.expiry?.strategy || 'ttl-index'}
                  onChange={e => {
                    const updated = { ...localConfig };
                    if (!updated.expiry) updated.expiry = {};
                    updated.expiry.strategy = e.target.value;
                    setLocalConfig(updated);
                  }}
                >
                  <option value="ttl-index">Automatic (Built-in)</option>
                  <option value="manual">Scheduled (Manual)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 flex gap-4 items-start transition-colors">
             <div className="p-2 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 transition-colors">
               <Lock size={14} />
             </div>
             <p className="text-[9px] font-bold text-slate-500 dark:text-slate-500 leading-relaxed uppercase tracking-tight">
               Important: Security keys and database addresses cannot be changed here for safety reasons.
             </p>
          </div>
        </div>
      </div>
    </div>
  );
}
