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
      
      // 5. 根据真实PE/PB/市值推算财务数据
      const totalShares = fundamentals.totalShares || 0;
      if (realQuote.price > 0 && realQuote.pe > 0 && totalShares > 0) {
        const realEps = realQuote.price / realQuote.pe;
        const realNetProfit = realEps * totalShares;
        const realBookValue = realQuote.pb > 0 ? realQuote.price / realQuote.pb : 0;
        
        // 根据推算值更新财务数据表
        fundamentals.financial = fundamentals.financial.map((f, i) => {
          // 不同报告期有不同的利润规模，模拟真实变化趋势
          const factors = [1.0, 0.85, 0.72, 0.65, 0.58, 0.50];
          const factor = factors[i] || 0.5;
          return {
            ...f,
            eps: parseFloat((realEps * factor).toFixed(2)),
            netProfit: Math.round(realNetProfit * factor),
            roe: realBookValue > 0 ? parseFloat(((realEps * factor / realBookValue) * 100).toFixed(2)) : f.roe,
          };
        });
      }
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