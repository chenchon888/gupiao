import { NextResponse } from 'next/server';
import { getMarketSentiment } from '@/lib/market-sentiment';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json({ success: true, data: await getMarketSentiment() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '大盘情绪读取失败' }, { status: 502 });
  }
}
