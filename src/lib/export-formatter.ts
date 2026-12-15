export interface ExportBundle {
  markdown: string;
  csv: string;
}

export interface QuantScanExportStock {
  code: string;
  name: string;
  price: number;
  changePercent: number;
  turnoverRate: number;
  volumeRatio: number;
  qualityScore?: number;
  qualityLabels?: string[];
  riskTags?: string[];
  riskStatus?: 'unchecked' | 'checked' | 'error';
  riskError?: string;
}

export interface QuantScanExportInput {
  stocks: QuantScanExportStock[];
  strategyName: string;
  modeLabel: string;
  priceBandLabel: string;
  sentimentLabel: string;
  scanned?: number;
  candidates?: number;
  generatedAt?: Date;
}

export interface StrategyTrackerExportRecord {
  strategyName: string;
  code: string;
  name: string;
  entryDate: string;
  entryPrice: number;
  industry?: string;
  entrySentiment?: 'red' | 'yellow' | 'green';
  entryChangePercent?: number;
  entryTurnoverRate?: number;
  qualityScore?: number;
  t1HighReturn?: number;
  t1Return?: number;
  t3Return?: number;
  t5Return?: number;
  maxProfit3?: number;
  maxDrawdown3?: number;
  disciplineOutcome?: string;
  lastError?: string;
}

export interface StrategyTrackerExportSummary {
  strategyName: string;
  samples: number;
  t1HighWinRate: number | null;
  t3WinRate: number | null;
  averageMaxProfit3: number | null;
  averageMaxDrawdown3: number | null;
}

export interface StrategyTrackerExportInput {
  records: StrategyTrackerExportRecord[];
  summaries: StrategyTrackerExportSummary[];
  strategyLabel: string;
  sentimentLabel: string;
  priceBandLabel: string;
  sortLabel: string;
  generatedAt?: Date;
}

export interface HoldingExportRecord {
  code: string;
  name: string;
  costMode: 'account' | 'trade';
  costPrice: number;
  quantity: number;
  lowerPrice?: number;
  lastPrice?: number;
  lastChangePercent?: number;
  lastBreakEvenPrice?: number;
  lastLowerPrice?: number;
  lastNetProfit?: number;
  lastNetProfitPercent?: number;
  lastMa5?: number;
  lastMa10?: number;
  lastVwap?: number;
  lastHoldingDays?: number;
  lastT1Available?: boolean;
  lastStatus?: 'green' | 'yellow' | 'red';
  lastReasons?: string[];
  lastError?: string;
}

export interface HoldingExportSummary {
  totalMarketValue: number;
  totalNetProfit: number;
  green: number;
  yellow: number;
  red: number;
  unpriced: number;
}

export interface HoldingsSnapshotExportInput {
  records: HoldingExportRecord[];
  summary: HoldingExportSummary;
  generatedAt?: Date;
}

const SENTIMENT_NAMES: Record<string, string> = { red: '红灯', yellow: '黄灯', green: '绿灯' };
const STATUS_NAMES: Record<string, string> = { green: '状态正常', yellow: '偏弱观察', red: '阈值触发' };

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function shanghaiParts(date: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

export function formatExportDateTime(date = new Date()): string {
  const parts = shanghaiParts(date);
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export function exportFileStamp(date = new Date(), withTime = true): string {
  const parts = shanghaiParts(date);
  const datePart = `${parts.year}${parts.month}${parts.day}`;
  return withTime ? `${datePart}-${parts.hour}${parts.minute}` : datePart;
}

function text(value: unknown, fallback = '--'): string {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value);
}

function numeric(value: unknown, digits = 2, fallback = '--'): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : fallback;
}

function integer(value: unknown, fallback = '--'): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(Math.round(value)) : fallback;
}

function percent(value: unknown, fallback = '--'): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? `${value > 0 ? '+' : ''}${value.toFixed(2)}%`
    : fallback;
}

function joinValues(values?: string[]): string {
  return values && values.length ? values.join('、') : '--';
}

