import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseAvailable, getTrades } from '@/lib/db';

export async function GET(request: NextRequest) {
  const accountId = request.nextUrl.searchParams.get('accountId') || '1';
  const limit = parseInt(request.nextUrl.searchParams.get('limit') || '100');

  if (await isDatabaseAvailable()) {
    const trades = await getTrades(parseInt(accountId), limit);
    return NextResponse.json({
      success: true,
      source: 'database',
      data: trades.map((t: any) => ({
        id: t.id,
        stockCode: t.stock_code,
        stockName: t.stock_name,
        direction: t.direction,
        price: parseFloat(t.price),
        quantity: parseInt(t.quantity),
        amount: parseFloat(t.amount),
        commission: parseFloat(t.commission),
        tax: parseFloat(t.tax),
        status: t.status,
        tradeTime: t.trade_time,
      })),
    });
  }

  return NextResponse.json({ success: false, error: 'Database not available' });
}
