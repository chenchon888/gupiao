import { NextResponse } from 'next/server';
import { calculateSupportReport } from '@/lib/support-calc';
import type { FeePreset } from '@/lib/sim-trading-core';

export const dynamic = 'force-dynamic';

function numberParam(value: string | null): number | undefined {
  if (value === null || !value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code') || '';
  const userCost = numberParam(searchParams.get('userCost'));
  const refPrice = numberParam(searchParams.get('refPrice'));
  const preset = searchParams.get('feePreset');
  const feePreset: FeePreset = preset === 'standard' || preset === 'etf' ? preset : 'low';
  if (!code.trim()) return NextResponse.json({ success: false, error: '请输入股票代码' }, { status: 400 });
  if (searchParams.get('userCost') && userCost === undefined) return NextResponse.json({ success: false, error: '持仓成本价格式不正确' }, { status: 400 });
  if (searchParams.get('refPrice') && refPrice === undefined) return NextResponse.json({ success: false, error: '参考价格式不正确' }, { status: 400 });
  try {
    const data = await calculateSupportReport({ code, userCost, refPrice, feePreset });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '技术锚点测算失败' }, { status: 502 });
  }
}
