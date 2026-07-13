import type { Metadata, Viewport } from 'next';
import { Inspector } from 'react-dev-inspector';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'StockAI - 股票数据分析工具',
    template: '%s | StockAI',
  },
  description:
    '专业的股票数据分析工具，支持A股、港股、美股行情查询，K线图表、技术指标MACD/KDJ/RSI/布林带分析，基本面数据一览，自选股管理。',
  keywords: [
    '股票分析',
    'K线图',
    '技术指标',
    'MACD',
    'KDJ',
    'RSI',
    '布林带',
    'A股',
    '港股',
    '美股',
    '自选股',
  ],
  authors: [{ name: 'StockAI' }],
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const isDev = process.env.NODE_ENV === 'development';
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased">
        {children}
        {isDev && <Inspector />}
      </body>
    </html>
  );
}
