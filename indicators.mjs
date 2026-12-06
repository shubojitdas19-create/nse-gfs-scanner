// Technical indicators & OHLCV resampling (Daily -> Weekly / Monthly)

/**
 * Resample daily candles into weekly ('W') or monthly ('M') candles.
 * @param {Array<{time:number, date:string, open:number, high:number, low:number, close:number, volume:number}>} daily
 * @param {'W'|'M'} period
 */
export function resampleCandles(daily, period) {
  const buckets = new Map();

  for (const bar of daily) {
    const d = new Date(bar.time * 1000);
    let key;
    if (period === 'M') {
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, '0');
      key = `${y}-${m}-01`;
    } else {
      // ISO week start (Monday) in UTC
      const day = d.getUTCDay(); // 0=Sun..6=Sat
      const diffToMonday = day === 0 ? -6 : 1 - day;
      const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMonday));
      key = mon.toISOString().slice(0, 10);
    }

    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, {
        time: Math.floor(Date.UTC(
          Number(key.slice(0, 4)),
          Number(key.slice(5, 7)) - 1,
          Number(key.slice(8, 10))
        ) / 1000),
        date: key,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: bar.volume
      });
    } else {
      if (bar.high > existing.high) existing.high = bar.high;
      if (bar.low < existing.low) existing.low = bar.low;
      existing.close = bar.close;
      existing.volume += bar.volume;
    }
  }

  return Array.from(buckets.values());
}

/**
 * Wilder's RSI(14) matching TradingView / Chartink.
 * @param {number[]} closes
 * @param {number} period
 * @returns {(number|null)[]}
 */
export function calculateRSI(closes, period = 14) {
  const result = new Array(closes.length).fill(null);
  if (closes.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += -diff;
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    if (avgLoss === 0) {
      result[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      result[i] = 100 - 100 / (1 + rs);
    }
  }

  return result;
}

/**
 * Bollinger Bands (SMA 20, 2 std dev).
 * @param {number[]} closes
 * @param {number} period
 * @param {number} mult
 */
export function calculateBollingerBands(closes, period = 20, mult = 2) {
  const upper = new Array(closes.length).fill(null);
  const middle = new Array(closes.length).fill(null);
  const lower = new Array(closes.length).fill(null);

  if (closes.length < period) return { upper, middle, lower };

  for (let i = period - 1; i < closes.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += closes[j];
    const sma = sum / period;

    let sqDiff = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = closes[j] - sma;
      sqDiff += d * d;
    }
    const std = Math.sqrt(sqDiff / period);

    middle[i] = sma;
    upper[i] = sma + mult * std;
    lower[i] = sma - mult * std;
  }

  return { upper, middle, lower };
}

/**
 * Simple Moving Average for volume or price.
 */
export function calculateSMA(values, period = 20) {
  const out = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}
