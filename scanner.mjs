import {
  resampleCandles,
  calculateRSI,
  calculateBollingerBands,
  calculateSMA
} from './indicators.mjs';

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const stockCache = new Map(); // symbol -> { fetchedAt, data }

function normalizeSymbol(raw) {
  const clean = raw.trim().toUpperCase();
  if (!clean) return '';
  return clean.endsWith('.NS') || clean.endsWith('.BO') ? clean : `${clean}.NS`;
}

function displaySymbol(sym) {
  return sym.replace(/\.(NS|BO)$/i, '');
}

/**
 * Fetch 5y daily OHLCV from Yahoo Finance for an NSE symbol.
 */
export async function fetchStockData(rawSymbol) {
  const symbol = normalizeSymbol(rawSymbol);
  if (!symbol) throw new Error('Empty symbol');

  const cached = stockCache.get(symbol);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5y`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${symbol}`);
  }

  const json = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result || !result.timestamp || !result.indicators?.quote?.[0]) {
    throw new Error(`No chart data for ${symbol}`);
  }

  const timestamps = result.timestamp;
  const q = result.indicators.quote[0];
  const daily = [];

  for (let i = 0; i < timestamps.length; i++) {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    const v = q.volume?.[i] ?? 0;
    if (o == null || h == null || l == null || c == null) continue;

    const d = new Date(timestamps[i] * 1000);
    const dateStr = d.toISOString().slice(0, 10);
    const utcDayStart = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000);

    daily.push({
      time: utcDayStart,
      date: dateStr,
      open: Number(o.toFixed(2)),
      high: Number(h.toFixed(2)),
      low: Number(l.toFixed(2)),
      close: Number(c.toFixed(2)),
      volume: Number(v)
    });
  }

  if (daily.length < 60) {
    throw new Error(`Insufficient history (${daily.length} bars) for ${symbol}`);
  }

  const weekly = resampleCandles(daily, 'W');
  const monthly = resampleCandles(daily, 'M');

  const dCloses = daily.map(b => b.close);
  const wCloses = weekly.map(b => b.close);
  const mCloses = monthly.map(b => b.close);

  const dRsi = calculateRSI(dCloses, 14);
  const wRsi = calculateRSI(wCloses, 14);
  const mRsi = calculateRSI(mCloses, 14);

  const dBB = calculateBollingerBands(dCloses, 20, 2);
  const wBB = calculateBollingerBands(wCloses, 20, 2);
  const mBB = calculateBollingerBands(mCloses, 20, 2);

  const dVolSma = calculateSMA(daily.map(b => b.volume), 20);

  const data = {
    symbol,
    ticker: displaySymbol(symbol),
    name: result.meta?.longName || result.meta?.shortName || displaySymbol(symbol),
    currency: result.meta?.currency || 'INR',
    lastPrice: daily[daily.length - 1].close,
    prevClose: daily[daily.length - 2]?.close ?? daily[daily.length - 1].close,
    lastDate: daily[daily.length - 1].date,
    daily,
    weekly,
    monthly,
    indicators: {
      daily: { rsi: dRsi, bb: dBB, volSma: dVolSma },
      weekly: { rsi: wRsi, bb: wBB },
      monthly: { rsi: mRsi, bb: mBB }
    }
  };

  stockCache.set(symbol, { fetchedAt: Date.now(), data });
  return data;
}

/**
 * Run concurrency-limited scan over a list of symbols.
 */
export async function runScan(symbols, rules, concurrency = 8) {
  const results = [];
  const errors = [];
  let index = 0;

  async function worker() {
    while (index < symbols.length) {
      const sym = symbols[index++];
      try {
        const stock = await fetchStockData(sym);
        const mRsiArr = stock.indicators.monthly.rsi;
        const wRsiArr = stock.indicators.weekly.rsi;
        const dRsiArr = stock.indicators.daily.rsi;
        const dVolSmaArr = stock.indicators.daily.volSma;

        const mRsi = mRsiArr[mRsiArr.length - 1];
        const wRsi = wRsiArr[wRsiArr.length - 1];
        const dRsi = dRsiArr[dRsiArr.length - 1];
        const lastBar = stock.daily[stock.daily.length - 1];
        const avgVol = dVolSmaArr[dVolSmaArr.length - 1];

        if (mRsi == null || wRsi == null || dRsi == null) continue;

        const matchMonthly = mRsi >= rules.monthlyMin && mRsi <= rules.monthlyMax;
        const matchWeekly = wRsi >= rules.weeklyMin && wRsi <= rules.weeklyMax;
        const matchDaily = dRsi >= rules.dailyMin && dRsi <= rules.dailyMax;
        const volRatio = avgVol && avgVol > 0 ? lastBar.volume / avgVol : 1;
        const matchVol = !rules.volumeAboveAvg || volRatio >= 1.0;

        if (matchMonthly && matchWeekly && matchDaily && matchVol) {
          const changePct = stock.prevClose > 0
            ? ((stock.lastPrice - stock.prevClose) / stock.prevClose) * 100
            : 0;

          results.push({
            symbol: stock.symbol,
            ticker: stock.ticker,
            name: stock.name,
            price: Number(stock.lastPrice.toFixed(2)),
            changePct: Number(changePct.toFixed(2)),
            lastDate: stock.lastDate,
            monthlyRsi: Number(mRsi.toFixed(2)),
            weeklyRsi: Number(wRsi.toFixed(2)),
            dailyRsi: Number(dRsi.toFixed(2)),
            volume: lastBar.volume,
            volRatio: Number(volRatio.toFixed(2))
          });
        }
      } catch (err) {
        errors.push({ symbol: sym, error: err.message });
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, symbols.length) }, () => worker());
  await Promise.all(workers);

  results.sort((a, b) => b.monthlyRsi + b.weeklyRsi - (a.monthlyRsi + a.weeklyRsi));

  return {
    scannedCount: symbols.length,
    matchedCount: results.length,
    errorCount: errors.length,
    timestamp: new Date().toISOString(),
    results,
    errors: errors.slice(0, 10)
  };
}

/**
 * Format chart payload for 3-pane viewer (Monthly, Weekly, Daily).
 */
export function buildChartPayload(stock) {
  const sliceTf = (bars, rsiArr, bb, limit) => {
    const start = Math.max(0, bars.length - limit);
    const out = [];
    for (let i = start; i < bars.length; i++) {
      out.push({
        time: bars[i].time,
        date: bars[i].date,
        open: bars[i].open,
        high: bars[i].high,
        low: bars[i].low,
        close: bars[i].close,
        volume: bars[i].volume,
        rsi: rsiArr[i] != null ? Number(rsiArr[i].toFixed(2)) : null,
        bbUpper: bb.upper[i] != null ? Number(bb.upper[i].toFixed(2)) : null,
        bbMiddle: bb.middle[i] != null ? Number(bb.middle[i].toFixed(2)) : null,
        bbLower: bb.lower[i] != null ? Number(bb.lower[i].toFixed(2)) : null
      });
    }
    return out;
  };

  return {
    symbol: stock.symbol,
    ticker: stock.ticker,
    name: stock.name,
    lastPrice: stock.lastPrice,
    prevClose: stock.prevClose,
    lastDate: stock.lastDate,
    timeframes: {
      monthly: sliceTf(stock.monthly, stock.indicators.monthly.rsi, stock.indicators.monthly.bb, 60),
      weekly: sliceTf(stock.weekly, stock.indicators.weekly.rsi, stock.indicators.weekly.bb, 120),
      daily: sliceTf(stock.daily, stock.indicators.daily.rsi, stock.indicators.daily.bb, 180)
    }
  };
}
