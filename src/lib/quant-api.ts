import { getRealKLine, getRealQuote } from '@/lib/real-stock-api';
import { fetchExternalJson, toEastmoneySecId } from '@/lib/a-share';
import { enrichVolumeRatios, fetchMainBoardSnapshots, filterListedOverOneYear, type MainBoardSnapshot } from '@/lib/market-snapshot';
import { assessQuantQuality, applyResonanceScore, matchesPriceBand, type QuantPriceBand, type QuantScanMode, type QualityAssessment } from '@/lib/quant-quality';
import { fetchPublicMaterials, scanRiskTitles } from '@/lib/risk-check';

export type QuantStrategyKey = 'dawn' | 'tail_sniper' | 'first_yin' | 'ma_breakout' | 'early_rise' | 'midday_pullback' | 'dividend';
export type QuantParams = Record<string, number>;

export interface QuantParamDef { key: string; label: string; unit?: string; min: number; max: number; step: number }
export interface QuantStrategyDef { key: QuantStrategyKey; name: string; timeHint: string; description: string; params: QuantParams; paramDefs: QuantParamDef[] }
export interface QuantScanItem {
  code: string; name: string; fullCode: string; market: string; price: number; changePercent: number;
  turnoverRate: number; volumeRatio: number; marketCap: number; floatMarketCap: number; amount: number;
  vwap: number; aboveVwap: boolean; listingDate: string; highChangePercent?: number; industry?: string;
  qualityScore?: number; qualityLabels?: string[]; qualityFailures?: string[]; twentyDayChange?: number; upperShadowRatio?: number;
  sectorResonance?: boolean; riskTags?: string[]; riskStatus?: 'unchecked' | 'checked' | 'error'; riskError?: string;
}

export interface QuantScanOptions {
  mainBoardOnly?: boolean;
  qualityEnabled?: boolean;
  qualityMaxGain20?: number;
  mode?: QuantScanMode;
  priceBand?: QuantPriceBand;
  riskScan?: boolean;
}

const param = (key: string, label: string, min: number, max: number, step: number, unit = ''): QuantParamDef => ({ key, label, min, max, step, unit });

