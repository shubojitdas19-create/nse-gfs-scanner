// Curated NSE Stock Universes

export const NIFTY_50 = [
  'ADANIENT', 'ADANIPORTS', 'APOLLOHOSP', 'ASIANPAINT', 'AXISBANK',
  'BAJAJ-AUTO', 'BAJFINANCE', 'BAJAJFINSV', 'BEL', 'BPCL',
  'BHARTIARTL', 'BRITANNIA', 'CIPLA', 'COALINDIA', 'DRREDDY',
  'EICHERMOT', 'GRASIM', 'HCLTECH', 'HDFCBANK', 'HDFCLIFE',
  'HEROMOTOCO', 'HINDALCO', 'HINDUNILVR', 'ICICIBANK', 'ITC',
  'INDUSINDBK', 'INFY', 'JSWSTEEL', 'KOTAKBANK', 'LT',
  'M&M', 'MARUTI', 'NTPC', 'NESTLEIND', 'ONGC',
  'POWERGRID', 'RELIANCE', 'SBILIFE', 'SHRIRAMFIN', 'SBIN',
  'SUNPHARMA', 'TCS', 'TATACONSUM', 'TATAMOTORS', 'TATASTEEL',
  'TECHM', 'TITAN', 'TRENT', 'ULTRACEMCO', 'WIPRO'
];

export const NSE_FNO_LIQUID = [
  ...NIFTY_50,
  'ABCAPITAL', 'ABFRL', 'ACC', 'ALKEM', 'AMBUJACEM',
  'ANGELONE', 'ASHOKLEY', 'ASTRAL', 'ATUL', 'AUBANK',
  'AUROPHARMA', 'BALKRISIND', 'BANDHANBNK', 'BANKBARODA', 'BATAINDIA',
  'BHARATFORG', 'BHEL', 'BIOCON', 'BOSCHLTD', 'BSE',
  'CANBK', 'CDSL', 'CHAMBLFERT', 'CHOLAFIN', 'COFORGE',
  'COLPAL', 'CONCOR', 'CROMPTON', 'CUMMINSIND', 'CYIENT',
  'DABUR', 'DALBHARAT', 'DEEPAKNTR', 'DELHIVERY', 'DIVISLAB',
  'DIXON', 'DLF', 'ESCORTS', 'EXIDEIND', 'FEDERALBNK',
  'GAIL', 'GLENMARK', 'GMRINFRA', 'GODREJCP', 'GODREJPROP',
  'GRANULES', 'GUJGASLTD', 'HAL', 'HAVELLS', 'HDFCAMC',
  'HINDPETRO', 'HUDCO', 'ICICIGI', 'ICICIPRULI', 'IDEA',
  'IDFCFIRSTB', 'IEX', 'IGL', 'INDHOTEL', 'INDIAMART',
  'INDIANB', 'INDIGO', 'INDUSTOWER', 'IOC', 'IRCTC',
  'IRFC', 'JINDALSTEL', 'JSWENERGY', 'JUBLFOOD', 'KALYANKJIL',
  'KEI', 'KPITTECH', 'LAURUSLABS', 'LICHSGFIN', 'LICI',
  'LTF', 'LTIM', 'LTTS', 'LUPIN', 'MANAPPURAM',
  'MARICO', 'MAXHEALTH', 'MCX', 'METROPOLIS', 'MFSL',
  'MGL', 'MOTHERSON', 'MPHASIS', 'MRF', 'MUTHOOTFIN',
  'NAM-INDIA', 'NATIONALUM', 'NAUKRI', 'NAVINFLUOR', 'NMDC',
  'NYKAA', 'OBEROIRLTY', 'OFSS', 'OIL', 'PAGEIND',
  'PAYTM', 'PERSISTENT', 'PETRONET', 'PFC', 'PIDILITIND',
  'PIIND', 'PNB', 'POLYCAB', 'POONAWALLA', 'PRESTIGE',
  'PVRINOX', 'RAMCOCEM', 'RBLBANK', 'RECLTD', 'SAIL',
  'SBICARD', 'SIEMENS', 'SJVN', 'SONACOMS', 'SRF',
  'SUPREMEIND', 'SYNGENE', 'TATACHEM', 'TATACOMM', 'TATAELXSI',
  'TATAPOWER', 'TIINDIA', 'TORNTPHARM', 'TORNTPOWER', 'TVSMOTOR',
  'UBL', 'UNIONBANK', 'UNITDSPR', 'UPL', 'VEDL',
  'VOLTAS', 'YESBANK', 'ZOMATO', 'ZYDUSLIFE'
];

export const UNIVERSES = {
  chartink_fno: {
    id: 'chartink_fno',
    name: 'Chartink: NSE F&O Futures (Live)',
    description: 'Exact Chartink {33489} Futures scan from Video 1',
    engine: 'chartink',
    segment: 'futures',
    count: 'F&O',
    symbols: []
  },
  chartink_cash: {
    id: 'chartink_cash',
    name: 'Chartink: All NSE Cash Stocks (Live)',
    description: 'Full NSE Cash market scan via Chartink (like Video 2)',
    engine: 'chartink',
    segment: 'cash',
    count: '2000+',
    symbols: []
  },
  nifty50: {
    id: 'nifty50',
    name: 'Nifty 50 (Built-in)',
    description: 'Top 50 NSE benchmark stocks (local calculation)',
    engine: 'local',
    symbols: NIFTY_50
  },
  fno: {
    id: 'fno',
    name: 'NSE F&O Liquid (~190, Built-in)',
    description: 'Nifty 50 + high-liquidity NSE F&O stocks (local calculation)',
    engine: 'local',
    symbols: Array.from(new Set(NSE_FNO_LIQUID))
  }
};

export const PRESETS = {
  gfs_classic: {
    id: 'gfs_classic',
    name: 'Pullback Buy Setup (Classic GFS)',
    shortDesc: 'Strong Monthly & Weekly uptrend (>60) with a healthy Daily pullback (38–45).',
    description: 'Monthly RSI > 60, Weekly RSI > 60, Daily RSI 38–45',
    rules: {
      monthlyMin: 60, monthlyMax: 100,
      weeklyMin: 60, weeklyMax: 100,
      dailyMin: 38, dailyMax: 45,
      volumeAboveAvg: false
    }
  },
  gfs_advance: {
    id: 'gfs_advance',
    name: 'Momentum Breakout (Advance GFS)',
    shortDesc: 'Strong Monthly & Weekly uptrend (>60) with fresh Daily momentum (58–65).',
    description: 'Monthly RSI > 60, Weekly RSI > 60, Daily RSI 58–65',
    rules: {
      monthlyMin: 60, monthlyMax: 100,
      weeklyMin: 60, weeklyMax: 100,
      dailyMin: 58, dailyMax: 65,
      volumeAboveAvg: false
    }
  },
  gfs_relaxed: {
    id: 'gfs_relaxed',
    name: 'Near-Setup Watchlist (Relaxed GFS)',
    shortDesc: 'Slightly wider range (Weekly >59, Daily 35–48) to catch stocks close to triggering.',
    description: 'Monthly RSI > 60, Weekly RSI > 59, Daily RSI 35–48',
    rules: {
      monthlyMin: 60, monthlyMax: 100,
      weeklyMin: 59, weeklyMax: 100,
      dailyMin: 35, dailyMax: 48,
      volumeAboveAvg: false
    }
  }
};
