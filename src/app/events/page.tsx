'use client';

import { useEffect, useState, useCallback } from 'react';
import { MarketEvent, DayEvents, EventStock } from '@/types/stock';
import { Calendar, Plus, Edit3, Trash2, X, Megaphone, TrendingUp, AlertTriangle, FileText, RefreshCw, Check, Save } from 'lucide-react';

const STORAGE_KEY = 'stockai_events';

// 默认示例数据
const DEFAULT_EVENTS: MarketEvent[] = [
  { id: 'aug-01-01', date: '8月1日', title: '50%进口铜关税生效', related: [{ sector: '铜矿开采', stocks: ['紫金矿业', '江西铜业', '铜陵有色'] }] },
  { id: 'aug-01-02', date: '8月1日', title: '军事设施建设条例执行', related: [{ sector: '国防军工', stocks: ['中航成飞', '中国船舶', '中航沈飞'] }] },
  { id: 'aug-01-03', date: '8月1日', title: '22届Chinajoy上海举办', related: [{ sector: 'IP经济', stocks: ['远望谷', '游族网络', '奥飞娱乐'] }] },
  { id: 'aug-03-01', date: '8月3日', title: '"欧佩克+"议增产', related: [{ sector: '石油开采', stocks: ['中国石油', '中国海油', '中国石化'] }] },
  { id: 'aug-04-01', date: '8月4日', title: '第10届亚太催化大会举办', related: [{ sector: '循环经济', stocks: ['格林美', '铜陵有色', '楚江新材'] }] },
  { id: 'aug-05-01', date: '8月5日', title: 'IEEE电路研讨会举办', related: [{ sector: '半导体制造', stocks: ['中芯国际', '海光信息', '寒武纪'] }] },
  { id: 'aug-05-02', date: '8月5日', title: '电子封装技术会议举办', related: [{ sector: '半导体封装', stocks: ['工业富联', '中兴通讯', '紫光股份'] }] },
  { id: 'aug-05-03', date: '8月5日', title: '大疆发扫地机器人', related: [{ sector: '机器人', stocks: ['全志科技', '富家股份', '大叶科技'] }] },
];

// 生成唯一ID
function genId(): string {
  return 'evt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
}

