'use client';

import { useEffect, useState } from 'react';
import { MarketEvent, DayEvents } from '@/types/stock';
import { decodeName } from '@/components/fundamentals-panel';
import { Calendar, Megaphone, TrendingUp, AlertTriangle, Info, FileText, RefreshCw } from 'lucide-react';

export default function EventsPage() {
  const [events, setEvents] = useState<MarketEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchEvents();
  }, []);

  async function fetchEvents() {
    setLoading(true);
    try {
      const res = await fetch('/api/events');
      const json = await res.json();
      if (json.success) {
        setEvents(json.data);
      }
    } catch {
      setError('加载失败');
    } finally {
      setLoading(false);
    }
  }

  // 按日期分组
  const dayEventsMap = new Map<string, MarketEvent[]>();
  for (const event of events) {
    const list = dayEventsMap.get(event.date) || [];
    list.push(event);
    dayEventsMap.set(event.date, list);
  }
  const dayEvents: DayEvents[] = Array.from(dayEventsMap.entries())
    .map(([date, evts]) => ({ date, events: evts }))
    .sort((a, b) => {
      const ma = parseInt(a.date.replace('月', '').replace('日', ''));
      const mb = parseInt(b.date.replace('月', '').replace('日', ''));
      return ma - mb;
    });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin h-8 w-8 border-2 border-blue-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      {/* 顶部标题 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Calendar className="w-6 h-6 text-blue-400" />
            市场大事件日历
          </h1>
          <p className="text-sm text-gray-400 mt-1">A股相关事件 · 板块机会 · 仅供参考</p>
        </div>
        <button
          onClick={fetchEvents}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-slate-800 hover:bg-slate-700 rounded-md transition-colors text-gray-300"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          刷新
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-900/20 border border-red-800/40 rounded-lg text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* 提示信息 */}
      <div className="mb-6 p-3 bg-amber-900/10 border border-amber-800/20 rounded-lg text-amber-400 text-xs flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
        <span>清单内多条为往年复制的过期信息，请勿直接作为交易依据。数据仅供参考，请自行核实。</span>
      </div>

      {/* 事件时间线 */}
      {dayEvents.length === 0 ? (
        <div className="text-center py-20 text-gray-500">
          <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>暂无事件数据</p>
        </div>
      ) : (
        <div className="space-y-6">
          {dayEvents.map((day) => (
            <DayCard key={day.date} day={day} />
          ))}
        </div>
      )}
    </div>
  );
}

// 日期卡片
function DayCard({ day }: { day: DayEvents }) {
  return (
    <div className="relative">
      {/* 时间线竖线 */}
      <div className="absolute left-[18px] top-10 bottom-0 w-0.5 bg-slate-700/50" />

      <div className="flex gap-4">
        {/* 日期标记 */}
        <div className="relative z-10 flex flex-col items-center shrink-0 w-[44px]">
          <div className="w-9 h-9 rounded-full bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
            <span className="text-sm font-bold text-blue-400">
              {day.date.replace('月', '').replace('日', '')}
            </span>
          </div>
          <span className="text-[10px] text-gray-500 mt-1">8月</span>
        </div>

        {/* 事件列表 */}
        <div className="flex-1 pb-6 space-y-3 min-w-0">
          <div className="text-xs text-gray-500 font-medium">{day.date}</div>
          {day.events.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      </div>
    </div>
  );
}

// 事件卡片
function EventCard({ event }: { event: MarketEvent }) {
  return (
    <div className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-4 hover:border-slate-600/60 transition-colors">
      {/* 事件标题 */}
      <div className="flex items-start gap-2 mb-3">
        <Megaphone className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
        <h3 className="text-sm font-medium text-white">{event.title}</h3>
      </div>

      {/* 关联板块 */}
      <div className="space-y-2 pl-6">
        {event.related.map((item, idx) => (
          <div key={idx} className="flex items-start gap-2">
            <TrendingUp className="w-3.5 h-3.5 text-blue-400 mt-0.5 shrink-0" />
            <div>
              <span className="text-xs text-blue-400 font-medium">{item.sector}</span>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {item.stocks.map((stock) => (
                  <span
                    key={stock}
                    className="inline-block px-2 py-0.5 text-xs bg-slate-700/60 text-gray-300 rounded-md hover:bg-slate-600/60 transition-colors"
                  >
                    {decodeName(stock)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}