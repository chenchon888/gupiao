import { Config, HeaderUtils, SearchClient } from 'coze-coding-dev-sdk';
import { fetchExternal, fetchExternalText, shanghaiDateKey } from '@/lib/a-share';
import { getNotifyConfig, consumeDeepSeekQuota } from '@/lib/notify-config';

export interface PublicMaterial {
  title: string;
  url?: string;
  snippet?: string;
  site_name?: string;
  publish_time?: string;
}

export interface RiskMatch {
  tag: string;
  keyword: string;
  title: string;
  url?: string;
  source?: string;
}

export interface PublicMaterialResult {
  items: PublicMaterial[];
  matches: RiskMatch[];
  warnings: string[];
  message: string;
}

const RISK_RULES = [
  { tag: '减持风险', pattern: /减持/ },
  { tag: '业绩预亏/亏损', pattern: /预亏|亏损/ },
  { tag: '立案调查', pattern: /立案/ },
  { tag: '监管问询', pattern: /问询函/ },
  { tag: '诉讼风险', pattern: /诉讼/ },
  { tag: '限售解禁', pattern: /解禁/ },
  { tag: '股权质押（比例需核查）', pattern: /高比例质押|质押/ },
  { tag: '业绩下滑', pattern: /业绩下滑|净利润.*(?:下降|下滑)|业绩.*(?:下降|下滑)/ },
  { tag: '退市风险', pattern: /退市风险/ },
] as const;

function cleanText(value: string): string {
  return value.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&amp;|&quot;|&#39;/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchEastmoneyAnnouncements(code: string): Promise<PublicMaterial[]> {
  const response = await fetchExternal(`https://np-anotice-stock.eastmoney.com/api/security/ann?sr=-1&page_size=30&page_index=1&ann_type=A&client_source=web&stock_list=${code}`, {
    label: '东方财富公告', timeoutMs: 12000, retries: 1, throttle: false,
    headers: { Referer: 'https://data.eastmoney.com/' },
  });
  const payload = await response.json() as { data?: { list?: Array<{ title?: string; notice_date?: string; art_code?: string }> } };
  return (payload.data?.list || []).filter((item) => item.title).slice(0, 20).map((item) => ({
    title: cleanText(item.title || ''),
    url: item.art_code ? `https://data.eastmoney.com/notices/detail/${code}/${item.art_code}.html` : undefined,
    publish_time: item.notice_date?.slice(0, 10),
    site_name: '东方财富公告',
  }));
}

async function fetchSinaAnnouncements(code: string): Promise<PublicMaterial[]> {
  const html = await fetchExternalText(`https://vip.stock.finance.sina.com.cn/corp/go.php/vCB_AllBulletin/stockid/${code}.phtml`, {
    label: '新浪财经公告', timeoutMs: 12000, retries: 1, throttle: false,
    headers: { Referer: 'https://finance.sina.com.cn/' },
  }, 'gb18030');
  const items: PublicMaterial[] = [];
  const pattern = /<a[^>]+href=["']([^"']*vCB_AllBulletinDetail[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) && items.length < 20) {
    const title = cleanText(match[2]);
    if (!title) continue;
    const href = match[1].startsWith('http') ? match[1] : `https://vip.stock.finance.sina.com.cn${match[1].startsWith('/') ? '' : '/'}${match[1]}`;
    const context = html.slice(match.index, match.index + 500);
    const date = context.match(/20\d{2}-\d{2}-\d{2}/)?.[0];
    items.push({ title, url: href, publish_time: date, site_name: '新浪财经公告' });
  }
  return items;
}

async function searchPublicNews(name: string, code: string, headers: Headers): Promise<PublicMaterial[]> {
  const client = new SearchClient(new Config({ timeout: 15000 }), HeaderUtils.extractForwardHeaders(headers));
  const response = await client.advancedSearch(`${name} ${code} 公告 减持 预亏 立案 问询 诉讼 解禁 质押 业绩`, {
    count: 10, timeRange: '3m', needContent: false, needSummary: false,
  });
  return (response.web_items || []).filter((item) => item.title).slice(0, 10).map((item) => ({
    title: item.title, url: item.url, snippet: item.snippet?.slice(0, 500), site_name: item.site_name || '公开新闻检索', publish_time: item.publish_time,
  }));
}

export function scanRiskTitles(items: PublicMaterial[]): RiskMatch[] {
  const matches: RiskMatch[] = [];
  for (const item of items) {
    for (const rule of RISK_RULES) {
      if (rule.pattern.test(item.title)) matches.push({ tag: rule.tag, keyword: item.title.match(rule.pattern)?.[0] || rule.tag, title: item.title, url: item.url, source: item.site_name });
    }
  }
  return matches;
}

