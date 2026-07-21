'use client';

import { useState, useEffect, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import {
  Play,
  Pause,
  RotateCcw,
  TrendingUp,
  TrendingDown,
  Wallet,
  PieChart,
  History,
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
  RefreshCw,
} from 'lucide-react';
import { useSimTrading } from '@/hooks/use-sim-trading';
import { formatNumber, formatPercent, formatAmount } from '@/lib/utils';
import type { PositionItem } from '@/types/stock';

export default function SimTradingPage() {
  const {
    state,
    isLoading,
    buyStock,
    sellStock,
    refreshQuotes,
    startMonitor,
    stopMonitor,
    resetAccount,
  } = useSimTrading();

  const [activeTab, setActiveTab] = useState<'positions' | 'orders' | 'fills'>('positions');
  const [tradeCode, setTradeCode] = useState('SH600519');
  const [tradeName, setTradeName] = useState('贵州茅台');
  const [tradePrice, setTradePrice] = useState<number | null>(null);
  const [tradeShares, setTradeShares] = useState(100);
  const [tradeType, setTradeType] = useState<'buy' | 'sell'>('buy');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // 总资产曲线图
  const equityOption = useMemo(() => {
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(20, 20, 30, 0.95)',
        borderColor: '#2d2d3a',
        textStyle: { color: '#e5e7eb' },
        formatter: (params: any[]) => {
          const p = params[0];
          return `${p.axisValue}<br/>总资产：<span style="color:#f59e0b;font-weight:600">¥${formatNumber(p.value)}</span>`;
        },
      },
      grid: { left: 60, right: 20, top: 20, bottom: 30 },
      xAxis: {
        type: 'category',
        data: state.equityCurve.map((p) => p.date),
        axisLine: { lineStyle: { color: '#374151' } },
        axisLabel: { color: '#9ca3af', fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        axisLine: { lineStyle: { color: '#374151' } },
        axisLabel: {
          color: '#9ca3af',
          fontSize: 10,
          formatter: (v: number) => (v / 10000).toFixed(0) + '万',
        },
        splitLine: { lineStyle: { color: '#1f2937', type: 'dashed' } },
      },
      series: [
        {
          type: 'line',
          data: state.equityCurve.map((p) => p.value),
          smooth: true,
          lineStyle: { color: '#f59e0b', width: 2 },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(245, 158, 11, 0.3)' },
                { offset: 1, color: 'rgba(245, 158, 11, 0)' },
              ],
            },
          },
          symbol: 'none',
        },
      ],
    };
  }, [state.equityCurve]);

  // 持仓饼图
  const pieOption = useMemo(() => {
    if (state.positions.length === 0) {
      return {
        tooltip: { show: false },
        series: [
          {
            type: 'pie',
            radius: ['60%', '80%'],
            data: [{ value: 1, name: '空仓', itemStyle: { color: '#374151' } }],
            label: { show: true, color: '#6b7280', formatter: '空仓' },
            labelLine: { show: false },
          },
        ],
      };
    }
    const colors = ['#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#f97316', '#06b6d4', '#84cc16'];
    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(20, 20, 30, 0.95)',
        borderColor: '#2d2d3a',
        textStyle: { color: '#e5e7eb' },
        formatter: (p: any) => `${p.name}<br/>市值：¥${formatNumber(p.value)}<br/>占比：${p.percent}%`,
      },
      series: [
        {
          type: 'pie',
          radius: ['55%', '80%'],
          center: ['50%', '50%'],
          data: state.positions.map((p, i) => ({
            value: p.marketValue,
            name: p.name,
            itemStyle: { color: colors[i % colors.length] },
          })),
          label: { show: false },
          labelLine: { show: false },
        },
      ],
    };
  }, [state.positions]);

  // 执行交易
  const handleTrade = async () => {
    setMessage(null);
    if (!tradeCode) {
      setMessage({ type: 'error', text: '请输入股票代码' });
      return;
    }
    if (tradeShares <= 0) {
      setMessage({ type: 'error', text: '请输入交易数量' });
      return;
    }

    let result;
    if (tradeType === 'buy') {
      result = await buyStock(tradeCode, tradeName, tradeShares);
    } else {
      result = await sellStock(tradeCode, tradeShares);
    }

    if (result.success) {
      setMessage({ type: 'success', text: `${tradeType === 'buy' ? '买入' : '卖出'}成功！` });
      setTimeout(() => setMessage(null), 3000);
    } else {
      setMessage({ type: 'error', text: result.error || '交易失败' });
    }
  };

  // 快捷选择持仓
  const selectPosition = (p: PositionItem) => {
    setTradeCode(p.code);
    setTradeName(p.name);
    setTradePrice(p.currentPrice);
    setTradeShares(p.availableShares || 100);
    setTradeType('sell');
  };

  const totalProfitColor = state.account.totalProfit >= 0 ? 'text-red-500' : 'text-green-500';
  const todayProfitColor = state.account.todayProfit >= 0 ? 'text-red-500' : 'text-green-500';

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 p-3 overflow-auto">
      {/* 账户信息卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-gray-800/60 backdrop-blur rounded-lg p-3 border border-gray-700/50">
          <div className="flex items-center gap-1.5 text-gray-400 text-xs mb-1">
            <Wallet className="w-3.5 h-3.5" />
            总资产
          </div>
          <div className="text-xl font-bold text-amber-400 tabular-nums">
            ¥{formatNumber(state.account.totalAsset)}
          </div>
        </div>
        <div className="bg-gray-800/60 backdrop-blur rounded-lg p-3 border border-gray-700/50">
          <div className="flex items-center gap-1.5 text-gray-400 text-xs mb-1">
            <DollarSign className="w-3.5 h-3.5" />
            可用资金
          </div>
          <div className="text-lg font-semibold text-blue-400 tabular-nums">
            ¥{formatNumber(state.account.availableCash)}
          </div>
        </div>
        <div className="bg-gray-800/60 backdrop-blur rounded-lg p-3 border border-gray-700/50">
          <div className="flex items-center gap-1.5 text-gray-400 text-xs mb-1">
            <PieChart className="w-3.5 h-3.5" />
            持仓市值
          </div>
          <div className="text-lg font-semibold text-cyan-400 tabular-nums">
            ¥{formatNumber(state.account.marketValue)}
          </div>
        </div>
        <div className="bg-gray-800/60 backdrop-blur rounded-lg p-3 border border-gray-700/50">
          <div className="flex items-center gap-1.5 text-gray-400 text-xs mb-1">
            {state.account.totalProfit >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5 text-red-500" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-green-500" />
            )}
            总盈亏
          </div>
          <div className={`text-lg font-semibold tabular-nums ${totalProfitColor}`}>
            {state.account.totalProfit >= 0 ? '+' : ''}¥{formatNumber(state.account.totalProfit)}
          </div>
          <div className={`text-xs tabular-nums ${totalProfitColor}`}>
            {state.account.totalProfitPercent >= 0 ? '+' : ''}
            {formatPercent(state.account.totalProfitPercent)}
          </div>
        </div>
        <div className="bg-gray-800/60 backdrop-blur rounded-lg p-3 border border-gray-700/50">
          <div className="flex items-center gap-1.5 text-gray-400 text-xs mb-1">今日盈亏</div>
          <div className={`text-lg font-semibold tabular-nums ${todayProfitColor}`}>
            {state.account.todayProfit >= 0 ? '+' : ''}¥{formatNumber(state.account.todayProfit)}
          </div>
          <div className={`text-xs tabular-nums ${todayProfitColor}`}>
            {state.account.todayProfitPercent >= 0 ? '+' : ''}
            {formatPercent(state.account.todayProfitPercent)}
          </div>
        </div>
        <div className="bg-gray-800/60 backdrop-blur rounded-lg p-3 border border-gray-700/50 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-gray-400 text-xs mb-1">实时行情</div>
            <div className={`text-sm font-medium ${state.isRunning ? 'text-green-400' : 'text-gray-500'}`}>
              {state.isRunning ? '运行中' : '已暂停'}
            </div>
          </div>
          <div className="flex gap-1">
            <button
              onClick={state.isRunning ? stopMonitor : startMonitor}
              className="p-2 rounded-md bg-gray-700 hover:bg-gray-600 transition-colors"
              title={state.isRunning ? '暂停' : '启动'}
            >
              {state.isRunning ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4" />
              )}
            </button>
            <button
              onClick={() => {
                if (confirm('确定要重置账户吗？所有持仓和交易记录将被清空。')) {
                  resetAccount();
                }
              }}
              className="p-2 rounded-md bg-gray-700 hover:bg-red-600/20 hover:text-red-400 transition-colors"
              title="重置账户"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 主体区域 */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* 左侧：资产曲线 + 持仓分布 */}
        <div className="lg:col-span-2 flex flex-col gap-3 min-h-0">
          {/* 资产曲线图 */}
          <div className="bg-gray-800/60 backdrop-blur rounded-lg border border-gray-700/50 p-3 flex-1 min-h-[220px]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">总资产曲线</span>
              <span className="text-xs text-gray-500">初始资金：¥{formatNumber(state.account.initialCapital)}</span>
            </div>
            <ReactECharts option={equityOption} style={{ height: 200 }} notMerge />
          </div>

          {/* 持仓/委托/成交 Tab */}
          <div className="bg-gray-800/60 backdrop-blur rounded-lg border border-gray-700/50 flex flex-col flex-1 min-h-0">
            <div className="flex border-b border-gray-700/50">
              {[
                { key: 'positions', label: '持仓', icon: PieChart },
                { key: 'orders', label: '委托', icon: History },
                { key: 'fills', label: '成交', icon: TrendingUp },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key as typeof activeTab)}
                  className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                    activeTab === tab.key
                      ? 'text-amber-400 border-amber-400'
                      : 'text-gray-400 border-transparent hover:text-gray-200'
                  }`}
                >
                  <tab.icon className="w-3.5 h-3.5 inline mr-1.5" />
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-auto min-h-0">
              {activeTab === 'positions' && (
                state.positions.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-gray-500 text-sm py-8">
                    暂无持仓，使用右侧面板买入股票
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="text-xs text-gray-400 sticky top-0 bg-gray-800/90 backdrop-blur">
                      <tr className="border-b border-gray-700/50">
                        <th className="text-left p-2 font-normal">名称</th>
                        <th className="text-right p-2 font-normal">持仓</th>
                        <th className="text-right p-2 font-normal">成本</th>
                        <th className="text-right p-2 font-normal">现价</th>
                        <th className="text-right p-2 font-normal">盈亏</th>
                        <th className="text-right p-2 font-normal">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.positions.map((p) => {
                        const profitColor = p.profit >= 0 ? 'text-red-500' : 'text-green-500';
                        return (
                          <tr
                            key={p.code}
                            className="border-b border-gray-700/30 hover:bg-gray-700/30 cursor-pointer"
                            onClick={() => selectPosition(p)}
                          >
                            <td className="p-2">
                              <div className="font-medium">{p.name}</div>
                              <div className="text-xs text-gray-500">{p.code}</div>
                            </td>
                            <td className="text-right p-2 tabular-nums">
                              <div>{formatNumber(p.shares)}</div>
                              <div className="text-xs text-gray-500">可用{p.availableShares}</div>
                            </td>
                            <td className="text-right p-2 tabular-nums text-gray-400">
                              {formatNumber(p.avgCost, 2)}
                            </td>
                            <td className="text-right p-2 tabular-nums font-medium">
                              {formatNumber(p.currentPrice, 2)}
                            </td>
                            <td className={`text-right p-2 tabular-nums ${profitColor}`}>
                              <div>
                                {p.profit >= 0 ? '+' : ''}¥{formatNumber(p.profit)}
                              </div>
                              <div className="text-xs">
                                {p.profitPercent >= 0 ? '+' : ''}
                                {formatPercent(p.profitPercent)}
                              </div>
                            </td>
                            <td className="text-right p-2">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  selectPosition(p);
                                }}
                                className="px-2 py-1 text-xs bg-green-600/20 text-green-400 rounded hover:bg-green-600/30"
                              >
                                卖出
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )
              )}

              {activeTab === 'orders' && (
                state.orders.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-gray-500 text-sm py-8">
                    暂无委托记录
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="text-xs text-gray-400 sticky top-0 bg-gray-800/90 backdrop-blur">
                      <tr className="border-b border-gray-700/50">
                        <th className="text-left p-2 font-normal">股票</th>
                        <th className="text-center p-2 font-normal">方向</th>
                        <th className="text-right p-2 font-normal">委托价</th>
                        <th className="text-right p-2 font-normal">数量</th>
                        <th className="text-center p-2 font-normal">状态</th>
                        <th className="text-right p-2 font-normal">时间</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.orders.map((o) => (
                        <tr key={o.id} className="border-b border-gray-700/30 hover:bg-gray-700/30">
                          <td className="p-2">
                            <div className="font-medium">{o.name}</div>
                            <div className="text-xs text-gray-500">{o.code}</div>
                          </td>
                          <td className="text-center p-2">
                            <span
                              className={`px-1.5 py-0.5 text-xs rounded ${
                                o.type === 'buy'
                                  ? 'bg-red-500/20 text-red-400'
                                  : 'bg-green-500/20 text-green-400'
                              }`}
                            >
                              {o.type === 'buy' ? '买入' : '卖出'}
                            </span>
                          </td>
                          <td className="text-right p-2 tabular-nums">{formatNumber(o.price, 2)}</td>
                          <td className="text-right p-2 tabular-nums">{formatNumber(o.shares)}</td>
                          <td className="text-center p-2">
                            <span className="text-xs text-amber-400">
                              {o.status === 'filled' ? '已成' : o.status === 'pending' ? '待成交' : '已撤'}
                            </span>
                          </td>
                          <td className="text-right p-2 text-xs text-gray-400">{o.orderTime}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}

              {activeTab === 'fills' && (
                state.fills.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-gray-500 text-sm py-8">
                    暂无成交记录
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="text-xs text-gray-400 sticky top-0 bg-gray-800/90 backdrop-blur">
                      <tr className="border-b border-gray-700/50">
                        <th className="text-left p-2 font-normal">股票</th>
                        <th className="text-center p-2 font-normal">方向</th>
                        <th className="text-right p-2 font-normal">成交价</th>
                        <th className="text-right p-2 font-normal">成交数</th>
                        <th className="text-right p-2 font-normal">成交额</th>
                        <th className="text-right p-2 font-normal">费用</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.fills.map((f) => (
                        <tr key={f.id} className="border-b border-gray-700/30 hover:bg-gray-700/30">
                          <td className="p-2">
                            <div className="font-medium">{f.name}</div>
                            <div className="text-xs text-gray-500">{f.code}</div>
                          </td>
                          <td className="text-center p-2">
                            <span
                              className={`px-1.5 py-0.5 text-xs rounded ${
                                f.type === 'buy'
                                  ? 'bg-red-500/20 text-red-400'
                                  : 'bg-green-500/20 text-green-400'
                              }`}
                            >
                              {f.type === 'buy' ? '买入' : '卖出'}
                            </span>
                          </td>
                          <td className="text-right p-2 tabular-nums">{formatNumber(f.price, 2)}</td>
                          <td className="text-right p-2 tabular-nums">{formatNumber(f.shares)}</td>
                          <td className="text-right p-2 tabular-nums">{formatAmount(f.amount)}</td>
                          <td className="text-right p-2 text-xs text-gray-400 tabular-nums">
                            ¥{formatNumber(f.fee, 2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}
            </div>
          </div>
        </div>

        {/* 右侧：交易面板 + 持仓分布 */}
        <div className="flex flex-col gap-3 min-h-0">
          {/* 持仓分布饼图 */}
          <div className="bg-gray-800/60 backdrop-blur rounded-lg border border-gray-700/50 p-3">
            <div className="text-sm font-medium mb-2">持仓分布</div>
            <ReactECharts option={pieOption} style={{ height: 160 }} notMerge />
          </div>

          {/* 交易面板 */}
          <div className="bg-gray-800/60 backdrop-blur rounded-lg border border-gray-700/50 p-4 flex-1 min-h-0">
            <div className="text-sm font-medium mb-3">模拟交易</div>

            {/* 买/卖切换 */}
            <div className="flex mb-3">
              <button
                onClick={() => setTradeType('buy')}
                className={`flex-1 py-2 text-sm font-medium rounded-l-md transition-colors ${
                  tradeType === 'buy'
                    ? 'bg-red-500 text-white'
                    : 'bg-gray-700 text-gray-400 hover:text-gray-200'
                }`}
              >
                <ArrowUpRight className="w-4 h-4 inline mr-1" />
                买入
              </button>
              <button
                onClick={() => setTradeType('sell')}
                className={`flex-1 py-2 text-sm font-medium rounded-r-md transition-colors ${
                  tradeType === 'sell'
                    ? 'bg-green-500 text-white'
                    : 'bg-gray-700 text-gray-400 hover:text-gray-200'
                }`}
              >
                <ArrowDownRight className="w-4 h-4 inline mr-1" />
                卖出
              </button>
            </div>

            {/* 股票代码 */}
            <div className="mb-3">
              <label className="text-xs text-gray-400 block mb-1">股票代码</label>
              <input
                type="text"
                value={tradeCode}
                onChange={(e) => setTradeCode(e.target.value.toUpperCase())}
                placeholder="如 SH600519"
                className="w-full px-3 py-2 bg-gray-900/80 border border-gray-600 rounded-md text-sm focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* 价格 */}
            <div className="mb-3">
              <label className="text-xs text-gray-400 block mb-1">价格（元）</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={tradePrice || ''}
                  onChange={(e) => setTradePrice(parseFloat(e.target.value) || null)}
                  placeholder="自动获取"
                  className="flex-1 px-3 py-2 bg-gray-900/80 border border-gray-600 rounded-md text-sm focus:outline-none focus:border-amber-500 tabular-nums"
                />
                <button
                  onClick={async () => {
                    const q = await useSimTrading().getRealQuote(tradeCode);
                    if (q) {
                      setTradePrice(q.price);
                      setTradeName(q.name);
                    }
                  }}
                  className="px-2 py-2 bg-gray-700 hover:bg-gray-600 rounded-md transition-colors"
                  title="获取最新价"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 数量 */}
            <div className="mb-3">
              <label className="text-xs text-gray-400 block mb-1">数量（股）</label>
              <input
                type="number"
                value={tradeShares}
                onChange={(e) => setTradeShares(Math.floor(parseInt(e.target.value) / 100) * 100 || 0)}
                step={100}
                min={100}
                className="w-full px-3 py-2 bg-gray-900/80 border border-gray-600 rounded-md text-sm focus:outline-none focus:border-amber-500 tabular-nums"
              />
              <div className="flex gap-1 mt-1">
                {[100, 500, 1000, 5000].map((n) => (
                  <button
                    key={n}
                    onClick={() => setTradeShares(n)}
                    className="flex-1 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded transition-colors"
                  >
                    {formatNumber(n)}
                  </button>
                ))}
              </div>
            </div>

            {/* 预估信息 */}
            <div className="bg-gray-900/50 rounded-md p-2.5 mb-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-400">预估金额</span>
                <span className="tabular-nums">
                  ¥{tradePrice ? formatNumber(tradePrice * tradeShares) : '-'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">
                  预{tradeType === 'buy' ? '付' : '收'}费用
                </span>
                <span className="tabular-nums">
                  {tradePrice
                    ? `¥${formatNumber(
                        (tradeType === 'buy'
                          ? Math.max(tradePrice * tradeShares * 0.00025, 5)
                          : Math.max(tradePrice * tradeShares * 0.00025, 5) +
                            tradePrice * tradeShares * 0.001),
                        2,
                      )}`
                    : '-'}
                </span>
              </div>
            </div>

            {/* 提示信息 */}
            {message && (
              <div
                className={`mb-3 px-3 py-2 rounded-md text-sm ${
                  message.type === 'success'
                    ? 'bg-green-500/20 text-green-400'
                    : 'bg-red-500/20 text-red-400'
                }`}
              >
                {message.text}
              </div>
            )}

            {/* 下单按钮 */}
            <button
              onClick={handleTrade}
              disabled={isLoading}
              className={`w-full py-2.5 rounded-md font-medium text-sm transition-colors ${
                tradeType === 'buy'
                  ? 'bg-red-500 hover:bg-red-600 text-white'
                  : 'bg-green-500 hover:bg-green-600 text-white'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {isLoading ? '处理中...' : tradeType === 'buy' ? '确认买入' : '确认卖出'}
            </button>

            <p className="text-xs text-gray-500 mt-2 text-center">
              本功能为模拟交易，仅供学习参考
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
