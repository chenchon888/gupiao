import os from 'node:os';
import QRCode from 'qrcode';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const addresses = Object.values(os.networkInterfaces()).flatMap((items) => items || [])
      .filter((item) => item.family === 'IPv4' && !item.internal)
      .map((item) => item.address)
      .filter((address, index, all) => all.indexOf(address) === index)
      .sort((a, b) => Number(!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a)) - Number(!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(b)));
    if (!addresses.length) return NextResponse.json({ success: false, error: '未发现非回环 IPv4 网卡，请连接局域网后重试' }, { status: 503 });
    const port = process.env.DEPLOY_RUN_PORT || process.env.PORT || '3000';
    const url = `http://${addresses[0]}:${port}`;
    const svg = await QRCode.toString(url, { type: 'svg', margin: 1, width: 220, errorCorrectionLevel: 'M', color: { dark: '#0f172a', light: '#ffffff' } });
    return NextResponse.json({ success: true, data: { url, addresses: addresses.map((address) => `http://${address}:${port}`), port: Number(port), svg } }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (reason) { return NextResponse.json({ success: false, error: '生成本地访问二维码失败', detail: reason instanceof Error ? reason.message : String(reason) }, { status: 500 }); }
}
