import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseAvailable, getPositions, createTrade } from '@/lib/db';

export async function GET(request: NextRequest) {
  const accountId = request.nextUrl.searchParams.get('accountId') || '1';

  if (await isDatabaseAvailable()) {
    const positions = await getPositions(parseInt(accountId));
    return NextResponse.json({
      success: true,
      source: 'database',
      data: positions.map((p: any) => ({
        code: p.stock_code,
        name: p.stock_name,
        quantity: p.quantity,
        availableQty: p.available_qty,
        costPrice: parseFloat(p.cost_price),
        currentPrice: parseFloat(p.current_price),
        totalValue: parseFloat(p.total_value),
        profit: parseFloat(p.profit),
        profitPct: parseFloat(p.profit_pct),
        updateTime: p.update_time,
      })),
    });
  }

  return NextResponse.json({ success: false, error: 'Database not available' });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { accountId, stockCode, stockName, direction, price, quantity, tradeType } = body;

  if (await isDatabaseAvailable()) {
    const fullCode = stockCode;
    const amount = parseFloat(price) * parseInt(quantity);
    const commission = Math.max(amount * 0.00025, 5);
    const tax = direction === 'SELL' ? amount * 0.001 : 0;

    const tradeId = await createTrade({
      accountId: parseInt(accountId),
      fullCode,
      direction,
      price: parseFloat(price),
      quantity: parseInt(quantity),
      amount,
      commission,
      tax,
    });

    return NextResponse.json({
      success: true,
      data: { tradeId },
    });
  }

  return NextResponse.json({ success: false, error: 'Database not available' });
}
