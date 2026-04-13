import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  Plus, 
  Trash2, 
  Save, 
  AlertTriangle, 
  Settings as SettingsIcon,
  ToggleLeft,
  ToggleRight,
  Zap,
  Globe,
  Database,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Activity,
  Trash
} from 'lucide-react';

interface TriggerProps {
  getApiBase: () => string;
  fetchWithAuth: (url: string, options?: RequestInit) => Promise<Response>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function Triggers({ getApiBase, fetchWithAuth, onNotify }: TriggerProps) {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<any>({
    name: '',
    enabled: true,
    webhookUrl: '',
    discordWebhookUrl: '',
    services: [],
    errorRate: { threshold: 0.1, windowMs: 60000, minRequests: 10, coolDownMs: 300000 },
    responseTime: { thresholdMs: 500, windowMs: 60000, minRequests: 10, coolDownMs: 300000 },
    patterns: []
  });

  const [units, setUnits] = useState({
    errWindow: 'm',
    errCooldown: 'm',
    resWindow: 'm',
    resCooldown: 'm'
  });

  const timeToMs = (val: number, unit: string) => {
    switch (unit) {
      case 's': return val * 1000;
      case 'm': return val * 60000;
      case 'h': return val * 3600000;
      default: return val;
    }
  };

  const msToTime = (ms: number) => {
    if (ms >= 3600000 && ms % 3600000 === 0) return { val: ms / 3600000, unit: 'h' };
    if (ms >= 60000 && ms % 60000 === 0) return { val: ms / 60000, unit: 'm' };
    return { val: ms / 1000, unit: 's' };
  };

  const formatDuration = (ms: number) => {
    if (ms >= 3600000) return `${ms / 3600000}h`;
    if (ms >= 60000) return `${ms / 60000}m`;
    return `${ms / 1000}s`;
  };

  const fetchAlerts = async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth(`${getApiBase()}/api/alerts`);
      const data = await res.json();
      setAlerts(data);
    } catch (e) {
      console.error('Failed to fetch alerts', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fetchWithAuth(`${getApiBase()}/api/alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      setEditingId(null);
      resetForm();
      fetchAlerts();
      onNotify('Alert strategy saved!', 'success');
    } catch (e) {
      console.error('Failed to save alert', e);
      onNotify('Failed to save alert.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (await (window as any).confirm('Are you sure you want to delete this trigger strategy? This cannot be undone.', 'Delete Trigger')) {
      try {
        await fetchWithAuth(`${getApiBase()}/api/alerts/${id}`, { method: 'DELETE' });
        fetchAlerts();
        onNotify('Trigger deleted.', 'info');
      } catch (e) {
        console.error('Failed to delete alert', e);
        onNotify('Failed to delete alert.', 'error');
      }
    }
  };

  const handleTest = async (alertConfig: any) => {
    try {
      const res = await fetchWithAuth(`${getApiBase()}/api/alerts/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(alertConfig)
      });
      if (res.ok) {
        onNotify('Test alert sent! Check your Discord or Webhook.', 'success');
      } else {
        onNotify('Failed to send test alert.', 'error');
      }
    } catch (e) {
      console.error('Failed to test alert', e);
      onNotify('Error testing alert.', 'error');
    }
  };

  const resetForm = () => {
    setForm({
      name: '',
      enabled: true,
      webhookUrl: '',
      discordWebhookUrl: '',
      services: [],
      errorRate: { threshold: 0.1, windowMs: 60000, minRequests: 10, coolDownMs: 300000 },
      responseTime: { thresholdMs: 500, windowMs: 60000, minRequests: 10, coolDownMs: 300000 },
      patterns: []
    });
    setUnits({ errWindow: 'm', errCooldown: 'm', resWindow: 'm', resCooldown: 'm' });
  };

  const startEdit = (alert: any) => {
    setForm(alert);
    const u = { ...units };
    if (alert.errorRate) {
      u.errWindow = msToTime(alert.errorRate.windowMs).unit;
      u.errCooldown = msToTime(alert.errorRate.coolDownMs || 0).unit;
    }
    if (alert.responseTime) {
      u.resWindow = msToTime(alert.responseTime.windowMs).unit;
      u.resCooldown = msToTime(alert.responseTime.coolDownMs || 0).unit;
    }
    setUnits(u);
    setEditingId(alert._id);
  };

  const toggleStatus = async (alert: any) => {
    const updated = { ...alert, enabled: !alert.enabled };
    try {
      await fetchWithAuth(`${getApiBase()}/api/alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      });
      fetchAlerts();
    } catch (e) {
      console.error('Failed to toggle alert', e);
    }
  };

  const addPattern = () => {
    setForm({
      ...form,
      patterns: [...(form.patterns || []), { name: '', statusCodes: [], errorMessageRegex: '', pathRegex: '' }]
    });
  };

  const removePattern = (index: number) => {
    const p = [...form.patterns];
    p.splice(index, 1);
    setForm({ ...form, patterns: p });
  };

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-2 duration-500 pb-20">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
          <div className="p-2 bg-rose-600 rounded-lg text-white shadow-lg">
            <Bell size={20} />
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">Smart Alerts</h2>
          </div>
          <p className="text-slate-500 dark:text-slate-400 font-medium ml-1">Get notified when your API starts having issues.</p>        </div>
        
        {!editingId && (
          <button 
            onClick={() => { resetForm(); setEditingId('new'); }}
            className="flex items-center gap-2 bg-slate-900 dark:bg-blue-600 hover:bg-black text-white px-6 py-3 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all shadow-xl"
          >
            <Plus size={16} /> Create Trigger
          </button>
        )}
      </div>

      {editingId && (
        <form onSubmit={handleSave} className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
          <div className="px-10 py-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
             <div className="flex items-center gap-3">
               <SettingsIcon size={18} className="text-blue-600" />
               <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-widest">{editingId === 'new' ? 'New Configuration' : 'Edit Configuration'}</h3>
             </div>
             <button type="button" onClick={() => setEditingId(null)} className="text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
               <XCircle size={20} />
             </button>
          </div>
          
          <div className="p-10 space-y-10">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
              <div className="space-y-3">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Trigger Name</label>
                <input 
                  type="text" required
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-5 py-4 text-sm font-bold text-slate-700 dark:text-white outline-none focus:ring-4 focus:ring-blue-500/5"
                  placeholder="E.g. High Error Rate Alert"
                  value={form.name}
                  onChange={e => setForm({...form, name: e.target.value})}
                />
              </div>
              <div className="space-y-3">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Generic Webhook (POST)</label>
                <input 
                  type="url"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-5 py-4 text-sm font-bold text-slate-700 dark:text-white outline-none focus:ring-4 focus:ring-blue-500/5"
                  placeholder="https://your-webhook.com"
                  value={form.webhookUrl}
                  onChange={e => setForm({...form, webhookUrl: e.target.value})}
                />
              </div>
              <div className="space-y-3 md:col-span-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Discord Webhook (Rich Embeds)</label>
                <input 
                  type="url"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-5 py-4 text-sm font-bold text-slate-700 dark:text-white outline-none focus:ring-4 focus:ring-blue-500/5"
                  placeholder="https://discord.com/api/webhooks/..."
                  value={form.discordWebhookUrl}
                  onChange={e => setForm({...form, discordWebhookUrl: e.target.value})}
                />
              </div>
            </div>

            <div className="space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <Activity size={16} className="text-amber-500" />
                <h4 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">High Error Alerts</h4>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium px-1 italic">Notify me if too many requests result in errors (e.g. 500 status codes).</p>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Threshold (%)</label>
                  <input 
                    type="number" step="0.01" min="0" max="1"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 dark:text-white outline-none"
                    value={form.errorRate?.threshold}
                    onChange={e => setForm({
                      ...form, 
                      errorRate: { ...form.errorRate, threshold: Number(e.target.value) }
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Window</label>
                  <div className="flex gap-2">
                    <input 
                      type="number"
                      className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 dark:text-white outline-none"
                      value={msToTime(form.errorRate?.windowMs || 60000).val}
                      onChange={e => setForm({
                        ...form, 
                        errorRate: { ...form.errorRate, windowMs: timeToMs(Number(e.target.value), units.errWindow) }
                      })}
                    />
                    <select 
                      className="bg-slate-100 dark:bg-slate-800 border-none rounded-xl text-xs font-bold p-2"
                      value={units.errWindow}
                      onChange={e => {
                        const newUnit = e.target.value;
                        setUnits({ ...units, errWindow: newUnit });
                        const currentVal = msToTime(form.errorRate?.windowMs || 60000).val;
                        setForm({ ...form, errorRate: { ...form.errorRate, windowMs: timeToMs(currentVal, newUnit) } });
                      }}
                    >
                      <option value="s">sec</option>
                      <option value="m">min</option>
                      <option value="h">hrs</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Min Requests</label>
                  <input 
                    type="number"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 dark:text-white outline-none"
                    value={form.errorRate?.minRequests}
                    onChange={e => setForm({
                      ...form, 
                      errorRate: { ...form.errorRate, minRequests: Number(e.target.value) }
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Cooldown</label>
                  <div className="flex gap-2">
                    <input 
                      type="number"
                      className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 dark:text-white outline-none"
                      value={msToTime(form.errorRate?.coolDownMs || 0).val}
                      onChange={e => setForm({
                        ...form, 
                        errorRate: { ...form.errorRate, coolDownMs: timeToMs(Number(e.target.value), units.errCooldown) }
                      })}
                    />
                    <select 
                      className="bg-slate-100 dark:bg-slate-800 border-none rounded-xl text-xs font-bold p-2"
                      value={units.errCooldown}
                      onChange={e => {
                        const newUnit = e.target.value;
                        setUnits({ ...units, errCooldown: newUnit });
                        const currentVal = msToTime(form.errorRate?.coolDownMs || 0).val;
                        setForm({ ...form, errorRate: { ...form.errorRate, coolDownMs: timeToMs(currentVal, newUnit) } });
                      }}
                    >
                      <option value="s">sec</option>
                      <option value="m">min</option>
                      <option value="h">hrs</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <Clock size={16} className="text-indigo-500" />
                <h4 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">Slow Response Alerts</h4>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium px-1 italic">Notify me if the API is taking too long to process requests.</p>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Threshold (ms)</label>
                  <input 
                    type="number" step="10" min="0"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 dark:text-white outline-none"
                    value={form.responseTime?.thresholdMs ?? 500}
                    onChange={e => setForm({
                      ...form, 
                      responseTime: { ...(form.responseTime || {}), thresholdMs: Number(e.target.value) }
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Window</label>
                  <div className="flex gap-2">
                    <input 
                      type="number"
                      className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 dark:text-white outline-none"
                      value={msToTime(form.responseTime?.windowMs || 60000).val}
                      onChange={e => setForm({
                        ...form, 
                        responseTime: { ...(form.responseTime || {}), windowMs: timeToMs(Number(e.target.value), units.resWindow) }
                      })}
                    />
                    <select 
                      className="bg-slate-100 dark:bg-slate-800 border-none rounded-xl text-xs font-bold p-2"
                      value={units.resWindow}
                      onChange={e => {
                        const newUnit = e.target.value;
                        setUnits({ ...units, resWindow: newUnit });
                        const currentVal = msToTime(form.responseTime?.windowMs || 60000).val;
                        setForm({ ...form, responseTime: { ...(form.responseTime || {}), windowMs: timeToMs(currentVal, newUnit) } });
                      }}
                    >
                      <option value="s">sec</option>
                      <option value="m">min</option>
                      <option value="h">hrs</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Min Requests</label>
                  <input 
                    type="number"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 dark:text-white outline-none"
                    value={form.responseTime?.minRequests ?? 10}
                    onChange={e => setForm({
                      ...form, 
                      responseTime: { ...(form.responseTime || {}), minRequests: Number(e.target.value) }
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Cooldown</label>
                  <div className="flex gap-2">
                    <input 
                      type="number"
                      className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 dark:text-white outline-none"
                      value={msToTime(form.responseTime?.coolDownMs || 0).val}
                      onChange={e => setForm({
                        ...form, 
                        responseTime: { ...(form.responseTime || {}), coolDownMs: timeToMs(Number(e.target.value), units.resCooldown) }
                      })}
                    />
                    <select 
                      className="bg-slate-100 dark:bg-slate-800 border-none rounded-xl text-xs font-bold p-2"
                      value={units.resCooldown}
                      onChange={e => {
                        const newUnit = e.target.value;
                        setUnits({ ...units, resCooldown: newUnit });
                        const currentVal = msToTime(form.responseTime?.coolDownMs || 0).val;
                        setForm({ ...form, responseTime: { ...(form.responseTime || {}), coolDownMs: timeToMs(currentVal, newUnit) } });
                      }}
                    >
                      <option value="s">sec</option>
                      <option value="m">min</option>
                      <option value="h">hrs</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <Search size={16} className="text-blue-500" />
                  <h4 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest">Custom Patterns</h4>
                </div>
                <button type="button" onClick={addPattern} className="text-[10px] font-black text-blue-600 uppercase tracking-widest flex items-center gap-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 px-3 py-1.5 rounded-lg transition-all">
                  <Plus size={14} /> Add Pattern
                </button>
              </div>
              
              <div className="space-y-4">
                {form.patterns.map((p: any, idx: number) => (
                  <div key={idx} className="bg-slate-50 dark:bg-slate-900/50 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-6 relative group">
                    <button type="button" onClick={() => removePattern(idx)} className="absolute -top-2 -right-2 bg-rose-600 text-white p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-all shadow-lg">
                      <Trash2 size={12} />
                    </button>
                    <div className="space-y-2">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Pattern Name</label>
                      <input 
                        type="text" className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-xs font-bold text-slate-700 dark:text-white outline-none"
                        value={p.name}
                        onChange={e => {
                          const newP = [...form.patterns];
                          newP[idx].name = e.target.value;
                          setForm({...form, patterns: newP});
                        }}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Path Regex</label>
                      <input 
                        type="text" className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-xs font-bold text-slate-700 dark:text-white outline-none"
                        value={p.pathRegex}
                        onChange={e => {
                          const newP = [...form.patterns];
                          newP[idx].pathRegex = e.target.value;
                          setForm({...form, patterns: newP});
                        }}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Error Regex</label>
                      <input 
                        type="text" className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-xs font-bold text-slate-700 dark:text-white outline-none"
                        value={p.errorMessageRegex}
                        onChange={e => {
                          const newP = [...form.patterns];
                          newP[idx].errorMessageRegex = e.target.value;
                          setForm({...form, patterns: newP});
                        }}
                      />
                    </div>
                  </div>
                ))}
                {form.patterns.length === 0 && (
                  <div className="text-center py-10 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-3xl text-slate-400 text-[10px] font-black uppercase tracking-[0.2em]">
                    No specific patterns defined
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="px-10 py-8 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-4">
             <button type="button" onClick={() => setEditingId(null)} className="px-8 py-3.5 rounded-2xl text-[11px] font-black uppercase tracking-widest text-slate-500 hover:text-slate-900 dark:hover:text-white transition-all">
               Cancel
             </button>
             <button type="button" onClick={() => handleTest(form)} className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-8 py-3.5 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all">
               <Zap size={16} /> Test Strategy
             </button>
             <button type="submit" className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-10 py-3.5 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all shadow-xl shadow-blue-500/20">
               <Save size={16} /> Save Strategy
             </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {alerts.map(alert => (
          <div key={alert._id} className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden group hover:shadow-xl transition-all duration-300">
            <div className="p-8 space-y-6">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${alert.enabled ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20' : 'bg-slate-100 text-slate-400 dark:bg-slate-900/50'}`}>
                    <Zap size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">{alert.name}</h3>
                    <p className="text-[9px] font-black text-slate-400 uppercase mt-0.5 tracking-widest">Dynamic Strategy</p>
                  </div>
                </div>
                <button onClick={() => toggleStatus(alert)} className="transition-all">
                  {alert.enabled ? <ToggleRight className="text-emerald-500" size={28} /> : <ToggleLeft className="text-slate-300 dark:text-slate-700" size={28} />}
                </button>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase">
                  <span className="flex items-center gap-1.5"><Activity size={12} /> Error Limit</span>
                  <span className="text-slate-900 dark:text-white">{(alert.errorRate?.threshold * 100).toFixed(0)}%</span>
                </div>
                {alert.responseTime && (
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase">
                    <span className="flex items-center gap-1.5"><Clock size={12} /> Speed Limit</span>
                    <span className="text-slate-900 dark:text-white">{alert.responseTime.thresholdMs}ms</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase">
                  <span className="flex items-center gap-1.5"><Clock size={12} /> Time Range</span>
                  <span className="text-slate-900 dark:text-white">{formatDuration(alert.errorRate?.windowMs || alert.responseTime?.windowMs || 60000)}</span>
                </div>
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase">
                  <span className="flex items-center gap-1.5"><Globe size={12} /> Webhook</span>
                  <span className="text-slate-900 dark:text-white truncate max-w-[120px]">{alert.webhookUrl ? 'Active' : 'None'}</span>
                </div>
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase">
                  <span className="flex items-center gap-1.5"><Bell size={12} /> Discord</span>
                  <span className="text-slate-900 dark:text-white truncate max-w-[120px]">{alert.discordWebhookUrl ? 'Active' : 'None'}</span>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-50 dark:border-slate-800 flex items-center justify-between">
                <div className="flex gap-4">
                  <button onClick={() => startEdit(alert)} className="text-[10px] font-black text-blue-600 uppercase tracking-widest hover:underline">Edit Policy</button>
                  <button onClick={() => handleTest(alert)} className="text-[10px] font-black text-emerald-600 uppercase tracking-widest hover:underline">Test</button>
                </div>
                <button onClick={() => handleDelete(alert._id)} className="p-2 text-slate-300 hover:text-rose-600 transition-colors">                  <Trash size={16} />
                </button>
              </div>
            </div>
          </div>
        ))}

        {alerts.length === 0 && !editingId && (
          <div className="col-span-full py-32 flex flex-col items-center gap-4 bg-slate-50/50 dark:bg-slate-900/20 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-[40px]">
            <div className="p-4 bg-white dark:bg-slate-800 rounded-3xl shadow-xl text-slate-200 dark:text-slate-700">
               <AlertTriangle size={48} />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-widest">No Alerts Set Up</h3>
              <p className="text-xs text-slate-400 font-medium">Create an alert to stay on top of your API health.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
