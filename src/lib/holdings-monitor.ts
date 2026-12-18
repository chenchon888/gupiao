import { shanghaiDateKey } from '@/lib/a-share';
import { sendMarkdownMessage } from '@/lib/dingtalk';
import { isDingTalkConfigured } from '@/lib/dingtalk';
import {
  calculateHoldingEconomics,
  getHoldingTradingDays,
  isHoldingT1Available,
  readHoldingsLedger,
  withHoldingsLedger,
  type HoldingRecord,
  type HoldingStatus,
} from '@/lib/holdings-store';
import { getRealKLine, getRealMinuteData, getRealQuote, type RealKLinePoint } from '@/lib/real-stock-api';
import { getRiskAssessment } from '@/lib/risk-check';

export interface HoldingReason {
  key: string;
  label: string;
  detail: string;
}

export interface HoldingScanResult {
  records: HoldingRecord[];
  statusCounts: Record<HoldingStatus, number>;
  notified: number;
  errors: string[];
  scannedAt: string;
}

export interface HoldingsRiskResult {
  checked: number;
  hits: Array<{ fullCode: string; name: string; tags: string[]; titles: string[] }>;
  errors: string[];
  checkedAt: string;
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function minuteVolumeMultiple(points: Array<{ volume: number }>): number {
  if (points.length < 3) return 0;
  const latest = points[points.length - 1];
  const previous = points[points.length - 2];
  const latestVolume = Math.max(0, latest.volume - previous.volume);
  const deltas: number[] = [];
  for (let index = Math.max(1, points.length - 7); index < points.length - 1; index += 1) {
    deltas.push(Math.max(0, points[index].volume - points[index - 1].volume));
  }
  const baseline = average(deltas);
  return baseline > 0 ? latestVolume / baseline : 0;
}

function shanghaiClock(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now);
  return Number(parts.find((part) => part.type === 'hour')?.value || 0) % 24 * 60 + Number(parts.find((part) => part.type === 'minute')?.value || 0);
}

function appendCurrentPrice(rows: RealKLinePoint[], quote: { open: number; high: number; low: number; volume: number; amount: number; price: number }): RealKLinePoint[] {
  const today = shanghaiDateKey();
  const history = rows.filter((row) => row.date.slice(0, 10) < today);
  return [...history, {
    date: today, open: quote.open, high: quote.high, low: quote.low,
    close: quote.price, volume: quote.volume, amount: quote.amount,
  }];
}

function redAlertContent(record: HoldingRecord, price: number, reasons: HoldingReason[], breakEven: number, netPercent: number): string {
  return `### 持仓台账红色预警\n\n**股票**：${record.name}（${record.fullCode}）\n\n**现价**：¥${price.toFixed(3)}\n\n**我的成本**：¥${record.costPrice.toFixed(3)}\n\n**保本价**：¥${breakEven.toFixed(3)}\n\n**扣费后净盈亏**：${netPercent >= 0 ? '+' : ''}${netPercent.toFixed(2)}%\n\n**触发条件**\n${reasons.map((reason) => `- **${reason.label}**：${reason.detail}`).join('\n')}\n\n**阈值**：下限 ${record.lowerPercent.toFixed(2)}%｜高点回撤 ${record.highDrawdownPercent.toFixed(2)}%｜高换手 ${record.turnoverLimit.toFixed(1)}%\n\n> 依据真实行情与本地台账阈值诊断，不构成投资建议`;
}

async function notifyRed(record: HoldingRecord, price: number, reasons: HoldingReason[], breakEven: number, netPercent: number): Promise<boolean> {
  if (!isDingTalkConfigured()) return false;
  return sendMarkdownMessage(`${record.name} 持仓风险`, redAlertContent(record, price, reasons, breakEven, netPercent));
}

interface HoldingDiagnosis {
  status: HoldingStatus;
  reasons: HoldingReason[];
  patch: Partial<HoldingRecord>;
  price: number;
  breakEven: number;
  netPercent: number;
}

