import { NextResponse } from 'next/server';
import { getMonitorServerState, runMonitorScan, startMonitorScheduler, updateMonitorConfig } from '@/lib/monitor-scheduler';
import type { MonitorSettings } from '@/lib/monitor-api';
import { isDingTalkConfigured } from '@/lib/dingtalk';

export const dynamic = 'force-dynamic';

export async function GET() {
  await startMonitorScheduler();
  return NextResponse.json({ success: true, data: getMonitorServerState(), dingtalkConfigured: isDingTalkConfigured() }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  try {
    const body = await request.json() as { monitoring?: boolean; settings?: Partial<MonitorSettings>; clearAlerts?: boolean };
    const data = await updateMonitorConfig(body);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '保存监控配置失败' }, { status: 400 });
  }
}

export async function POST() {
  try {
    const data = await runMonitorScan(true);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '手动扫描失败' }, { status: 500 });
  }
}
