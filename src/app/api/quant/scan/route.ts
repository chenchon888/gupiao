import { NextResponse } from 'next/server';
import { QUANT_STRATEGIES, scanQuantMarket, type QuantParams, type QuantStrategyKey } from '@/lib/quant-api';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = await request.json() as { strategy?: QuantStrategyKey; params?: QuantParams; mainBoardOnly?: boolean; qualityEnabled?: boolean; qualityMaxGain20?: number; mode?: 'strict' | 'gentle'; priceBand?: 'all' | 'under15' | 'small'; riskScan?: boolean };
    if (!body.strategy || !QUANT_STRATEGIES.some((item) => item.key === body.strategy)) {
      return NextResponse.json({ success: false, error: '请选择有效的量化策略' }, { status: 400 });
    }
    const definition = QUANT_STRATEGIES.find((item) => item.key === body.strategy)!;
    const params: QuantParams = {};
    for (const [key, value] of Object.entries(body.params ?? {})) {
      if (!definition.paramDefs.some((item) => item.key === key)) continue;
      if (typeof value !== 'number' || !Number.isFinite(value)) return NextResponse.json({ success: false, error: `参数 ${key} 必须是有效数字` }, { status: 400 });
      params[key] = value;
    }
    if (body.mode && !['strict', 'gentle'].includes(body.mode)) return NextResponse.json({ success: false, error: '扫描档位无效' }, { status: 400 });
    if (body.priceBand && !['all', 'under15', 'small'].includes(body.priceBand)) return NextResponse.json({ success: false, error: '价格带无效' }, { status: 400 });
    if (body.qualityMaxGain20 !== undefined && (!Number.isFinite(body.qualityMaxGain20) || body.qualityMaxGain20 < 5 || body.qualityMaxGain20 > 100)) return NextResponse.json({ success: false, error: '20 日涨幅上限须为 5–100%' }, { status: 400 });
    const data = await scanQuantMarket(body.strategy, params, { mainBoardOnly: body.mainBoardOnly !== false, qualityEnabled: body.qualityEnabled !== false, qualityMaxGain20: body.qualityMaxGain20, mode: body.mode || 'strict', priceBand: body.priceBand || 'all', riskScan: body.riskScan === true });
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '全市场真实扫描失败' }, { status: 502 });
  }
}
