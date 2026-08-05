import { NextRequest, NextResponse } from 'next/server';
import { MarketEvent } from '@/types/stock';
import { getEvents, saveEvents } from '@/lib/events/event-data';

/**
 * GET: 触发事件收集（方便测试和快速调用）
 */
export async function GET(request: NextRequest) {
  return POST(request);
}

/**
 * 自动收集A股大事件
 * 通过搜索财经新闻，提取即将发生的重要事件
 */
export async function POST(request: NextRequest) {
  try {
    // 尝试使用 web search 收集事件
    let newEvents: MarketEvent[] = [];
    
    try {
      // 动态导入，避免在构建时失败
      const { SearchClient, Config, HeaderUtils } = await import('coze-coding-dev-sdk');
      
      const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
      const config = new Config();
      const client = new SearchClient(config, customHeaders);

      // 搜索近期A股重要事件
      const queries = [
        'A股本月重要事件 政策 会议 数据发布',
        'A股行业动态 新产品发布 技术突破',
      ];

      const allResults: Array<{ title: string; snippet: string; publish_time?: string }> = [];

      for (const query of queries) {
        try {
          const response = await client.advancedSearch(query, {
            count: 10,
            timeRange: '1w',
            needSummary: true,
          });

          if (response.web_items) {
            for (const item of response.web_items) {
              allResults.push({
                title: item.title,
                snippet: item.snippet || item.summary || '',
                publish_time: item.publish_time,
              });
            }
          }
        } catch (searchError) {
          console.warn('搜索查询失败:', query, searchError);
          // 继续处理其他查询
        }
      }

      // 解析搜索结果，提取事件
      const existingEvents = getEvents();

      for (const result of allResults) {
        const event = parseEventFromText(result.title, result.snippet, result.publish_time);
        if (event) {
          const isDuplicate = existingEvents.some(
            e => e.title === event.title || e.title.includes(event.title)
          );
          if (!isDuplicate) {
            newEvents.push(event);
          }
        }
      }
    } catch (importError) {
      console.warn('Web search 不可用，使用示例数据:', importError);
      // 如果 web search 不可用，返回示例事件
      newEvents = generateSampleEvents();
    }

    // 合并新事件到现有事件
    if (newEvents.length > 0) {
      const existingEvents = getEvents();
      const updatedEvents = [...existingEvents, ...newEvents];
      saveEvents(updatedEvents);
    }

    return NextResponse.json({
      success: true,
      data: {
        collected: newEvents.length,
        events: newEvents,
        message: newEvents.length > 0 
          ? `成功收集 ${newEvents.length} 条新事件` 
          : '暂无新事件，请稍后再试',
      },
    });
  } catch (error) {
    console.error('事件收集失败:', error);
    // 即使失败也返回成功，避免前端报错
    return NextResponse.json({
      success: true,
      data: {
        collected: 0,
        events: [],
        message: '事件收集服务暂时不可用，请手动添加事件',
      },
    });
  }
}

/**
 * 从文本中解析事件
 */
function parseEventFromText(title: string, snippet: string, publishTime?: string): MarketEvent | null {
  // 尝试提取日期
  const dateMatch = title.match(/(\d{1,2})月(\d{1,2})日/) ||
                    snippet.match(/(\d{1,2})月(\d{1,2})日/);
  
  let date = '';
  if (dateMatch) {
    date = `${dateMatch[1]}月${dateMatch[2]}日`;
  } else if (publishTime) {
    const pubDate = new Date(publishTime);
    if (!isNaN(pubDate.getTime())) {
      date = `${pubDate.getMonth() + 1}月${pubDate.getDate()}日`;
    }
  }

  if (!date) return null;

  const eventTitle = title.length > 50 ? title.substring(0, 50) + '...' : title;
  const related = extractRelatedSectors(snippet);

  return {
    id: `auto-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    date,
    title: eventTitle,
    related,
  };
}

/**
 * 从文本中提取相关板块和个股
 */
function extractRelatedSectors(text: string): Array<{ sector: string; stocks: string[] }> {
  const related: Array<{ sector: string; stocks: string[] }> = [];

  const sectorKeywords = [
    '半导体', '芯片', '新能源', '光伏', '锂电池', '汽车', '医药', '生物',
    '军工', '航天', '人工智能', 'AI', '机器人', '5G', '通信', '软件',
    '银行', '证券', '保险', '地产', '消费', '食品', '白酒', '家电',
    '钢铁', '煤炭', '石油', '化工', '有色', '稀土', '农业', '养殖',
  ];

  for (const keyword of sectorKeywords) {
    if (text.includes(keyword)) {
      const stocks = extractStockNames(text);
      if (stocks.length > 0) {
        related.push({ sector: keyword, stocks });
      }
    }
  }

  return related;
}

/**
 * 从文本中提取股票名称
 */
function extractStockNames(text: string): string[] {
  const stocks: string[] = [];
  
  const stockPatterns = [
    /[\u4e00-\u9fa5]{2,4}(?:股份|科技|电子|能源|集团|控股)/g,
    /(?:中国|中芯|中兴|华为|小米|比亚迪|宁德时代|隆基|格力|美的|海尔)[\u4e00-\u9fa5]*/g,
  ];

  for (const pattern of stockPatterns) {
    const matches = text.match(pattern);
    if (matches) {
      stocks.push(...matches.slice(0, 3));
    }
  }

  return [...new Set(stocks)];
}

/**
 * 生成示例事件（当 web search 不可用时）
 */
function generateSampleEvents(): MarketEvent[] {
  const now = new Date();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  
  return [
    {
      id: `sample-${Date.now()}-1`,
      date: `${month}月${Math.min(day + 1, 28)}日`,
      title: '示例事件 - 请手动编辑或删除',
      related: [{ sector: '待更新', stocks: ['待更新'] }],
    },
  ];
}
