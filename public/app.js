const state = {
  universes: [],
  presets: [],
  lastScan: null,
  selectedSymbol: null,
  chartData: null,
  charts: {}
};

const els = {
  universeSelect: document.getElementById('universeSelect'),
  presetSelect: document.getElementById('presetSelect'),
  mMin: document.getElementById('mMin'),
  mMax: document.getElementById('mMax'),
  wMin: document.getElementById('wMin'),
  wMax: document.getElementById('wMax'),
  dMin: document.getElementById('dMin'),
  dMax: document.getElementById('dMax'),
  volCheck: document.getElementById('volCheck'),
  customSymbolsWrap: document.getElementById('customSymbolsWrap'),
  customSymbolsInput: document.getElementById('customSymbolsInput'),
  runScanBtn: document.getElementById('runScanBtn'),
  scanStatusText: document.getElementById('scanStatusText'),
  copyMdBtn: document.getElementById('copyMdBtn'),
  exportCsvBtn: document.getElementById('exportCsvBtn'),
  matchCountBadge: document.getElementById('matchCountBadge'),
  mobileMatchBadge: document.getElementById('mobileMatchBadge'),
  resultsBody: document.getElementById('resultsBody'),
  quickSymbolInput: document.getElementById('quickSymbolInput'),
  quickLookupBtn: document.getElementById('quickLookupBtn'),
  chartTitle: document.getElementById('chartTitle'),
  chartSub: document.getElementById('chartSub'),
  mRsiReadout: document.getElementById('mRsiReadout'),
  wRsiReadout: document.getElementById('wRsiReadout'),
  dRsiReadout: document.getElementById('dRsiReadout'),
  threePanes: document.getElementById('threePanes'),
  tfSwitcher: document.getElementById('tfSwitcher'),
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  themeIcon: document.getElementById('themeIcon'),
  themeColorMeta: document.getElementById('themeColorMeta'),
  scheduleStatusPill: document.getElementById('scheduleStatusPill'),
  schedLabel: document.getElementById('schedLabel'),
  openScheduleBtn: document.getElementById('openScheduleBtn'),
  openHistoryBtn: document.getElementById('openHistoryBtn'),
  schedEnabled: document.getElementById('schedEnabled'),
  schedTime: document.getElementById('schedTime'),
  schedUniverse: document.getElementById('schedUniverse'),
  schedPreset: document.getElementById('schedPreset'),
  saveScheduleBtn: document.getElementById('saveScheduleBtn'),
  runScheduleNowBtn: document.getElementById('runScheduleNowBtn'),
  toggleGuideBtn: document.getElementById('toggleGuideBtn'),
  guideSteps: document.getElementById('guideSteps'),
  toggleAdvancedBtn: document.getElementById('toggleAdvancedBtn'),
  advancedPanel: document.getElementById('advancedPanel'),
  presetHelpText: document.getElementById('presetHelpText'),
  historyBody: document.getElementById('historyBody')
};

function isMobileViewport() {
  return window.innerWidth <= 768;
}

function setMobileTab(tabName) {
  document.body.dataset.activeTab = tabName;
  document.querySelectorAll('.bottom-nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.nav === tabName);
  });
  if (tabName === 'charts') {
    requestAnimationFrame(resizeAllCharts);
  }
}

function setTimeframeView(tf) {
  els.threePanes.dataset.tfView = tf;
  els.tfSwitcher.querySelectorAll('.tf-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tf === tf);
  });
  requestAnimationFrame(resizeAllCharts);
}

