import { NextResponse } from 'next/server';
import { getRealQuote } from '@/lib/real-stock-api';
import { getFundamentals } from '@/lib/stock-api';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code') || '';
  const name = searchParams.get('name') || '';

  if (!code) {
    return NextResponse.json(
      { success: false, error: '股票代码不能为空' },
      { status: 400 }
    );
  }

  try {
    // 1. 先获取真实行情数据（含名称、PE/PB/市值等）
    const realQuote = await getRealQuote(code);

    // 2. 优先使用真实行情中的名称，其次用URL参数，最后用代码
    const stockName = realQuote?.name || name || '';

    // 3. 获取基础模拟数据（行业、财务数据等，使用正确的名称）
    const fundamentals = await getFundamentals(code, stockName);

    // 4. 用真实数据覆盖关键指标
    if (realQuote) {
      fundamentals.companyName = stockName;
      fundamentals.pe = realQuote.pe || fundamentals.pe;
      fundamentals.pb = realQuote.pb || fundamentals.pb;
      fundamentals.marketCap = realQuote.marketCap || fundamentals.marketCap;
    } else {
      if (name) fundamentals.companyName = name;
    }

    return NextResponse.json({ success: true, data: fundamentals });
  } catch (error) {
    // 出错时兜底
    try {
      const fundamentals = await getFundamentals(code, name);
      if (name) fundamentals.companyName = name;
      return NextResponse.json({ success: true, data: fundamentals });
    } catch {
      return NextResponse.json(
        { success: false, error: error instanceof Error ? error.message : '获取基本面失败' },
        { status: 500 }
      );
    }
  }
}