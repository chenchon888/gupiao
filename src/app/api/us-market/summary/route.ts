import { NextResponse } from 'next/server';
import { fetchExternalText } from '@/lib/a-share';

interface QuoteItem { name: string; symbol: string; price: number; change: number; changePercent: number; trend: 'up' | 'down' | 'flat' }
const TARGETS = [
  { code: 'usDJI', name: '道琼斯' }, { code: 'usINX', name: '标普500' },
  { code: 'usIXIC', name: '纳斯达克' }, { code: 'usSOX', name: '费城半导体' },
  { code: 'usNVDA', name: '英伟达' }, { code: 'usAAPL', name: '苹果' },
  { code: 'usMSFT', name: '微软' }, { code: 'usGOOGL', name: '谷歌' },
  { code: 'usAMZN', name: '亚马逊' }, { code: 'usTSLA', name: '特斯拉' },
];
let cache: { at: number; data: unknown } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < 60_000) return NextResponse.json({ success: true, data: cache.data, cached: true });
  try {
    const text = await fetchExternalText(`https://qt.gtimg.cn/q=${TARGETS.map(item => item.code).join(',')}`, { timeoutMs: 8000, retries: 2 });
    const quotes = new Map<string, QuoteItem>();
    for (const line of text.split(';')) {
      const match = line.match(/v_([^=]+)="([^"]*)"/);
      if (!match) continue;
      const fields = match[2].split('~');
      const target = TARGETS.find(item => item.code === match[1]);
      const price = Number(fields[3]);
      const change = Number(fields[31]);
      const changePercent = Number(fields[32]);
      if (!target || !Number.isFinite(price) || price <= 0 || !Number.isFinite(change) || !Number.isFinite(changePercent)) continue;
      quotes.set(target.code, { name: target.name, symbol: target.code.slice(2), price, change, changePercent, trend: changePercent > 0 ? 'up' : changePercent < 0 ? 'down' : 'flat' });
    }
    const indices = TARGETS.slice(0, 4).map(item => quotes.get(item.code)).filter((item): item is QuoteItem => Boolean(item));
    if (indices.length === 0) throw new Error('美股行情接口未返回有效数据');
    const hotStocks = TARGETS.slice(4).map(item => quotes.get(item.code)).filter((item): item is QuoteItem => Boolean(item));
    const summary = indices.map(item => `${item.name}${item.changePercent >= 0 ? '上涨' : '下跌'} ${Math.abs(item.changePercent).toFixed(2)}%`).join('，') + '。以上仅根据实时行情快照汇总。';
    const data = { date: new Intl.DateTimeFormat('zh-CN', { dateStyle: 'full', timeZone: 'Asia/Shanghai' }).format(new Date()), updateTime: new Date().toISOString(), indices, hotStocks, sectors: [], news: [], summary };
    cache = { at: Date.now(), data };
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '美股真实行情获取失败' }, { status: 502 });
  }
}
