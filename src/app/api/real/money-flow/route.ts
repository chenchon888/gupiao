import { NextResponse } from 'next/server';

const TENCENT_MINUTE_BASE = 'https://web.ifzq.gtimg.cn/appstock/app/minute/query';

/** 获取腾讯分时数据 */
async function fetchMinuteData(fullCode: string) {
  const code = fullCode.toUpperCase();
  let tencentCode = '';
  if (code.startsWith('SH')) tencentCode = 'sh' + code.slice(2);
  else if (code.startsWith('SZ')) tencentCode = 'sz' + code.slice(2);
  else if (code.startsWith('HK')) tencentCode = 'hk' + code.slice(2);
  else return null;

  const url = `${TENCENT_MINUTE_BASE}?code=${tencentCode}`;
  const res = await fetch(url);
  const json = await res.json();
  if (json.code !== 0 || !json.data) return null;
  return json.data[tencentCode] || null;
}

interface MoneyFlowItem {
  time: string;
  price: number;
  volume: number; // 股
  amount: number; // 元
  type: 'big_buy' | 'big_sell' | 'mid_buy' | 'mid_sell' | 'small_buy' | 'small_sell';
}

interface MoneyFlowResult {
  stockCode: string;
  stockName: string;
  date: string;
  totalAmount: number;
  // 主力（大单）：≥100万
  bigBuy: number;
  bigSell: number;
  bigNet: number;
  // 中户：10万~100万
  midBuy: number;
  midSell: number;
  midNet: number;
  // 散户（小单）：<10万
  smallBuy: number;
  smallSell: number;
  smallNet: number;
  // 明细
  details: MoneyFlowItem[];
}

/** 判断主力是否伪装：净流入为正但股价下跌，或净流入为负但股价上涨 */
function detectDisguise(result: MoneyFlowResult, priceChange: number): { disguised: boolean; reason: string } {
  if (result.bigNet > 0 && priceChange < -0.5) {
    return { disguised: true, reason: '主力净流入但股价下跌，疑似主力对倒出货' };
  }
  if (result.bigNet < 0 && priceChange > 0.5) {
    return { disguised: true, reason: '主力净流出但股价上涨，疑似主力挂大单托盘暗中减仓' };
  }
  if (result.bigNet > 0 && result.smallNet > 0 && priceChange < 0) {
    return { disguised: true, reason: '主力+散户均流入但股价下跌，疑似主力利用多账户分散买入' };
  }
  if (result.bigNet > 0 && Math.abs(result.bigNet) > result.totalAmount * 0.3 && Math.abs(priceChange) < 0.2) {
    return { disguised: true, reason: '主力大幅流入但股价几乎不动，疑似主力托盘掩护出货' };
  }
  return { disguised: false, reason: '' };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const fullCode = searchParams.get('code') || '';

  if (!fullCode) {
    return NextResponse.json({ success: false, error: '缺少股票代码' }, { status: 400 });
  }

  try {
    const minuteData = await fetchMinuteData(fullCode);
    if (!minuteData) {
      return NextResponse.json({ success: false, error: '获取分时数据失败' }, { status: 500 });
    }

    const rawData = minuteData.data?.data || [];
    const date = minuteData.data?.date || '';
    const qt = minuteData.qt?.[fullCode.toLowerCase()] || [];
    const stockName = qt[1] || '';

    // 解析分时数据
    let prevPrice = 0;
    let firstPrice = 0;
    let lastPrice = 0;
    const details: MoneyFlowItem[] = [];
    let prevCumAmount = 0;

    // 获取昨收价（从分钟数据第一行推断）
    let preClose = 0;

    for (const entry of rawData) {
      const parts = entry.split(' ');
      if (parts.length < 4) continue;

      const time = parts[0];
      const price = parseFloat(parts[1]);
      const volume = parseInt(parts[2]) || 0; // 股
      const cumAmount = parseFloat(parts[3]) || 0; // 累计成交额（元）

      if (firstPrice === 0) firstPrice = price;
      lastPrice = price;

      // 计算该分钟成交额
      const minuteAmount = cumAmount - prevCumAmount;
      prevCumAmount = cumAmount;

      // 判断买卖方向：与上一分钟价格比较
      let type: MoneyFlowItem['type'];
      const isBuy = price >= prevPrice;
      prevPrice = price;

      // 根据成交额大小分类
      if (minuteAmount >= 1000000) {
        // 大单（主力）：≥100万
        type = isBuy ? 'big_buy' : 'big_sell';
      } else if (minuteAmount >= 100000) {
        // 中单：10万~100万
        type = isBuy ? 'mid_buy' : 'mid_sell';
      } else {
        // 小单（散户）：<10万
        type = isBuy ? 'small_buy' : 'small_sell';
      }

      details.push({
        time,
        price,
        volume,
        amount: minuteAmount,
        type,
      });
    }

    // 统计资金流向
    const result: MoneyFlowResult = {
      stockCode: fullCode,
      stockName,
      date,
      totalAmount: prevCumAmount,
      bigBuy: 0, bigSell: 0, bigNet: 0,
      midBuy: 0, midSell: 0, midNet: 0,
      smallBuy: 0, smallSell: 0, smallNet: 0,
      details: [],
    };

    for (const d of details) {
      if (d.amount <= 0) continue;
      if (d.type === 'big_buy') result.bigBuy += d.amount;
      else if (d.type === 'big_sell') result.bigSell += d.amount;
      else if (d.type === 'mid_buy') result.midBuy += d.amount;
      else if (d.type === 'mid_sell') result.midSell += d.amount;
      else if (d.type === 'small_buy') result.smallBuy += d.amount;
      else if (d.type === 'small_sell') result.smallSell += d.amount;
    }

    result.bigNet = result.bigBuy - result.bigSell;
    result.midNet = result.midBuy - result.midSell;
    result.smallNet = result.smallBuy - result.smallSell;

    // 价格涨跌幅（%）
    const priceChange = firstPrice > 0 ? ((lastPrice - firstPrice) / firstPrice) * 100 : 0;

    // 检测主力伪装
    const disguise = detectDisguise(result, priceChange);

    return NextResponse.json({
      success: true,
      data: {
        ...result,
        priceChange,
        disguise,
        // 只返回最近60条明细（避免数据过大）
        details: details.slice(-60),
      },
    });
  } catch (error) {
    console.error('资金流向分析失败:', error);
    return NextResponse.json(
      { success: false, error: '资金流向分析失败' },
      { status: 500 }
    );
  }
}