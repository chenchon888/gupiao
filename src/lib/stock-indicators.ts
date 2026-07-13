import type { KLineData, MACDData, KDJData, RSIData, BOLLData } from '@/types/stock';

// 计算简单移动平均 (SMA)
function sma(data: number[], period: number): number[] {
  const result: number[] = [];
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i];
    if (i >= period) {
      sum -= data[i - period];
    }
    if (i >= period - 1) {
      result.push(sum / period);
    } else {
      result.push(NaN);
    }
  }
  return result;
}

// 计算指数移动平均 (EMA)
function ema(data: number[], period: number): number[] {
  const result: number[] = [];
  const multiplier = 2 / (period + 1);
  let emaValue: number | null = null;

  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      result.push(NaN);
    } else if (i === period - 1) {
      // 初始值用SMA
      let sum = 0;
      for (let j = 0; j <= i; j++) {
        sum += data[j];
      }
      emaValue = sum / period;
      result.push(emaValue);
    } else {
      emaValue = (data[i] - emaValue!) * multiplier + emaValue!;
      result.push(emaValue);
    }
  }
  return result;
}

// 计算MACD
export function calculateMACD(klineData: KLineData[], fast = 12, slow = 26, signal = 9): MACDData[] {
  const closes = klineData.map(d => d.close);
  const emaFast = ema(closes, fast);
  const emaSlow = ema(closes, slow);

  const dif: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (isNaN(emaFast[i]) || isNaN(emaSlow[i])) {
      dif.push(NaN);
    } else {
      dif.push(emaFast[i] - emaSlow[i]);
    }
  }

  // 计算DEA (DIF的EMA)
  const dea: number[] = [];
  const multiplier = 2 / (signal + 1);
  let deaValue: number | null = null;
  let firstValidIdx = -1;

  for (let i = 0; i < dif.length; i++) {
    if (!isNaN(dif[i]) && firstValidIdx === -1) {
      firstValidIdx = i;
    }
    if (firstValidIdx === -1 || i < firstValidIdx + signal - 1) {
      dea.push(NaN);
    } else if (i === firstValidIdx + signal - 1) {
      let sum = 0;
      for (let j = firstValidIdx; j <= i; j++) {
        sum += dif[j];
      }
      deaValue = sum / signal;
      dea.push(deaValue);
    } else {
      deaValue = (dif[i] - deaValue!) * multiplier + deaValue!;
      dea.push(deaValue);
    }
  }

  return klineData.map((d, i) => ({
    date: d.date,
    dif: isNaN(dif[i]) ? 0 : dif[i],
    dea: isNaN(dea[i]) ? 0 : dea[i],
    macd: (isNaN(dif[i]) || isNaN(dea[i])) ? 0 : 2 * (dif[i] - dea[i]),
  }));
}

// 计算KDJ
export function calculateKDJ(klineData: KLineData[], n = 9, m1 = 3, m2 = 3): KDJData[] {
  const rsv: number[] = [];

  for (let i = 0; i < klineData.length; i++) {
    if (i < n - 1) {
      rsv.push(50);
    } else {
      let lowest = Infinity;
      let highest = -Infinity;
      for (let j = i - n + 1; j <= i; j++) {
        lowest = Math.min(lowest, klineData[j].low);
        highest = Math.max(highest, klineData[j].high);
      }
      if (highest === lowest) {
        rsv.push(50);
      } else {
        rsv.push(((klineData[i].close - lowest) / (highest - lowest)) * 100);
      }
    }
  }

  const k: number[] = [];
  const dArr: number[] = [];
  const j: number[] = [];
  let kValue = 50;
  let dValue = 50;

  for (let i = 0; i < rsv.length; i++) {
    kValue = ((m1 - 1) / m1) * kValue + (1 / m1) * rsv[i];
    dValue = ((m2 - 1) / m2) * dValue + (1 / m2) * kValue;
    const jValue = 3 * kValue - 2 * dValue;
    k.push(kValue);
    dArr.push(dValue);
    j.push(jValue);
  }

  return klineData.map((item, i) => ({
    date: item.date,
    k: k[i],
    d: dArr[i],
    j: j[i],
  }));
}