function getChartTheme() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  return isLight
    ? {
        bg: '#f1f5f9',
        text: '#475569',
        grid: 'rgba(148, 163, 184, 0.28)',
        border: '#cbd5e1',
        rsi: '#9333ea'
      }
    : {
        bg: '#0b0f17',
        text: '#8b9bb4',
        grid: 'rgba(37, 49, 71, 0.35)',
        border: '#253147',
        rsi: '#c084fc'
      };
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('gfs_theme', theme);
  els.themeIcon.textContent = theme === 'light' ? '🌙' : '☀️';
  els.themeColorMeta.setAttribute('content', theme === 'light' ? '#ffffff' : '#0b0f17');

  const t = getChartTheme();
  Object.values(state.charts).forEach(c => {
    const opts = {
      layout: { background: { color: t.bg }, textColor: t.text },
      grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } },
      rightPriceScale: { borderColor: t.border },
      timeScale: { borderColor: t.border }
    };
    c.price.applyOptions(opts);
    c.rsi.applyOptions(opts);
    c.rsiSeries.applyOptions({ color: t.rsi });
  });
}

function resizeAllCharts() {
  Object.values(state.charts).forEach(c => {
    if (c.priceEl.clientWidth > 0) {
      c.price.applyOptions({ width: c.priceEl.clientWidth });
      c.rsi.applyOptions({ width: c.rsiEl.clientWidth });
    }
  });
}

