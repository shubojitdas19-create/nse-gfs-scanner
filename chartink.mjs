// Live Chartink Screener Client (matches Video 1's chartink.com/screener/process workflow)
import { fetchStockData } from './scanner.mjs';

const CHARTINK_SCREENER_URL = 'https://chartink.com/screener';
const CHARTINK_PROCESS_URL = 'https://chartink.com/screener/process';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

/**
 * Build Chartink scan_clause string from GFS rules and segment.
 * segment: 'futures' -> {33489}, 'cash' -> cash
 */
export function buildChartinkClause(segment, rules) {
  const segToken = segment === 'cash' ? '{cash}' : '{33489}';
  const clauses = [
    `monthly rsi( 14 ) >= ${rules.monthlyMin}`,
    `monthly rsi( 14 ) <= ${rules.monthlyMax}`,
    `weekly rsi( 14 ) >= ${rules.weeklyMin}`,
    `weekly rsi( 14 ) <= ${rules.weeklyMax}`,
    `daily rsi( 14 ) >= ${rules.dailyMin}`,
    `daily rsi( 14 ) <= ${rules.dailyMax}`
  ];
  if (rules.volumeAboveAvg) {
    clauses.push('daily volume > daily sma( volume, 20 )');
  }
  return `( ${segToken} ( ${clauses.join(' and ')} ) )`;
}

/**
 * Query Chartink's live screener endpoint and enrich matched rows with M/W/D RSI for the table.
 */
export async function runChartinkScan(segment, rules) {
  const pageRes = await fetch(CHARTINK_SCREENER_URL, {
    headers: { 'User-Agent': UA }
  });
  if (!pageRes.ok) {
    throw new Error(`Chartink screener page returned HTTP ${pageRes.status}`);
  }

  const html = await pageRes.text();
  const csrf = html.match(/meta name="csrf-token" content="([^"]+)"/)?.[1];
  const cookies = pageRes.headers.getSetCookie?.() || [];
  if (!csrf || cookies.length === 0) {
    throw new Error('Could not obtain Chartink CSRF token or session cookie');
  }

  const cookieHeader = cookies.map(c => c.split(';')[0]).join('; ');
  const scanClause = buildChartinkClause(segment, rules);

  const procRes = await fetch(CHARTINK_PROCESS_URL, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-CSRF-TOKEN': csrf,
      'X-Requested-With': 'XMLHttpRequest',
      'Cookie': cookieHeader,
      'Referer': CHARTINK_SCREENER_URL
    },
    body: new URLSearchParams({ scan_clause: scanClause })
  });

  if (!procRes.ok) {
    throw new Error(`Chartink process returned HTTP ${procRes.status}`);
  }

  const json = await procRes.json();
  const rawRows = Array.isArray(json.data) ? json.data : [];

  // Filter out index symbols like NIFTY/BANKNIFTY that don't have .NS stock charts
  const stockRows = rawRows.filter(r => r.nsecode && !['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'].includes(r.nsecode));

  // Enrich up to 25 matched stocks with M/W/D RSI(14) for display
  const results = await Promise.all(
    stockRows.slice(0, 25).map(async row => {
      const ticker = row.nsecode.trim().toUpperCase();
      let monthlyRsi = null;
      let weeklyRsi = null;
      let dailyRsi = null;
      let volRatio = 1;
      let lastDate = new Date().toISOString().slice(0, 10);

      try {
        const stock = await fetchStockData(ticker);
        const mArr = stock.indicators.monthly.rsi;
        const wArr = stock.indicators.weekly.rsi;
        const dArr = stock.indicators.daily.rsi;
        const vSma = stock.indicators.daily.volSma;
        monthlyRsi = mArr[mArr.length - 1] != null ? Number(mArr[mArr.length - 1].toFixed(2)) : null;
        weeklyRsi = wArr[wArr.length - 1] != null ? Number(wArr[wArr.length - 1].toFixed(2)) : null;
        dailyRsi = dArr[dArr.length - 1] != null ? Number(dArr[dArr.length - 1].toFixed(2)) : null;
        const avgV = vSma[vSma.length - 1];
        if (avgV && avgV > 0) volRatio = Number((row.volume / avgV).toFixed(2));
        lastDate = stock.lastDate;
      } catch {
        // Keep Chartink price/change even if Yahoo enrichment fails for a symbol
      }

      return {
        symbol: `${ticker}.NS`,
        ticker,
        name: row.name || ticker,
        price: Number(Number(row.close || 0).toFixed(2)),
        changePct: Number(Number(row.per_chg || 0).toFixed(2)),
        lastDate,
        monthlyRsi,
        weeklyRsi,
        dailyRsi,
        volume: Number(row.volume || 0),
        volRatio
      };
    })
  );

  return {
    engine: 'chartink',
    scanClause,
    scannedCount: segment === 'cash' ? 'All NSE Cash' : 'NSE F&O Futures',
    matchedCount: results.length,
    errorCount: 0,
    timestamp: new Date().toISOString(),
    results
  };
}