// 计算RSI
export function calculateRSI(klineData: KLineData[], periods = [6, 12, 24]): RSIData[] {
  const closes = klineData.map(d => d.close);
  const changes: number[] = [];

  for (let i = 0; i < closes.length; i++) {
    if (i === 0) {
      changes.push(0);
    } else {
      changes.push(closes[i] - closes[i - 1]);
    }
  }

  function calcRsi(period: number): number[] {
    const result: number[] = [];
    let avgGain = 0;
    let avgLoss = 0;

    for (let i = 0; i < changes.length; i++) {
      if (i < period) {
        if (i > 0) {
          if (changes[i] > 0) avgGain += changes[i];
          else avgLoss += Math.abs(changes[i]);
        }
        result.push(NaN);
      } else if (i === period) {
        avgGain /= period;
        avgLoss /= period;
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        result.push(100 - 100 / (1 + rs));
      } else {
        const gain = changes[i] > 0 ? changes[i] : 0;
        const loss = changes[i] < 0 ? Math.abs(changes[i]) : 0;
        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        result.push(100 - 100 / (1 + rs));
      }
    }
    return result;
  }

  const rsi6 = calcRsi(periods[0]);
  const rsi12 = calcRsi(periods[1]);
  const rsi24 = calcRsi(periods[2]);

  return klineData.map((d, i) => ({
    date: d.date,
    rsi6: isNaN(rsi6[i]) ? 0 : rsi6[i],
    rsi12: isNaN(rsi12[i]) ? 0 : rsi12[i],
    rsi24: isNaN(rsi24[i]) ? 0 : rsi24[i],
  }));
}

// 计算布林带
export function calculateBOLL(klineData: KLineData[], period = 20, k = 2): BOLLData[] {
  const closes = klineData.map(d => d.close);
  const middle = sma(closes, period);
  const upper: number[] = [];
  const lower: number[] = [];

  for (let i = 0; i < closes.length; i++) {
    if (i < period - 1) {
      upper.push(NaN);
      lower.push(NaN);
    } else {
      let sumSqDiff = 0;
      for (let j = i - period + 1; j <= i; j++) {
        sumSqDiff += Math.pow(closes[j] - middle[i], 2);
      }
      const stdDev = Math.sqrt(sumSqDiff / period);
      upper.push(middle[i] + k * stdDev);
      lower.push(middle[i] - k * stdDev);
    }
  }

  return klineData.map((d, i) => ({
    date: d.date,
    upper: isNaN(upper[i]) ? 0 : upper[i],
    middle: middle[i],
    lower: isNaN(lower[i]) ? 0 : lower[i],
  }));
}

// 计算MA均线
export function calculateMA(klineData: KLineData[], periods: number[]): Record<string, number[]> {
  const closes = klineData.map(d => d.close);
  const result: Record<string, number[]> = {};

  for (const period of periods) {
    result[`ma${period}`] = sma(closes, period);
  }

  return result;
}

// 格式化数字
export function formatNumber(num: number, decimals = 2): string {
  if (num === 0) return '0.00';
  if (Math.abs(num) >= 1e12) return (num / 1e12).toFixed(decimals) + '万亿';
  if (Math.abs(num) >= 1e8) return (num / 1e8).toFixed(decimals) + '亿';
  if (Math.abs(num) >= 1e4) return (num / 1e4).toFixed(decimals) + '万';
  return num.toFixed(decimals);
}

// 格式化成交量
export function formatVolume(vol: number): string {
  if (vol >= 1e8) return (vol / 1e8).toFixed(2) + '亿股';
  if (vol >= 1e4) return (vol / 1e4).toFixed(2) + '万股';
  return vol.toFixed(0) + '股';
}

// 格式化金额
export function formatAmount(amt: number): string {
  if (amt >= 1e12) return (amt / 1e12).toFixed(2) + '万亿';
  if (amt >= 1e8) return (amt / 1e8).toFixed(2) + '亿';
  if (amt >= 1e4) return (amt / 1e4).toFixed(2) + '万';
  return amt.toFixed(2);
}