async function init() {
  const savedTheme = localStorage.getItem('gfs_theme') || 'dark';
  applyTheme(savedTheme);

  if (isMobileViewport()) {
    setTimeframeView('daily');
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  const res = await fetch('/api/universes');
  const data = await res.json();
  state.universes = data.universes;
  state.presets = data.presets;

  for (const u of state.universes) {
    els.universeSelect.add(new Option(`${u.name} (${u.count})`, u.id));
    els.schedUniverse.add(new Option(`${u.name} (${u.count})`, u.id));
  }
  els.universeSelect.add(new Option('Custom Watchlist', 'custom'));

  els.schedPreset.add(new Option('Both: Classic GFS + Advance GFS (Daily Auto)', 'gfs_both'));
  for (const p of state.presets) {
    els.presetSelect.add(new Option(p.name, p.id));
    els.schedPreset.add(new Option(p.name, p.id));
  }
  els.presetSelect.add(new Option('Custom Rules', 'custom'));

  applyPreset('gfs_classic');
  await refreshSchedule();
  loadChart('RELIANCE');
}

function applyPreset(presetId) {
  const p = state.presets.find(x => x.id === presetId);
  if (!p) return;
  els.mMin.value = p.rules.monthlyMin;
  els.mMax.value = p.rules.monthlyMax;
  els.wMin.value = p.rules.weeklyMin;
  els.wMax.value = p.rules.weeklyMax;
  els.dMin.value = p.rules.dailyMin;
  els.dMax.value = p.rules.dailyMax;
  els.volCheck.checked = Boolean(p.rules.volumeAboveAvg);
  if (els.presetHelpText && p.shortDesc) {
    els.presetHelpText.textContent = p.shortDesc;
  }
}

els.toggleGuideBtn?.addEventListener('click', () => {
  const hidden = els.guideSteps.classList.toggle('hidden');
  els.toggleGuideBtn.textContent = hidden ? 'Show Guide' : 'Hide Guide';
});

els.toggleAdvancedBtn?.addEventListener('click', () => {
  const hidden = els.advancedPanel.classList.toggle('hidden');
  els.toggleAdvancedBtn.textContent = hidden
    ? 'Customize RSI Rules (Advanced)'
    : 'Hide Advanced RSI Rules';
});

els.themeToggleBtn.addEventListener('click', () => {
  const curr = document.documentElement.getAttribute('data-theme') || 'dark';
  applyTheme(curr === 'dark' ? 'light' : 'dark');
});

document.querySelectorAll('.bottom-nav-btn').forEach(btn => {
  btn.addEventListener('click', () => setMobileTab(btn.dataset.nav));
});

els.tfSwitcher.querySelectorAll('.tf-btn').forEach(btn => {
  btn.addEventListener('click', () => setTimeframeView(btn.dataset.tf));
});

els.universeSelect.addEventListener('change', () => {
  els.customSymbolsWrap.classList.toggle('hidden', els.universeSelect.value !== 'custom');
});

els.presetSelect.addEventListener('change', () => {
  if (els.presetSelect.value !== 'custom') {
    applyPreset(els.presetSelect.value);
  }
});

[els.mMin, els.mMax, els.wMin, els.wMax, els.dMin, els.dMax, els.volCheck].forEach(el => {
  el.addEventListener('change', () => {
    els.presetSelect.value = 'custom';
  });
});

els.runScanBtn.addEventListener('click', async () => {
  els.runScanBtn.disabled = true;
  els.runScanBtn.textContent = 'Scanning...';
  els.scanStatusText.textContent = 'Fetching live NSE daily/weekly/monthly data & computing RSI(14)...';

  const presetObj = state.presets.find(p => p.id === els.presetSelect.value);
  const payload = {
    universeId: els.universeSelect.value,
    customSymbols: els.customSymbolsInput.value,
    presetName: presetObj ? presetObj.name : 'Custom Rules',
    rules: {
      monthlyMin: Number(els.mMin.value),
      monthlyMax: Number(els.mMax.value),
      weeklyMin: Number(els.wMin.value),
      weeklyMax: Number(els.wMax.value),
      dailyMin: Number(els.dMin.value),
      dailyMax: Number(els.dMax.value),
      volumeAboveAvg: els.volCheck.checked
    }
  };

  try {
    const res = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Scan failed');

    state.lastScan = data;
    renderResults(data.results);
    const engineTag = data.engine === 'chartink' ? 'Chartink Live' : 'Local Engine';
    els.scanStatusText.textContent =
      `[${engineTag}] Scanned ${data.scannedCount} · Found ${data.matchedCount} matches` +
      (data.errorCount ? ` (${data.errorCount} unavailable)` : '') +
      ` · ${new Date(data.timestamp).toLocaleTimeString()}`;
    els.copyMdBtn.disabled = data.results.length === 0;
    els.exportCsvBtn.disabled = data.results.length === 0;

    if (data.results.length > 0) {
      loadChart(data.results[0].symbol);
    }
    if (isMobileViewport()) {
      setMobileTab('results');
    }
  } catch (err) {
    els.scanStatusText.textContent = `Error: ${err.message}`;
  } finally {
    els.runScanBtn.disabled = false;
    els.runScanBtn.textContent = 'Find Matching Stocks';
  }
});

function renderResults(rows) {
  els.matchCountBadge.textContent = String(rows.length);
  els.mobileMatchBadge.textContent = String(rows.length);
  els.mobileMatchBadge.classList.toggle('hidden', rows.length === 0);

  if (!rows.length) {
    els.resultsBody.innerHTML =
      '<tr><td colspan="7" class="empty-cell">No stocks matched these exact RSI filters right now. Try Relaxed GFS or adjust Daily RSI range.</td></tr>';
    return;
  }

  els.resultsBody.innerHTML = rows.map(r => {
    const chgCls = r.changePct >= 0 ? 'pos' : 'neg';
    const chgSign = r.changePct >= 0 ? '+' : '';
    const sel = state.selectedSymbol === r.symbol ? 'selected' : '';
    const fmtRsi = v => (v != null ? v.toFixed(1) : '—');
    const setupBadge = r.setupTag ? `<span class="setup-pill">${r.setupTag}</span>` : '';
    return `
      <tr data-symbol="${r.symbol}" class="${sel}">
        <td class="sym-cell">${r.ticker}${setupBadge}</td>
        <td class="num">${r.price.toFixed(2)}</td>
        <td class="num ${chgCls}">${chgSign}${r.changePct.toFixed(2)}%</td>
        <td class="num">${fmtRsi(r.monthlyRsi)}</td>
        <td class="num">${fmtRsi(r.weeklyRsi)}</td>
        <td class="num">${fmtRsi(r.dailyRsi)}</td>
        <td class="num">${r.volRatio != null ? r.volRatio.toFixed(2) + 'x' : '—'}</td>
      </tr>
    `;
  }).join('');

  els.resultsBody.querySelectorAll('tr[data-symbol]').forEach(tr => {
    tr.addEventListener('click', () => {
      const sym = tr.dataset.symbol;
      els.resultsBody.querySelectorAll('tr').forEach(x => x.classList.remove('selected'));
      tr.classList.add('selected');
      loadChart(sym);
      if (isMobileViewport()) {
        setMobileTab('charts');
      }
    });
  });
}

els.quickLookupBtn.addEventListener('click', () => {
  const val = els.quickSymbolInput.value.trim();
  if (val) {
    loadChart(val);
    if (isMobileViewport()) setMobileTab('charts');
  }
});

els.quickSymbolInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    const val = els.quickSymbolInput.value.trim();
    if (val) {
      loadChart(val);
      if (isMobileViewport()) setMobileTab('charts');
    }
  }
});

