import { NextRequest, NextResponse } from 'next/server';
import { isMonitoredSecurity } from '@/lib/a-share';
import { readMonitorStocks, writeMonitorStocks } from '@/lib/monitor-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json({ success: true, data: await readMonitorStocks(), storage: 'server-file' });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '读取监控股票池失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { fullCode?: string; name?: string };
    const fullCode = body.fullCode?.trim().toLowerCase();
    const name = body.name?.trim();
    if (!fullCode || !name) return NextResponse.json({ success: false, error: '缺少必要参数' }, { status: 400 });
    const code = fullCode.replace(/^(sh|sz)/, '');
    if (!isMonitoredSecurity(code)) return NextResponse.json({ success: false, error: '仅支持沪深主板股票或 51/15/58 开头场内 ETF' }, { status: 400 });
    const stocks = await readMonitorStocks();
    const existing = stocks.find((item) => item.fullCode === fullCode);
    if (existing) { existing.name = name; existing.isActive = true; }
    else stocks.push({ fullCode, code, name, market: fullCode.startsWith('sh') ? 'SH' : 'SZ', addedAt: new Date().toISOString(), isActive: true });
    await writeMonitorStocks(stocks);
    return NextResponse.json({ success: true, data: existing || stocks[stocks.length - 1], storage: 'server-file' });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '添加监控证券失败' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const fullCode = request.nextUrl.searchParams.get('fullCode');
    if (!fullCode) return NextResponse.json({ success: false, error: '缺少证券代码' }, { status: 400 });
    const stocks = await readMonitorStocks();
    await writeMonitorStocks(fullCode === 'all' ? [] : stocks.filter((item) => item.fullCode !== fullCode));
    return NextResponse.json({ success: true, storage: 'server-file' });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '删除监控证券失败' }, { status: 500 });
  }
}
