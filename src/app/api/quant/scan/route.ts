import { NextResponse } from 'next/server';
import { QUANT_STRATEGIES, scanQuantMarket, type QuantParams, type QuantStrategyKey } from '@/lib/quant-api';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = await request.json() as { strategy?: QuantStrategyKey; params?: QuantParams; mainBoardOnly?: boolean };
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
    const data = await scanQuantMarket(body.strategy, params, body.mainBoardOnly !== false);
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '全市场真实扫描失败' }, { status: 502 });
  }
}
