import { NextResponse } from 'next/server';
import { getStrategyTracker, settleStrategyTracker, trackStrategyResults } from '@/lib/strategy-tracker';
import { shanghaiDateKey } from '@/lib/a-share';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json({ success: true, data: await getStrategyTracker() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '策略账本读取失败' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { action?: string; strategy?: string; code?: string; fullCode?: string; name?: string; price?: number; industry?: string; changePercent?: number; turnoverRate?: number; qualityScore?: number; marketSentiment?: 'red' | 'yellow' | 'green' };
    if (body.action === 'settle') {
      const changed = await settleStrategyTracker(shanghaiDateKey());
      return NextResponse.json({ success: true, data: await getStrategyTracker(), changed });
    }
    if (!body.strategy || !body.code || !body.fullCode || !body.name || !Number.isFinite(body.price) || Number(body.price) <= 0) {
      return NextResponse.json({ success: false, error: '请提供策略、股票与真实入选价' }, { status: 400 });
    }
    if (body.marketSentiment && !['red', 'yellow', 'green'].includes(body.marketSentiment)) return NextResponse.json({ success: false, error: '大盘情绪状态无效' }, { status: 400 });
    const result = await trackStrategyResults(body.strategy, [{ code: body.code, fullCode: body.fullCode, name: body.name, price: Number(body.price), industry: body.industry, changePercent: body.changePercent, turnoverRate: body.turnoverRate, qualityScore: body.qualityScore }], body.marketSentiment);
    return NextResponse.json({
      success: true,
      added: result.added,
      updated: result.updated,
      skipped: result.skipped,
      data: await getStrategyTracker(),
      message: result.message || '该股票真实交易日的追踪记录已存在；15:00 后会更新最终价',
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '策略追踪保存失败' }, { status: 500 });
  }
}