export const QUANT_STRATEGIES: QuantStrategyDef[] = [
  {
    key: 'dawn', name: '主板破晓', timeHint: '盘后 15:00 复盘用', description: '低价、适中市值与放量换手共振',
    params: { priceMin: 3, priceMax: 8, capMin: 30, capMax: 150, changeMin: 3, changeMax: 8, turnoverMin: 4, turnoverMax: 12, volumeRatioMin: 1.5 },
    paramDefs: [param('priceMin', '最低股价', 0, 100, 0.1, '元'), param('priceMax', '最高股价', 0, 200, 0.1, '元'), param('capMin', '最小总市值', 0, 1000, 1, '亿'), param('capMax', '最大总市值', 1, 2000, 1, '亿'), param('changeMin', '最小涨幅', -20, 20, 0.1, '%'), param('changeMax', '最大涨幅', -20, 20, 0.1, '%'), param('turnoverMin', '最小换手率', 0, 50, 0.1, '%'), param('turnoverMax', '最大换手率', 0, 80, 0.1, '%'), param('volumeRatioMin', '最小量比', 0, 20, 0.1)],
  },
  {
    key: 'tail_sniper', name: '尾盘 2:30 狙击', timeHint: '交易日 14:30–14:50 用', description: '涨幅温和且价格站稳真实日内 VWAP',
    params: { changeMin: 2, changeMax: 3.5, turnoverMin: 3, turnoverMax: 7, floatCapMin: 50, floatCapMax: 200, amountMin: 2 },
    paramDefs: [param('changeMin', '最小涨幅', -10, 15, 0.1, '%'), param('changeMax', '最大涨幅', -10, 15, 0.1, '%'), param('turnoverMin', '最小换手率', 0, 50, 0.1, '%'), param('turnoverMax', '最大换手率', 0, 80, 0.1, '%'), param('floatCapMin', '最小流通市值', 0, 1000, 1, '亿'), param('floatCapMax', '最大流通市值', 1, 2000, 1, '亿'), param('amountMin', '最小成交额', 0, 100, 0.1, '亿')],
  },
  {
    key: 'first_yin', name: '涨停首阴低吸', timeHint: '盘后 15:00 复盘用', description: '真实日K识别涨停后缩量首阴与均线位置',
    params: { lookbackDays: 5, shrinkRatio: 0.7, capMax: 150 },
    paramDefs: [param('lookbackDays', '涨停回看天数', 2, 10, 1, '日'), param('shrinkRatio', '换手缩量比例', 0.1, 1.5, 0.05, '倍'), param('capMax', '最大总市值', 10, 1000, 5, '亿')],
  },
  {
    key: 'early_rise', name: '早盘半路起爆', timeHint: '交易日 09:40–10:00 用', description: '低价适中市值、涨幅 3%–6%、放量换手并站上 VWAP',
    params: { priceMin: 3, priceMax: 8, capMin: 30, capMax: 150, changeMin: 3, changeMax: 6, turnoverMin: 2, volumeRatioMin: 2 },
    paramDefs: [param('priceMin', '最低股价', 0, 100, 0.1, '元'), param('priceMax', '最高股价', 0, 200, 0.1, '元'), param('capMin', '最小总市值', 0, 1000, 1, '亿'), param('capMax', '最大总市值', 1, 2000, 1, '亿'), param('changeMin', '最小涨幅', -20, 20, 0.1, '%'), param('changeMax', '最大涨幅', -20, 20, 0.1, '%'), param('turnoverMin', '最小换手率', 0, 50, 0.1, '%'), param('volumeRatioMin', '最小量比', 0, 20, 0.1)],
  },
  {
    key: 'midday_pullback', name: '午盘回踩低吸', timeHint: '交易日 10:30–11:15 用', description: '早盘冲高超 4% 后回踩，保持正收益并站上 VWAP',
    params: { highChangeMin: 4, changeMin: 1, changeMax: 4, turnoverMin: 3, turnoverMax: 10 },
    paramDefs: [param('highChangeMin', '早盘最高涨幅大于', 1, 15, 0.1, '%'), param('changeMin', '当前最小涨幅', -10, 15, 0.1, '%'), param('changeMax', '当前最大涨幅', -10, 15, 0.1, '%'), param('turnoverMin', '最小换手率', 0, 50, 0.1, '%'), param('turnoverMax', '最大换手率', 0, 80, 0.1, '%')],
  },
  {
    key: 'dividend', name: '红利避风港', timeHint: '弱市或年底防守用', description: '过滤高位与高波动，真实低估值复核，防御行业优先；不伪造股息率',
    params: { changeMin: -5, changeMax: 5, turnoverMin: 0.05, turnoverMax: 5, amountMin: 0.8 },
    paramDefs: [param('changeMin', '当日最小涨幅', -10, 10, 0.1, '%'), param('changeMax', '当日最大涨幅', -10, 10, 0.1, '%'), param('turnoverMax', '最大换手率', 0.1, 15, 0.1, '%'), param('amountMin', '最低成交额', 0, 100, 0.1, '亿')],
  },
  {
    key: 'ma_breakout', name: '均线黏合起爆', timeHint: '14:45 尾盘或盘后用', description: 'MA5/MA10 上穿 MA20，MACD 同步金叉',
    params: { priceMin: 3, priceMax: 10, capMin: 30, capMax: 100, turnoverMin: 3, turnoverMax: 8, volumeRatioMin: 1.8, amplitudeMax: 25 },
    paramDefs: [param('priceMin', '最低股价', 0, 100, 0.1, '元'), param('priceMax', '最高股价', 0, 200, 0.1, '元'), param('capMin', '最小总市值', 0, 1000, 1, '亿'), param('capMax', '最大总市值', 1, 2000, 1, '亿'), param('turnoverMin', '最小换手率', 0, 50, 0.1, '%'), param('turnoverMax', '最大换手率', 0, 80, 0.1, '%'), param('volumeRatioMin', '最小量比', 0, 20, 0.1), param('amplitudeMax', '30日最大振幅', 5, 100, 1, '%')],
  },
];

interface DailyRow { date: string; open: number; close: number; high: number; low: number; volume: number; changePercent: number }

