import React, { useState, useEffect } from 'react';
import { format, formatDistanceToNow } from 'date-fns';
import { 
  ChevronRight, 
  Terminal, 
  Clock, 
  User, 
  Database, 
  Hash,
  ArrowUpDown,
  CheckCircle2,
  Settings2,
  Eye,
  EyeOff,
  Activity,
  Globe
} from 'lucide-react';

export interface LogEntry {
  _id?: string;
  timestamp: string | Date;
  service?: string;
  environment?: string;
  request: {
    method: string;
    path: string;
    ip?: string;
    user_agent?: string;
    [key: string]: unknown;
  };
  response: {
    status_code: number;
    response_time_ms: number;
    [key: string]: unknown;
  };
  auth?: {
    user_id?: string | null;
    [key: string]: unknown;
  };
  error?: {
    message: string;
    stack?: string;
  };
  [key: string]: unknown;
}

interface ColumnConfig {
  id: string;
  label: string;
  visible: boolean;
  width?: string;
}

const DEFAULT_COLUMNS: ColumnConfig[] = [
  { id: 'timestamp', label: 'Time', visible: true, width: '140px' },
  { id: 'request', label: 'Route & Endpoint', visible: true, width: '450px' },
  { id: 'status', label: 'Status', visible: true, width: '100px' },
  { id: 'latency', label: 'Latency', visible: true, width: '130px' },
  { id: 'identity', label: 'Identity', visible: true, width: '160px' },
];

interface LogTableProps {
  logs: LogEntry[];
  onRowClick: (log: LogEntry) => void;
  tableId?: string;
}

