import React, { useState } from 'react';
import { X, Copy, Terminal, Clock, Globe, Shield, User, Zap, ChevronRight, CheckCircle, AlertCircle, Play, RefreshCcw } from 'lucide-react';
import { LogEntry } from './LogTable';

interface LogDetailProps {
  log: LogEntry;
  onClose: () => void;
}

export function LogDetail({ log, onClose }: LogDetailProps) {
  const [replayResult, setReplayResult] = useState<any>(null);
  const [isReplaying, setIsReplaying] = useState(false);

  if (!log) return null;

  const handleReplay = async () => {
    setIsReplaying(true);
    setReplayResult(null);
    try {
      const { method, headers, body, path, url } = log.request as any;
      
      // Clean up headers (remove redacted ones and common auto-generated ones)
      const cleanHeaders: Record<string, string> = {};
      if (headers) {
        Object.entries(headers).forEach(([k, v]) => {
          if (v !== '[REDACTED]' && !['content-length', 'host', 'connection'].includes(k.toLowerCase())) {
            cleanHeaders[k] = v as string;
          }
        });
      }

      const res = await fetch(url || path, {
        method,
        headers: {
          ...cleanHeaders,
          'Content-Type': 'application/json'
        },
        body: method !== 'GET' && method !== 'HEAD' && body ? JSON.stringify(body) : undefined
      });

      const resData = await res.json().catch(() => res.text());
      setReplayResult({
        status: res.status,
        statusText: res.statusText,
        headers: Object.fromEntries(res.headers.entries()),
        body: resData,
        timestamp: new Date().toISOString()
      });
    } catch (e: any) {
      setReplayResult({
        error: e.message,
        timestamp: new Date().toISOString()
      });
    } finally {
      setIsReplaying(false);
    }
  };

  const copyToClipboard = (data: unknown) => {
    navigator.clipboard.writeText(typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  };

  const generateCurl = () => {
    const { method, url, headers, body } = log.request as any;
    let curl = `curl -X ${method} "${url || log.request.path}"`;
    if (headers && typeof headers === 'object') {
      Object.entries(headers).forEach(([key, value]) => {
        if (value !== '[REDACTED]') curl += ` \\\n  -H "${key}: ${value}"`;
      });
    }
    if (body && typeof body === 'object' && Object.keys(body).length > 0) {
      curl += ` \\\n  -d '${JSON.stringify(body)}'`;
    }
    return curl;
  };

  const getStatusType = (status: number) => {
    if (status < 400) return { color: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/50', icon: <CheckCircle size={14} /> };
    return { color: 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 border-rose-100 dark:border-rose-900/50', icon: <AlertCircle size={14} /> };
  };

  const status = getStatusType(log.response.status_code);

  const Section = ({ title, data, icon }: { title: string, data: unknown, icon?: React.ReactNode }) => {
    if (!data || (typeof data === 'object' && Object.keys(data as Record<string, unknown>).length === 0)) return null;

    return (
      <div className="mb-10 group">
        <div className="flex items-center justify-between mb-4 px-1">
          <div className="flex items-center gap-3">
            <div className="text-slate-400 dark:text-slate-500">
              {icon}
            </div>
            <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
              {title}
            </h3>
          </div>
          
          <div className="flex items-center gap-3 bg-slate-100/50 dark:bg-slate-900/50 p-1 rounded-xl border border-slate-200/50 dark:border-slate-800/50">
            <button 
              onClick={() => copyToClipboard(data)} 
              className="p-2 text-slate-400 hover:text-blue-500 transition-colors"
              title="Copy JSON"
            >
              <Copy size={14} />
            </button>
          </div>
        </div>
        
        <div className="relative group/code">
          <pre className="bg-slate-900 dark:bg-[#020617] text-slate-300 dark:text-slate-400 p-6 rounded-3xl text-[12px] leading-relaxed overflow-x-auto font-mono border border-slate-800/50 dark:border-slate-800 shadow-2xl max-h-96 custom-scrollbar">
            {JSON.stringify(data, null, 2)}
          </pre>
          <div className="absolute top-4 right-4 text-[8px] font-black text-slate-500 dark:text-slate-600 bg-black/40 px-2 py-0.5 rounded-md border border-slate-800/50 backdrop-blur-sm opacity-0 group-hover/code:opacity-100 transition-opacity uppercase tracking-widest">
            JSON Format
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-2xl bg-white dark:bg-[#0f172a] shadow-2xl z-50 flex flex-col transform animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800 transition-colors">
      {/* Header */}
      <div className="px-8 py-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-[#0f172a] sticky top-0 z-10 transition-colors">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-3 mb-1">
            <span className="bg-slate-900 dark:bg-blue-600 text-white px-2 py-0.5 rounded text-[10px] font-black tracking-tighter uppercase">
              {log.request.method}
            </span>
            <div className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black border ${status.color}`}>
              {status.icon}
              {log.response.status_code}
            </div>
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white truncate font-mono tracking-tight pr-4 transition-colors" title={log.request.path}>
            {log.request.path}
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={handleReplay}
            disabled={isReplaying}
            className="flex items-center gap-2 text-[10px] font-black bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl transition-all shadow-lg disabled:opacity-50"
          >
            {isReplaying ? <RefreshCcw size={14} className="animate-spin" /> : <Play size={14} />}
            REPLAY
          </button>
          <button 
            title="Copy as cURL"
            onClick={() => copyToClipboard(generateCurl())}
            className="flex items-center gap-2 text-[10px] font-black bg-slate-900 dark:bg-slate-800 hover:bg-blue-600 text-white px-4 py-2.5 rounded-xl transition-all shadow-lg"
          >
            <Terminal size={14} />
            CURL
          </button>
          <button 
            onClick={onClose} 
            className="p-2.5 text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-all"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-8 bg-slate-50/30 dark:bg-[#0f172a] custom-scrollbar">
        {/* Replay Result Panel */}
        {replayResult && (
          <div className="mb-10 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="bg-white dark:bg-[#020617] rounded-[24px] border border-emerald-100 dark:border-emerald-950/50 shadow-xl overflow-hidden">
               <div className="px-6 py-4 bg-emerald-50/50 dark:bg-emerald-950/20 border-b border-emerald-100 dark:border-emerald-900/30 flex items-center justify-between">
                 <div className="flex items-center gap-3">
                    <div className="p-1.5 bg-emerald-500 rounded-lg text-white">
                       <Play size={12} fill="currentColor" />
                    </div>
                    <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">Replay Execution</span>
                 </div>
                 <button onClick={() => setReplayResult(null)} className="text-emerald-400 hover:text-emerald-600 transition-colors">
                    <X size={14} />
                 </button>
               </div>
               <div className="p-6">
                 {replayResult.error ? (
                    <div className="flex items-center gap-3 text-rose-600">
                      <AlertCircle size={16} />
                      <span className="text-sm font-bold">{replayResult.error}</span>
                    </div>
                 ) : (
                    <div className="space-y-6">
                       <div className="flex items-center gap-6">
                          <div className="flex flex-col">
                             <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Status Code</span>
                             <span className={`text-sm font-black ${replayResult.status < 400 ? 'text-emerald-500' : 'text-rose-500'}`}>
                               {replayResult.status} {replayResult.statusText}
                             </span>
                          </div>
                          <div className="w-[1px] h-6 bg-slate-100 dark:bg-slate-800" />
                          <div className="flex flex-col">
                             <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Execution Time</span>
                             <span className="text-sm font-black text-slate-600 dark:text-slate-300">
                               {new Date(replayResult.timestamp).toLocaleTimeString()}
                             </span>
                          </div>
                       </div>
                       <Section title="Replay Response Body" data={replayResult.body} icon={<Zap size={14} />} />
                    </div>
                 )}
               </div>
            </div>
          </div>
        )}

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
          {[
            { label: 'Latency', value: `${log.response.response_time_ms}ms`, icon: <Zap size={14} className="text-amber-500" /> },
            { label: 'Time', value: new Date(log.timestamp).toLocaleTimeString(), icon: <Clock size={14} className="text-blue-500" /> },
            { label: 'IP Address', value: log.request.ip || '0.0.0.0', icon: <Globe size={14} className="text-slate-400" /> },
            { label: 'User ID', value: log.auth?.user_id || 'anonymous', icon: <User size={14} className="text-slate-400" /> },
          ].map((item, i) => (
            <div key={i} className="bg-white dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col gap-2 transition-colors">
              <div className="flex items-center gap-2 text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                {item.icon}
                {item.label}
              </div>
              <div className="text-xs font-black text-slate-800 dark:text-slate-200 truncate">{item.value}</div>
            </div>
          ))}
        </div>

        {/* Error Alert */}
        {log.error && (
          <div className="mb-10 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/50 p-6 rounded-2xl">
            <div className="flex items-center gap-2 text-rose-800 dark:text-rose-400 font-black text-xs uppercase tracking-widest mb-4">
              <AlertCircle size={16} />
              Execution Fault
            </div>
            <p className="text-sm text-rose-700 dark:text-rose-300 mb-4 bg-white/50 dark:bg-black/20 p-3 rounded-xl border border-rose-100/50 dark:border-rose-900/30 font-medium">
              {log.error.message}
            </p>
            {log.error.stack && (
              <pre className="bg-rose-950 dark:bg-black text-rose-100 dark:text-rose-400/70 p-4 rounded-xl text-[11px] overflow-x-auto leading-relaxed border border-rose-900 dark:border-rose-900/50 shadow-xl custom-scrollbar">
                {log.error.stack}
              </pre>
            )}
          </div>
        )}

        <div className="space-y-2">
          <Section title="Request Headers" data={log.request.headers} icon={<Shield size={14} />} />
          <Section title="Query Parameters" data={(log.request as any).query} icon={<ChevronRight size={14} />} />
          <Section title="Request Body" data={(log.request as any).body} icon={<Zap size={14} />} />
          <Section title="Response Headers" data={log.response.headers} icon={<Shield size={14} />} />
          <Section title="Response Body" data={log.response.body} icon={<Zap size={14} />} />
          <Section title="Contextual Auth" data={log.auth} icon={<User size={14} />} />
        </div>
      </div>

      <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-center transition-colors">
        <p className="text-[10px] font-black text-slate-300 dark:text-slate-700 uppercase tracking-widest flex items-center justify-center gap-2">
          <Terminal size={12} />
          TRACE_ID: {log._id || 'UNDEFINED'}
        </p>
      </div>
    </div>
  );
}
