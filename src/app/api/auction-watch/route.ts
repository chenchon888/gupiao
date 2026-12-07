import { NextRequest, NextResponse } from 'next/server';
import { addAuctionWatch, readAuctionWatch, removeAuctionWatch } from '@/lib/auction-watch';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  try { return NextResponse.json({ success: true, data: await readAuctionWatch() }); }
  catch (error) { return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '观察池读取失败' }, { status: 500 }); }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = await request.json().catch(() => null) as { fullCode?: string; code?: string; name?: string; strategy?: string } | null;
  if (!body?.fullCode || !body.code || !body.name) return NextResponse.json({ success: false, error: '股票代码与名称不能为空' }, { status: 400 });
  try { return NextResponse.json({ success: true, data: await addAuctionWatch({ fullCode: body.fullCode, code: body.code, name: body.name, strategy: body.strategy }) }); }
  catch (error) { return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '观察池保存失败' }, { status: 500 }); }
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const fullCode = request.nextUrl.searchParams.get('fullCode');
  if (!fullCode) return NextResponse.json({ success: false, error: '缺少证券代码' }, { status: 400 });
  try { return NextResponse.json({ success: true, data: await removeAuctionWatch(fullCode) }); }
  catch (error) { return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '观察池删除失败' }, { status: 500 }); }
}
