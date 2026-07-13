import { NextResponse } from 'next/server';
import { getMarketOverview } from '@/lib/stock-api';

export async function GET() {
  try {
    const overview = await getMarketOverview();
    return NextResponse.json({ success: true, data: overview });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '获取市场概览失败' },
      { status: 500 }
    );
  }
}
