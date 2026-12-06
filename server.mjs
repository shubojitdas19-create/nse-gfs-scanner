import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UNIVERSES, PRESETS } from './universes.mjs';
import { fetchStockData, runScan, buildChartPayload } from './scanner.mjs';
import { runChartinkScan } from './chartink.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const SCHEDULE_FILE = path.join(DATA_DIR, 'schedule.json');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

const PORT = Number(process.env.PORT || 3456);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function readJsonFile(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {}
  return fallback;
}

function writeJsonFile(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

let scheduleConfig = readJsonFile(SCHEDULE_FILE, {
  enabled: true,
  timeIST: '16:10',
  universeId: 'chartink_fno',
  presetId: 'gfs_both',
  lastRunDateIST: null
});

let scanHistory = readJsonFile(HISTORY_FILE, []);

function saveHistoryEntry(entry) {
  scanHistory.unshift(entry);
  if (scanHistory.length > 30) scanHistory = scanHistory.slice(0, 30);
  writeJsonFile(HISTORY_FILE, scanHistory);
}

async function executeUniverseScan(universeId, rules, customSymbols = '') {
  if (universeId === 'custom') {
    const symbols = customSymbols
      .split(/[\s,;]+/)
      .map(s => s.trim().toUpperCase())
      .filter(Boolean);
    if (symbols.length === 0) throw new Error('No symbols provided to scan.');
    return { universeName: 'Custom Watchlist', ...(await runScan(symbols, rules)) };
  }

  const u = UNIVERSES[universeId] || UNIVERSES.chartink_fno;
  if (u.engine === 'chartink') {
    const scanOut = await runChartinkScan(u.segment, rules);
    return { universeName: u.name, ...scanOut };
  }

  const scanOut = await runScan(u.symbols, rules);
  return { universeName: u.name, ...scanOut };
}

async function executeScheduledPreset(universeId, presetId) {
  if (presetId === 'gfs_both') {
    const [classicOut, advOut] = await Promise.all([
      executeUniverseScan(universeId, PRESETS.gfs_classic.rules),
      executeUniverseScan(universeId, PRESETS.gfs_advance.rules)
    ]);
    const tagged = [
      ...classicOut.results.map(r => ({ ...r, setupTag: 'Classic GFS' })),
      ...advOut.results.map(r => ({ ...r, setupTag: 'Advance GFS' }))
    ];
    return {
      engine: classicOut.engine,
      universeName: classicOut.universeName,
      scannedCount: classicOut.scannedCount,
      matchedCount: tagged.length,
      errorCount: (classicOut.errorCount || 0) + (advOut.errorCount || 0),
      timestamp: new Date().toISOString(),
      results: tagged
    };
  }

  const preset = PRESETS[presetId] || PRESETS.gfs_classic;
  return executeUniverseScan(universeId, preset.rules);
}

function getISTParts(date = new Date()) {
  const istStr = date.toLocaleString('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false
  });
  // Example: "Sun, 06/12/2026, 22:38"
  const parts = istStr.split(',').map(s => s.trim());
  const weekday = parts[0];
  const [dd, mm, yyyy] = parts[1].split('/');
  const hhmm = parts[2].slice(0, 5);
  return {
    weekday,
    isWeekday: !['Sat', 'Sun'].includes(weekday),
    dateKey: `${yyyy}-${mm}-${dd}`,
    hhmm
  };
}