const dailyCache = new Map<string, { expires: number; rows: DailyRow[] }>();
function dailyCacheExpiry(): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const minutes = Number(values.hour) * 60 + Number(values.minute);
  if (!['Sat', 'Sun'].includes(values.weekday) && minutes >= 9 * 60 + 30 && minutes < 15 * 60) return Date.now() + 5 * 60_000;
  let nextOpen = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), 1, 30);
  while (nextOpen <= Date.now() || [0, 6].includes(new Date(nextOpen).getUTCDay())) nextOpen += 86_400_000;
  return nextOpen;
}
async function fetchDailyRows(code: string): Promise<DailyRow[]> {
  const cached = dailyCache.get(code);
  if (cached && cached.expires > Date.now()) return cached.rows;
  const kline = await getRealKLine(code, 'day', 100, false);
  if (kline.length < 20) throw new Error(`${code}有效日K不足，无法复核`);
  const rows = kline.map((row, index) => ({
    date: row.date,
    open: row.open,
    close: row.close,
    high: row.high,
    low: row.low,
    volume: row.volume,
    changePercent: index > 0 && kline[index - 1].close > 0 ? (row.close / kline[index - 1].close - 1) * 100 : 0,
  }));
  dailyCache.set(code, { rows, expires: dailyCacheExpiry() });
  return rows;
}

async function mapConcurrent<T>(items: T[], worker: (item: T) => Promise<void>, concurrency: number): Promise<void> {
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await worker(items[index]);
    }
  }));
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function ema(values: number[], period: number): number[] {
  const alpha = 2 / (period + 1);
  const output: number[] = [];
  values.forEach((value, index) => { output.push(index === 0 ? value : value * alpha + output[index - 1] * (1 - alpha)); });
  return output;
}

function hasMacdGoldenCross(rows: DailyRow[]): boolean {
  const closes = rows.map((row) => row.close);
  const fast = ema(closes, 12), slow = ema(closes, 26);
  const dif = closes.map((_, index) => fast[index] - slow[index]);
  const dea = ema(dif, 9);
  const last = rows.length - 1;
  return dif[last] > dea[last] && dif[last - 1] <= dea[last - 1];
}

function toItem(stock: MainBoardSnapshot): QuantScanItem {
  const vwap = stock.volume > 0 ? stock.amount / stock.volume : 0;
  return {
    code: stock.code, name: stock.name, fullCode: stock.fullCode, market: stock.market, price: stock.price,
    changePercent: stock.changePercent, turnoverRate: stock.turnoverRate, volumeRatio: stock.volumeRatio,
    marketCap: stock.marketCap, floatMarketCap: stock.floatMarketCap, amount: stock.amount, vwap,
    aboveVwap: vwap > 0 && stock.price >= vwap, listingDate: stock.listingDate,
    highChangePercent: stock.preClose > 0 ? (stock.high / stock.preClose - 1) * 100 : undefined,
  };
}

function between(value: number, min: number, max: number): boolean { return value >= min && value <= max; }

async function withRealIndustries(items: QuantScanItem[]): Promise<QuantScanItem[]> {
  const output = [...items];
  await mapConcurrent(items.slice(0, 50), async (item) => {
    const index = items.indexOf(item);
    try {
      const response = await fetchExternalJson<{ data?: { f127?: string } }>(`https://push2.eastmoney.com/api/qt/stock/get?secid=${toEastmoneySecId(item.code)}&fields=f57,f58,f127`, { label: `${item.code}行业资料`, timeoutMs: 6000, retries: 0 });
      const industry = response.data?.f127?.trim();
      if (industry && industry !== '-') output[index] = { ...item, industry };
    } catch { /* 行业资料不可用时保留为空，不使用推测板块 */ }
  }, 4);
  return output;
}