async function diagnoseHoldingRecord(record: HoldingRecord, now: Date, tailCheck: boolean): Promise<HoldingDiagnosis> {
  const [quote, minutes, kline] = await Promise.all([
    getRealQuote(record.fullCode),
    getRealMinuteData(record.fullCode).catch(() => []),
    getRealKLine(record.fullCode, 'day', 15).catch(() => []),
  ]);
  if (!quote.price || quote.price <= 0) throw new Error('真实行情未返回有效现价');
  const today = shanghaiDateKey(now);
  const latestMinute = minutes[minutes.length - 1];
  const vwap = latestMinute?.avgPrice || (quote.volume > 0 ? quote.amount / quote.volume : 0);
  const rows = appendCurrentPrice(kline, quote);
  const ma5 = rows.length >= 5 ? average(rows.slice(-5).map((row) => row.close)) : 0;
  const ma10 = rows.length >= 10 ? average(rows.slice(-10).map((row) => row.close)) : 0;
  const economics = calculateHoldingEconomics(record, quote.price);
  const holdingDays = getHoldingTradingDays(record.buyDate, today);
  const previousHighest = record.highestPrice && record.highestPrice > 0 ? record.highestPrice : record.costPrice;
  const highestPrice = Math.max(previousHighest, quote.price);
  const drawdownFromHigh = highestPrice > 0 ? (highestPrice - quote.price) / highestPrice * 100 : 0;
  const maxProfitPercent = (highestPrice / record.costPrice - 1) * 100;
  const volumeMultiple = minuteVolumeMultiple(minutes);
  const dropFromDayHigh = quote.high > 0 ? (quote.high - quote.price) / quote.high * 100 : 0;

  const red: HoldingReason[] = [];
  if (
    (quote.turnoverRate > record.turnoverLimit || (volumeMultiple >= record.volumeMultiple && volumeMultiple > 0))
    && dropFromDayHigh > record.churnDrawdownPercent
    && quote.price < vwap
  ) {
    const trigger = quote.turnoverRate > record.turnoverLimit
      ? `换手率 ${quote.turnoverRate.toFixed(2)}% 超过 ${record.turnoverLimit.toFixed(1)}%`
      : `当前分钟量达到前 5 分钟均量 ${volumeMultiple.toFixed(2)} 倍`;
    red.push({ key: 'churn', label: '放量回落', detail: `${trigger}，较日内高点回落 ${dropFromDayHigh.toFixed(2)}%，且低于 VWAP ${vwap.toFixed(3)}` });
  }
  if (maxProfitPercent >= record.highProfitTrigger && drawdownFromHigh >= record.highDrawdownPercent) {
    red.push({ key: 'trailing', label: '高点回撤', detail: `建仓后最高浮盈 ${maxProfitPercent.toFixed(2)}%，现价较最高价 ${highestPrice.toFixed(3)} 回撤 ${drawdownFromHigh.toFixed(2)}%` });
  }
  if (quote.price <= economics.lowerPrice || economics.netProfitPercent <= record.lowerPercent) {
    red.push({ key: 'floor', label: '下限阈值触发', detail: `现价 ${quote.price.toFixed(3)}，参考下限 ${economics.lowerPrice.toFixed(3)}，扣费后净亏损 ${economics.netProfitPercent.toFixed(2)}%` });
  }
  if (tailCheck && ((ma5 > 0 && quote.price < ma5) || (ma10 > 0 && quote.price < ma10))) {
    red.push({ key: 'tail_ma', label: '尾盘均线破位', detail: `尾盘现价 ${quote.price.toFixed(3)} 低于 ${[ma5 > 0 && quote.price < ma5 ? `MA5 ${ma5.toFixed(3)}` : '', ma10 > 0 && quote.price < ma10 ? `MA10 ${ma10.toFixed(3)}` : ''].filter(Boolean).join('、')}` });
  }

  const yellow: HoldingReason[] = [];
  if (ma5 > 0 && quote.price < ma5) {
    yellow.push({ key: 'below_ma5', label: '低于 MA5，待尾盘确认', detail: `现价 ${quote.price.toFixed(3)} 低于 MA5 ${ma5.toFixed(3)}` });
  }
  if (ma10 > 0 && quote.price < ma10) {
    yellow.push({ key: 'below_ma10', label: '低于 MA10，待尾盘确认', detail: `现价 ${quote.price.toFixed(3)} 低于 MA10 ${ma10.toFixed(3)}` });
  }
  if (vwap > 0 && quote.price < vwap) {
    yellow.push({ key: 'below_vwap', label: '低于 VWAP，观察中', detail: `现价 ${quote.price.toFixed(3)} 低于分时均价 ${vwap.toFixed(3)}` });
  }
  if (ma5 <= 0 || ma10 <= 0 || vwap <= 0) {
    yellow.push({ key: 'insufficient_reference', label: '参考数据不足', detail: 'MA5、MA10 或 VWAP 尚未形成，无法确认站稳均线与 VWAP' });
  }
  if (holdingDays >= record.staleTradingDays && economics.netProfitPercent < record.staleProfitPercent) {
    yellow.push({ key: 'stale', label: '横盘滞涨', detail: `已持有 ${holdingDays} 个交易日，扣费后累计收益 ${economics.netProfitPercent.toFixed(2)}%，低于 ${record.staleProfitPercent.toFixed(2)}%` });
  }

  const status: HoldingStatus = red.length ? 'red' : yellow.length ? 'yellow' : 'green';
  const reasons = red.length ? red : yellow;
  return {
    status,
    reasons,
    price: quote.price,
    breakEven: economics.breakEvenPrice,
    netPercent: economics.netProfitPercent,
    patch: {
      highestPrice,
      highestAt: highestPrice > previousHighest ? now.toISOString() : record.highestAt,
      lastStatus: status,
      lastReasons: reasons.map((reason) => reason.label),
      lastPrice: quote.price,
      lastChangePercent: quote.changePercent,
      lastVwap: vwap,
      lastMa5: ma5 || undefined,
      lastMa10: ma10 || undefined,
      lastBreakEvenPrice: economics.breakEvenPrice,
      lastLowerPrice: economics.lowerPrice,
      lastMarketValue: economics.marketValue,
      lastNetProfit: economics.netProfit,
      lastNetProfitPercent: economics.netProfitPercent,
      lastHoldingDays: holdingDays,
      lastT1Available: isHoldingT1Available(record.buyDate, today),
      lastEvaluatedAt: now.toISOString(),
      lastError: minutes.length ? undefined : '分时行情不可用，VWAP 使用当日成交额/成交量计算，分钟放量未参与判断',
    },
  };
}