async function loadChart(symbol) {
  state.selectedSymbol = symbol.endsWith('.NS') ? symbol : `${symbol.toUpperCase()}.NS`;
  els.chartTitle.textContent = `Loading ${symbol.toUpperCase()}...`;

  try {
    const res = await fetch(`/api/chart?symbol=${encodeURIComponent(symbol)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load chart');

    state.chartData = data;
    const chg = data.prevClose ? ((data.lastPrice - data.prevClose) / data.prevClose) * 100 : 0;
    const sign = chg >= 0 ? '+' : '';
    els.chartTitle.textContent = `${data.ticker} — ₹${data.lastPrice.toFixed(2)} (${sign}${chg.toFixed(2)}%)`;
    els.chartSub.textContent = `${data.name} · Last bar: ${data.lastDate} · Monthly / Weekly / Daily`;

    renderTimeframePane('monthly', 'chartMonthly', 'rsiMonthly', els.mRsiReadout, data.timeframes.monthly);
    renderTimeframePane('weekly', 'chartWeekly', 'rsiWeekly', els.wRsiReadout, data.timeframes.weekly);
    renderTimeframePane('daily', 'chartDaily', 'rsiDaily', els.dRsiReadout, data.timeframes.daily);
  } catch (err) {
    els.chartTitle.textContent = `Chart Error (${symbol})`;
    els.chartSub.textContent = err.message;
  }
}

function renderTimeframePane(key, priceId, rsiId, readoutEl, bars) {
  const priceEl = document.getElementById(priceId);
  const rsiEl = document.getElementById(rsiId);

  if (state.charts[key]) {
    state.charts[key].price.remove();
    state.charts[key].rsi.remove();
  }
  priceEl.innerHTML = '';
  rsiEl.innerHTML = '';

  const t = getChartTheme();
  const commonOpts = {
    layout: {
      background: { color: t.bg },
      textColor: t.text,
      fontSize: 11
    },
    grid: {
      vertLines: { color: t.grid },
      horzLines: { color: t.grid }
    },
    rightPriceScale: { borderColor: t.border },
    timeScale: { borderColor: t.border, timeVisible: false }
  };

  const width = priceEl.clientWidth || 320;

  const priceChart = LightweightCharts.createChart(priceEl, {
    ...commonOpts,
    width,
    height: priceEl.clientHeight || 290
  });

  const candles = priceChart.addCandlestickSeries({
    upColor: '#22c55e',
    downColor: '#ef4444',
    borderVisible: false,
    wickUpColor: '#22c55e',
    wickDownColor: '#ef4444'
  });
  candles.setData(bars.map(b => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close })));

  const bbUpper = priceChart.addLineSeries({ color: 'rgba(59, 130, 246, 0.7)', lineWidth: 1, priceLineVisible: false });
  const bbMid = priceChart.addLineSeries({ color: 'rgba(245, 158, 11, 0.65)', lineWidth: 1, lineStyle: 2, priceLineVisible: false });
  const bbLower = priceChart.addLineSeries({ color: 'rgba(59, 130, 246, 0.7)', lineWidth: 1, priceLineVisible: false });

  bbUpper.setData(bars.filter(b => b.bbUpper != null).map(b => ({ time: b.time, value: b.bbUpper })));
  bbMid.setData(bars.filter(b => b.bbMiddle != null).map(b => ({ time: b.time, value: b.bbMiddle })));
  bbLower.setData(bars.filter(b => b.bbLower != null).map(b => ({ time: b.time, value: b.bbLower })));

  const volSeries = priceChart.addHistogramSeries({
    priceFormat: { type: 'volume' },
    priceScaleId: ''
  });
  volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
  volSeries.setData(bars.map(b => ({
    time: b.time,
    value: b.volume,
    color: b.close >= b.open ? 'rgba(34, 197, 94, 0.28)' : 'rgba(239, 68, 68, 0.28)'
  })));

  priceChart.timeScale().fitContent();

  const rsiChart = LightweightCharts.createChart(rsiEl, {
    ...commonOpts,
    width: rsiEl.clientWidth || width,
    height: rsiEl.clientHeight || 115
  });

  const rsiSeries = rsiChart.addLineSeries({
    color: t.rsi,
    lineWidth: 2,
    priceLineVisible: false
  });
  const rsiData = bars.filter(b => b.rsi != null).map(b => ({ time: b.time, value: b.rsi }));
  rsiSeries.setData(rsiData);

  rsiSeries.createPriceLine({ price: 60, color: 'rgba(34, 197, 94, 0.55)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true });
  rsiSeries.createPriceLine({ price: 40, color: 'rgba(245, 158, 11, 0.55)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true });
  rsiChart.timeScale().fitContent();

  const lastRsi = rsiData.length ? rsiData[rsiData.length - 1].value : null;
  readoutEl.textContent = lastRsi != null ? `RSI(14): ${lastRsi.toFixed(2)}` : 'RSI(14): —';

  state.charts[key] = { price: priceChart, rsi: rsiChart, rsiSeries, priceEl, rsiEl };
}

window.addEventListener('resize', resizeAllCharts);

// Export CSV & Markdown
els.copyMdBtn.addEventListener('click', async () => {
  if (!state.lastScan?.results?.length) return;
  const header = '| Symbol | Price (₹) | Chg % | Monthly RSI | Weekly RSI | Daily RSI | Vol/Avg |\n|---|---:|---:|---:|---:|---:|---:|';
  const lines = state.lastScan.results.map(r =>
    `| ${r.ticker} | ${r.price.toFixed(2)} | ${r.changePct.toFixed(2)}% | ${r.monthlyRsi.toFixed(2)} | ${r.weeklyRsi.toFixed(2)} | ${r.dailyRsi.toFixed(2)} | ${r.volRatio.toFixed(2)}x |`
  );
  await navigator.clipboard.writeText(`${header}\n${lines.join('\n')}`);
  els.copyMdBtn.textContent = 'Copied!';
  setTimeout(() => (els.copyMdBtn.textContent = 'Copy Markdown'), 1500);
});

els.exportCsvBtn.addEventListener('click', () => {
  if (!state.lastScan?.results?.length) return;
  const cols = ['Symbol', 'Price', 'ChangePct', 'MonthlyRSI', 'WeeklyRSI', 'DailyRSI', 'VolRatio', 'Date'];
  const rows = state.lastScan.results.map(r =>
    [r.ticker, r.price, r.changePct, r.monthlyRsi, r.weeklyRsi, r.dailyRsi, r.volRatio, r.lastDate].join(',')
  );
  const blob = new Blob([[cols.join(','), ...rows].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `gfs-scan-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
});

// Modals (Schedule & History)
document.querySelectorAll('[data-close]').forEach(el => {
  el.addEventListener('click', () => {
    document.getElementById(el.dataset.close).classList.add('hidden');
  });
});

els.openScheduleBtn.addEventListener('click', () => {
  document.getElementById('scheduleModal').classList.remove('hidden');
});

async function refreshSchedule() {
  const res = await fetch('/api/schedule');
  const s = await res.json();
  els.schedEnabled.checked = s.enabled;
  els.schedTime.value = s.timeIST;
  els.schedUniverse.value = s.universeId;
  els.schedPreset.value = s.presetId;

  els.scheduleStatusPill.classList.toggle('active', s.enabled);
  els.schedLabel.textContent = s.enabled ? `Auto-Scan: ${s.timeIST} IST` : 'Auto-Scan: Off';
}

els.saveScheduleBtn.addEventListener('click', async () => {
  await fetch('/api/schedule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      enabled: els.schedEnabled.checked,
      timeIST: els.schedTime.value,
      universeId: els.schedUniverse.value,
      presetId: els.schedPreset.value
    })
  });
  await refreshSchedule();
  document.getElementById('scheduleModal').classList.add('hidden');
});

