import { NextResponse } from 'next/server';
import { getMonitorServerState, startMonitorScheduler } from '@/lib/monitor-scheduler';

export const dynamic = 'force-dynamic';

export async function GET() {
  await startMonitorScheduler();
  const state = getMonitorServerState();
  return NextResponse.json({ success: true, data: { alerts: state.alerts, pool: state.lastPool, status: state.lastScanStatus, errors: state.lastErrors, updateTime: state.lastScanAt } });
}

export async function POST() {
  return NextResponse.json({ success: false, error: '浏览器触发扫描已停用；扫描由服务端常驻调度器执行，请使用 /api/monitor/state 读取状态' }, { status: 410 });
}
