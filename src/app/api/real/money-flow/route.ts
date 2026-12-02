import { NextRequest, NextResponse } from 'next/server';
import { fetchExternalJson, toTencentCode } from '@/lib/a-share';
import { getRealQuote } from '@/lib/real-stock-api';

interface SinaMoneyFlow {
  opendate: string;
  trade: string;
  changeratio: string;
  turnover: string;
  netamount: string;
  ratioamount: string;
  r0_net: string;
}

function number(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code') || '';
  if (!/^\d{6}$/.test(code)) return NextResponse.json({ success: false, error: '股票代码无效' }, { status: 400 });
  try {
    const [quote, rows] = await Promise.all([
      getRealQuote(code),
      fetchExternalJson<SinaMoneyFlow[]>(
        `https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/MoneyFlow.ssl_qsfx_zjlrqs?daima=${toTencentCode(code)}`,
        { timeoutMs: 10_000, retries: 1 },
      ),
    ]);
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('新浪未返回该股票资金流数据');
    const latest = rows[0];
    const mainNet = number(latest.netamount);
    const superLargeNet = number(latest.r0_net);
    const history = rows.slice(0, 20).map((row) => ({
      date: row.opendate,
      close: number(row.trade),
      changePercent: number(row.changeratio) * 100,
      mainNet: number(row.netamount),
      superLargeNet: number(row.r0_net),
      largeNet: number(row.netamount) - number(row.r0_net),
    }));
    return NextResponse.json({
      success: true,
      data: {
        code,
        name: quote.name,
        tradeDate: latest.opendate,
        close: number(latest.trade),
        changePercent: number(latest.changeratio) * 100,
        turnoverRate: number(latest.turnover) / 100,
        mainNet,
        superLargeNet,
        largeNet: mainNet - superLargeNet,
        mainNetRatio: number(latest.ratioamount) * 100,
        source: '新浪财经资金流向',
        history,
      },
    }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '真实资金流获取失败' }, { status: 502 });
  }
}
