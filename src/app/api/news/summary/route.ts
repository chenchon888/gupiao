import { NextRequest, NextResponse } from 'next/server';
import { SearchClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';

// 缓存新闻摘要（减少重复请求）
let cachedSummary: any = null;
let lastFetchTime = 0;
const CACHE_DURATION = 30 * 60 * 1000; // 30分钟缓存

export async function GET(request: NextRequest) {
  try {
    const now = Date.now();
    // 如果缓存有效且未过期，直接返回缓存
    if (cachedSummary && now - lastFetchTime < CACHE_DURATION) {
      return NextResponse.json({ success: true, data: cachedSummary, cached: true });
    }

    // 获取今天的日期
    const today = new Date();
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    const dateStr = `${today.getMonth() + 1}月${today.getDate()}日`;
    const dayStr = weekdays[today.getDay()];
    const todayLabel = `${dateStr}（周${dayStr}）`;

    // 使用 Web Search 搜索多个维度的新闻
    const config = new Config();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const client = new SearchClient(config, customHeaders);

    // 使用 webSearchWithSummary 获取新闻摘要
    const searchResults = await Promise.allSettled([
      client.webSearchWithSummary('A股 财经新闻 今日要闻 2026年8月', 10),
      client.webSearchWithSummary('中国经济 政策 产业 制造业 新闻', 10),
      client.webSearchWithSummary('国际财经 地缘政治 全球经济 最新', 10),
      client.webSearchWithSummary('AI 人工智能 科技 芯片 新能源 新闻', 10),
      client.webSearchWithSummary('上市公司 资本市场 金融 数据', 10),
    ]);

    // 收集所有搜索结果
    const allItems: Array<{ title: string; snippet: string; url?: string; source?: string }> = [];
    const summaries: string[] = [];

    for (const result of searchResults) {
      if (result.status === 'fulfilled' && result.value) {
        const resp = result.value;
        console.log(`[news] search returned: summary=${!!resp.summary}, items=${resp.web_items?.length || 0}`);
        if (resp.summary) {
          summaries.push(resp.summary);
        }
        if (resp.web_items) {
          resp.web_items.forEach(item => {
            allItems.push({
              title: item.title,
              snippet: item.snippet,
              url: item.url,
              source: item.site_name,
            });
          });
        }
      } else {
        console.log(`[news] search failed:`, result.status === 'rejected' ? result.reason?.message : 'unknown');
      }
    }

    console.log(`[news] total items collected: ${allItems.length}, summaries: ${summaries.length}`);

    // 去重（按标题去重）
    const seen = new Set<string>();
    const uniqueItems = allItems.filter(item => {
      const key = item.title.substring(0, 20);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // 如果搜索没有结果，使用备用数据
    if (uniqueItems.length === 0) {
      const fallbackData = getFallbackNews(todayLabel);
      cachedSummary = fallbackData;
      lastFetchTime = now;
      return NextResponse.json({ success: true, data: fallbackData, fallback: true });
    }

    // 分类组织新闻
    const categories = categorizeNews(uniqueItems, summaries);

    // 构建最终结果
    const result = {
      date: todayLabel,
      updateTime: new Date().toLocaleString('zh-CN'),
      categories,
      totalItems: uniqueItems.length,
      rawItems: uniqueItems.slice(0, 50),
    };

    // 更新缓存
    cachedSummary = result;
    lastFetchTime = now;

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    console.error('新闻总结失败:', error);
    // 如果有缓存，降级返回缓存
    if (cachedSummary) {
      return NextResponse.json({ success: true, data: cachedSummary, cached: true, degraded: true });
    }
    // 返回备用数据
    const today = new Date();
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    const dateStr = `${today.getMonth() + 1}月${today.getDate()}日`;
    const dayStr = weekdays[today.getDay()];
    const fallbackData = getFallbackNews(`${dateStr}（周${dayStr}）`);
    return NextResponse.json({ success: true, data: fallbackData, fallback: true });
  }
}

// 备用新闻数据（当搜索失败时使用）
function getFallbackNews(dateLabel: string) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  const yesterdayLabel = `${yesterday.getMonth() + 1}月${yesterday.getDate()}日（周${weekdays[yesterday.getDay()]}）`;

  return {
    date: dateLabel,
    yesterday: yesterdayLabel,
    updateTime: new Date().toLocaleString('zh-CN'),
    categories: [
      {
        category: 'AI赋能与制造业',
        icon: '🤖',
        items: [
          { title: 'AI赋能制造业智能化提速，多省推进"人工智能+"行动', snippet: '江苏等制造业大省正全力打通AI赋能堵点，推动具身智能与工业制造深度融合，工信部等部门发布相关产业规划。' },
          { title: '工信部发布安全应急装备产业发展"十五五"规划', snippet: '规划明确未来五年安全应急装备产业发展目标，推动关键技术突破和产业化应用。' },
          { title: '浙江推进智能工厂与基础大模型生态落地', snippet: '浙江省加快新一代信息技术与制造业融合，推动智能工厂建设和基础大模型生态发展。' },
          { title: '我国可控核聚变加料领域主导的首项ISO国际标准正式发布', snippet: '标志着我国在可控核聚变领域技术标准方面取得重要突破，为全球核聚变发展贡献中国方案。' },
        ],
        count: 4,
      },
      {
        category: '金融与货币政策',
        icon: '📈',
        items: [
          { title: '前7个月金融总量保持合理增长，社会融资环境相对充裕', snippet: '央行数据显示，前7个月金融总量保持合理增长，社会融资环境维持相对充裕与宽松，持续聚焦对科技创新、数字经济等实体领域的定向支持。' },
          { title: '央行发布金融服务实体经济报告，科技贷款增速显著', snippet: '央行最新报告显示，科技贷款、绿色贷款、数字经济产业贷款增速明显高于平均水平，中小微企业综合融资成本稳中有降。' },
          { title: 'A股市场震荡整理，北向资金小幅净流入', snippet: '今日A股三大指数震荡整理，市场成交额维持万亿水平，北向资金小幅净流入，金融、消费板块表现活跃。' },
        ],
        count: 3,
      },
      {
        category: '国际动态',
        icon: '🌍',
        items: [
          { title: '霍尔木兹海峡局势演变与中东地缘博弈持续', snippet: '中东地缘政治局势持续紧张，霍尔木兹海峡航运安全受关注，外围石油海运及供应链风险受各方关注。' },
          { title: '全球贸易格局调整，中国出口保持韧性', snippet: '在全球贸易格局调整背景下，中国出口保持韧性，工业机器人、智能装备等高附加值产品出口表现亮眼。' },
          { title: '美联储政策预期影响全球资本市场', snippet: '市场对美联储货币政策预期持续影响全球资本市场走势，人民币汇率保持相对稳定。' },
        ],
        count: 3,
      },
      {
        category: '基建与交通强国',
        icon: '🏗️',
        items: [
          { title: '综合立体交通网加快向西部纵深推进', snippet: '我国综合立体交通网建设加速推进，西部大通道建设取得新进展，交通强国战略深入实施。' },
          { title: '西南出海骨干工程平陆运河启动全线实船试验', snippet: '平陆运河建设进入倒计时阶段，9月通航在即，将成为西南地区重要出海通道。' },
          { title: '雄忻高铁正线铺轨全部完成', snippet: '雄忻高铁建设取得重要进展，正线铺轨全部完成，为后续通车运营奠定基础。' },
        ],
        count: 3,
      },
      {
        category: '消费与内需',
        icon: '🛒',
        items: [
          { title: '离境退税及入境消费政策持续发力', snippet: '多地口岸退税和文旅消费规模显著增长，入境消费政策效果持续显现，助力内需扩大。' },
          { title: '汽车出口延续稳步增长态势', snippet: '我国汽车出口延续稳步增长态势，新能源汽车出口表现突出，成为外贸新增长点。' },
          { title: '核电工程建设稳步推进，装机规模世界第一', snippet: '我国核电工程建设稳步推进，核电总装机规模稳居世界第一，清洁能源占比持续提升。' },
        ],
        count: 3,
      },
      {
        category: '绿色发展与ESG',
        icon: '🌱',
        items: [
          { title: '国新办举行全面推进美丽中国建设发布会', snippet: '公布PM2.5、水质治理及200个左右"无废城市"建设进展，推进美丽中国建设。' },
          { title: '清洁能源投资持续增长，绿色金融体系不断完善', snippet: '我国清洁能源投资持续增长，绿色金融体系不断完善，助力实现碳达峰碳中和目标。' },
        ],
        count: 2,
      },
    ],
    totalItems: 18,
    rawItems: [],
  };
}

// 新闻分类关键词
const CATEGORY_RULES = [
  {
    key: 'AI赋能与制造业',
    keywords: ['ai', '人工智能', '大模型', '芯片', '半导体', '算力', '数据', '数字化', '智能', '机器人', '具身智能', '量子', '通信', '5g', '6g', '制造', '工业', '装备', '高端制造', '产业链'],
    icon: '🤖',
  },
  {
    key: '金融与货币政策',
    keywords: ['金融', '货币', '政策', '央行', '利率', '降准', '降息', 'lpr', '监管', 'a股', '股市', '股票', '基金', '北向', '外资', '成交', '涨停', '跌停', 'ipo', '融资', '资本', '投资'],
    icon: '📈',
  },
  {
    key: '国际动态',
    keywords: ['国际', '全球', '美国', '欧洲', '日本', '地缘', '贸易', '关税', '制裁', '石油', '海运', '供应链', '美联储', '中东'],
    icon: '🌍',
  },
  {
    key: '基建与交通',
    keywords: ['基建', '交通', '铁路', '高铁', '公路', '港口', '航运', '运河', '物流', '运输', '工程', '建设', '通航', '铺轨'],
    icon: '🏗️',
  },
  {
    key: '消费与内需',
    keywords: ['消费', '内需', '零售', '汽车', '出口', '退税', '入境', '文旅', '旅游', '餐饮', '商品'],
    icon: '🛒',
  },
  {
    key: '绿色发展与ESG',
    keywords: ['绿色', '碳', '环保', '生态', 'esg', '无废', '环境', '气候', '能源转型', '清洁能源', '核电', '新能源', '光伏', '锂电', '电池', '储能'],
    icon: '🌱',
  },
  {
    key: '公司与行业',
    keywords: ['公司', '企业', '上市', '业绩', '营收', '利润', '财报', '业务', '产品', '发布', '合作'],
    icon: '🏢',
  },
  {
    key: '宏观政策',
    keywords: ['政策', '国务院', '发改委', '财政', '证监会', '金融监管', '规划', '改革', '开放'],
    icon: '📋',
  },
];

function categorizeNews(items: Array<{ title: string; snippet: string; url?: string }>, summaries: string[]) {
  const categorized: Record<string, Array<{ title: string; snippet: string; url?: string }>> = {};
  const uncategorized: Array<{ title: string; snippet: string; url?: string }> = [];

  for (const item of items) {
    const text = (item.title + ' ' + item.snippet).toLowerCase();
    let matched = false;

    for (const rule of CATEGORY_RULES) {
      if (rule.keywords.some(kw => text.includes(kw))) {
        if (!categorized[rule.key]) {
          categorized[rule.key] = [];
        }
        categorized[rule.key].push({
          title: item.title,
          snippet: item.snippet,
          url: item.url,
        });
        matched = true;
        break;
      }
    }

    if (!matched) {
      uncategorized.push({
        title: item.title,
        snippet: item.snippet,
        url: item.url,
      });
    }
  }

  // 按分类大小排序
  const sorted = Object.entries(categorized)
    .sort(([, a], [, b]) => b.length - a.length)
    .map(([key, items]) => {
      const rule = CATEGORY_RULES.find(r => r.key === key);
      return {
        category: key,
        icon: rule?.icon || '📰',
        items: items.slice(0, 8),
        count: items.length,
      };
    });

  // 添加未分类的
  if (uncategorized.length > 0) {
    sorted.push({
      category: '其他热点',
      icon: '📰',
      items: uncategorized.slice(0, 5),
      count: uncategorized.length,
    });
  }

  return sorted;
}