function markdownCell(value: unknown): string {
  return text(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function csvCell(value: unknown): string {
  const raw = text(value, '');
  return /[",\r\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
}

function buildMarkdown(
  title: string,
  metadata: Array<[string, string]>,
  headers: string[],
  rows: string[][],
): string {
  const meta = metadata.map(([label, value]) => `- ${label}：${markdownCell(value)}`).join('\n');
  const header = `| ${headers.map(markdownCell).join(' | ')} |`;
  const divider = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => `| ${row.map(markdownCell).join(' | ')} |`).join('\n');
  return `### ${title}\n\n${meta}\n\n${header}\n${divider}${body ? `\n${body}` : ''}`;
}

function buildCsv(
  metadata: Array<[string, string]>,
  headers: string[],
  rows: string[][],
): string {
  const lines: string[] = [];
  metadata.forEach(([label, value]) => lines.push([`# ${label}`, value].map(csvCell).join(',')));
  lines.push('');
  lines.push(headers.map(csvCell).join(','));
  rows.forEach((row) => lines.push(row.map(csvCell).join(',')));
  return `${lines.join('\r\n')}\r\n`;
}

function riskText(stock: QuantScanExportStock): string {
  if (stock.riskStatus === 'error') return `排雷失败：${stock.riskError || '公开材料抓取失败'}`;
  if (stock.riskStatus === 'checked') return stock.riskTags?.length ? stock.riskTags.join('、') : '未命中高危关键词';
  return '未检查';
}

export function formatQuantScanExport(input: QuantScanExportInput): ExportBundle {
  const generatedAt = input.generatedAt ?? new Date();
  const metadata: Array<[string, string]> = [
    ['导出时间', formatExportDateTime(generatedAt)],
    ['策略名称', input.strategyName],
    ['档位', input.modeLabel],
    ['价格带', input.priceBandLabel],
    ['大盘情绪', input.sentimentLabel],
  ];
  if (typeof input.scanned === 'number') metadata.push(['全市场扫描', `${input.scanned} 只`]);
  if (typeof input.candidates === 'number') metadata.push(['快照初筛', `${input.candidates} 只`]);
  metadata.push(['导出数量', `${input.stocks.length} 只`]);
  const headers = ['代码', '名称', '现价', '涨跌幅', '换手率', '量比', '综合评分', '质量标签', '公告关键词状态'];
  const rows = input.stocks.map((stock) => [
    stock.code, stock.name, numeric(stock.price), percent(stock.changePercent), percent(stock.turnoverRate),
    numeric(stock.volumeRatio), integer(stock.qualityScore), joinValues(stock.qualityLabels), riskText(stock),
  ]);
  return {
    markdown: buildMarkdown('选股扫描结果', metadata, headers, rows),
    csv: buildCsv(metadata, headers, rows),
  };
}

export function formatStrategyTrackerExport(input: StrategyTrackerExportInput): ExportBundle {
  const generatedAt = input.generatedAt ?? new Date();
  const metadata: Array<[string, string]> = [
    ['导出时间', formatExportDateTime(generatedAt)],
    ['当前策略筛选', input.strategyLabel],
    ['大盘情绪筛选', input.sentimentLabel],
    ['价格带筛选', input.priceBandLabel],
    ['当前排序', input.sortLabel],
    ['当前样本', `${input.records.length} 条`],
  ];
  input.summaries.forEach((summary) => {
    metadata.push(['分组统计', [
      summary.strategyName,
      `样本 ${summary.samples}`,
      `T+1 冲高率 ${percent(summary.t1HighWinRate, '待结算')}`,
      `T+3 胜率 ${percent(summary.t3WinRate, '待结算')}`,
      `平均最大浮盈 ${percent(summary.averageMaxProfit3, '待结算')}`,
      `平均最大回撤 ${percent(summary.averageMaxDrawdown3, '待结算')}`,
    ].join('｜')]);
  });
  const headers = ['策略', '代码', '名称', '入选日', '入选价', '行业', '大盘情绪', '入选涨跌', '入选换手', '入选评分', 'T+1 最高', 'T+1 收盘', 'T+3 收盘', 'T+5 收盘', '3日最大浮盈', '3日最大回撤', '模拟结局'];
  const rows = input.records.map((record) => [
    record.strategyName, record.code, record.name, record.entryDate, numeric(record.entryPrice, 2),
    text(record.industry), record.entrySentiment ? SENTIMENT_NAMES[record.entrySentiment] || record.entrySentiment : '未记录',
    percent(record.entryChangePercent, '待回补'), percent(record.entryTurnoverRate, '待回补'), integer(record.qualityScore, '未记录'),
    percent(record.t1HighReturn), percent(record.t1Return), percent(record.t3Return), percent(record.t5Return),
    percent(record.maxProfit3), percent(record.maxDrawdown3), text(record.disciplineOutcome || record.lastError, '待结算'),
  ]);
  return {
    markdown: buildMarkdown('策略追踪复盘', metadata, headers, rows),
    csv: buildCsv(metadata, headers, rows),
  };
}

export function formatHoldingsSnapshotExport(input: HoldingsSnapshotExportInput): ExportBundle {
  const generatedAt = input.generatedAt ?? new Date();
  const metadata: Array<[string, string]> = [
    ['导出时间', formatExportDateTime(generatedAt)],
    ['持仓标的', `${input.records.length} 只`],
    ['总持仓市值', numeric(input.summary.totalMarketValue)],
    ['总扣费后净盈亏', numeric(input.summary.totalNetProfit)],
    ['状态统计', `绿色正常 ${input.summary.green}｜黄色观察 ${input.summary.yellow}｜红色触发 ${input.summary.red}｜待诊断 ${input.summary.unpriced}`],
  ];
  const headers = ['代码', '名称', '成本模式', '成本价', '保本价', '持仓股数', '现价', '当日涨跌', '扣费后净盈亏', '净盈亏比例', '下限价', 'MA5', 'MA10', 'VWAP', '持有交易日', 'T+1 状态', '状态灯', '触发标签'];
  const rows = input.records.map((record) => [
    record.code, record.name, record.costMode === 'account' ? '账户综合成本' : '原始成交价',
    numeric(record.costPrice, 3), numeric(record.lastBreakEvenPrice, 3), integer(record.quantity),
    numeric(record.lastPrice, 3), percent(record.lastChangePercent), numeric(record.lastNetProfit),
    percent(record.lastNetProfitPercent), numeric(record.lastLowerPrice ?? record.lowerPrice, 3),
    numeric(record.lastMa5, 3), numeric(record.lastMa10, 3), numeric(record.lastVwap, 3),
    integer(record.lastHoldingDays, '待诊断'),
    record.lastT1Available === true ? '可用' : record.lastT1Available === false ? '未可用' : '待诊断',
    record.lastStatus ? STATUS_NAMES[record.lastStatus] || record.lastStatus : '待诊断',
    joinValues(record.lastReasons?.length ? record.lastReasons : record.lastError ? [record.lastError] : []),
  ]);
  return {
    markdown: buildMarkdown('持仓台账快照', metadata, headers, rows),
    csv: buildCsv(metadata, headers, rows),
  };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 局域网 http 或浏览器权限受限时继续走 textarea 降级。
    }
  }
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  if (typeof document === 'undefined') return;
  const isCsv = mimeType.toLowerCase().includes('csv') || filename.toLowerCase().endsWith('.csv');
  const body = isCsv && !content.startsWith('\uFEFF') ? `\uFEFF${content}` : content;
  const blob = new Blob([body], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
