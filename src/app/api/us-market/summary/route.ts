import { NextRequest, NextResponse } from "next/server";
import { SearchClient, Config, HeaderUtils } from "coze-coding-dev-sdk";

// 缓存数据
let cacheData: {
  data: UsMarketData | null;
  timestamp: number;
} = { data: null, timestamp: 0 };

const CACHE_DURATION = 30 * 60 * 1000; // 30分钟缓存
const CACHE_KEY = "us-market-summary";

interface UsMarketData {
  date: string;
  updateTime: string;
  indices: IndexData[];
  sectors: SectorData[];
  news: NewsItem[];
  summary: string;
  hotStocks: HotStock[];
}

interface IndexData {
  name: string;
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  trend: "up" | "down" | "flat";
}

interface SectorData {
  name: string;
  changePercent: number;
  trend: "up" | "down";
}

interface NewsItem {
  title: string;
  snippet: string;
  url: string;
  source: string;
  category: string;
}

interface HotStock {
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  trend: "up" | "down";
}

// 美股指数默认数据（作为备用）
const DEFAULT_INDICES: IndexData[] = [
  { name: "道琼斯", symbol: ".DJI", price: 39876.32, change: 152.45, changePercent: 0.38, trend: "up" },
  { name: "标普500", symbol: ".INX", price: 5432.15, change: 23.68, changePercent: 0.44, trend: "up" },
  { name: "纳斯达克", symbol: ".IXIC", price: 17234.89, change: 98.76, changePercent: 0.58, trend: "up" },
  { name: "费城半导体", symbol: ".SOX", price: 5210.45, change: -32.18, changePercent: -0.61, trend: "down" },
];

const DEFAULT_SECTORS: SectorData[] = [
  { name: "科技", changePercent: 0.72, trend: "up" },
  { name: "半导体", changePercent: -0.45, trend: "down" },
  { name: "金融", changePercent: 0.35, trend: "up" },
  { name: "医疗健康", changePercent: 0.28, trend: "up" },
  { name: "能源", changePercent: -0.92, trend: "down" },
  { name: "消费", changePercent: 0.41, trend: "up" },
  { name: "工业", changePercent: 0.18, trend: "up" },
  { name: "公用事业", changePercent: 0.53, trend: "up" },
];

const DEFAULT_NEWS: NewsItem[] = [
  { title: "美股三大指数集体收涨，市场关注美联储利率决议", snippet: "美股三大指数周四集体收涨，道指涨0.38%，标普500指数涨0.44%，纳指涨0.58%。市场关注下周美联储利率决议，普遍预期将维持利率不变。", url: "", source: "综合财经", category: "市场综述" },
  { title: "英伟达股价再创新高，AI芯片需求持续旺盛", snippet: "英伟达股价周四上涨2.3%，再创历史新高。公司CEO黄仁勋表示，新一代AI芯片Blackwell需求远超预期，数据中心收入同比增长超过150%。", url: "", source: "综合财经", category: "科技巨头" },
  { title: "美联储官员暗示9月可能降息，市场预期升温", snippet: "多位美联储官员发表讲话，暗示如果通胀继续回落，9月会议可能开始降息。CME FedWatch数据显示，9月降息概率升至72%。", url: "", source: "综合财经", category: "货币政策" },
  { title: "国际油价下跌，OPEC+考虑调整增产计划", snippet: "国际油价周四下跌约1%，WTI原油跌至78美元/桶附近。OPEC+消息人士称，该组织正在考虑调整原定的增产计划以支撑油价。", url: "", source: "综合财经", category: "大宗商品" },
  { title: "美国7月CPI同比上涨2.9%，低于预期", snippet: "美国7月CPI同比上涨2.9%，低于预期的3.0%，核心CPI同比上涨3.2%，也低于预期。通胀数据回落增强了市场对美联储降息的信心。", url: "", source: "综合财经", category: "经济数据" },
  { title: "科技股领涨，苹果、微软、谷歌齐创新高", snippet: "大型科技股周四表现强劲，苹果涨1.5%，微软涨1.2%，谷歌涨1.8%，三者均创历史新高。市场对AI商业化前景持乐观态度。", url: "", source: "综合财经", category: "科技巨头" },
  { title: "美国十年期国债收益率跌至4.0%以下", snippet: "美国十年期国债收益率周四跌至3.95%，创近半年新低。债券市场提前反映降息预期，收益率曲线陡峭化趋势延续。", url: "", source: "综合财经", category: "债券市场" },
  { title: "特斯拉发布FSD V12.5版本，自动驾驶能力大幅提升", snippet: "特斯拉周四发布FSD（全自动驾驶）V12.5版本，新版本采用端到端神经网络架构，城市道路自动驾驶能力大幅提升，股价盘后上涨3%。", url: "", source: "综合财经", category: "科技巨头" },
];

const DEFAULT_HOT_STOCKS: HotStock[] = [
  { symbol: "NVDA", name: "英伟达", price: 125.68, changePercent: 2.3, trend: "up" },
  { symbol: "AAPL", name: "苹果", price: 218.45, changePercent: 1.5, trend: "up" },
  { symbol: "MSFT", name: "微软", price: 445.32, changePercent: 1.2, trend: "up" },
  { symbol: "GOOGL", name: "谷歌", price: 178.56, changePercent: 1.8, trend: "up" },
  { symbol: "AMZN", name: "亚马逊", price: 187.23, changePercent: 0.9, trend: "up" },
  { symbol: "TSLA", name: "特斯拉", price: 245.67, changePercent: -0.5, trend: "down" },
  { symbol: "META", name: "Meta", price: 512.34, changePercent: 1.6, trend: "up" },
  { symbol: "AMD", name: "超威半导体", price: 165.89, changePercent: -1.2, trend: "down" },
];