export function LogTable({ logs, onRowClick, tableId = 'default' }: LogTableProps) {
  const storageKey = `api-lens-v3-table-${tableId}`;
  const [columns, setColumns] = useState<ColumnConfig[]>(() => {
    const saved = localStorage.getItem(storageKey);
    return saved ? JSON.parse(saved) : DEFAULT_COLUMNS;
  });
  const [showConfig, setShowConfig] = useState(false);

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(columns));
  }, [columns, storageKey]);

  const toggleColumn = (id: string) => {
    setColumns(prev => prev.map(col => col.id === id ? { ...col, visible: !col.visible } : col));
  };

  const getStatusStyle = (status: number) => {
    if (status >= 500) return 'text-red-600 bg-red-50 dark:bg-red-950/30 border-red-100 dark:border-red-900/50';
    if (status >= 400) return 'text-orange-600 bg-orange-50 dark:bg-orange-950/30 border-orange-100 dark:border-orange-900/50';
    if (status >= 300) return 'text-blue-600 bg-blue-50 dark:bg-blue-950/30 border-blue-100 dark:border-blue-900/50';
    return 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-100 dark:border-emerald-900/50';
  };

  const getMethodStyle = (method: string) => {
    const base = "px-1.5 py-0.5 rounded text-[10px] font-black border uppercase tracking-tighter transition-colors";
    switch (method) {
      case 'GET': return `${base} text-blue-600 bg-blue-50 dark:bg-blue-900/20 border-blue-100 dark:border-blue-800/50`;
      case 'POST': return `${base} text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-800/50`;
      case 'PUT': return `${base} text-amber-600 bg-amber-50 dark:bg-amber-900/20 border-amber-100 dark:border-amber-800/50`;
      case 'DELETE': return `${base} text-rose-600 bg-rose-50 dark:bg-rose-900/20 border-rose-100 dark:border-rose-800/50`;
      default: return `${base} text-slate-600 bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700`;
    }
  };

  return (
    <div className="flex flex-col bg-white dark:bg-[#0f172a] rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden relative font-sans transition-colors duration-300">
      {/* Table Header Controls */}
      <div className="flex items-center justify-between px-6 py-3 bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <Activity size={14} className="text-blue-500" />
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Traffic Feed</span>
        </div>
        <button 
          onClick={() => setShowConfig(!showConfig)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-all border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1e293b]"
        >
          <Settings2 size={14} />
          Edit Columns
        </button>
      </div>

      {showConfig && (
        <div className="absolute right-6 top-12 z-50 w-64 bg-white dark:bg-[#1e293b] shadow-2xl border border-slate-200 dark:border-slate-700 rounded-xl p-4 animate-in fade-in zoom-in-95 duration-200">
          <p className="text-[10px] font-black text-slate-400 uppercase mb-4 tracking-widest">Grid Layout</p>
          <div className="space-y-2">
            {columns.map((col) => (
              <div key={col.id} className="flex items-center justify-between p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{col.label}</span>
                <button onClick={() => toggleColumn(col.id)} className={`p-1 rounded-md ${col.visible ? 'text-blue-600 bg-blue-50 dark:bg-blue-900/30' : 'text-slate-300 dark:text-slate-600'}`}>
                  {col.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grid Content */}
      <div className="flex-1 overflow-auto max-h-[700px] scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800">
        <table className="w-full border-separate border-spacing-0">
          <thead className="sticky top-0 z-20">
            <tr className="bg-white dark:bg-[#0f172a]">
              {columns.filter(c => c.visible).map(col => (
                <th key={col.id} className="px-6 py-4 text-left font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-[10px] border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-sm" style={{ width: col.width }}>
                  {col.label}
                </th>
              ))}
              <th className="px-6 border-b border-slate-200 dark:border-slate-800"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-40 text-center bg-slate-50/20 dark:bg-slate-900/10">
                  <div className="flex flex-col items-center gap-3">
                    <Database size={32} className="text-slate-200 dark:text-slate-800" />
                    <p className="text-[11px] font-black text-slate-400 dark:text-slate-600 uppercase tracking-widest">No matching logs indexed</p>
                  </div>
                </td>
              </tr>
            ) : null}
            {logs.map((log, i) => (
              <tr 
                key={log._id || i} 
                onClick={() => onRowClick(log)}
                className="group hover:bg-blue-50/30 dark:hover:bg-blue-900/10 transition-colors cursor-pointer relative"
              >
                {columns.filter(c => c.visible).map(col => (
                  <td key={col.id} className="px-6 py-4 whitespace-nowrap align-top">
                    {col.id === 'timestamp' && (
                      <div className="flex flex-col">
                        <span className="font-mono text-[13px] font-bold text-slate-700 dark:text-slate-300">
                          {format(new Date(log.timestamp), 'HH:mm:ss')}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-tighter">
                          {formatDistanceToNow(new Date(log.timestamp), { addSuffix: true })}
                        </span>
                      </div>
                    )}
                    {col.id === 'request' && (
                      <div className="flex items-start gap-3">
                        <span className={getMethodStyle(log.request.method)}>{log.request.method}</span>
                        <div className="flex flex-col min-w-0">
                          <span className="font-mono text-[13px] font-medium text-slate-900 dark:text-slate-200 truncate max-w-[400px]">
                            {log.request.path}
                          </span>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded transition-colors">
                              {log.service || 'GATEWAY'}
                            </span>
                            <span className="text-[9px] font-bold text-slate-300 dark:text-slate-600 uppercase tracking-tight">
                              {log.environment || 'PROD'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                    {col.id === 'status' && (
                      <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-black border transition-colors ${getStatusStyle(log.response.status_code)}`}>
                        {log.response.status_code}
                      </span>
                    )}
                    {col.id === 'latency' && (
                      <div className="flex flex-col gap-1.5">
                        <span className={`text-[13px] font-black tabular-nums ${log.response.response_time_ms > 500 ? 'text-red-600' : 'text-slate-700 dark:text-slate-300'}`}>
                          {log.response.response_time_ms}ms
                        </span>
                        <div className="w-16 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div 
                            className={`h-full transition-all duration-700 ${log.response.response_time_ms > 500 ? 'bg-red-500' : 'bg-emerald-500'}`}
                            style={{ width: `${Math.min(100, (log.response.response_time_ms / 1000) * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {col.id === 'identity' && (
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                          <User size={12} className="text-slate-300 dark:text-slate-600" />
                          <span className="font-mono text-[12px] font-bold truncate max-w-[120px]">
                            {log.auth?.user_id || 'anonymous'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500">
                          <Globe size={12} className="text-slate-300 dark:text-slate-600" />
                          <span className="text-[10px] font-bold">{log.request.ip || '127.0.0.1'}</span>
                        </div>
                      </div>
                    )}
                  </td>
                ))}
                <td className="px-6 py-4 text-right align-middle">
                  <ChevronRight size={16} className="text-slate-300 dark:text-slate-600 group-hover:text-blue-600 transition-all group-hover:translate-x-1" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Status Bar */}
      <div className="px-6 py-2.5 bg-white dark:bg-[#0f172a] border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest transition-colors">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5 text-emerald-500"><CheckCircle2 size={12} /> Syncing live</span>
          <span className="flex items-center gap-1.5"><Clock size={12} /> {logs.length} entries in view</span>
        </div>
        <span className="text-slate-300 dark:text-slate-700 font-black">v1.0.4-stable</span>
      </div>
    </div>
  );
}
