import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getRealKLine, getRealQuote } from '@/lib/real-stock-api';
import { countAShareTradingDays, isMonitoredSecurity } from '@/lib/a-share';
import { mutateSimAccount, readSimAccount } from '@/lib/sim-trading-store';
import { calculateBreakEvenPrice, calculateFees, createDefaultAccount, normalizeAccount, recalculateAccount, shanghaiDate, type FeePreset, type SimAccount, type SimPosition, type SimTrade } from '@/lib/sim-trading-core';
import { sendDisciplineAlert, sendTradeNotification } from '@/lib/dingtalk';

export const dynamic = 'force-dynamic';

type SimRequest = {
  action?: 'buy' | 'sell' | 'refresh' | 'settings' | 'reset' | 'import' | 'protect-breakeven';
  fullCode?: string; quantity?: number; reason?: string; stopLoss?: number; trailingProfit?: number;
  feePreset?: FeePreset; dingtalkEnabled?: boolean; account?: unknown;
  halfProfitPercent?: number; staleTradingDays?: number; staleProfitPercent?: number;
};

function timeText(): string {
  return new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}

function validQuantity(value: unknown): number {
  const quantity = Number(value);
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity % 100 !== 0) throw new Error('委托数量必须为 100 股的正整数倍');
  return quantity;
}

