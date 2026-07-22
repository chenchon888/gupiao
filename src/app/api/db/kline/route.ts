import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseAvailable, getKlines } from '@/lib/db';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code') || '';
  const period = request.nextUrl.searchParams.get('period') || 'day';
  const limit = parseInt(request.nextUrl.searchParams.get('limit') || '365');

  if (await isDatabaseAvailable() && code) {
    const klines = await getKlines(code, period, limit);
    if (klines.length > 0) {
      return NextResponse.json({
        success: true,
        source: 'database',
        data: klines.map((k: any) => ({
          date: k.date,
          open: parseFloat(k.open),
          close: parseFloat(k.close),
          high: parseFloat(k.high),
          low: parseFloat(k.low),
          volume: parseInt(k.volume),
          amount: parseFloat(k.amount || 0),
        })),
      });
    }
  }

  // 降级到实时 API
  return NextResponse.redirect(new URL(`/api/real/kline?code=${code}&period=${period}&limit=${limit}`, request.url));
}
