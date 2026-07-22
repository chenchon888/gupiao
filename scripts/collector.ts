#!/usr/bin/env node
/**
 * 数据采集服务 - 定时从腾讯财经拉取实时行情并写入 PostgreSQL
 *
 * 用法:
 *   pnpm tsx scripts/collector.ts
 *
 * 环境变量:
 *   DATABASE_URL - PostgreSQL 连接字符串
 *   COLLECT_INTERVAL - 采集间隔(毫秒), 默认 5000
 *   STOCK_CODES - 采集的股票代码, 逗号分隔, 如 "SH600519,SZ000858"
 */

import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/stockdb';
const COLLECT_INTERVAL = parseInt(process.env.COLLECT_INTERVAL || '5000');
const DEFAULT_STOCKS = [
  'SH600519', 'SZ000858', 'SZ300750', 'SZ002594', 'SH601318',
  'SH600036', 'SZ000001', 'SH601012', 'SH600900', 'SH601888',
  'SH600030', 'SH601166', 'SZ000333', 'SH600276', 'SH603259',
];

const pool = new Pool({ connectionString: DATABASE_URL });

async function fetchRealtimeQuotes(codes: string[]): Promise<any[]> {
  const query = codes.join(',');
  const url = `https://qt.gtimg.cn/q=${query}`;

  const response = await fetch(url);
  const buffer = await response.arrayBuffer();
  const decoder = new TextDecoder('gbk');
  const text = decoder.decode(buffer);

  const quotes: any[] = [];
  const lines = text.split(';').filter((l) => l.trim());

  for (const line of lines) {
    const match = line.match(/v_(\w+)="(.*)"/);
    if (!match) continue;

    const code = match[1];
    const fields = match[2].split('~');
    if (fields.length < 46) continue;

    const price = parseFloat(fields[3]);
    if (!price || price <= 0) continue;

    quotes.push({
      code: fields[2],
      name: fields[1],
      price,
      preClose: parseFloat(fields[4]),
      open: parseFloat(fields[5]),
      volume: parseInt(fields[6]) * 100,
      buyVolume: parseInt(fields[7]) * 100,
      sellVolume: parseInt(fields[8]) * 100,
      bid1Price: parseFloat(fields[9]),
      bid1Volume: parseInt(fields[10]) * 100,
      bid2Price: parseFloat(fields[11]),
      bid2Volume: parseInt(fields[12]) * 100,
      bid3Price: parseFloat(fields[13]),
      bid3Volume: parseInt(fields[14]) * 100,
      bid4Price: parseFloat(fields[15]),
      bid4Volume: parseInt(fields[16]) * 100,
      bid5Price: parseFloat(fields[17]),
      bid5Volume: parseInt(fields[18]) * 100,
      ask1Price: parseFloat(fields[19]),
      ask1Volume: parseInt(fields[20]) * 100,
      ask2Price: parseFloat(fields[21]),
      ask2Volume: parseInt(fields[22]) * 100,
      ask3Price: parseFloat(fields[23]),
      ask3Volume: parseInt(fields[24]) * 100,
      ask4Price: parseFloat(fields[25]),
      ask4Volume: parseInt(fields[26]) * 100,
      ask5Price: parseFloat(fields[27]),
      ask5Volume: parseInt(fields[28]) * 100,
      recentTrade: fields[29],
      datetime: fields[30],
      change: parseFloat(fields[31]),
      changePct: parseFloat(fields[32]),
      high: parseFloat(fields[33]),
      low: parseFloat(fields[34]),
      priceVolumeAmount: fields[35],
      volumeLots: parseInt(fields[36]) * 100,
      amount: parseFloat(fields[37]),
      turnoverRate: parseFloat(fields[38]),
      pe: parseFloat(fields[39]),
      amplitude: parseFloat(fields[43]),
      marketCap: parseFloat(fields[44]),
      floatMarketCap: parseFloat(fields[45]),
      pb: parseFloat(fields[46]),
      limitUp: parseFloat(fields[47]),
      limitDown: parseFloat(fields[48]),
      market: code.startsWith('SH') ? 'SH' : code.startsWith('SZ') ? 'SZ' : 'HK',
      fullCode: code,
    });
  }

  return quotes;
}

async function saveQuotes(quotes: any[]) {
  const client = await pool.connect();
  try {
    for (const q of quotes) {
      await client.query(
        `INSERT INTO realtime_quotes (
          stock_code, stock_name, price, pre_close, open, high, low,
          volume, amount, turnover_rate, pe, pb, market_cap, float_market_cap,
          change_amount, change_pct, amplitude, market, high_52w, low_52w,
          bid1_price, bid1_volume, ask1_price, ask1_volume
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
          $15, $16, $17, $18, $19, $20, $21, $22, $23, $24
        )`,
        [
          q.code, q.name, q.price, q.preClose, q.open, q.high, q.low,
          q.volume, q.amount, q.turnoverRate, q.pe, q.pb, q.marketCap, q.floatMarketCap,
          q.change, q.changePct, q.amplitude, q.market, q.high, q.low,
          q.bid1Price, q.bid1Volume, q.ask1Price, q.ask1Volume,
        ]
      );
    }
    console.log(`[${new Date().toLocaleTimeString()}] Saved ${quotes.length} quotes`);
  } finally {
    client.release();
  }
}

async function main() {
  const stockCodes = process.env.STOCK_CODES
    ? process.env.STOCK_CODES.split(',').map((s) => s.trim())
    : DEFAULT_STOCKS;

  console.log('=== Stock Data Collector ===');
  console.log(`Database: ${DATABASE_URL}`);
  console.log(`Interval: ${COLLECT_INTERVAL}ms`);
  console.log(`Stocks: ${stockCodes.length} codes`);
  console.log('Press Ctrl+C to stop\n');

  while (true) {
    try {
      const quotes = await fetchRealtimeQuotes(stockCodes);
      if (quotes.length > 0) {
        await saveQuotes(quotes);
      }
    } catch (err) {
      console.error('[Error]', (err as Error).message);
    }

    await new Promise((resolve) => setTimeout(resolve, COLLECT_INTERVAL));
  }
}

main().catch(console.error);
