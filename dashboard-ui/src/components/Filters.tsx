import React, { useState } from 'react';
import { Search, Plus, Trash2, Filter, RotateCcw, ChevronDown, Calendar } from 'lucide-react';

interface FiltersProps {
  filters: { page: number; limit: number; [key: string]: string | number };
  setFilters: (filters: { page: number; limit: number; [key: string]: string | number }) => void;
}

interface CustomFilter {
  key: string;
  value: string;
}

export function Filters({ filters, setFilters }: FiltersProps) {
  const [localFilters, setLocalFilters] = useState(filters);
  const [showAdvanced, setShowAdvanced] = useState(false);
  
  const initialCustoms: CustomFilter[] = Object.keys(filters)
    .filter(k => k.startsWith('q.'))
    .map(k => ({ key: k.substring(2), value: String(filters[k]) }));
    
  const [customs, setCustoms] = useState<CustomFilter[]>(initialCustoms.length > 0 ? initialCustoms : [{ key: '', value: '' }]);

  const handleApply = () => {
    const nextFilters: any = { ...localFilters, page: 1 };
    Object.keys(nextFilters).forEach(k => { if (k.startsWith('q.')) delete nextFilters[k]; });
    customs.forEach(c => { if (c.key && c.value) nextFilters[`q.${c.key}`] = c.value; });
    setFilters(nextFilters);
  };

  const handleClear = () => {
    const empty = { page: 1, limit: 50 };
    setLocalFilters(empty);
    setCustoms([{ key: '', value: '' }]);
    setFilters(empty);
  };

  const addCustom = () => setCustoms([...customs, { key: '', value: '' }]);
  const removeCustom = (index: number) => {
    const newCustoms = customs.filter((_, i) => i !== index);
    setCustoms(newCustoms.length > 0 ? newCustoms : [{ key: '', value: '' }]);
  };

  const updateCustom = (index: number, field: 'key' | 'value', val: string) => {
    const newCustoms = [...customs];
    newCustoms[index][field] = val;
    setCustoms(newCustoms);
  };

  return (
    <div className="bg-white dark:bg-[#0f172a] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-all duration-300">
      {/* Search Header */}
      <div className="p-4 bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800 flex items-center gap-4">
        <div className="relative flex-1 group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" size={18} />
          <input 
            type="text" 
            placeholder="Search transactions by path, user, or IP..." 
            className="w-full pl-12 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all dark:text-white"
            value={localFilters.search || ''}
            onChange={e => setLocalFilters({ ...localFilters, search: e.target.value })}
            onKeyDown={e => e.key === 'Enter' && handleApply()}
          />
        </div>
        <button 
          onClick={() => setShowAdvanced(!showAdvanced)}
          className={`px-5 py-3 rounded-xl border text-xs font-black flex items-center gap-2 transition-all uppercase tracking-widest ${
            showAdvanced ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'
          }`}
        >
          <Filter size={14} />
          Filters
          <ChevronDown size={14} className={`transition-transform duration-300 ${showAdvanced ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {showAdvanced && (
        <div className="p-8 space-y-8 animate-in fade-in slide-in-from-top-2 duration-300">
          {/* Core Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { label: 'Method', key: 'method', type: 'select', options: ['', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'] },
              { label: 'Status Code', key: 'status', placeholder: 'e.g. 404' },
              { label: 'Path Match', key: 'path', placeholder: '/api/v1/*' },
              { label: 'Service', key: 'service', placeholder: 'e.g. auth-api' },
              { label: 'User ID', key: 'userId', placeholder: 'Identifier' }
            ].map(field => (
              <div key={field.key} className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">{field.label}</label>
                {field.type === 'select' ? (
                  <select 
                    className="w-full border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold bg-white dark:bg-slate-800 dark:text-white outline-none focus:border-blue-500 transition-colors"
                    value={localFilters[field.key] || ''}
                    onChange={e => setLocalFilters({ ...localFilters, [field.key]: e.target.value })}
                  >
                    {field.options?.map(opt => <option key={opt} value={opt}>{opt || 'ALL'}</option>)}
                  </select>
                ) : (
                  <input 
                    type="text" placeholder={field.placeholder}
                    className="w-full border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold bg-white dark:bg-slate-800 dark:text-white outline-none focus:border-blue-500 transition-colors"
                    value={localFilters[field.key] || ''}
                    onChange={e => setLocalFilters({ ...localFilters, [field.key]: e.target.value })}
                  />
                )}
              </div>
            ))}
          </div>

          {/* Time Range */}
          <div className="pt-8 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-6 flex items-center gap-2">
              <Calendar size={14} /> Time Range Execution
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">From Date</label>
                <input 
                  type="datetime-local"
                  className="w-full border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold bg-white dark:bg-slate-800 dark:text-white outline-none focus:border-blue-500 transition-colors"
                  value={localFilters.fromDate || ''}
                  onChange={e => setLocalFilters({ ...localFilters, fromDate: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">To Date</label>
                <input 
                  type="datetime-local"
                  className="w-full border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold bg-white dark:bg-slate-800 dark:text-white outline-none focus:border-blue-500 transition-colors"
                  value={localFilters.toDate || ''}
                  onChange={e => setLocalFilters({ ...localFilters, toDate: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Dynamic Map */}
          <div className="pt-8 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between mb-6">
              <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Extended Field Mapping</h4>
              <button onClick={addCustom} className="text-[10px] font-black text-blue-600 hover:text-blue-700 flex items-center gap-1.5 uppercase tracking-widest">
                <Plus size={14} /> Add Property
              </button>
            </div>
            
            <div className="space-y-3">
              {customs.map((c, i) => (
                <div key={i} className="flex gap-3 group animate-in slide-in-from-left-1 duration-200">
                  <input 
                    type="text" placeholder="Key (e.g. auth.role)"
                    className="flex-1 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold bg-white dark:bg-slate-800 dark:text-white outline-none focus:border-blue-500 transition-colors"
                    value={c.key}
                    onChange={e => updateCustom(i, 'key', e.target.value)}
                  />
                  <input 
                    type="text" placeholder="Value"
                    className="flex-1 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold bg-white dark:bg-slate-800 dark:text-white outline-none focus:border-blue-500 transition-colors"
                    value={c.value}
                    onChange={e => updateCustom(i, 'value', e.target.value)}
                  />
                  <button onClick={() => removeCustom(i)} className="p-3 text-slate-300 hover:text-rose-500 transition-colors">
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-6">
            <button onClick={handleClear} className="px-6 py-3 text-[11px] font-black text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 uppercase tracking-widest transition-all">
              Reset Filters
            </button>
            <button onClick={handleApply} className="px-8 py-3 bg-slate-900 dark:bg-blue-600 text-white rounded-xl text-[11px] font-black uppercase tracking-widest shadow-xl transition-all transform active:scale-95">
              Refine Search
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
