import { NextResponse } from 'next/server';
import { getRealQuote } from '@/lib/real-stock-api';
import {
  buildHoldingsSummary,
  createHolding,
  deleteHolding,
  readHoldingsLedger,
  updateHolding,
  type HoldingCostMode,
  type HoldingInput,
} from '@/lib/holdings-store';
import { refreshHoldingDiagnostic, scanHoldingsDiagnostics, scanHoldingsRisk } from '@/lib/holdings-monitor';
import type { FeePreset } from '@/lib/sim-trading-core';

export const dynamic = 'force-dynamic';

function numeric(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseInput(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') throw new Error('请求参数格式不正确');
  return value as Record<string, unknown>;
}

function feePreset(value: unknown): FeePreset {
  return value === 'standard' || value === 'etf' ? value : 'low';
}

function costMode(value: unknown): HoldingCostMode {
  return value === 'trade' ? 'trade' : 'account';
}

export async function GET() {
  try {
    const ledger = await readHoldingsLedger();
    return NextResponse.json({ success: true, data: { records: ledger.records, summary: buildHoldingsSummary(ledger.records) } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '持仓台账读取失败' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = parseInput(await request.json());
    const action = String(body.action || 'add');
    if (action === 'scan') {
      const result = await scanHoldingsDiagnostics(new Date());
      return NextResponse.json({ success: true, data: { ...result, summary: buildHoldingsSummary(result.records) } });
    }
    if (action === 'risk') {
      const result = await scanHoldingsRisk(new Date());
      const ledger = await readHoldingsLedger();
      return NextResponse.json({ success: true, data: { ...result, records: ledger.records, summary: buildHoldingsSummary(ledger.records) } });
    }
    const code = String(body.code || body.fullCode || '').trim();
    if (!code) throw new Error('股票代码不能为空');
    const quote = await getRealQuote(code);
    if (!quote.price || quote.price <= 0) throw new Error('真实行情未返回有效现价，暂不能加入台账');
    const costPrice = numeric(body.costPrice);
    const quantity = numeric(body.quantity);
    if (costPrice === undefined || costPrice <= 0) throw new Error('我的持仓成本价必须大于 0');
    if (quantity === undefined || quantity <= 0) throw new Error('持仓股数必须大于 0');
    const input: HoldingInput = {
      code: quote.code,
      fullCode: `${quote.market}${quote.code}`,
      name: quote.name,
      costMode: costMode(body.costMode),
      costPrice,
      quantity: Math.floor(quantity),
      buyDate: body.buyDate ? String(body.buyDate) : undefined,
      feePreset: feePreset(body.feePreset),
      lowerPrice: numeric(body.lowerPrice) ?? null,
      lowerPercent: numeric(body.lowerPercent),
      highProfitTrigger: numeric(body.highProfitTrigger),
      highDrawdownPercent: numeric(body.highDrawdownPercent),
      turnoverLimit: numeric(body.turnoverLimit),
      volumeMultiple: numeric(body.volumeMultiple),
      churnDrawdownPercent: numeric(body.churnDrawdownPercent),
      staleTradingDays: numeric(body.staleTradingDays),
      staleProfitPercent: numeric(body.staleProfitPercent),
      currentPrice: quote.price,
    };
    const created = await createHolding(input);
    const record = await refreshHoldingDiagnostic(created.id) ?? created;
    const ledger = await readHoldingsLedger();
    return NextResponse.json({ success: true, data: { record, records: ledger.records, summary: buildHoldingsSummary(ledger.records) } }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : '持仓台账操作失败';
    const status = /已存在|不能为空|必须大于|格式|不存在/.test(message) ? 400 : 502;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}

export async function PUT(request: Request) {
  try {
    const body = parseInput(await request.json());
    const id = String(body.id || '');
    if (!id) throw new Error('缺少持仓记录 ID');
    const patch: Partial<HoldingInput> = {};
    for (const key of ['costPrice', 'quantity', 'lowerPrice', 'lowerPercent', 'highProfitTrigger', 'highDrawdownPercent', 'turnoverLimit', 'volumeMultiple', 'churnDrawdownPercent', 'staleTradingDays', 'staleProfitPercent'] as const) {
      if (body[key] !== undefined && body[key] !== null && body[key] !== '') patch[key] = numeric(body[key]);
    }
    if (body.buyDate !== undefined) patch.buyDate = String(body.buyDate);
    if (body.costMode !== undefined) patch.costMode = costMode(body.costMode);
    if (body.feePreset !== undefined) patch.feePreset = feePreset(body.feePreset);
    const updated = await updateHolding(id, patch);
    const record = await refreshHoldingDiagnostic(updated.id) ?? updated;
    const ledger = await readHoldingsLedger();
    return NextResponse.json({ success: true, data: { record, records: ledger.records, summary: buildHoldingsSummary(ledger.records) } });
  } catch (error) {
    const message = error instanceof Error ? error.message : '持仓台账更新失败';
    return NextResponse.json({ success: false, error: message }, { status: /不存在|缺少|必须大于|格式/.test(message) ? 400 : 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') || '';
    if (!id) throw new Error('缺少持仓记录 ID');
    await deleteHolding(id);
    const ledger = await readHoldingsLedger();
    return NextResponse.json({ success: true, data: { records: ledger.records, summary: buildHoldingsSummary(ledger.records) } });
  } catch (error) {
    const message = error instanceof Error ? error.message : '持仓台账删除失败';
    return NextResponse.json({ success: false, error: message }, { status: /不存在|缺少/.test(message) ? 400 : 500 });
  }
}
