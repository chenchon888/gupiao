export type QuantStrategyKey = 'dawn' | 'tail_sniper' | 'first_yin' | 'ma_breakout' | 'early_rise' | 'midday_pullback' | 'dividend';
export type QuantParams = Record<string, number>;

export interface QuantParamDef { key: string; label: string; unit?: string; min: number; max: number; step: number }
export interface QuantStrategyDef { key: QuantStrategyKey; name: string; timeHint: string; description: string; params: QuantParams; paramDefs: QuantParamDef[] }

const param = (key: string, label: string, min: number, max: number, step: number, unit = ''): QuantParamDef => ({ key, label, min, max, step, unit });

/** 涨停首阴低吸专属硬约束：只作用于 first_yin，不参与其他策略。 */
export const FIRST_YIN_FILTER = {
  changeMin: -8,
  changeMax: -1,
  strictTurnoverMax: 9,
  gentleTurnoverMax: 12,
  shrinkLabelTurnoverMax: 9,
  qualityTurnoverMin: 3,
  qualityTurnoverMax: 9,
  qualityChangeMin: -7.5,
  qualityChangeMax: -2,
} as const;

export const QUANT_STRATEGIES: QuantStrategyDef[] = [
  {
    key: 'dawn', name: '主板破晓', timeHint: '盘后 15:00 复盘用', description: '低价、适中市值与放量换手共振',
    params: { priceMin: 3, priceMax: 8, capMin: 30, capMax: 150, changeMin: 3, changeMax: 8, turnoverMin: 4, turnoverMax: 12, volumeRatioMin: 1.5 },
    paramDefs: [param('priceMin', '最低股价', 0, 100, 0.1, '元'), param('priceMax', '最高股价', 0, 200, 0.1, '元'), param('capMin', '最小总市值', 0, 1000, 1, '亿'), param('capMax', '最大总市值', 1, 2000, 1, '亿'), param('changeMin', '最小涨幅', -20, 20, 0.1, '%'), param('changeMax', '最大涨幅', -20, 20, 0.1, '%'), param('turnoverMin', '最小换手率', 0, 50, 0.1, '%'), param('turnoverMax', '最大换手率', 0, 80, 0.1, '%'), param('volumeRatioMin', '最小量比', 0, 20, 0.1)],
  },
  {
    key: 'tail_sniper', name: '尾盘 2:30 狙击', timeHint: '交易日 14:30–14:50 用', description: '涨幅温和且价格站稳真实日内 VWAP',
    params: { changeMin: 2, changeMax: 3.5, turnoverMin: 3, turnoverMax: 7, floatCapMin: 50, floatCapMax: 200, amountMin: 2 },
    paramDefs: [param('changeMin', '最小涨幅', -10, 15, 0.1, '%'), param('changeMax', '最大涨幅', -10, 15, 0.1, '%'), param('turnoverMin', '最小换手率', 0, 50, 0.1, '%'), param('turnoverMax', '最大换手率', 0, 80, 0.1, '%'), param('floatCapMin', '最小流通市值', 0, 1000, 1, '亿'), param('floatCapMax', '最大流通市值', 1, 2000, 1, '亿'), param('amountMin', '最小成交额', 0, 100, 0.1, '亿')],
  },
  {
    key: 'first_yin', name: '涨停首阴低吸', timeHint: '盘后 15:00 复盘用', description: '仅看 -8%～-1% 缩量首阴：严格档换手≤9%、温和档≤12%，排除深跌与高换手派发',
    params: { lookbackDays: 5, shrinkRatio: 0.7, capMax: 150 },
    paramDefs: [param('lookbackDays', '涨停回看天数', 2, 10, 1, '日'), param('shrinkRatio', '换手缩量比例', 0.1, 1.5, 0.05, '倍'), param('capMax', '最大总市值', 10, 1000, 5, '亿')],
  },
  {
    key: 'early_rise', name: '早盘半路起爆', timeHint: '交易日 09:40–10:00 用', description: '低价适中市值、涨幅 3%–6%、放量换手并站上 VWAP',
    params: { priceMin: 3, priceMax: 8, capMin: 30, capMax: 150, changeMin: 3, changeMax: 6, turnoverMin: 2, volumeRatioMin: 2 },
    paramDefs: [param('priceMin', '最低股价', 0, 100, 0.1, '元'), param('priceMax', '最高股价', 0, 200, 0.1, '元'), param('capMin', '最小总市值', 0, 1000, 1, '亿'), param('capMax', '最大总市值', 1, 2000, 1, '亿'), param('changeMin', '最小涨幅', -20, 20, 0.1, '%'), param('changeMax', '最大涨幅', -20, 20, 0.1, '%'), param('turnoverMin', '最小换手率', 0, 50, 0.1, '%'), param('volumeRatioMin', '最小量比', 0, 20, 0.1)],
  },
  {
    key: 'midday_pullback', name: '午盘回踩低吸', timeHint: '交易日 10:30–11:15 用', description: '早盘冲高超 4% 后回踩，保持正收益并站上 VWAP',
    params: { highChangeMin: 4, changeMin: 1, changeMax: 4, turnoverMin: 3, turnoverMax: 10 },
    paramDefs: [param('highChangeMin', '早盘最高涨幅大于', 1, 15, 0.1, '%'), param('changeMin', '当前最小涨幅', -10, 15, 0.1, '%'), param('changeMax', '当前最大涨幅', -10, 15, 0.1, '%'), param('turnoverMin', '最小换手率', 0, 50, 0.1, '%'), param('turnoverMax', '最大换手率', 0, 80, 0.1, '%')],
  },
  {
    key: 'dividend', name: '红利避风港', timeHint: '弱市或年底防守用', description: '过滤高位与高波动，真实低估值复核，防御行业优先；不伪造股息率',
    params: { changeMin: -5, changeMax: 5, turnoverMin: 0.05, turnoverMax: 5, amountMin: 0.8 },
    paramDefs: [param('changeMin', '当日最小涨幅', -10, 10, 0.1, '%'), param('changeMax', '当日最大涨幅', -10, 10, 0.1, '%'), param('turnoverMax', '最大换手率', 0.1, 15, 0.1, '%'), param('amountMin', '最低成交额', 0, 100, 0.1, '亿')],
  },
  {
    key: 'ma_breakout', name: '均线黏合起爆', timeHint: '14:45 尾盘或盘后用', description: 'MA5/MA10 上穿 MA20，MACD 同步金叉',
    params: { priceMin: 3, priceMax: 10, capMin: 30, capMax: 100, turnoverMin: 3, turnoverMax: 8, volumeRatioMin: 1.8, amplitudeMax: 25 },
    paramDefs: [param('priceMin', '最低股价', 0, 100, 0.1, '元'), param('priceMax', '最高股价', 0, 200, 0.1, '元'), param('capMin', '最小总市值', 0, 1000, 1, '亿'), param('capMax', '最大总市值', 1, 2000, 1, '亿'), param('turnoverMin', '最小换手率', 0, 50, 0.1, '%'), param('turnoverMax', '最大换手率', 0, 80, 0.1, '%'), param('volumeRatioMin', '最小量比', 0, 20, 0.1), param('amplitudeMax', '30日最大振幅', 5, 100, 1, '%')],
  },
];
