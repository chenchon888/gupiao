import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseAvailable, getLatestQuote } from '@/lib/db';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code') || '';

  // 优先从数据库查询
  if (await isDatabaseAvailable() && code) {
    const quote = await getLatestQuote(code);
    if (quote) {
      return NextResponse.json({
        success: true,
        source: 'database',
        data: {
          code: quote.code,
          name: quote.name,
          price: parseFloat(quote.price),
          preClose: parseFloat(quote.pre_close),
          open: parseFloat(quote.open),
          high: parseFloat(quote.high),
          low: parseFloat(quote.low),
          volume: parseInt(quote.volume),
          amount: parseFloat(quote.amount),
          change: parseFloat(quote.change_val),
          changePercent: parseFloat(quote.change_pct),
          turnoverRate: parseFloat(quote.turnover_rate),
          pe: parseFloat(quote.pe),
          pb: parseFloat(quote.pb),
          marketCap: parseFloat(quote.market_cap),
          updateTime: quote.quote_time,
          market: quote.market,
        },
      });
    }
  }

  // 数据库不可用，降级到实时 API
  return NextResponse.redirect(new URL(`/api/real/quote?code=${code}`, request.url));
}