function isTailCheckWindow(now: Date): boolean {
  const clock = shanghaiClock(now);
  return clock >= 880 && clock <= 900;
}

export async function refreshHoldingDiagnostic(id: string, now = new Date()): Promise<HoldingRecord | null> {
  const ledger = await readHoldingsLedger();
  const record = ledger.records.find((item) => item.id === id);
  if (!record) return null;

  let patch: Partial<HoldingRecord>;
  try {
    patch = (await diagnoseHoldingRecord(record, now, isTailCheckWindow(now))).patch;
  } catch (error) {
    patch = {
      lastError: error instanceof Error ? error.message : '真实行情诊断失败',
      lastEvaluatedAt: now.toISOString(),
    };
  }

  await withHoldingsLedger((current) => {
    const target = current.records.find((item) => item.id === id);
    if (target) Object.assign(target, patch);
  });
  return (await readHoldingsLedger()).records.find((item) => item.id === id) ?? null;
}

export async function scanHoldingsDiagnostics(now = new Date(), options: { tailCheck?: boolean } = {}): Promise<HoldingScanResult> {
  const tailCheck = options.tailCheck === true;
  const ledger = await readHoldingsLedger();
  if (!ledger.records.length) {
    return { records: [], statusCounts: { green: 0, yellow: 0, red: 0 }, notified: 0, errors: [], scannedAt: new Date().toISOString() };
  }

  const updates = new Map<string, Partial<HoldingRecord>>();
  const errors: string[] = [];
  const pendingAlerts: Array<{ id: string; key: string; record: HoldingRecord; price: number; reasons: HoldingReason[]; breakEven: number; netPercent: number }> = [];

  for (const record of ledger.records) {
    try {
      const diagnosis = await diagnoseHoldingRecord(record, now, tailCheck);
      updates.set(record.id, diagnosis.patch);
      if (diagnosis.status === 'red') {
        pendingAlerts.push({
          id: record.id,
          key: diagnosis.reasons.map((reason) => reason.key).sort().join('+'),
          record,
          price: diagnosis.price,
          reasons: diagnosis.reasons,
          breakEven: diagnosis.breakEven,
          netPercent: diagnosis.netPercent,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '真实行情诊断失败';
      errors.push(`${record.name}（${record.code}）：${message}`);
      updates.set(record.id, { lastError: message, lastEvaluatedAt: now.toISOString() });
    }
  }

  let notified = 0;
  const cooldownKeys: string[] = [];
  for (const alert of pendingAlerts) {
    const key = `${alert.id}:${alert.key}`;
    if ((ledger.alertCooldowns[key] || 0) > now.getTime()) continue;
    if (await notifyRed(alert.record, alert.price, alert.reasons, alert.breakEven, alert.netPercent)) {
      notified += 1;
      cooldownKeys.push(key);
    }
  }

  await withHoldingsLedger((current) => {
    for (const record of current.records) {
      const patch = updates.get(record.id);
      if (patch) Object.assign(record, patch);
    }
    for (const key of cooldownKeys) current.alertCooldowns[key] = now.getTime() + 15 * 60_000;
    const expiry = now.getTime() - 86_400_000;
    for (const [key, time] of Object.entries(current.alertCooldowns)) if (time < expiry) delete current.alertCooldowns[key];
  });

  const records = (await readHoldingsLedger()).records;
  return {
    records,
    statusCounts: {
      green: records.filter((item) => item.lastStatus === 'green').length,
      yellow: records.filter((item) => item.lastStatus === 'yellow').length,
      red: records.filter((item) => item.lastStatus === 'red').length,
    },
    notified,
    errors,
    scannedAt: new Date().toISOString(),
  };
}

export async function scanHoldingsRisk(now = new Date()): Promise<HoldingsRiskResult> {
  const ledger = await readHoldingsLedger();
  const hits: HoldingsRiskResult['hits'] = [];
  const errors: string[] = [];
  const updates = new Map<string, Partial<HoldingRecord>>();
  for (const record of ledger.records) {
    try {
      const assessment = await getRiskAssessment(record.code, record.name);
      const tags = Array.from(new Set(assessment.risks.map((item) => item.keyword)));
      const titles = Array.from(new Set(assessment.risks.map((item) => item.title))).slice(0, 8);
      updates.set(record.id, {
        riskCheckedAt: now.toISOString(),
        riskTags: tags,
        riskTitles: titles,
        lastError: assessment.warnings.length ? `公告扫描警告：${assessment.warnings.join('；')}` : record.lastError,
      });
      if (tags.length) hits.push({ fullCode: record.fullCode, name: record.name, tags, titles });
    } catch (error) {
      const message = error instanceof Error ? error.message : '公告扫描失败';
      errors.push(`${record.name}（${record.code}）：${message}`);
      updates.set(record.id, { lastError: `公告扫描失败：${message}` });
    }
  }
  await withHoldingsLedger((current) => {
    for (const record of current.records) {
      const patch = updates.get(record.id);
      if (patch) Object.assign(record, patch);
    }
  });
  if (hits.length && isDingTalkConfigured()) {
    const content = hits.map((item) => `### ${item.name}（${item.fullCode}）\n\n- 风险标签：${item.tags.join('、')}\n- 命中标题：\n${item.titles.map((title) => `  - ${title}`).join('\n')}`).join('\n\n');
    await sendMarkdownMessage('持仓台账公告排雷', `## 持仓公告关键词命中\n\n${content}\n\n> 标题来自真实公开公告与新闻，不构成投资建议`);
  }
  return { checked: ledger.records.length, hits, errors, checkedAt: now.toISOString() };
}