els.runScheduleNowBtn?.addEventListener('click', async () => {
  els.runScheduleNowBtn.disabled = true;
  els.runScheduleNowBtn.textContent = 'Running...';
  try {
    await fetch('/api/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled: els.schedEnabled.checked,
        timeIST: els.schedTime.value,
        universeId: els.schedUniverse.value,
        presetId: els.schedPreset.value
      })
    });
    const res = await fetch('/api/schedule/run-now', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Scheduled run failed');

    state.lastScan = data;
    renderResults(data.results);
    els.copyMdBtn.disabled = data.results.length === 0;
    els.exportCsvBtn.disabled = data.results.length === 0;
    els.scanStatusText.textContent =
      `[Scheduled Run Now] ${data.presetName} · Found ${data.matchedCount} matches · ${new Date(data.timestamp).toLocaleTimeString()}`;
    if (data.results.length) loadChart(data.results[0].symbol);
    await refreshSchedule();
    document.getElementById('scheduleModal').classList.add('hidden');
    if (isMobileViewport()) setMobileTab('results');
  } catch (err) {
    alert(`Run Now failed: ${err.message}`);
  } finally {
    els.runScheduleNowBtn.disabled = false;
    els.runScheduleNowBtn.textContent = 'Run Now';
  }
});

els.openHistoryBtn.addEventListener('click', async () => {
  document.getElementById('historyModal').classList.remove('hidden');
  const res = await fetch('/api/history');
  const { history } = await res.json();
  if (!history.length) {
    els.historyBody.innerHTML = '<p class="hint">No saved scans yet. Run a scan to see history here.</p>';
    return;
  }
  els.historyBody.innerHTML = history.map((h, idx) => `
    <div class="history-item">
      <div>
        <strong>${h.presetName} · ${h.universeName}</strong>
        <p>${new Date(h.timestamp).toLocaleString()} · ${h.source} · Matched ${h.matchedCount}/${h.scannedCount}</p>
      </div>
      <button class="btn btn-secondary btn-sm" data-hist-idx="${idx}">Load</button>
    </div>
  `).join('');

  els.historyBody.querySelectorAll('[data-hist-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = history[Number(btn.dataset.histIdx)];
      state.lastScan = item;
      renderResults(item.results);
      els.copyMdBtn.disabled = item.results.length === 0;
      els.exportCsvBtn.disabled = item.results.length === 0;
      els.scanStatusText.textContent = `Loaded saved scan (${item.presetName}) · ${item.matchedCount} matches`;
      if (item.results.length) loadChart(item.results[0].symbol);
      document.getElementById('historyModal').classList.add('hidden');
      if (isMobileViewport()) setMobileTab('results');
    });
  });
});

init();
