import { NextRequest, NextResponse } from 'next/server';
import { SearchClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { fetchExternalJson } from '@/lib/a-share';

interface NewsItem { title: string; snippet: string; url?: string; source?: string }
interface NewsCategory { category: string; icon: string; items: NewsItem[]; count: number }
interface NewsSummary { date: string; updateTime: string; categories: NewsCategory[]; totalItems: number; rawItems: NewsItem[] }
interface SinaRollResponse { result?: { data?: Array<{ title: string; intro?: string; summary?: string; url: string; media_name?: string }> } }
let cachedSummary: NewsSummary | null = null;
let lastFetchTime = 0;
const CACHE_DURATION = 30 * 60 * 1000;

const CATEGORY_RULES = [
  { key: 'AI赋能与制造业', icon: 'AI', keywords: ['ai', '人工智能', '大模型', '芯片', '半导体', '算力', '数据', '数字化', '智能', '机器人', '具身智能', '量子', '通信', '5g', '6g', '制造', '工业', '装备', '高端制造', '产业链'] },
  { key: '金融与货币政策', icon: '金融', keywords: ['金融', '货币', '政策', '央行', '利率', '降准', '降息', 'lpr', '监管', 'a股', '股市', '股票', '基金', '北向', '外资', '成交', '涨停', '跌停', 'ipo', '融资', '资本', '投资'] },
  { key: '国际动态', icon: '国际', keywords: ['国际', '全球', '美国', '欧洲', '日本', '地缘', '贸易', '关税', '制裁', '石油', '海运', '供应链', '美联储', '中东'] },
  { key: '基建与交通', icon: '基建', keywords: ['基建', '交通', '铁路', '高铁', '公路', '港口', '航运', '运河', '物流', '运输', '工程', '建设', '通航', '铺轨'] },
  { key: '消费与内需', icon: '消费', keywords: ['消费', '内需', '零售', '汽车', '出口', '退税', '入境', '文旅', '旅游', '餐饮', '商品'] },
  { key: '绿色发展与ESG', icon: '绿色', keywords: ['绿色', '碳', '环保', '生态', 'esg', '无废', '环境', '气候', '能源转型', '清洁能源', '核电', '新能源', '光伏', '锂电', '电池', '储能'] },
  { key: '公司与行业', icon: '公司', keywords: ['公司', '企业', '上市', '业绩', '营收', '利润', '财报', '业务', '产品', '发布', '合作'] },
  { key: '宏观政策', icon: '政策', keywords: ['政策', '国务院', '发改委', '财政', '证监会', '金融监管', '规划', '改革', '开放'] },
];

function categorizeNews(items: NewsItem[]): NewsCategory[] {
  const categorized = new Map<string, NewsItem[]>();
  const uncategorized: NewsItem[] = [];
  for (const item of items) {
    const text = `${item.title} ${item.snippet}`.toLowerCase();
    const rule = CATEGORY_RULES.find((entry) => entry.keywords.some((keyword) => text.includes(keyword)));
    if (!rule) uncategorized.push(item);
    else categorized.set(rule.key, [...(categorized.get(rule.key) || []), item]);
  }
  if (uncategorized.length) categorized.set('其他热点', uncategorized);
  return [...categorized.entries()].sort(([, left], [, right]) => right.length - left.length).map(([key, values]) => ({
    category: key,
    icon: CATEGORY_RULES.find((rule) => rule.key === key)?.icon || '新闻',
    items: values.slice(0, 8),
    count: values.length,
  }));
}

export async function GET(request: NextRequest) {
  const now = Date.now();
  if (cachedSummary && now - lastFetchTime < CACHE_DURATION) {
    return NextResponse.json({ success: true, data: cachedSummary, cached: true });
  }
  try {
    const today = new Date();
    const dateLabel = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'long' }).format(today);
    const currentPeriod = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: 'long' }).format(today);
    const client = new SearchClient(new Config(), HeaderUtils.extractForwardHeaders(request.headers));
    const searchResults = await Promise.allSettled([
      client.webSearchWithSummary(`A股 财经新闻 今日要闻 ${currentPeriod}`, 10),
      client.webSearchWithSummary(`中国经济 政策 产业 制造业 新闻 ${currentPeriod}`, 10),
      client.webSearchWithSummary(`国际财经 地缘政治 全球经济 最新 ${currentPeriod}`, 10),
      client.webSearchWithSummary(`AI 人工智能 科技 芯片 新能源 新闻 ${currentPeriod}`, 10),
      client.webSearchWithSummary(`上市公司 资本市场 金融 数据 ${currentPeriod}`, 10),
    ]);
    const allItems: NewsItem[] = [];
    const failures: string[] = [];
    for (const result of searchResults) {
      if (result.status === 'rejected') {
        failures.push(result.reason instanceof Error ? result.reason.message : '搜索请求失败');
        continue;
      }
      for (const item of result.value.web_items || []) {
        allItems.push({ title: item.title, snippet: item.snippet, url: item.url, source: item.site_name });
      }
    }
    if (!allItems.length) {
      try {
        const sina = await fetchExternalJson<SinaRollResponse>('https://feed.mix.sina.com.cn/api/roll/get?pageid=153&lid=2515&k=&num=50&page=1', { label: '新浪财经滚动新闻', timeoutMs: 10_000, retries: 1 });
        for (const item of sina.result?.data || []) {
          allItems.push({ title: item.title, snippet: item.intro || item.summary || item.title, url: item.url, source: item.media_name || '新浪财经' });
        }
      } catch (error) {
        failures.push(error instanceof Error ? error.message : '新浪新闻源请求失败');
      }
    }
    const seen = new Set<string>();
    const uniqueItems = allItems.filter((item) => {
      const key = item.title.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!uniqueItems.length) throw new Error(failures.length ? `新闻搜索失败：${failures.join('；')}` : '新闻搜索未返回可验证的结果');
    const result: NewsSummary = {
      date: dateLabel,
      updateTime: new Date().toISOString(),
      categories: categorizeNews(uniqueItems),
      totalItems: uniqueItems.length,
      rawItems: uniqueItems.slice(0, 50),
    };
    cachedSummary = result;
    lastFetchTime = now;
    return NextResponse.json({ success: true, data: result, searchWarnings: failures });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '新闻搜索失败，请稍后重试' }, { status: 502 });
  }
}