export async function GET() {
  try {
    const account = await readSimAccount();
    return NextResponse.json({ success: true, data: recalculateAccount(account) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '读取模拟账户失败' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let body: SimRequest;
  try { body = await request.json() as SimRequest; }
  catch { return NextResponse.json({ success: false, error: '请求 JSON 格式无效' }, { status: 400 }); }
  try {
    const pending: { notify?: () => Promise<boolean> } = {};
    let warnings: string[] = [];
    const account = await mutateSimAccount(async (state) => {
      recalculateAccount(state);
      if (body.action === 'import') {
        const restored = normalizeAccount(body.account);
        Object.assign(state, restored, { revision: state.revision, updatedAt: new Date().toISOString() });
        return state;
      }
      if (body.action === 'reset') {
        Object.assign(state, createDefaultAccount(), { revision: state.revision });
        return state;
      }
      if (body.action === 'settings') {
        if (body.feePreset) {
          if (!['low', 'standard', 'etf'].includes(body.feePreset)) throw new Error('未知费率预设');
          state.feePreset = body.feePreset;
        }
        if (typeof body.dingtalkEnabled === 'boolean') state.dingtalkEnabled = body.dingtalkEnabled;
        if (body.halfProfitPercent !== undefined) {
          const value = Number(body.halfProfitPercent);
          if (!Number.isFinite(value) || value <= 0 || value > 100) throw new Error('半仓止盈阈值须在 0 到 100% 之间');
          state.halfProfitPercent = value;
        }
        if (body.staleTradingDays !== undefined) {
          const value = Number(body.staleTradingDays);
          if (!Number.isInteger(value) || value < 1 || value > 250) throw new Error('时间止损交易日须为 1 到 250 的整数');
          state.staleTradingDays = value;
        }
        if (body.staleProfitPercent !== undefined) {
          const value = Number(body.staleProfitPercent);
          if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error('时间止损浮盈阈值须在 0 到 100% 之间');
          state.staleProfitPercent = value;
        }
        return state;
      }
      if (body.action === 'protect-breakeven') {
        const fullCode = String(body.fullCode || '').trim().toLowerCase();
        const position = state.positions.find((item) => item.fullCode === fullCode);
        if (!position) throw new Error('当前账户没有该证券持仓');
        if (!position.partialSold) throw new Error('请先完成一次部分止盈，再设置底仓保本保护');
        position.stopLoss = Math.max(position.stopLoss, calculateBreakEvenPrice(position.costPrice, state.feePreset));
        position.breakEvenProtected = true;
        position.ma5BreakEnabled = true;
        return state;
      }
      if (body.action === 'refresh') {
        warnings = [];
        const today = shanghaiDate();
        for (const position of state.positions) {
          try {
            const quote = await getRealQuote(position.fullCode);
            position.currentPrice = quote.price;
            position.highestPrice = Math.max(position.highestPrice, quote.price);
            const profitPercent = position.costPrice > 0 ? (quote.price / position.costPrice - 1) * 100 : 0;
            const holdingDays = countAShareTradingDays(position.firstBuyDate, today);
            const notify = async (title: string, content: string) => {
              if (!state.dingtalkEnabled) return;
              const delivered = await sendDisciplineAlert(position.name, position.fullCode, title, content);
              if (!delivered) warnings.push(`${position.fullCode} ${title}已记录，但钉钉发送失败`);
            };
            if (profitPercent >= state.halfProfitPercent && !position.halfProfitNotified) {
              position.halfProfitNotified = true;
              await notify('半仓止盈提示', `现价 ${quote.price.toFixed(2)}，持仓浮盈 ${profitPercent.toFixed(2)}%，已达到 +${state.halfProfitPercent}% 纪律线。请复核是否部分止盈。`);
            }
            if (holdingDays >= state.staleTradingDays && profitPercent < state.staleProfitPercent && position.lastStaleAlertDate !== today) {
              position.lastStaleAlertDate = today;
              await notify('资金僵死/时间止损', `已持有 ${holdingDays} 个交易日，当前浮盈 ${profitPercent.toFixed(2)}%，低于 ${state.staleProfitPercent}%。请复核资金占用与原始买入逻辑。`);
            }
            if (position.ma5BreakEnabled) {
              try {
                const daily = await getRealKLine(position.fullCode, 'day', 5);
                if (daily.length < 5) throw new Error('真实日 K 不足 5 根，无法计算 MA5');
                position.ma5 = daily.slice(-5).reduce((sum, item) => sum + item.close, 0) / 5;
                if (quote.price < position.ma5 && position.lastMa5AlertDate !== today) {
                  position.lastMa5AlertDate = today;
                  await notify('底仓跌破 MA5 提醒', `现价 ${quote.price.toFixed(2)}，真实 MA5 ${position.ma5.toFixed(2)}。请复核底仓保护纪律。`);
                }
              } catch (error) {
                warnings.push(`${position.fullCode} MA5 检查失败：${error instanceof Error ? error.message : '真实日 K 不可用'}`);
              }
            }
            if (quote.price <= position.stopLoss) await notify('止损预警', `现价 ${quote.price.toFixed(2)}，止损线 ${position.stopLoss.toFixed(2)}`);
            else if (quote.price <= position.trailingProfit && position.highestPrice > position.trailingProfit) await notify('移动止盈预警', `现价 ${quote.price.toFixed(2)}，移动止盈线 ${position.trailingProfit.toFixed(2)}，期间最高 ${position.highestPrice.toFixed(2)}`);
          } catch (error) {
            warnings.push(`${position.fullCode} ${position.name}：${error instanceof Error ? error.message : '真实行情刷新失败'}`);
          }
        }
        recalculateAccount(state);
        return state;
      }
      if (body.action !== 'buy' && body.action !== 'sell') throw new Error('未知模拟账户操作');
      recalculateAccount(state);
      const fullCode = String(body.fullCode || '').trim().toLowerCase();
      const code = fullCode.replace(/^(sh|sz)/, '');
      if (!isMonitoredSecurity(code)) throw new Error('仅支持沪深主板股票或 51/15/58 开头场内 ETF');
      const quantity = validQuantity(body.quantity);
      const quote = await getRealQuote(fullCode);
      if (!quote.price || quote.price <= 0) throw new Error('真实行情价格无效，已拒绝成交');
      const fees = calculateFees(quote.price * quantity, body.action === 'buy' ? 'BUY' : 'SELL', state.feePreset);
      const amount = quote.price * quantity;
      let realizedProfit: number | undefined;

      if (body.action === 'buy') {
        const reason = body.reason?.trim();
        if (!reason) throw new Error('买入理由不能为空');
        const stopLoss = Number(body.stopLoss), trailingProfit = Number(body.trailingProfit);
        if (!Number.isFinite(stopLoss) || stopLoss <= 0 || stopLoss >= 50) throw new Error('止损幅度必须大于 0 且小于 50%');
        if (!Number.isFinite(trailingProfit) || trailingProfit <= 0 || trailingProfit > 200) throw new Error('移动止盈目标必须大于 0 且不超过 200%');
        const totalCost = amount + fees.total;
        if (state.cash < totalCost) throw new Error(`可用资金不足，含费用需要 ¥${totalCost.toFixed(2)}`);
        state.cash -= totalCost;
        const existing = state.positions.find((item) => item.fullCode === fullCode);
        if (existing) {
          const totalQuantity = existing.quantity + quantity;
          existing.costPrice = (existing.costPrice * existing.quantity + amount + fees.total) / totalQuantity;
          existing.quantity = totalQuantity; existing.currentPrice = quote.price;
          existing.highestPrice = Math.max(existing.highestPrice, quote.price);
          existing.buyReason = `${existing.buyReason}；${timeText()}：${reason}`;
          existing.lastBuyDate = shanghaiDate();
        } else {
          const position: SimPosition = {
            code, fullCode, name: quote.name, quantity, availableQuantity: 0,
            costPrice: (amount + fees.total) / quantity, currentPrice: quote.price,
            marketValue: amount, profitLoss: -fees.total, profitLossPercent: 0,
            stopLoss: quote.price * (1 - stopLoss / 100), trailingProfit: quote.price * (1 + trailingProfit / 100),
            highestPrice: quote.price, buyReason: reason,
            firstBuyDate: shanghaiDate(), lastBuyDate: shanghaiDate(),
            partialSold: false, breakEvenProtected: false, ma5BreakEnabled: false, halfProfitNotified: false,
          };
          state.positions.push(position);
        }
        pending.notify = () => sendTradeNotification('BUY', fullCode, quote.name, quote.price, quantity, amount, `佣金 ${fees.commission.toFixed(2)} / 印花税 ${fees.stampTax.toFixed(2)} / 过户费 ${fees.transferFee.toFixed(2)}`);
      } else {
        const position = state.positions.find((item) => item.fullCode === fullCode);
        if (!position) throw new Error('当前账户没有该证券持仓');
        if (position.availableQuantity < quantity) throw new Error(`可卖数量不足（T+1），当前可卖 ${position.availableQuantity} 股`);
        const cost = position.costPrice * quantity;
        const netAmount = amount - fees.total;
        realizedProfit = netAmount - cost;
        state.cash += netAmount; state.realizedProfit += realizedProfit;
        position.quantity -= quantity; position.availableQuantity -= quantity;
        if (position.quantity > 0) position.partialSold = true;
        if (position.quantity === 0) state.positions = state.positions.filter((item) => item.fullCode !== fullCode);
        pending.notify = () => sendTradeNotification('SELL', fullCode, quote.name, quote.price, quantity, amount, `佣金 ${fees.commission.toFixed(2)} / 印花税 ${fees.stampTax.toFixed(2)} / 过户费 ${fees.transferFee.toFixed(2)}`);
      }

      const trade: SimTrade = {
        id: randomUUID(), code, name: quote.name, type: body.action === 'buy' ? 'BUY' : 'SELL',
        price: quote.price, quantity, amount, fees,
        netAmount: body.action === 'buy' ? -(amount + fees.total) : amount - fees.total,
        timestamp: Date.now(), timeStr: timeText(), reason: body.reason?.trim(), realizedProfit,
      };
      state.trades.unshift(trade);
      recalculateAccount(state);
      return state;
    });
    const notify = pending.notify;
    if (notify && account.dingtalkEnabled) {
      const delivered = await notify();
      if (!delivered) warnings.push('成交已保存，但钉钉通知发送失败');
    }
    return NextResponse.json({ success: true, data: account as SimAccount, warnings });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '模拟账户操作失败' }, { status: 400 });
  }
}