export async function scanQuantMarket(strategy: QuantStrategyKey, params: QuantParams, mainBoardOnlyOrOptions: boolean | QuantScanOptions = true): Promise<{ stocks: QuantScanItem[]; scanned: number; candidates: number; updateTime: string; errors: string[]; riskErrors: string[] }> {
  const definition = QUANT_STRATEGIES.find((item) => item.key === strategy);
  if (!definition) throw new Error('未知量化策略');
  const options: QuantScanOptions = typeof mainBoardOnlyOrOptions === 'boolean' ? { mainBoardOnly: mainBoardOnlyOrOptions } : mainBoardOnlyOrOptions;
  const p = { ...definition.params, ...params };
  if (options.mode === 'gentle') {
    if (p.volumeRatioMin !== undefined) p.volumeRatioMin *= 0.8;
    if (p.turnoverMin !== undefined) p.turnoverMin *= 0.8;
    if (p.turnoverMax !== undefined) p.turnoverMax *= 1.2;
  }
  const snapshots = await fetchMainBoardSnapshots(options.mainBoardOnly !== false);
  let candidates: MainBoardSnapshot[] = [];

  if (strategy === 'dawn') {
    const base = snapshots.filter((s) => between(s.price, p.priceMin, p.priceMax) && between(s.marketCap / 1e8, p.capMin, p.capMax) && between(s.changePercent, p.changeMin, p.changeMax) && between(s.turnoverRate, p.turnoverMin, p.turnoverMax));
    candidates = (await enrichVolumeRatios(base)).filter((s) => s.volumeRatio > p.volumeRatioMin);
  } else if (strategy === 'tail_sniper') {
    candidates = snapshots.filter((s) => between(s.changePercent, p.changeMin, p.changeMax) && between(s.turnoverRate, p.turnoverMin, p.turnoverMax) && between(s.floatMarketCap / 1e8, p.floatCapMin, p.floatCapMax) && s.amount >= p.amountMin * 1e8 && s.volume > 0 && s.price > s.amount / s.volume);
  } else if (strategy === 'first_yin') {
    candidates = snapshots.filter((s) => s.marketCap < p.capMax * 1e8 && s.price < s.open && s.changePercent < 9.5);
  } else if (strategy === 'early_rise') {
    const base = snapshots.filter((s) => between(s.price, p.priceMin, p.priceMax) && between(s.marketCap / 1e8, p.capMin, p.capMax) && between(s.changePercent, p.changeMin, p.changeMax) && s.turnoverRate > p.turnoverMin && s.volume > 0 && s.price > s.amount / s.volume);
    candidates = (await enrichVolumeRatios(base)).filter((s) => s.volumeRatio > p.volumeRatioMin);
  } else if (strategy === 'midday_pullback') {
    candidates = snapshots.filter((s) => s.preClose > 0 && (s.high / s.preClose - 1) * 100 > p.highChangeMin && between(s.changePercent, p.changeMin, p.changeMax) && between(s.turnoverRate, p.turnoverMin, p.turnoverMax) && s.volume > 0 && s.price > s.amount / s.volume);
  } else if (strategy === 'dividend') {
    candidates = snapshots.filter((s) => between(s.changePercent, p.changeMin, p.changeMax) && between(s.turnoverRate, p.turnoverMin, p.turnoverMax) && s.amount >= p.amountMin * 1e8);
  } else {
    const base = snapshots.filter((s) => between(s.price, p.priceMin, p.priceMax) && between(s.marketCap / 1e8, p.capMin, p.capMax) && between(s.turnoverRate, p.turnoverMin, p.turnoverMax));
    candidates = (await enrichVolumeRatios(base)).filter((s) => s.volumeRatio > p.volumeRatioMin);
  }

  const priceBand = options.priceBand || 'all';
  candidates = candidates.filter((stock) => matchesPriceBand(stock.price, priceBand));
  candidates = await enrichVolumeRatios(candidates);
  const qualityStrategy = ['dawn', 'tail_sniper', 'early_rise', 'midday_pullback', 'ma_breakout'].includes(strategy);
  const qualityEnabled = qualityStrategy && options.qualityEnabled !== false;
  const reviewed: Array<{ stock: MainBoardSnapshot; quality: QualityAssessment }> = [];
  const errors: string[] = [];
  const historicalCandidates = [...candidates].sort((a, b) => b.amount - a.amount).slice(0, strategy === 'dividend' ? 160 : 100);
  await mapConcurrent(historicalCandidates, async (stock) => {
    try {
      const rows = await fetchDailyRows(stock.code);
      const last = rows.length - 1;
      const today = rows[last], yesterday = rows[last - 1];
      const closes = rows.map((row) => row.close);
      const ma5 = average(closes.slice(-5)), ma10 = average(closes.slice(-10)), ma20 = average(closes.slice(-20));
      const item = toItem(stock);
      const quality = assessQuantQuality(rows, { ...item, high: stock.high, low: stock.low }, options.qualityMaxGain20 ?? 20);
      let strategyMatched = true;
      if (strategy === 'first_yin') {
        const prior = rows.slice(Math.max(0, last - Math.round(p.lookbackDays)), last);
        const hadLimitUp = prior.some((row) => row.changePercent >= 9.5);
        const betweenMa = stock.price >= Math.min(ma5, ma10) && stock.price <= Math.max(ma5, ma10);
        strategyMatched = hadLimitUp && today.close < today.open && today.changePercent < 9.5 && today.volume < yesterday.volume * p.shrinkRatio && betweenMa;
      } else if (strategy === 'dividend') {
        const baseClose = rows[Math.max(0, rows.length - 120)]?.close || 0;
        const gain = baseClose > 0 ? (today.close / baseClose - 1) * 100 : Infinity;
        const volatility = average(rows.slice(-20).map((row) => Math.abs(row.changePercent)));
        const quote = await getRealQuote(stock.fullCode);
        strategyMatched = gain <= 30 && volatility <= 2.5 && quote.pe > 0 && quote.pe <= 25 && quote.pb > 0 && quote.pb <= 3;
      } else if (strategy === 'ma_breakout') {
        const previousCloses = closes.slice(0, -1);
        const previousMa5 = average(previousCloses.slice(-5)), previousMa10 = average(previousCloses.slice(-10)), previousMa20 = average(previousCloses.slice(-20));
        const crossed = ma5 > ma20 && ma10 > ma20 && (previousMa5 <= previousMa20 || previousMa10 <= previousMa20);
        const recent = rows.slice(-30);
        const high = Math.max(...recent.map((row) => row.high)), low = Math.min(...recent.map((row) => row.low));
        const amplitude = low > 0 ? (high - low) / low * 100 : Infinity;
        strategyMatched = crossed && hasMacdGoldenCross(rows) && amplitude < p.amplitudeMax;
      }
      if (strategyMatched && (!qualityEnabled || quality.passed)) reviewed.push({ stock, quality });
    } catch (error) {
      errors.push(`${stock.code} ${stock.name}：${error instanceof Error ? error.message : '历史行情复核失败'}`);
    }
  }, 4);
  const withRatios = await enrichVolumeRatios(reviewed.map((entry) => entry.stock));
  const qualityByCode = new Map(reviewed.map((entry) => [entry.stock.code, entry.quality]));
  const listed = await filterListedOverOneYear(withRatios);
  let resultStocks = await withRealIndustries(listed.map((stock) => {
    const quality = qualityByCode.get(stock.code);
    return { ...toItem(stock), qualityScore: quality?.score, qualityLabels: quality?.labels, qualityFailures: quality?.failures, twentyDayChange: quality?.twentyDayChange, upperShadowRatio: quality?.upperShadowRatio };
  }));
  resultStocks = applyResonanceScore(resultStocks);
  const riskErrors: string[] = [];
  if (options.riskScan) {
    await mapConcurrent(resultStocks.slice(0, 15), async (stock) => {
      try {
        const materials = await fetchPublicMaterials(stock.code, stock.name, new Headers());
        stock.riskTags = [...new Set(scanRiskTitles(materials.items).map((match) => match.tag))];
        stock.riskStatus = 'checked';
        if (materials.warnings.length) stock.riskError = materials.warnings.join('；');
      } catch (error) {
        stock.riskStatus = 'error';
        stock.riskError = error instanceof Error ? error.message : '公开材料抓取失败';
        riskErrors.push(`${stock.code} ${stock.name}：${stock.riskError}`);
      }
    }, 3);
  }
  resultStocks.sort((a, b) => (b.qualityScore || 0) - (a.qualityScore || 0) || b.amount - a.amount);
  return { stocks: resultStocks, scanned: snapshots.length, candidates: candidates.length, updateTime: new Date().toISOString(), errors, riskErrors };
}
