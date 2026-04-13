import React from 'react';
import { 
  Activity, 
  Clock, 
  Zap, 
  ArrowUpRight, 
  Rabbit, 
  Turtle,
  AlertCircle
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface StatsProps {
  stats: {
    totalRequests?: number;
    errorRate?: number;
    avgResponseTime?: number;
    slowestEndpoint?: string | null;
    fastestEndpoint?: string | null;
    mostCalledEndpoint?: string | null;
    requestsPerMinute?: { time: string; count: number }[];
    system?: {
      queueSize: number;
      partitionStrategy: string;
      batchSize: number;
      flushIntervalMs: number;
      redisEnabled: boolean;
    };
  } | null;
}

export function StatsPanel({ stats }: StatsProps) {
  if (!stats) return null;

  const MetricCard = ({ title, value, unit, icon: Icon, color }: any) => (
    <div className="bg-white dark:bg-[#0f172a] p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col gap-4 transition-colors">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">{title}</span>
        <div className={`p-2 rounded-lg bg-slate-50 dark:bg-slate-900/50 ${color}`}>
          <Icon size={16} />
        </div>
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">{value}</span>
        {unit && <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">{unit}</span>}
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <MetricCard 
          title="Throughput" 
          value={(stats.totalRequests || 0).toLocaleString()} 
          unit="transactions"
          icon={Activity} 
          color="text-blue-600 dark:text-blue-400"
        />
        <MetricCard 
          title="Fault Rate" 
          value={(stats.errorRate || 0).toFixed(2)} 
          unit="percent"
          icon={AlertCircle} 
          color="text-rose-600 dark:text-rose-400"
        />
        <MetricCard 
          title="Avg Response" 
          value={Math.round(stats.avgResponseTime || 0)} 
          unit="ms"
          icon={Clock} 
          color="text-amber-600 dark:text-amber-400"
        />
        <MetricCard 
          title="Hot Endpoint" 
          value={stats?.mostCalledEndpoint ? 'Detected' : 'Idle'} 
          icon={Zap} 
          color="text-purple-600 dark:text-purple-400"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Performance Highs & Lows */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white dark:bg-[#0f172a] p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6 transition-colors">
            <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Optimization Targets</h3>
            
            <div className="space-y-4">
              <div className="flex items-center gap-4 group">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 rounded-xl transition-all">
                  <Rabbit size={18} />
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] font-black text-emerald-600 dark:text-emerald-500 uppercase tracking-tighter">Fastest execution</p>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate font-mono">{stats.fastestEndpoint || 'Awaiting telemetry'}</p>
                </div>
              </div>

              <div className="flex items-center gap-4 group">
                <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 rounded-xl transition-all">
                  <Turtle size={18} />
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] font-black text-rose-600 dark:text-rose-500 uppercase tracking-tighter">Slowest execution</p>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate font-mono">{stats.slowestEndpoint || 'Awaiting telemetry'}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Pipeline Health */}
          {stats.system && (
            <div className="bg-slate-900 dark:bg-[#0f172a] p-6 rounded-xl shadow-xl border border-slate-800 dark:border-blue-900/20 space-y-6 transition-colors">
              <div className="flex items-center justify-between">
                <h3 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest px-1">Pipeline Saturation</h3>
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse" />
                  <span className="text-[9px] font-black text-blue-400 uppercase">Live</span>
                </div>
              </div>
              
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase">
                    <span>Local Buffer</span>
                    <span className="font-mono text-slate-300">{stats.system.queueSize}/{stats.system.batchSize}</span>
                  </div>
                  <div className="h-1.5 bg-slate-800 dark:bg-black rounded-full overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-500 ${stats.system.queueSize > stats.system.batchSize * 0.8 ? 'bg-amber-500' : 'bg-blue-500'}`}
                      style={{ width: `${Math.min(100, (stats.system.queueSize / stats.system.batchSize) * 100)}%` }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="flex flex-col gap-1">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Storage</span>
                    <span className="text-[11px] font-black text-white uppercase">{stats.system.partitionStrategy}</span>
                  </div>
                  <div className="flex flex-col gap-1 border-l border-slate-800 dark:border-slate-800 pl-4">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Protocol</span>
                    <span className="text-[11px] font-black text-white uppercase">{stats.system.redisEnabled ? 'Redis' : 'Memory'}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Traffic Area Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-[#0f172a] p-8 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col transition-colors">
          <div className="flex items-center justify-between mb-8 px-1">
            <div>
              <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Operational Load</h3>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-200 mt-1 uppercase tracking-tight">Transactions per minute</p>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-100 dark:border-slate-800 transition-colors">
              <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest font-mono">Real-time Stream</span>
            </div>
          </div>
          <div className="flex-1 min-h-[220px]">
            {stats.requestsPerMinute && stats.requestsPerMinute.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.requestsPerMinute}>
                  <defs>
                    <linearGradient id="loadGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.15}/>
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={localStorage.getItem('api-lens-theme') === 'dark' ? '#1e293b' : '#f1f5f9'} />
                  <XAxis dataKey="time" hide />
                  <YAxis axisLine={false} tickLine={false} fontSize={10} tick={{ fill: '#64748b', fontWeight: 'bold' }} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', backgroundColor: '#0f172a', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontSize: '11px', fontWeight: 'bold', color: '#fff' }}
                    itemStyle={{ color: '#60a5fa' }}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="count" 
                    stroke="#3b82f6" 
                    strokeWidth={3} 
                    fillOpacity={1} 
                    fill="url(#loadGradient)" 
                    animationDuration={1000}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-300 dark:text-slate-800 text-[10px] font-black uppercase tracking-[0.3em]">
                Ingesting stream data...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