// 从localStorage读取
function loadEvents(): MarketEvent[] {
  if (typeof window === 'undefined') return DEFAULT_EVENTS;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as MarketEvent[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return DEFAULT_EVENTS;
}

// 保存到localStorage
function saveEvents(events: MarketEvent[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch {}
}

export default function EventsPage() {
  const [events, setEvents] = useState<MarketEvent[]>([]);
  const [collecting, setCollecting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState<MarketEvent | null>(null);
  const [toast, setToast] = useState('');

  // 初始化
  useEffect(() => {
    const evts = loadEvents();
    setEvents(evts);
    setLoading(false);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2000);
  }, []);

  // 自动收集事件
  const handleCollect = useCallback(async () => {
    setCollecting(true);
    try {
      const res = await fetch('/api/events/collect');
      const json = await res.json();
      if (json.success && json.data.length > 0) {
        // 合并新事件，避免重复
        setEvents(prev => {
          const existingIds = new Set(prev.map(e => e.id));
          const newEvents = json.data.filter((e: MarketEvent) => !existingIds.has(e.id));
          const merged = [...prev, ...newEvents];
          saveEvents(merged);
          return merged;
        });
        showToast(`成功收集 ${json.data.length} 条事件`);
      } else {
        showToast('暂无新事件');
      }
    } catch (err) {
      showToast('收集失败，请稍后重试');
    } finally {
      setCollecting(false);
    }
  }, [showToast]);

  // 添加/更新事件
  const handleSave = useCallback((event: MarketEvent) => {
    let newEvents: MarketEvent[];
    const idx = events.findIndex(e => e.id === event.id);
    if (idx >= 0) {
      newEvents = events.map((e, i) => i === idx ? event : e);
      showToast('事件已更新 ✅');
    } else {
      newEvents = [...events, event];
      showToast('事件已添加 ✅');
    }
    setEvents(newEvents);
    saveEvents(newEvents);
    setShowForm(false);
    setEditingEvent(null);
  }, [events, showToast]);

  // 删除事件
  const handleDelete = useCallback((id: string) => {
    if (!confirm('确定删除这个事件？')) return;
    const newEvents = events.filter(e => e.id !== id);
    setEvents(newEvents);
    saveEvents(newEvents);
    showToast('事件已删除 🗑️');
  }, [events, showToast]);

  // 编辑事件
  const handleEdit = useCallback((event: MarketEvent) => {
    setEditingEvent(event);
    setShowForm(true);
  }, []);

  // 重置到默认
  const handleReset = useCallback(() => {
    if (!confirm('重置将清空所有自定义事件，恢复默认示例数据，确定？')) return;
    setEvents(DEFAULT_EVENTS);
    saveEvents(DEFAULT_EVENTS);
    showToast('已重置为默认数据 🔄');
  }, [showToast]);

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
      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 px-4 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-white shadow-lg animate-in fade-in slide-in-from-top-2">
          {toast}
        </div>
      )}

      {/* 顶部标题 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Calendar className="w-6 h-6 text-blue-400" />
            市场大事件收集
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            共 {events.length} 个事件 · 数据自动保存到本地
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleReset}
            className="flex items-center gap-1 px-3 py-1.5 text-sm bg-slate-800 hover:bg-slate-700 rounded-md transition-colors text-gray-400"
            title="重置为默认数据"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            重置
          </button>
          <button
            onClick={handleCollect}
            disabled={collecting}
            className="flex items-center gap-1.5 px-4 py-1.5 text-sm bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 disabled:opacity-50 rounded-md transition-colors text-white font-medium"
          >
            <RefreshCw className={`w-4 h-4 ${collecting ? 'animate-spin' : ''}`} />
            {collecting ? '收集中...' : '自动收集'}
          </button>
          <button
            onClick={() => { setEditingEvent(null); setShowForm(true); }}
            className="flex items-center gap-1.5 px-4 py-1.5 text-sm bg-blue-600 hover:bg-blue-500 rounded-md transition-colors text-white font-medium"
          >
            <Plus className="w-4 h-4" />
            添加事件
          </button>
        </div>
      </div>

      {/* 提示信息 */}
      <div className="mb-6 p-3 bg-amber-900/10 border border-amber-800/20 rounded-lg text-amber-400 text-xs flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
        <span>事件信息仅供参考，请自行核实。部分事件可能为往年信息，请勿直接作为交易依据。</span>
      </div>

      {/* 事件列表 */}
      {dayEvents.length === 0 ? (
        <div className="text-center py-20 text-gray-500">
          <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="mb-2">暂无事件数据</p>
          <button
            onClick={() => { setEditingEvent(null); setShowForm(true); }}
            className="text-blue-400 hover:text-blue-300 text-sm"
          >
            + 添加第一个事件
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {dayEvents.map((day) => (
            <DayCard
              key={day.date}
              day={day}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* 添加/编辑表单弹窗 */}
      {showForm && (
        <EventFormModal
          event={editingEvent}
          onSave={handleSave}
          onClose={() => { setShowForm(false); setEditingEvent(null); }}
        />
      )}
    </div>
  );
}

// ====== 日期卡片 ======
function DayCard({ day, onEdit, onDelete }: { day: DayEvents; onEdit: (e: MarketEvent) => void; onDelete: (id: string) => void }) {
  return (
    <div className="relative">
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
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500 font-medium">{day.date}</span>
            <span className="text-[10px] text-gray-600">{day.events.length} 个事件</span>
          </div>
          {day.events.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              onEdit={() => onEdit(event)}
              onDelete={() => onDelete(event.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ====== 事件卡片 ======
function EventCard({ event, onEdit, onDelete }: { event: MarketEvent; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="group bg-slate-800/60 border border-slate-700/60 rounded-lg p-4 hover:border-slate-600/60 transition-colors relative">
      {/* 操作按钮 - 悬停显示 */}
      <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={onEdit}
          className="p-1.5 rounded hover:bg-slate-600/50 text-gray-400 hover:text-blue-400 transition-colors"
          title="编辑"
        >
          <Edit3 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onDelete}
          className="p-1.5 rounded hover:bg-slate-600/50 text-gray-400 hover:text-red-400 transition-colors"
          title="删除"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 事件标题 */}
      <div className="flex items-start gap-2 mb-3 pr-16">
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
                    {stock}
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

// ====== 事件表单弹窗 ======
function EventFormModal({ event, onSave, onClose }: { event: MarketEvent | null; onSave: (e: MarketEvent) => void; onClose: () => void }) {
  const [date, setDate] = useState(event?.date || '8月');
  const [title, setTitle] = useState(event?.title || '');
  const [related, setRelated] = useState<EventStock[]>(event?.related || [{ sector: '', stocks: [''] }]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date.trim() || !title.trim()) return;

    // 清理空板块
    const validRelated = related
      .filter(r => r.sector.trim())
      .map(r => ({
        sector: r.sector.trim(),
        stocks: r.stocks.filter((s: string) => s.trim()),
      }));

    const newEvent: MarketEvent = {
      id: event?.id || genId(),
      date: date.trim(),
      title: title.trim(),
      related: validRelated,
    };
    onSave(newEvent);
  };

  // 添加板块
  const addRelated = () => {
    setRelated([...related, { sector: '', stocks: [''] }]);
  };

  // 删除板块
  const removeRelated = (idx: number) => {
    setRelated(related.filter((_r, i) => i !== idx));
  };

  // 更新板块名
  const updateSector = (idx: number, val: string) => {
    const newRelated = [...related];
    newRelated[idx] = { ...newRelated[idx], sector: val };
    setRelated(newRelated);
  };

  // 板块内添加个股
  const addStock = (rIdx: number) => {
    const newRelated = [...related];
    newRelated[rIdx] = { ...newRelated[rIdx], stocks: [...newRelated[rIdx].stocks, ''] };
    setRelated(newRelated);
  };

  // 更新个股
  const updateStock = (rIdx: number, sIdx: number, val: string) => {
    const newRelated = [...related];
    const newStocks = [...newRelated[rIdx].stocks];
    newStocks[sIdx] = val;
    newRelated[rIdx] = { ...newRelated[rIdx], stocks: newStocks };
    setRelated(newRelated);
  };

  // 删除个股
  const removeStock = (rIdx: number, sIdx: number) => {
    const newRelated = [...related];
    const newStocks = newRelated[rIdx].stocks.filter((_item: string, i: number) => i !== sIdx);
    newRelated[rIdx] = { ...newRelated[rIdx], stocks: newStocks };
    setRelated(newRelated);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-lg mx-4 max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        {/* 弹窗标题 */}
        <div className="flex items-center justify-between p-4 border-b border-slate-700/60">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            {event ? <Edit3 className="w-4 h-4 text-blue-400" /> : <Plus className="w-4 h-4 text-blue-400" />}
            {event ? '编辑事件' : '添加事件'}
          </h2>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-slate-700 text-gray-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* 日期 */}
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">日期 *</label>
            <input
              type="text"
              value={date}
              onChange={e => setDate(e.target.value)}
              placeholder="例：8月6日"
              className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
              required
            />
          </div>

          {/* 事件标题 */}
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">事件标题 *</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="例：美联储议息会议"
              className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
              required
            />
          </div>

          {/* 关联板块 */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs text-gray-400">关联板块</label>
              <button type="button" onClick={addRelated} className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
                + 添加板块
              </button>
            </div>

            <div className="space-y-3">
              {related.map((r, rIdx) => (
                <div key={rIdx} className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-2">
                    <input
                      type="text"
                      value={r.sector}
                      onChange={e => updateSector(rIdx, e.target.value)}
                      placeholder="板块名称（如：半导体）"
                      className="flex-1 px-2 py-1.5 bg-slate-700/50 border border-slate-600 rounded text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
                    />
                    {related.length > 1 && (
                      <button type="button" onClick={() => removeRelated(rIdx)} className="ml-2 p-1 text-gray-500 hover:text-red-400 transition-colors">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {r.stocks.map((stock: string, sIdx: number) => (
                      <div key={sIdx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={stock}
                          onChange={e => updateStock(rIdx, sIdx, e.target.value)}
                          placeholder="个股名称"
                          className="flex-1 px-2 py-1 bg-slate-700/30 border border-slate-600/50 rounded text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
                        />
                        {r.stocks.length > 1 && (
                          <button type="button" onClick={() => removeStock(rIdx, sIdx)} className="p-1 text-gray-500 hover:text-red-400 transition-colors shrink-0">
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button type="button" onClick={() => addStock(rIdx)} className="text-xs text-gray-500 hover:text-blue-400 transition-colors">
                      + 添加个股
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 提交按钮 */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 rounded-lg text-sm text-white font-medium transition-colors flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              {event ? '保存修改' : '添加事件'}
            </button>
            <button type="button" onClick={onClose} className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-sm text-gray-300 transition-colors">
              取消
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}