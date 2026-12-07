import { NextRequest, NextResponse } from 'next/server';
import { getRiskAssessment, streamDeepSeekRiskSummary } from '@/lib/risk-check';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface RiskRequest { code?: string; name?: string; fullCode?: string }

function encode(payload: object): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

export async function POST(request: NextRequest): Promise<Response> {
  let body: RiskRequest;
  try { body = await request.json() as RiskRequest; }
  catch { return NextResponse.json({ success: false, error: '请求 JSON 格式无效' }, { status: 400 }); }
  const code = (body.code || body.fullCode?.replace(/^(SH|SZ|BJ)/i, '') || '').trim();
  const name = body.name?.trim();
  if (!code || !name) return NextResponse.json({ success: false, error: '请提供股票代码与名称' }, { status: 400 });

  const assessment = await getRiskAssessment(code, name, request.headers);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(encode({ type: 'sources', sources: assessment.materials, warnings: assessment.warnings }));
        controller.enqueue(encode({ type: 'local', risks: assessment.risks }));
        if (assessment.materials.length === 0) {
          controller.enqueue(encode({ type: 'delta', text: '近期公开渠道未抓取到新的公告或新闻标题。本地规则没有可扫描材料，不代表没有风险，请稍后重试或前往交易所公告页核验。' }));
        } else if (assessment.risks.length === 0) {
          controller.enqueue(encode({ type: 'delta', text: `已扫描 ${assessment.materials.length} 条真实标题，本地规则未命中指定高危关键词。` }));
        } else {
          controller.enqueue(encode({ type: 'delta', text: `本地规则在真实标题中命中 ${assessment.risks.length} 项风险标签，请打开对应原始材料核实。` }));
        }
        if (assessment.deepSeekConfigured && assessment.materials.length > 0) {
          controller.enqueue(encode({ type: 'delta', text: '\n\nDeepSeek 补充摘要：\n' }));
          try {
            await streamDeepSeekRiskSummary(assessment, code, name, {
              onDelta: (text) => controller.enqueue(encode({ type: 'delta', text })),
            });
          } catch (error) {
            controller.enqueue(encode({ type: 'warning', message: `DeepSeek 摘要失败：${error instanceof Error ? error.message : '未知错误'}；上方本地规则结果仍然有效。` }));
          }
        } else if (!assessment.deepSeekConfigured) {
          controller.enqueue(encode({ type: 'warning', message: '未配置 DeepSeek，本次已完成免费本地规则排雷；配置有效 Key 后可叠加模型摘要。' }));
        }
        controller.enqueue(encode({ type: 'done', aiUsed: assessment.deepSeekConfigured && assessment.materials.length > 0 }));
      } catch (error) {
        controller.enqueue(encode({ type: 'error', message: error instanceof Error ? error.message : '排雷处理失败' }));
      } finally { controller.close(); }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' } });
}