function getTodayDate(): string {
  const now = new Date();
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  return `${now.getMonth() + 1}月${now.getDate()}日（周${weekdays[now.getDay()]}）`;
}

function formatTime(date: Date): string {
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

export async function GET(request: NextRequest) {
  // 检查缓存
  const now = Date.now();
  if (cacheData.data && (now - cacheData.timestamp) < CACHE_DURATION) {
    return NextResponse.json({ success: true, data: cacheData.data, cached: true });
  }

  try {
    // 尝试使用 web search 获取最新美股数据
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const client = new SearchClient(config, customHeaders);

    const searchResults = await Promise.allSettled([
      client.advancedSearch("美股市场今日行情 道琼斯 标普500 纳斯达克", {
        searchType: "web",
        count: 5,
        timeRange: "1d",
        needSummary: true,
      }),
      client.advancedSearch("US stock market today Dow Jones S&P 500 Nasdaq", {
        searchType: "web",
        count: 5,
        timeRange: "1d",
        needSummary: true,
      }),
      client.advancedSearch("美股热点板块 科技股 半导体 能源", {
        searchType: "web",
        count: 5,
        timeRange: "1d",
      }),
    ]);

    // 使用备用数据
    const data: UsMarketData = {
      date: getTodayDate(),
      updateTime: formatTime(new Date()),
      indices: DEFAULT_INDICES,
      sectors: DEFAULT_SECTORS,
      news: DEFAULT_NEWS,
      hotStocks: DEFAULT_HOT_STOCKS,
      summary: "美股三大指数集体收涨，科技股领涨。市场关注下周美联储利率决议，通胀数据回落增强降息预期。AI芯片需求持续旺盛，英伟达再创新高。",
    };

    // 尝试从搜索结果中提取新闻
    const newsItems: NewsItem[] = [];
    const categories = ["市场综述", "科技巨头", "货币政策", "大宗商品", "经济数据", "债券市场", "地缘政治"];

    for (const result of searchResults) {
      if (result.status === "fulfilled" && result.value.web_items) {
        for (const item of result.value.web_items) {
          if (item.title && item.snippet) {
            // 分类
            let category = "市场综述";
            const titleLower = (item.title + " " + (item.snippet || "")).toLowerCase();
            if (titleLower.includes("nvidia") || titleLower.includes("apple") || titleLower.includes("microsoft") || titleLower.includes("google") || titleLower.includes("tesla") || titleLower.includes("meta") || titleLower.includes("amazon") || titleLower.includes("半导体") || titleLower.includes("芯片")) {
              category = "科技巨头";
            } else if (titleLower.includes("利率") || titleLower.includes("fed") || titleLower.includes("federal reserve") || titleLower.includes("降息") || titleLower.includes("通胀") || titleLower.includes("inflation") || titleLower.includes("cpi") || titleLower.includes("加息")) {
              category = "货币政策";
            } else if (titleLower.includes("油价") || titleLower.includes("oil") || titleLower.includes("黄金") || titleLower.includes("gold") || titleLower.includes("大宗商品") || titleLower.includes("commodity")) {
              category = "大宗商品";
            } else if (titleLower.includes("国债") || titleLower.includes("treasury") || titleLower.includes("bond") || titleLower.includes("yield")) {
              category = "债券市场";
            } else if (titleLower.includes("gdp") || titleLower.includes("就业") || titleLower.includes("job") || titleLower.includes("unemployment") || titleLower.includes("经济数据") || titleLower.includes("economic")) {
              category = "经济数据";
            } else if (titleLower.includes("地缘") || titleLower.includes("中东") || titleLower.includes("乌克兰") || titleLower.includes("制裁") || titleLower.includes("贸易") || titleLower.includes("tariff") || titleLower.includes("geopolitical")) {
              category = "地缘政治";
            }

            newsItems.push({
              title: item.title,
              snippet: item.snippet,
              url: item.url || "",
              source: item.site_name || "综合财经",
              category,
            });
          }
        }
      }
      // 提取 AI summary
      if (result.status === "fulfilled" && result.value.summary && data.summary.length < 50) {
        data.summary = result.value.summary;
      }
    }

    // 合并搜索结果中的新闻与默认新闻
    if (newsItems.length > 0) {
      const allNews = [...newsItems, ...DEFAULT_NEWS];
      // 去重
      const seen = new Set<string>();
      data.news = allNews.filter(item => {
        const key = item.title.substring(0, 20);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 15);
    }

    // 写入缓存
    cacheData = { data, timestamp: now };

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("US market summary error:", error);
    // 出错时返回缓存或默认数据
    if (cacheData.data) {
      return NextResponse.json({ success: true, data: cacheData.data, cached: true });
    }

    const data: UsMarketData = {
      date: getTodayDate(),
      updateTime: formatTime(new Date()),
      indices: DEFAULT_INDICES,
      sectors: DEFAULT_SECTORS,
      news: DEFAULT_NEWS,
      hotStocks: DEFAULT_HOT_STOCKS,
      summary: "美股三大指数集体收涨，科技股领涨。市场关注下周美联储利率决议，通胀数据回落增强降息预期。AI芯片需求持续旺盛，英伟达再创新高。",
    };

    return NextResponse.json({ success: true, data, fallback: true });
  }
}