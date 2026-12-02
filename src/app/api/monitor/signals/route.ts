import { NextRequest, NextResponse } from 'next/server';
import { getRealMinuteData, getRealQuote, toStockPoolItem } from '@/lib/real-stock-api';
import { DEFAULT_MONITOR_SETTINGS, evaluateStockSignal, getMarketStatus, getMarketStatusLabel, isOpeningNoise, isTradingTime, type MonitorSettings } from '@/lib/monitor-api';
import { isDingTalkConfigured, sendStockAlert } from '@/lib/dingtalk';
import type { AlertItem, StockPoolItem } from '@/types/stock';

export const dynamic = 'force-dynamic';
const cooldowns = new Map<string, number>();
const COOLDOWN_MS = 15 * 60 * 1000;

interface MonitorRequest {
  stocks?: Array<Pick<StockPoolItem, 'fullCode' | 'code' | 'name' | 'market'>>;
  settings?: Partial<MonitorSettings>;
}

function settingsFrom(input?: Partial<MonitorSettings>): MonitorSettings {
  return {
    volumeMultiple: Math.min(20, Math.max(1, Number(input?.volumeMultiple) || DEFAULT_MONITOR_SETTINGS.volumeMultiple)),
    requireAboveVwap: input?.requireAboveVwap ?? true,
    requireTwoMinutes: input?.requireTwoMinutes ?? false,
    lowDeviation: Math.min(-0.1, Math.max(-20, Number(input?.lowDeviation) || DEFAULT_MONITOR_SETTINGS.lowDeviation)),
    highDeviation: Math.min(20, Math.max(0.1, Number(input?.highDeviation) || DEFAULT_MONITOR_SETTINGS.highDeviation)),
    dingtalkEnabled: input?.dingtalkEnabled ?? false,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as MonitorRequest;
    const stocks = Array.isArray(body.stocks) ? body.stocks.slice(0, 50) : [];
    const settings = settingsFrom(body.settings);
    const status = getMarketStatus();
    if (!isTradingTime() || isOpeningNoise()) {
      return NextResponse.json({ success: true, data: { sleeping: true, reason: isOpeningNoise() ? '09:30-09:35 开盘杂波屏蔽中' : getMarketStatusLabel(status), marketStatus: status, pool: [], alerts: [], errors: [], dingtalkConfigured: isDingTalkConfigured() } });
    }

    const pool: StockPoolItem[] = [];
    const alerts: AlertItem[] = [];
    const errors: string[] = [];
    for (const stock of stocks) {
      try {
        const quote = await getRealQuote(stock.fullCode);
        const minutes = await getRealMinuteData(stock.fullCode);
        const item = toStockPoolItem(quote);
        pool.push(item);
        for (const alert of evaluateStockSignal(item, quote, minutes, settings)) {
          const key = `${alert.fullCode}:${alert.type}`;
          const last = cooldowns.get(key) || 0;
          if (Date.now() - last < COOLDOWN_MS) continue;
          cooldowns.set(key, Date.now());
          alerts.push(alert);
          if (settings.dingtalkEnabled) await sendStockAlert(alert);
        }
      } catch (error) {
        errors.push(`${stock.name || stock.fullCode}：${error instanceof Error ? error.message : '真实行情获取失败'}`);
      }
    }
    return NextResponse.json({
      success: errors.length === stocks.length && stocks.length > 0 ? false : true,
      data: { sleeping: false, marketStatus: status, pool, alerts, errors, dingtalkConfigured: isDingTalkConfigured() },
      error: errors.length === stocks.length && stocks.length > 0 ? errors.join('；') : undefined,
    }, { status: errors.length === stocks.length && stocks.length > 0 ? 502 : 200 });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '监控信号计算失败' }, { status: 400 });
  }
}