export async function fetchPublicMaterials(code: string, name: string, headers: Headers): Promise<PublicMaterialResult> {
  const [eastmoney, sina, search] = await Promise.allSettled([
    fetchEastmoneyAnnouncements(code), fetchSinaAnnouncements(code), searchPublicNews(name, code, headers),
  ]);
  const warnings: string[] = [];
  const groups = [eastmoney, sina, search];
  const labels = ['东方财富公告', '新浪财经公告', '公开新闻检索'];
  groups.forEach((result, index) => {
    if (result.status === 'rejected') warnings.push(`${labels[index]}不可用：${result.reason instanceof Error ? result.reason.message : '请求失败'}`);
  });
  const seen = new Set<string>();
  const items = groups.flatMap((result) => result.status === 'fulfilled' ? result.value : []).filter((item) => {
    const key = item.title.replace(/\s/g, '');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 30);
  const matches = scanRiskTitles(items);
  const message = items.length === 0
    ? '双源均未取得近期新公告或新闻；请通过交易所页面人工复核，本次不生成推测性风险结论。'
    : matches.length === 0
      ? `已取得 ${items.length} 条真实公开材料，标题未命中内置高危关键词；这不代表不存在风险。`
      : `真实标题命中 ${matches.length} 条风险线索，请打开原始公告核实上下文。`;
  return { items, matches, warnings, message };
}

export function normalizeDeepSeekBaseUrl(value?: string): string {
  const raw = (value || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
  return raw.replace(/\/(?:v1|chat\/completions)$/i, '').replace(/\/v1$/i, '');
}

export function deepSeekChatUrl(value?: string): string {
  return `${normalizeDeepSeekBaseUrl(value)}/v1/chat/completions`;
}

export function normalizeModelOutput(value: string): string {
  const stripped = value.trim().replace(/^```(?:json|markdown|text)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!stripped) return '';
  try {
    const parsed = JSON.parse(stripped) as unknown;
    if (Array.isArray(parsed)) return parsed.map((item, index) => `${index + 1}. ${typeof item === 'string' ? item : JSON.stringify(item)}`).join('\n');
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      for (const key of ['risks', 'summary', 'content']) {
        const entry = record[key];
        if (Array.isArray(entry)) return entry.map((item, index) => `${index + 1}. ${typeof item === 'string' ? item : JSON.stringify(item)}`).join('\n');
        if (typeof entry === 'string') return entry;
      }
    }
  } catch { /* 模型可返回普通文本，不把格式变化视为服务错误。 */ }
  return stripped;
}

export function mapDeepSeekError(status: number, detail = ''): string {
  if (status === 401) return '密钥无效或无权限（401），请检查 DeepSeek API Key';
  if (status === 402) return '账户余额不足（402），请检查 DeepSeek 账户余额';
  if (status === 403) return '访问被拒绝（403），请检查账户权限或 Base URL';
  if (status === 404) return '接口或模型不存在（404），请检查 Base URL 是否只需填写到域名或 /v1';
  if (status === 429) return '请求过于频繁（429），请稍后重试';
  return `DeepSeek 返回 HTTP ${status}${detail ? `：${detail.slice(0, 180)}` : ''}`;
}

export function mapDeepSeekException(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return '网络超时（25 秒），请检查 Base URL 与网络连接';
  return `DeepSeek 网络请求失败：${message}`;
}

function messagesFor(code: string, name: string, items: PublicMaterial[], concise: boolean) {
  const material = items.map((item, index) => `${index + 1}. ${item.title}\n来源：${item.site_name || '公开网页'} ${item.publish_time || ''}\n摘要：${item.snippet || '无'}\n链接：${item.url || '无'}`).join('\n\n');
  return [
    { role: 'system', content: `你是证券公开信息风险整理助手。只能依据材料提炼事实风险。${concise ? '最多输出2行，每行不超过45字。' : '输出恰好3条简短风险点。'}优先排查减持、预亏、经营暴雷、蹭概念无实绩。材料不足写“现有材料未证实”，不得编造，不得输出买卖建议、目标价、仓位建议或涨跌预测。` },
    { role: 'user', content: `整理 ${name}（${code}）的风险。仅使用：\n${material}` },
  ];
}

export async function requestDeepSeekSummary(code: string, name: string, items: PublicMaterial[], concise = false, automatic = false): Promise<string> {
  const config = getNotifyConfig();
  if (!config.deepSeekKey) throw new Error('未配置 DeepSeek Key');
  if (items.length === 0) throw new Error('无近期新公告，未调用模型');
  if (automatic) {
    if (!config.deepSeekAutoEnabled) throw new Error('自动排雷开关未开启');
    const quota = await consumeDeepSeekQuota();
    if (!quota.allowed) throw new Error(`今日自动排雷额度已用完（${quota.used}/${quota.limit}）`);
  }
  let response: Response;
  try {
    response = await fetch(deepSeekChatUrl(config.deepSeekBaseUrl), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.deepSeekKey}` },
      body: JSON.stringify({ model: 'deepseek-chat', stream: false, temperature: 0.1, max_tokens: concise ? 180 : 500, messages: messagesFor(code, name, items, concise) }),
      signal: AbortSignal.timeout(25000), cache: 'no-store',
    });
  } catch (error) { throw new Error(mapDeepSeekException(error)); }
  if (!response.ok) throw new Error(mapDeepSeekError(response.status, await response.text()));
  const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const content = normalizeModelOutput(payload.choices?.[0]?.message?.content || '');
  if (!content) throw new Error('模型返回为空');
  return content;
}