setInterval(async () => {
  if (!scheduleConfig.enabled) return;
  const ist = getISTParts();
  if (!ist.isWeekday) return;
  if (scheduleConfig.lastRunDateIST === ist.dateKey) return;
  if (ist.hhmm >= scheduleConfig.timeIST) {
    scheduleConfig.lastRunDateIST = ist.dateKey;
    writeJsonFile(SCHEDULE_FILE, scheduleConfig);

    const universe = UNIVERSES[scheduleConfig.universeId] || UNIVERSES.chartink_fno;
    const presetLabel = scheduleConfig.presetId === 'gfs_both'
      ? 'GFS + Advance GFS (Daily)'
      : (PRESETS[scheduleConfig.presetId]?.name || PRESETS.gfs_classic.name);
    console.log(`[Scheduler] Running scheduled ${presetLabel} scan on ${universe.name} (${ist.dateKey} ${ist.hhmm} IST)`);
    try {
      const scanOut = await executeScheduledPreset(universe.id, scheduleConfig.presetId);
      saveHistoryEntry({
        id: `sched-${Date.now()}`,
        source: 'scheduled',
        presetName: presetLabel,
        ...scanOut
      });
    } catch (err) {
      console.error('[Scheduler] Failed:', err.message);
    }
  }
}, 30_000);

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1_000_000) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  try {
    if (pathname === '/api/universes' && req.method === 'GET') {
      return sendJson(res, 200, {
        universes: Object.values(UNIVERSES).map(u => ({
          id: u.id,
          name: u.name,
          description: u.description,
          count: u.count ?? u.symbols.length
        })),
        presets: Object.values(PRESETS)
      });
    }

    if (pathname === '/api/scan' && req.method === 'POST') {
      const body = await readBody(req);
      const rules = {
        monthlyMin: Number(body.rules?.monthlyMin ?? 60),
        monthlyMax: Number(body.rules?.monthlyMax ?? 100),
        weeklyMin: Number(body.rules?.weeklyMin ?? 60),
        weeklyMax: Number(body.rules?.weeklyMax ?? 100),
        dailyMin: Number(body.rules?.dailyMin ?? 38),
        dailyMax: Number(body.rules?.dailyMax ?? 45),
        volumeAboveAvg: Boolean(body.rules?.volumeAboveAvg ?? false)
      };

      const scanOut = await executeUniverseScan(
        body.universeId || 'chartink_fno',
        rules,
        typeof body.customSymbols === 'string' ? body.customSymbols : ''
      );
      saveHistoryEntry({
        id: `manual-${Date.now()}`,
        source: 'manual',
        presetName: body.presetName || 'Custom Scan',
        rules,
        ...scanOut
      });

      return sendJson(res, 200, scanOut);
    }

    if (pathname === '/api/schedule/run-now' && req.method === 'POST') {
      const universe = UNIVERSES[scheduleConfig.universeId] || UNIVERSES.chartink_fno;
      const presetLabel = scheduleConfig.presetId === 'gfs_both'
        ? 'GFS + Advance GFS (Daily)'
        : (PRESETS[scheduleConfig.presetId]?.name || PRESETS.gfs_classic.name);
      const scanOut = await executeScheduledPreset(universe.id, scheduleConfig.presetId);
      const entry = {
        id: `sched-now-${Date.now()}`,
        source: 'scheduled-manual',
        presetName: presetLabel,
        ...scanOut
      };
      saveHistoryEntry(entry);
      return sendJson(res, 200, entry);
    }

    if (pathname === '/api/chart' && req.method === 'GET') {
      const symbol = url.searchParams.get('symbol');
      if (!symbol) return sendJson(res, 400, { error: 'Missing symbol query parameter' });
      const stock = await fetchStockData(symbol);
      return sendJson(res, 200, buildChartPayload(stock));
    }

    if (pathname === '/api/schedule' && req.method === 'GET') {
      return sendJson(res, 200, scheduleConfig);
    }

    if (pathname === '/api/schedule' && req.method === 'POST') {
      const body = await readBody(req);
      scheduleConfig = {
        ...scheduleConfig,
        enabled: Boolean(body.enabled),
        timeIST: typeof body.timeIST === 'string' && /^\d{2}:\d{2}$/.test(body.timeIST)
          ? body.timeIST
          : scheduleConfig.timeIST,
        universeId: UNIVERSES[body.universeId] ? body.universeId : scheduleConfig.universeId,
        presetId: body.presetId === 'gfs_both' || PRESETS[body.presetId] ? body.presetId : scheduleConfig.presetId
      };
      writeJsonFile(SCHEDULE_FILE, scheduleConfig);
      return sendJson(res, 200, scheduleConfig);
    }

    if (pathname === '/api/history' && req.method === 'GET') {
      return sendJson(res, 200, { history: scanHistory });
    }

    // Static file serving
    let filePath = pathname === '/' ? '/index.html' : pathname;
    const resolved = path.normalize(path.join(PUBLIC_DIR, filePath));
    if (!resolved.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      const ext = path.extname(resolved);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      return fs.createReadStream(resolved).pipe(res);
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    console.error('Server error:', err);
    sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`NSE GFS Scanner running at http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`LAN / Mobile URL: http://${net.address}:${PORT}`);
      }
    }
  }
});
