import { MarketEvent } from '@/types/stock';

/**
 * 市场大事件数据
 * 可自由编辑，格式：date日期 + title事件标题 + related关联板块及个股
 */
export const MARKET_EVENTS: MarketEvent[] = [
  // ====== 8月1日 ======
  {
    id: 'aug-01-01',
    date: '8月1日',
    title: '50%进口铜关税生效',
    related: [
      { sector: '铜矿开采', stocks: ['紫金矿业', '江西铜业', '铜陵有色'] },
    ],
  },
  {
    id: 'aug-01-02',
    date: '8月1日',
    title: '军事设施建设条例执行',
    related: [
      { sector: '国防军工', stocks: ['中航成飞', '中国船舶', '中航沈飞'] },
    ],
  },
  {
    id: 'aug-01-03',
    date: '8月1日',
    title: '22届Chinajoy上海举办',
    related: [
      { sector: 'IP经济', stocks: ['远望谷', '游族网络', '奥飞娱乐'] },
    ],
  },

  // ====== 8月3日 ======
  {
    id: 'aug-03-01',
    date: '8月3日',
    title: '"欧佩克+"议增产',
    related: [
      { sector: '石油开采', stocks: ['中国石油', '中国海油', '中国石化'] },
    ],
  },

  // ====== 8月4日 ======
  {
    id: 'aug-04-01',
    date: '8月4日',
    title: '第10届亚太催化大会举办',
    related: [
      { sector: '循环经济', stocks: ['格林美', '铜陵有色', '楚江新材'] },
    ],
  },

  // ====== 8月5日 ======
  {
    id: 'aug-05-01',
    date: '8月5日',
    title: 'IEEE电路研讨会举办',
    related: [
      { sector: '半导体制造', stocks: ['中芯国际', '海光信息', '寒武纪'] },
    ],
  },
  {
    id: 'aug-05-02',
    date: '8月5日',
    title: '电子封装技术会议举办',
    related: [
      { sector: '半导体封装', stocks: ['工业富联', '中兴通讯', '紫光股份'] },
    ],
  },
  {
    id: 'aug-05-03',
    date: '8月5日',
    title: '大疆发扫地机器人',
    related: [
      { sector: '机器人', stocks: ['全志科技', '富家股份', '大叶科技'] },
    ],
  },
];

/**
 * 按日期分组事件
 */
export function getEventsByDate(): Map<string, MarketEvent[]> {
  const map = new Map<string, MarketEvent[]>();
  for (const event of MARKET_EVENTS) {
    const list = map.get(event.date) || [];
    list.push(event);
    map.set(event.date, list);
  }
  return map;
}

/**
 * 获取所有事件日期（排序）
 */
export function getEventDates(): string[] {
  const dates = [...new Set(MARKET_EVENTS.map(e => e.date))];
  return dates.sort((a, b) => {
    const ma = parseInt(a.replace('月', '').replace('日', ''));
    const mb = parseInt(b.replace('月', '').replace('日', ''));
    return ma - mb;
  });
}

/**
 * 获取所有事件（可编辑版本）
 */
export function getEvents(): MarketEvent[] {
  return [...MARKET_EVENTS];
}

/**
 * 保存事件（内存存储，生产环境应使用数据库）
 */
export function saveEvents(events: MarketEvent[]): void {
  // 清空并重新填充
  MARKET_EVENTS.length = 0;
  MARKET_EVENTS.push(...events);
}