export async function getAutomaticRiskSummary(code: string, name: string): Promise<string> {
  const materials = await fetchPublicMaterials(code, name, new Headers());
  if (!materials.items.length) return '';
  return requestDeepSeekSummary(code, name, materials.items.slice(0, 10), true, true);
}

export async function getRiskAssessment(code: string, name: string, headers = new Headers()) {
  const result = await fetchPublicMaterials(code, name, headers);
  return {
    materials: result.items.map((item) => ({ title: item.title, url: item.url || '', snippet: item.snippet, source: item.site_name || '公开材料', date: item.publish_time })),
    risks: result.matches.map((match) => ({ keyword: match.tag, title: match.title, url: match.url || '', source: match.source || '公开材料' })),
    warnings: result.warnings,
    localMessage: result.message,
    deepSeekConfigured: Boolean(getNotifyConfig().deepSeekKey),
  };
}

export async function streamDeepSeekRiskSummary(
  assessment: { materials: Array<{ title: string; url: string; snippet?: string; source: string; date?: string }> },
  code: string,
  name: string,
  callbacks: { onDelta: (text: string) => void },
): Promise<void> {
  const config = getNotifyConfig();
  if (!config.deepSeekKey) throw new Error('未配置 DeepSeek Key');
  const items: PublicMaterial[] = assessment.materials.map((item) => ({ title: item.title, url: item.url, snippet: item.snippet, site_name: item.source, publish_time: item.date }));
  let response: Response;
  try {
    response = await fetch(deepSeekChatUrl(config.deepSeekBaseUrl), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.deepSeekKey}` },
      body: JSON.stringify({ model: 'deepseek-chat', stream: true, temperature: 0.1, max_tokens: 500, messages: messagesFor(code, name, items, false) }),
      signal: AbortSignal.timeout(25000), cache: 'no-store',
    });
  } catch (error) { throw new Error(mapDeepSeekException(error)); }
  if (!response.ok) throw new Error(mapDeepSeekError(response.status, await response.text()));
  if (!response.body) throw new Error('DeepSeek 未返回流式响应');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let raw = '';
  let fencedEmitted = false;
  const consume = (payload: string): void => {
    if (payload.trim() === '[DONE]') return;
    try {
      const parsed = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: string } }> };
      const delta = parsed.choices?.[0]?.delta?.content || '';
      if (!delta) return;
      raw += delta;
      const trimmed = raw.trimStart();
      const mightBeFence = raw.length < 4 && '`'.startsWith(raw.trim());
      if (trimmed.startsWith('```')) {
        if (/```\s*$/.test(trimmed.slice(3)) && !fencedEmitted) {
          callbacks.onDelta(normalizeModelOutput(raw));
          fencedEmitted = true;
        }
      } else if (!mightBeFence) callbacks.onDelta(delta);
    } catch { /* 忽略不完整的 SSE JSON，下一数据块继续拼接。 */ }
  };
  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, '\n');
    let boundary = buffer.indexOf('\n\n');
    while (boundary >= 0) {
      const block = buffer.slice(0, boundary); buffer = buffer.slice(boundary + 2);
      for (const line of block.split('\n')) if (line.startsWith('data:')) consume(line.slice(5).trimStart());
      boundary = buffer.indexOf('\n\n');
    }
    if (done) break;
  }
  if (raw.trim() && !fencedEmitted && raw.trimStart().startsWith('```')) callbacks.onDelta(normalizeModelOutput(raw));
}

export async function testDeepSeekConnection(override?: { key?: string; baseUrl?: string }): Promise<{ success: boolean; message: string; endpoint: string; model: string }> {
  const config = getNotifyConfig();
  const key = override?.key?.trim() || config.deepSeekKey;
  const endpoint = deepSeekChatUrl(override?.baseUrl || config.deepSeekBaseUrl);
  if (!key) return { success: false, message: '未配置 Key，请先输入或保存 DeepSeek API Key', endpoint, model: 'deepseek-chat' };
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: 'deepseek-chat', stream: false, temperature: 0, max_tokens: 8, messages: [{ role: 'user', content: '仅回复：连接正常' }] }),
      signal: AbortSignal.timeout(25000), cache: 'no-store',
    });
  } catch (error) { return { success: false, message: mapDeepSeekException(error), endpoint, model: 'deepseek-chat' }; }
  if (!response.ok) return { success: false, message: mapDeepSeekError(response.status, await response.text()), endpoint, model: 'deepseek-chat' };
  try {
    const raw = (await response.text()).replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const payload = JSON.parse(raw) as { choices?: unknown[] };
    if (!payload.choices?.length) return { success: false, message: '接口已响应，但模型返回结构无效', endpoint, model: 'deepseek-chat' };
    return { success: true, message: 'DeepSeek 连通成功，deepseek-chat 模型可用', endpoint, model: 'deepseek-chat' };
  } catch {
    return { success: false, message: '接口已响应，但返回内容不是有效的 OpenAI 兼容 JSON', endpoint, model: 'deepseek-chat' };
  }
}

export function deepSeekUsageToday(): { date: string } { return { date: shanghaiDateKey() }; }
