import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseAvailable, searchStocks } from '@/lib/db';

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q') || '';

  if (await isDatabaseAvailable()) {
    const stocks = await searchStocks(q);
    return NextResponse.json({
      success: true,
      source: 'database',
      data: stocks.map((s: any) => ({
        code: s.code,
        name: s.name,
        market: s.market,
        fullCode: s.full_code,
        industry: s.industry,
      })),
    });
  }

  // 降级到实时 API
  return NextResponse.redirect(new URL(`/api/real/search?q=${q}`, request.url));
}
