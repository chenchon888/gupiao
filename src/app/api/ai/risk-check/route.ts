import { Config, HeaderUtils, SearchClient } from 'coze-coding-dev-sdk';
import { getNotifyConfig } from '@/lib/notify-config';

export const dynamic = 'force-dynamic';

interface SearchItem { title: string; url?: string; snippet?: string; site_name?: string; publish_time?: string }
interface RiskRequest { code?: string; name?: string }

function jsonError(error: string, status: number, configureUrl?: string) {
  return Response.json({ success: false, error, configureUrl }, { status });
}

export async function POST(request: Request) {
  const { code, name } = await request.json().catch(() => ({})) as RiskRequest;
  if (!code || !name) return jsonError('缺少股票代码或名称', 400);
  const config = getNotifyConfig();
  if (!config.deepSeekKey) return jsonError('尚未配置 DeepSeek API Key，请前往通知与 AI 配置中心完成配置', 400, '/notify');

  let items: SearchItem[] = [];
  try {
    const client = new SearchClient(new Config({ timeout: 20000 }), HeaderUtils.extractForwardHeaders(request.headers));
    const response = await client.advancedSearch(`${name} ${code} 减持 业绩预亏 公告 风险`, {
      count: 10, timeRange: '3m', needContent: false, needSummary: false,
    });
    items = (response.web_items || []).filter((item) => item.title).slice(0, 10).map((item) => ({
      title: item.title, url: item.url, snippet: item.snippet?.slice(0, 500), site_name: item.site_name, publish_time: item.publish_time,
    }));
  } catch (error) {
    return jsonError(`公开新闻检索失败：${error instanceof Error ? error.message : '搜索服务不可用'}`, 502);
  }
  if (!items.length) return jsonError('近期公开新闻与公告检索无结果，无法据此生成风险简评', 404);

  const material = items.map((item, index) => `${index + 1}. 标题：${item.title}\n来源：${item.site_name || '公开网页'} ${item.publish_time || ''}\n摘要：${item.snippet || '无摘要'}\n链接：${item.url || '无'}`).join('\n\n');
  let upstream: Response;
  try {
    upstream = await fetch(`${config.deepSeekBaseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.deepSeekKey}` },
      body: JSON.stringify({
        model: 'deepseek-chat', stream: true, temperature: 0.1,
        messages: [
          { role: 'system', content: '你是证券公开信息风险整理助手。只能依据用户给出的新闻和公告材料提炼事实风险。严格输出恰好3条简短风险点，分别优先排查近期减持、业绩预亏或经营暴雷、纯蹭概念但无实际业绩。材料不足时必须写“现有材料未证实”，不得编造，不得输出任何买卖建议、目标价、仓位建议或涨跌预测。每条注明对应材料序号。' },
          { role: 'user', content: `请整理 ${name}（${code}）的3条核心风险点。仅使用以下材料：\n\n${material}` },
        ],
      }),
      signal: AbortSignal.timeout(60000), cache: 'no-store',
    });
  } catch (error) {
    return jsonError(`DeepSeek 请求失败：${error instanceof Error ? error.message : '网络不可用'}`, 502);
  }
  if (!upstream.ok || !upstream.body) {
    const detail = (await upstream.text()).slice(0, 500);
    return jsonError(`DeepSeek 返回 HTTP ${upstream.status}：${detail}`, 502);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (value: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(value)}\n\n`));
      send({ sources: items });
      const reader = upstream.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: string } }> };
              const content = parsed.choices?.[0]?.delta?.content;
              if (content) send({ content });
            } catch { /* 忽略上游心跳或非 JSON 数据行 */ }
          }
        }
        send({ done: true });
      } catch (error) {
        send({ error: error instanceof Error ? error.message : 'DeepSeek 流式读取中断' });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' } });
}
