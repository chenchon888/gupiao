import { NextRequest, NextResponse } from 'next/server';
import { isReportArchiveType, readReportArchive } from '@/lib/report-archive';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const date = request.nextUrl.searchParams.get('date') || undefined;
  const type = request.nextUrl.searchParams.get('type') || undefined;
  if (type && type !== 'all' && !isReportArchiveType(type)) return NextResponse.json({ success: false, error: '归档类型无效' }, { status: 400 });
  try { return NextResponse.json({ success: true, data: await readReportArchive({ date, type }) }); }
  catch (error) { return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '归档读取失败' }, { status: 500 }); }
}
