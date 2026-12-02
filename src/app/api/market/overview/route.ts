import { NextResponse } from 'next/server';
import { getRealMarketOverview } from '@/lib/real-stock-api';
import { getMarketOverview } from '@/lib/stock-api';
import { cachedJson } from '@/lib/utils';

export async function GET() {
  try {
    const [{ indices }, breadth] = await Promise.all([getRealMarketOverview(), getMarketOverview()]);
    return cachedJson({ success: true, data: { ...breadth, indices } }, 'market');
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '获取真实市场概览失败' }, { status: 502 });
  }
}
