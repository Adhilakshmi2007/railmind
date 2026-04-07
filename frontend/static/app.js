/* ═══════════════════════════════════════════════════
   RailMind AI — Frontend App Logic
   Connects to FastAPI backend via WebSocket + REST
═══════════════════════════════════════════════════ */

const API = 'http://localhost:8000/api';
const WS_URL = 'ws://localhost:8000/ws';

let state = {
  trains: [], tracks: [], stations: [], alerts: [], kpis: {},
  networkStats: {}, selectedTrain: null, ws: null, wsConnected: false,
  currentPage: 'dashboard', filter: 'all',
};

// ─── BOOT ─────────────────────────────────────────
const bootMessages = [
  'Initializing neural network...',
  'Loading track topology...',
  'Connecting to signal infrastructure...',
  'Calibrating ML prediction model...',
  'Establishing WebSocket stream...',
  'RailMind AI ready.',
];
let bootIdx = 0;
const bootFill = document.getElementById('boot-fill');
const bootStatus = document.getElementById('boot-status');

async function runBoot() {
  for (let i = 0; i < bootMessages.length; i++) {
    bootStatus.textContent = bootMessages[i];
    bootFill.style.width = ((i + 1) / bootMessages.length * 100) + '%';
    await sleep(350);
  }
  await initApp();
  document.getElementById('boot-screen').classList.add('fade-out');
  setTimeout(() => document.getElementById('boot-screen').remove(), 700);
}

async function initApp() {
  await Promise.all([
    fetchTrains(), fetchStations(), fetchAlerts(), fetchNetworkStats()
  ]);
  connectWS();
  setInterval(updateClock, 1000);
  updateClock();
  renderDashboard();
}

// ─── REST FETCH ───────────────────────────────────
async function fetchJSON(url) {
  try {
    const r = await fetch(url);
    return r.ok ? r.json() : null;
  } catch { return null; }
}

async function fetchTrains() {
  const d = await fetchJSON(`${API}/trains`);
  if (d) state.trains = d.trains;
}
async function fetchStations() {
  const d = await fetchJSON(`${API}/stations`);
  if (d) state.stations = d.stations;
  populateStationSelects();
}
async function fetchAlerts() {
  const d = await fetchJSON(`${API}/alerts`);
  if (d) { state.alerts = d.alerts; updateAlertBadge(d.unacked); }
}
async function fetchNetworkStats() {
  const d = await fetchJSON(`${API}/network-stats`);
  if (d) state.networkStats = d;
}

// ─── WEBSOCKET ────────────────────────────────────
function connectWS() {
  try {
    state.ws = new WebSocket(WS_URL);
  } catch {
    useMockMode();
    return;
  }

  state.ws.onopen = () => {
    state.wsConnected = true;
    document.getElementById('conn-status').innerHTML = '<span class="conn-dot"></span> LIVE';
    document.getElementById('conn-status').style.color = 'var(--green)';
  };

  state.ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    handleWsMessage(msg);
  };

  state.ws.onclose = () => {
    state.wsConnected = false;
    document.getElementById('conn-status').innerHTML = '<span class="conn-dot" style="background:var(--red)"></span> OFFLINE';
    setTimeout(connectWS, 3000);
  };

  state.ws.onerror = () => {
    useMockMode();
  };
}

function handleWsMessage(msg) {
  if (msg.type === 'init' || msg.type === 'network_update') {
    if (msg.trains) state.trains = msg.trains;
    if (msg.tracks) state.tracks = msg.tracks;
    if (msg.kpis) state.kpis = msg.kpis;
    if (msg.alerts) state.alerts = msg.alerts;
    liveUpdate();
  }
  if (msg.type === 'emergency') {
    showToast(`🚨 EMERGENCY: ${msg.alert.title}`, 'critical');
    fetchAlerts().then(renderAlerts);
  }
}

// Fallback: simulate locally if no backend
function useMockMode() {
  document.getElementById('conn-status').innerHTML = '<span class="conn-dot" style="background:var(--yellow)"></span> MOCK';
  document.getElementById('conn-status').style.color = 'var(--yellow)';
  // Mock trains data
  state.trains = getMockTrains();
  state.tracks = getMockTracks();
  state.kpis = computeMockKPIs();
  state.stations = getMockStations();
  state.alerts = getMockAlerts();
  state.networkStats = getMockNetworkStats();
  populateStationSelects();
  renderDashboard();
  setInterval(() => {
    simulateMock();
    liveUpdate();
  }, 2000);
}

// ─── LIVE UPDATE ──────────────────────────────────
function liveUpdate() {
  updateTopbarKPIs();
  if (state.currentPage === 'dashboard') updateDashboardKPIs();
  if (state.currentPage === 'trains') renderTrainGrid();
  if (state.currentPage === 'map') drawMap();
  if (state.currentPage === 'alerts') renderAlerts();
  updateAlertBadge(state.alerts.filter(a => !a.acked).length);
}

// ─── NAVIGATION ───────────────────────────────────
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const page = btn.dataset.page;
    navigateTo(page);
  });
});

function navigateTo(page) {
  state.currentPage = page;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(`page-${page}`)?.classList.add('active');
  const titles = { dashboard: 'Dashboard', map: 'Live Network Map', trains: 'Fleet Monitor', predict: 'AI Predictor', routes: 'Route Optimizer', analytics: 'Analytics', alerts: 'Alert Center' };
  document.getElementById('page-title').textContent = titles[page] || page;

  // Render on navigate
  if (page === 'dashboard') renderDashboard();
  if (page === 'map') { drawMap(); renderTrackList(); }
  if (page === 'trains') renderTrainGrid();
  if (page === 'analytics') renderAnalytics();
  if (page === 'alerts') renderAlerts();
  if (page === 'predict') renderPredictPage();
  if (page === 'routes') renderRoutePage();
}

document.getElementById('sidebar-toggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('collapsed');
  document.getElementById('main').classList.toggle('expanded');
});

// ─── DASHBOARD ────────────────────────────────────
function renderDashboard() {
  updateDashboardKPIs();
  drawFlowChart();
  drawCausesChart();
  drawZonesChart();
  drawPerfChart();
  animateNeuralNetwork();
}

function updateDashboardKPIs() {
  const k = state.kpis;
  if (!k.trains_total) return;
  animNum('kpi-trains',  k.trains_total);
  document.getElementById('kpi-ontime').textContent = k.on_time_pct + '%';
  animNum('kpi-delayed', k.delayed_trains);
  animNum('kpi-pax',     k.total_passengers);
  document.getElementById('kpi-speed').textContent = k.avg_speed;
  document.getElementById('kpi-util').textContent = k.track_utilization + '%';
  drawSparklines();
}

function updateTopbarKPIs() {
  const k = state.kpis;
  if (!k.on_time_pct) return;
  document.getElementById('tb-ontime-val').textContent = k.on_time_pct + '%';
  document.getElementById('tb-trains-val').textContent = k.trains_total;
  document.getElementById('tb-alerts-val').textContent = k.active_alerts;
}

// ─── CHARTS ───────────────────────────────────────
function drawChart(canvasId, drawFn) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.offsetWidth || 800;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawFn(ctx, canvas.width, canvas.height);
}

const TEAL   = '#00f5d4';
const ORANGE = '#ff6b35';
const BLUE   = '#4da6ff';
const GREEN  = '#39d353';
const PURPLE = '#b97aff';
const YELLOW = '#ffd166';
const RED    = '#ff4444';
const DIM    = '#1a2230';
const SECONDARY = '#8899aa';

function drawFlowChart() {
  drawChart('chart-flow', (ctx, W, H) => {
    const data = state.networkStats.hourly_flow || [];
    if (!data.length) return;
    const trains = data.map(d => d.trains);
    const delays = data.map(d => d.delays);
    const maxVal = Math.max(...trains) * 1.2;
    const pad = { l: 40, r: 16, t: 20, b: 30 };
    const cW = W - pad.l - pad.r, cH = H - pad.t - pad.b;

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + cH - (i / 4) * cH;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + cW, y); ctx.stroke();
      ctx.fillStyle = SECONDARY; ctx.font = '10px JetBrains Mono';
      ctx.fillText(Math.round(maxVal * i / 4), 2, y + 3);
    }

    // Area (trains)
    const xStep = cW / (data.length - 1);
    const toX = i => pad.l + i * xStep;
    const toY = v => pad.t + cH - (v / maxVal) * cH;

    const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + cH);
    grad.addColorStop(0, 'rgba(0,245,212,0.3)');
    grad.addColorStop(1, 'rgba(0,245,212,0)');
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(trains[0]));
    for (let i = 1; i < trains.length; i++) {
      const mx = (toX(i - 1) + toX(i)) / 2;
      ctx.bezierCurveTo(mx, toY(trains[i-1]), mx, toY(trains[i]), toX(i), toY(trains[i]));
    }
    ctx.lineTo(toX(trains.length-1), pad.t + cH);
    ctx.lineTo(toX(0), pad.t + cH);
    ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();

    // Line (trains)
    ctx.beginPath(); ctx.moveTo(toX(0), toY(trains[0]));
    for (let i = 1; i < trains.length; i++) {
      const mx = (toX(i-1)+toX(i))/2;
      ctx.bezierCurveTo(mx, toY(trains[i-1]), mx, toY(trains[i]), toX(i), toY(trains[i]));
    }
    ctx.strokeStyle = TEAL; ctx.lineWidth = 2.5; ctx.stroke();

    // Line (delays)
    ctx.beginPath(); ctx.moveTo(toX(0), toY(delays[0]));
    for (let i = 1; i < delays.length; i++) {
      const mx = (toX(i-1)+toX(i))/2;
      ctx.bezierCurveTo(mx, toY(delays[i-1]), mx, toY(delays[i]), toX(i), toY(delays[i]));
    }
    ctx.strokeStyle = ORANGE; ctx.lineWidth = 1.5; ctx.setLineDash([4,3]); ctx.stroke();
    ctx.setLineDash([]);

    // X labels
    ctx.fillStyle = SECONDARY; ctx.font = '9px JetBrains Mono';
    data.forEach((d, i) => { if (i % 4 === 0) ctx.fillText(d.hour.slice(0,2), toX(i)-8, H - 5); });
  });
}

function drawCausesChart() {
  drawChart('chart-causes', (ctx, W, H) => {
    const data = state.networkStats.delay_causes || [];
    if (!data.length) return;
    const colors = [ORANGE, BLUE, YELLOW, TEAL, PURPLE];
    const cx = W / 2 - 20, cy = H / 2 - 10, r = Math.min(cx, cy) - 20;
    let start = -Math.PI / 2;
    data.forEach((d, i) => {
      const angle = (d.pct / 100) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, start + angle);
      ctx.closePath();
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill();
      ctx.strokeStyle = '#0d1117'; ctx.lineWidth = 2; ctx.stroke();
      start += angle;
    });
    // Center hole
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
    ctx.fillStyle = '#0d1117'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Syne';
    ctx.textAlign = 'center'; ctx.fillText('DELAY', cx, cy - 6);
    ctx.font = '10px JetBrains Mono'; ctx.fillStyle = SECONDARY;
    ctx.fillText('CAUSES', cx, cy + 10); ctx.textAlign = 'left';

    // Legend
    const legend = document.getElementById('causes-legend');
    if (legend) {
      legend.innerHTML = data.map((d, i) =>
        `<div style="display:flex;align-items:center;gap:6px;margin-top:4px;font-size:0.7rem;font-family:JetBrains Mono">
          <span style="width:8px;height:8px;border-radius:2px;background:${colors[i]};display:inline-block"></span>
          <span style="color:#8899aa">${d.cause}</span>
          <span style="color:#e8f0fe;margin-left:auto">${d.pct}%</span>
        </div>`).join('');
    }
  });
}

function drawZonesChart() {
  drawChart('chart-zones', (ctx, W, H) => {
    const data = state.networkStats.zone_utilization || [];
    if (!data.length) return;
    const colors = [BLUE, GREEN, ORANGE, PURPLE];
    const barH = 28, gap = 12, pad = { l: 60, r: 50, t: 10, b: 10 };
    const cW = W - pad.l - pad.r;
    data.forEach((d, i) => {
      const y = pad.t + i * (barH + gap);
      ctx.fillStyle = SECONDARY; ctx.font = '11px Outfit';
      ctx.fillText(d.zone, 4, y + barH / 2 + 4);
      // Track
      ctx.fillStyle = DIM; ctx.beginPath();
      ctx.roundRect(pad.l, y, cW, barH, 4); ctx.fill();
      // Fill
      const fw = (d.utilization / 100) * cW;
      const grad = ctx.createLinearGradient(pad.l, 0, pad.l + fw, 0);
      grad.addColorStop(0, colors[i]); grad.addColorStop(1, colors[i] + '88');
      ctx.fillStyle = grad; ctx.beginPath();
      ctx.roundRect(pad.l, y, fw, barH, 4); ctx.fill();
      // Value
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px JetBrains Mono';
      ctx.fillText(d.utilization + '%', pad.l + cW + 6, y + barH / 2 + 4);
    });
  });
}

function drawPerfChart() {
  drawChart('chart-perf', (ctx, W, H) => {
    const data = state.networkStats.daily_performance || [];
    if (!data.length) return;
    const vals = data.map(d => d.on_time_pct);
    const minV = 70, maxV = 100;
    const pad = { l: 40, r: 16, t: 16, b: 30 };
    const cW = W - pad.l - pad.r, cH = H - pad.t - pad.b;
    const xStep = cW / (data.length - 1);
    const toX = i => pad.l + i * xStep;
    const toY = v => pad.t + cH - ((v - minV) / (maxV - minV)) * cH;

    // Target line
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(57,211,83,0.3)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.l, toY(90)); ctx.lineTo(pad.l + cW, toY(90)); ctx.stroke();
    ctx.setLineDash([]);

    // Area fill
    const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + cH);
    grad.addColorStop(0, 'rgba(77,166,255,0.2)');
    grad.addColorStop(1, 'rgba(77,166,255,0)');
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(vals[0]));
    for (let i = 1; i < vals.length; i++) {
      const mx = (toX(i-1)+toX(i))/2;
      ctx.bezierCurveTo(mx, toY(vals[i-1]), mx, toY(vals[i]), toX(i), toY(vals[i]));
    }
    ctx.lineTo(toX(vals.length-1), pad.t+cH); ctx.lineTo(toX(0), pad.t+cH);
    ctx.closePath(); ctx.fillStyle = grad; ctx.fill();

    // Line
    ctx.beginPath(); ctx.moveTo(toX(0), toY(vals[0]));
    for (let i = 1; i < vals.length; i++) {
      const mx = (toX(i-1)+toX(i))/2;
      ctx.bezierCurveTo(mx, toY(vals[i-1]), mx, toY(vals[i]), toX(i), toY(vals[i]));
    }
    ctx.strokeStyle = BLUE; ctx.lineWidth = 2; ctx.stroke();

    // X labels
    ctx.fillStyle = SECONDARY; ctx.font = '9px JetBrains Mono';
    data.forEach((d, i) => { if (i % 7 === 0) ctx.fillText(d.date, toX(i) - 12, H - 6); });
  });
}

// ─── SPARKLINES ───────────────────────────────────
function drawSparklines() {
  const sparkData = () => Array.from({length: 15}, () => Math.random());
  [
    ['spark-trains', TEAL],
    ['spark-ontime', GREEN],
    ['spark-delayed', ORANGE],
    ['spark-pax', BLUE],
    ['spark-speed', PURPLE],
    ['spark-util', TEAL],
  ].forEach(([id, color]) => {
    const c = document.getElementById(id);
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0,0,80,40);
    const d = sparkData();
    ctx.beginPath();
    d.forEach((v, i) => {
      const x = (i / (d.length-1)) * 80;
      const y = 36 - v * 28;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
  });
}

// ─── NEURAL NETWORK ────────────────────────────────
let nnFrame = 0;
function animateNeuralNetwork() {
  const canvas = document.getElementById('neural-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.offsetWidth || 900, H = 220;
  canvas.width = W; canvas.height = H;

  const layers = [
    ['Schedule', 'Track Status', 'Weather', 'Speed', 'History'],
    ['Conv-1', 'Conv-2', 'Conv-3', 'Conv-4', 'Conv-5', 'Conv-6'],
    ['Dense-1', 'Dense-2', 'Dense-3', 'Dense-4'],
    ['Delay %', 'Route Score', 'Priority'],
  ];
  const colors = [TEAL, BLUE, PURPLE, ORANGE];

  function draw() {
    ctx.clearRect(0, 0, W, H);
    nnFrame += 0.03;

    const xPositions = layers.map((_, li) => 40 + (li / (layers.length - 1)) * (W - 80));
    const allNodes = layers.map((layer, li) => {
      const x = xPositions[li];
      return layer.map((label, ni) => {
        const y = (H / 2) + (ni - (layer.length - 1) / 2) * (H / (layer.length + 1));
        return { x, y, label, layer: li, idx: ni };
      });
    });

    // Draw connections
    for (let li = 0; li < allNodes.length - 1; li++) {
      for (const src of allNodes[li]) {
        for (const dst of allNodes[li + 1]) {
          const active = Math.sin(nnFrame * 2 + src.idx * 0.7 + dst.idx * 0.5) > 0.3;
          const alpha = active ? 0.25 : 0.05;
          const pulse = active ? (Math.sin(nnFrame * 3 + src.idx) + 1) / 2 * 0.2 + 0.1 : 0.05;
          ctx.strokeStyle = `rgba(0,245,212,${pulse})`;
          ctx.lineWidth = active ? 1 : 0.5;
          ctx.beginPath(); ctx.moveTo(src.x, src.y); ctx.lineTo(dst.x, dst.y); ctx.stroke();

          // Traveling signal
          if (active && Math.random() < 0.03) {
            const t = ((nnFrame * 0.5) % 1);
            const sx = src.x + (dst.x - src.x) * t;
            const sy = src.y + (dst.y - src.y) * t;
            ctx.beginPath();
            ctx.arc(sx, sy, 2, 0, Math.PI * 2);
            ctx.fillStyle = TEAL; ctx.fill();
          }
        }
      }
    }

    // Draw nodes
    allNodes.forEach((layer, li) => {
      layer.forEach((node) => {
        const glow = (Math.sin(nnFrame * 1.5 + node.idx * 0.8) + 1) / 2;
        const r = li === layers.length - 1 ? 14 : 10;

        // Glow
        const radGrad = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, r * 2.5);
        radGrad.addColorStop(0, colors[li] + Math.round(glow * 60).toString(16).padStart(2,'0'));
        radGrad.addColorStop(1, 'transparent');
        ctx.beginPath(); ctx.arc(node.x, node.y, r * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = radGrad; ctx.fill();

        // Node
        ctx.beginPath(); ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#0d1117';
        ctx.strokeStyle = colors[li];
        ctx.lineWidth = 1.5 + glow;
        ctx.fill(); ctx.stroke();

        // Label
        ctx.fillStyle = li === layers.length - 1 ? colors[li] : SECONDARY;
        ctx.font = li === layers.length - 1 ? 'bold 10px JetBrains Mono' : '9px JetBrains Mono';
        ctx.textAlign = li === layers.length - 1 ? 'left' : li === 0 ? 'right' : 'center';
        const labelX = li === 0 ? node.x - r - 4 : li === layers.length - 1 ? node.x + r + 4 : node.x;
        const labelY = li === 0 || li === layers.length - 1 ? node.y + 3 : node.y + r + 12;
        ctx.fillText(node.label, labelX, labelY);
        ctx.textAlign = 'left';
      });
    });

    requestAnimationFrame(draw);
  }
  draw();
}

// ─── MAP ──────────────────────────────────────────
const STATION_COORDS = {
  CHN: {x:0.78, y:0.82}, MBM:{x:0.2,  y:0.58}, DLI:{x:0.42, y:0.2},
  KLK: {x:0.82, y:0.45}, BLR:{x:0.55, y:0.78}, HYD:{x:0.56, y:0.62},
  PNE: {x:0.25, y:0.62}, AHM:{x:0.22, y:0.42}, JPR:{x:0.35, y:0.28},
  LKO: {x:0.6,  y:0.28},
};

function getStationPos(id, W, H) {
  const c = STATION_COORDS[id];
  return c ? {x: c.x * W, y: c.y * H} : {x: W/2, y: H/2};
}

function drawMap() {
  const canvas = document.getElementById('map-canvas');
  if (!canvas) return;
  const W = canvas.offsetWidth || 860, H = 560;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#080c10'; ctx.fillRect(0, 0, W, H);

  // Grid
  ctx.strokeStyle = 'rgba(255,255,255,0.03)'; ctx.lineWidth = 1;
  for (let i = 0; i < W; i += 40) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,H); ctx.stroke(); }
  for (let i = 0; i < H; i += 40) { ctx.beginPath(); ctx.moveTo(0,i); ctx.lineTo(W,i); ctx.stroke(); }

  const tracks = state.tracks.length ? state.tracks : getMockTracks();
  const trains = state.trains.length ? state.trains : getMockTrains();

  // Tracks
  tracks.forEach(t => {
    const from = getStationPos(t.from, W, H);
    const to   = getStationPos(t.to,   W, H);
    const color = t.status === 'clear' ? GREEN : t.status === 'congested' ? YELLOW : RED;
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y);
    ctx.strokeStyle = color + '55'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash([6,4]); ctx.stroke();
    ctx.setLineDash([]);
    // Label
    ctx.fillStyle = color + 'aa';
    ctx.font = '9px JetBrains Mono'; ctx.textAlign = 'center';
    ctx.fillText(t.id, (from.x+to.x)/2, (from.y+to.y)/2 - 6);
    ctx.textAlign = 'left';
  });

  // Stations
  const stations = state.stations.length ? state.stations : getMockStations();
  stations.forEach(s => {
    const pos = getStationPos(s.id, W, H);
    ctx.beginPath(); ctx.arc(pos.x, pos.y, 7, 0, Math.PI*2);
    ctx.fillStyle = '#0d1117'; ctx.fill();
    ctx.strokeStyle = TEAL; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = TEAL + 'aa';
    ctx.font = '10px JetBrains Mono'; ctx.textAlign = 'center';
    ctx.fillText(s.id, pos.x, pos.y + 18);
    ctx.textAlign = 'left';
    ctx.fillStyle = SECONDARY;
    ctx.font = '9px Outfit';
    ctx.fillText(s.name.split(' ')[0], pos.x, pos.y + 28);
    ctx.textAlign = 'left';
  });

  // Trains
  trains.forEach(t => {
    if (!STATION_COORDS[t.current_station] || !STATION_COORDS[t.next_station]) return;
    const from = getStationPos(t.current_station, W, H);
    const to   = getStationPos(t.next_station, W, H);
    const prog = t.progress / 100;
    const x = from.x + (to.x - from.x) * prog;
    const y = from.y + (to.y - from.y) * prog;
    const color = t.status === 'on_time' ? GREEN : t.status === 'delayed' ? ORANGE : RED;

    // Glow
    ctx.shadowBlur = 12; ctx.shadowColor = color;
    ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI*2);
    ctx.fillStyle = color; ctx.fill();
    ctx.shadowBlur = 0;

    // Speed vector
    if (t.speed > 0) {
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle)*15, y + Math.sin(angle)*15);
      ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // Train ID label
    ctx.fillStyle = '#fff'; ctx.font = 'bold 8px JetBrains Mono';
    ctx.textAlign = 'center'; ctx.fillText(t.id, x, y + 18); ctx.textAlign = 'left';
  });

  // Click handler
  canvas.onclick = (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width);
    const my = (e.clientY - rect.top) * (H / rect.height);
    trains.forEach(t => {
      if (!STATION_COORDS[t.current_station] || !STATION_COORDS[t.next_station]) return;
      const from = getStationPos(t.current_station, W, H);
      const to   = getStationPos(t.next_station, W, H);
      const x = from.x + (to.x-from.x) * t.progress/100;
      const y = from.y + (to.y-from.y) * t.progress/100;
      if (Math.hypot(mx-x, my-y) < 14) showSelectedTrain(t);
    });
  };
}

function showSelectedTrain(train) {
  state.selectedTrain = train;
  const el = document.getElementById('selected-train-detail');
  const color = train.status === 'on_time' ? GREEN : train.status === 'delayed' ? ORANGE : RED;
  el.innerHTML = `<div class="selected-detail">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
      <span style="width:10px;height:10px;border-radius:50%;background:${color}"></span>
      <b style="font-family:Syne;font-size:0.9rem">${train.name}</b>
    </div>
    ${detailRow('ID', train.id)}
    ${detailRow('Status', `<span style="color:${color}">${train.status.toUpperCase()}</span>`)}
    ${detailRow('Speed', train.speed.toFixed(0) + ' km/h')}
    ${detailRow('From', train.current_station)}
    ${detailRow('To', train.next_station)}
    ${detailRow('Progress', train.progress.toFixed(0) + '%')}
    ${detailRow('Delay', train.delay_minutes + ' min')}
    ${detailRow('Passengers', `${train.passengers}/${train.max_passengers}`)}
    ${detailRow('ETA', train.eta)}
    <button class="train-action-btn danger" onclick="callEmergency('${train.id}')" style="width:100%;margin-top:10px">⚠ Trigger Emergency</button>
  </div>`;
}

function detailRow(label, val) {
  return `<div class="detail-row"><span class="detail-label">${label}</span><span class="detail-val">${val}</span></div>`;
}

function renderTrackList() {
  const el = document.getElementById('track-list');
  if (!el) return;
  const tracks = state.tracks.length ? state.tracks : getMockTracks();
  el.innerHTML = tracks.map(t => `
    <div class="track-item">
      <div class="track-dot ${t.status}"></div>
      <div class="track-info">
        <div class="track-name">${t.id}: ${t.from} → ${t.to}</div>
        <div class="track-cap">${t.status.toUpperCase()} — ${t.capacity}% capacity</div>
      </div>
    </div>`).join('');
}

// ─── FLEET MONITOR ────────────────────────────────
function renderTrainGrid() {
  const grid = document.getElementById('train-grid');
  if (!grid) return;
  let trains = state.trains.length ? state.trains : getMockTrains();
  if (state.filter !== 'all') trains = trains.filter(t => t.type === state.filter);

  grid.innerHTML = trains.map(t => {
    const pctLoad = Math.round(t.passengers / Math.max(1, t.max_passengers) * 100);
    return `<div class="train-card ${t.status}">
      <div class="train-header">
        <div>
          <div class="train-name">${t.name}</div>
          <div class="train-id">${t.id} · ${t.type.toUpperCase()}</div>
        </div>
        <span class="status-badge ${t.status}">${t.status.replace('_',' ')}</span>
      </div>
      <div class="train-route">📍 ${t.current_station} → ${t.next_station}</div>
      <div style="font-family:JetBrains Mono;font-size:0.65rem;color:#445566;margin-bottom:4px">PROGRESS ${t.progress.toFixed(0)}%</div>
      <div class="train-progress-bar">
        <div class="train-progress-fill" style="width:${t.progress}%"></div>
      </div>
      <div class="train-stats">
        <div class="train-stat"><div class="train-stat-val">${t.speed.toFixed(0)}</div><div class="train-stat-lbl">km/h</div></div>
        <div class="train-stat"><div class="train-stat-val ${t.delay_minutes > 0 ? 'color:var(--orange)' : ''}">${t.delay_minutes}</div><div class="train-stat-lbl">delay min</div></div>
        <div class="train-stat"><div class="train-stat-val">${pctLoad}%</div><div class="train-stat-lbl">load</div></div>
      </div>
      <div class="train-actions">
        <button class="train-action-btn" onclick="predictForTrain('${t.id}')">🔮 Predict</button>
        <button class="train-action-btn" onclick="resumeTrain('${t.id}')">▶ Resume</button>
        <button class="train-action-btn danger" onclick="callEmergency('${t.id}')">⚠ SOS</button>
      </div>
    </div>`;
  }).join('');
}

// Filter pills
document.querySelectorAll('.pill').forEach(p => {
  p.addEventListener('click', () => {
    document.querySelectorAll('.pill').forEach(x => x.classList.remove('active'));
    p.classList.add('active');
    state.filter = p.dataset.filter;
    renderTrainGrid();
  });
});

// ─── AI PREDICTOR ─────────────────────────────────
function renderPredictPage() {
  const trainSel = document.getElementById('pred-train');
  const trackSel = document.getElementById('pred-track');
  if (!trainSel || !trackSel) return;

  const trains = state.trains.length ? state.trains : getMockTrains();
  trainSel.innerHTML = '<option value="">— Choose train —</option>' +
    trains.map(t => `<option value="${t.id}">${t.id} — ${t.name}</option>`).join('');

  const tracks = state.tracks.length ? state.tracks : getMockTracks();
  trackSel.innerHTML = '<option value="">— Choose track —</option>' +
    tracks.map(t => `<option value="${t.id}">${t.id}: ${t.from}→${t.to} (${t.status})</option>`).join('');

  drawPredHistory();
}

document.getElementById('run-prediction')?.addEventListener('click', async () => {
  const trainId = document.getElementById('pred-train').value;
  const trackId = document.getElementById('pred-track').value;
  if (!trainId || !trackId) { showToast('Please select a train and track', 'warning'); return; }

  const btn = document.getElementById('run-prediction');
  btn.textContent = '🔄 Running AI Model...'; btn.disabled = true;
  await sleep(800);

  let result;
  try {
    result = await fetchJSON(`${API}/predict/${trainId}?track_id=${trackId}`);
  } catch {}
  if (!result) result = mockPrediction(trainId, trackId);

  btn.textContent = 'Run AI Prediction'; btn.disabled = false;
  displayPredResult(result);
  drawPredRadar(result);
});

function displayPredResult(r) {
  const el = document.getElementById('pred-result');
  if (!el) return;
  el.classList.remove('hidden');
  const level = r.delay_probability < 30 ? 'low' : r.delay_probability < 60 ? 'med' : 'high';

  el.innerHTML = `
    <div class="pred-main">
      <div>
        <div class="pred-prob ${level}">${r.delay_probability}%</div>
        <div class="pred-label">Delay Probability</div>
      </div>
      <div>
        <div style="font-family:JetBrains Mono;font-size:1.1rem;color:#e8f0fe;font-weight:700">+${r.predicted_delay_minutes}min</div>
        <div class="pred-label">Predicted Delay</div>
      </div>
      <div>
        <div style="font-family:JetBrains Mono;font-size:1.1rem;color:#4da6ff;font-weight:700">${r.confidence}%</div>
        <div class="pred-label">Confidence</div>
      </div>
      <span class="pred-rec ${r.recommendation}">${r.recommendation}</span>
    </div>
    <div id="pred-factors"></div>
  `;

  const factors = document.getElementById('pred-factors');
  if (factors && r.factors) {
    factors.className = 'pred-factors';
    factors.innerHTML = Object.entries(r.factors).map(([k, v]) => `
      <div class="factor-item">
        <div class="factor-name">${k.replace(/_/g,' ').toUpperCase()}</div>
        <div class="factor-bar"><div class="factor-fill" style="width:${Math.min(100,Math.abs(v))}%"></div></div>
        <div class="factor-val">${v > 0 ? '+' : ''}${v}${k.includes('factor') ? 'x' : '%'}</div>
      </div>`).join('');
  }
}

function drawPredRadar(result) {
  drawChart('pred-radar', (ctx, W, H) => {
    const cx = W/2, cy = H/2 - 20, r = Math.min(cx, cy) - 30;
    const labels = ['Delay Prob', 'Confidence', 'Track Load', 'Peak Hour', 'Weather'];
    const vals = [
      result.delay_probability / 100,
      result.confidence / 100,
      (result.factors?.track_congestion || 0) / 100,
      (result.factors?.peak_hour_impact || 0) / 100,
      Math.min(1, Math.abs(result.factors?.weather_factor || 0) / 20),
    ];
    const n = labels.length;

    // Grid
    for (let ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
        const pr = (ring / 4) * r;
        const x = cx + Math.cos(angle) * pr;
        const y = cy + Math.sin(angle) * pr;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1; ctx.stroke();
    }

    // Axes
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 1; ctx.stroke();

      ctx.fillStyle = SECONDARY; ctx.font = '10px JetBrains Mono'; ctx.textAlign = 'center';
      ctx.fillText(labels[i], cx + Math.cos(angle) * (r + 18), cy + Math.sin(angle) * (r + 18) + 4);
      ctx.textAlign = 'left';
    }

    // Value polygon
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(angle) * r * vals[i];
      const y = cy + Math.sin(angle) * r * vals[i];
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,245,212,0.15)'; ctx.fill();
    ctx.strokeStyle = TEAL; ctx.lineWidth = 2; ctx.stroke();
  });
}

function drawPredHistory() {
  drawChart('pred-history', (ctx, W, H) => {
    const data = Array.from({length: 30}, () => 88 + Math.random() * 9);
    const pad = {l:40, r:16, t:16, b:24};
    const cW = W-pad.l-pad.r, cH = H-pad.t-pad.b;
    const toX = i => pad.l + (i/(data.length-1))*cW;
    const toY = v => pad.t + cH - ((v-85)/(100-85))*cH;

    ctx.strokeStyle = 'rgba(57,211,83,0.2)'; ctx.lineWidth = 1; ctx.setLineDash([4,4]);
    ctx.beginPath(); ctx.moveTo(pad.l, toY(94.7)); ctx.lineTo(pad.l+cW, toY(94.7)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = SECONDARY; ctx.font = '9px JetBrains Mono';
    ctx.fillText('94.7% avg', pad.l+cW-50, toY(94.7)-4);

    ctx.beginPath(); data.forEach((v,i) => i===0?ctx.moveTo(toX(i),toY(v)):ctx.lineTo(toX(i),toY(v)));
    ctx.strokeStyle = GREEN; ctx.lineWidth = 2; ctx.stroke();
  });
}

// ─── ROUTE OPTIMIZER ──────────────────────────────
function renderRoutePage() {
  const trains = state.trains.length ? state.trains : getMockTrains();
  const stations = state.stations.length ? state.stations : getMockStations();

  const trainSel = document.getElementById('opt-train');
  const originSel = document.getElementById('opt-origin');
  const destSel = document.getElementById('opt-dest');
  if (!trainSel) return;

  trainSel.innerHTML = trains.map(t => `<option value="${t.id}">${t.id} — ${t.name}</option>`).join('');
  const stOpts = stations.map(s => `<option value="${s.id}">${s.id} — ${s.name}</option>`).join('');
  originSel.innerHTML = stOpts; destSel.innerHTML = stOpts;

  document.getElementById('opt-priority').oninput = function() {
    document.getElementById('priority-val').textContent = this.value;
  };

  drawRouteCanvas();
}

document.getElementById('run-optimize')?.addEventListener('click', async () => {
  const trainId  = document.getElementById('opt-train').value;
  const origin   = document.getElementById('opt-origin').value;
  const dest     = document.getElementById('opt-dest').value;
  const priority = parseInt(document.getElementById('opt-priority').value);
  if (origin === dest) { showToast('Origin and destination must differ', 'warning'); return; }

  const btn = document.getElementById('run-optimize');
  btn.textContent = '🔄 Optimizing...'; btn.disabled = true;
  await sleep(900);

  let result;
  try {
    const r = await fetch(`${API}/optimize-route`, {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({train_id: trainId, origin, destination: dest, priority})
    });
    result = await r.json();
  } catch {}
  if (!result) result = mockOptimize(origin, dest, priority);

  btn.textContent = 'Optimize Route'; btn.disabled = false;
  displayRouteResult(result);
  drawRouteCanvas(result);
});

function displayRouteResult(r) {
  const el = document.getElementById('route-results');
  if (!el) return;
  el.classList.remove('hidden');
  document.getElementById('route-confidence').textContent = `AI Confidence: ${r.ai_confidence}%`;

  const bestEl = document.getElementById('route-best');
  const altsEl = document.getElementById('route-alts');
  if (!r.recommended) { bestEl.innerHTML = '<div class="placeholder-text">No valid route found</div>'; return; }

  bestEl.innerHTML = `<div style="font-family:JetBrains Mono;font-size:0.65rem;color:#8899aa;margin-bottom:6px">RECOMMENDED ROUTE</div>
    <div class="route-card recommended">
      <div style="display:flex;align-items:center;justify-content:space-between">
        <div class="route-path">${r.recommended.path.join(' <span>→</span> ')}</div>
        <div class="route-score">${r.recommended.score}</div>
      </div>
      <div class="route-meta">
        <span class="route-meta-item">⏱ ${r.recommended.estimated_time_min} min</span>
        <span class="route-meta-item">🛤 ${r.recommended.track_ids.join(', ')}</span>
        <span class="route-meta-item">📡 ${r.recommended.reason}</span>
      </div>
    </div>`;

  altsEl.innerHTML = r.alternatives?.map(a => `
    <div class="route-card ${a.score < 10 ? 'blocked' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div class="route-path">${a.path.join(' <span>→</span> ')}</div>
        <div style="font-family:Syne;font-size:1rem;font-weight:700;color:#8899aa">${a.score}</div>
      </div>
      <div class="route-meta">
        <span class="route-meta-item">⏱ ${a.estimated_time_min} min</span>
        <span class="route-meta-item">📡 ${a.reason}</span>
      </div>
    </div>`).join('') || '';
}

function drawRouteCanvas(routeResult) {
  const canvas = document.getElementById('route-canvas');
  if (!canvas) return;
  const W = canvas.offsetWidth || 860, H = 300;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#080c10'; ctx.fillRect(0,0,W,H);

  const tracks = state.tracks.length ? state.tracks : getMockTracks();
  const sH = H, sW = W;

  tracks.forEach(t => {
    const from = getStationPos(t.from, sW, sH);
    const to   = getStationPos(t.to, sW, sH);
    const color = t.status === 'clear' ? GREEN : t.status === 'congested' ? YELLOW : RED;
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y);
    ctx.strokeStyle = color + '33'; ctx.lineWidth = 2; ctx.stroke();
  });

  if (routeResult?.recommended) {
    const path = routeResult.recommended.path;
    for (let i = 0; i < path.length - 1; i++) {
      const from = getStationPos(path[i], sW, sH);
      const to   = getStationPos(path[i+1], sW, sH);
      ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y);
      ctx.strokeStyle = TEAL; ctx.lineWidth = 4;
      ctx.shadowBlur = 12; ctx.shadowColor = TEAL;
      ctx.stroke(); ctx.shadowBlur = 0;
    }
  }

  const stations = state.stations.length ? state.stations : getMockStations();
  stations.forEach(s => {
    const pos = getStationPos(s.id, sW, sH);
    const onRoute = routeResult?.recommended?.path.includes(s.id);
    ctx.beginPath(); ctx.arc(pos.x, pos.y, onRoute ? 10 : 6, 0, Math.PI*2);
    ctx.fillStyle = '#0d1117'; ctx.fill();
    ctx.strokeStyle = onRoute ? TEAL : SECONDARY; ctx.lineWidth = onRoute ? 2.5 : 1; ctx.stroke();
    if (onRoute) { ctx.shadowBlur = 10; ctx.shadowColor = TEAL; ctx.stroke(); ctx.shadowBlur = 0; }
    ctx.fillStyle = onRoute ? TEAL : SECONDARY;
    ctx.font = `${onRoute ? 'bold ' : ''}10px JetBrains Mono`; ctx.textAlign = 'center';
    ctx.fillText(s.id, pos.x, pos.y + 18); ctx.textAlign = 'left';
  });
}

// ─── ANALYTICS ────────────────────────────────────
function renderAnalytics() {
  drawPerfChart(); // reuse
  drawChart('an-perf', (ctx, W, H) => {
    const d = state.networkStats.daily_performance || [];
    if (!d.length) return;
    const vals = d.map(x => x.on_time_pct), dvals = d.map(x => x.avg_delay);
    const pad = {l:40, r:16, t:16, b:30};
    const cW = W-pad.l-pad.r, cH = H-pad.t-pad.b;
    const toX = i => pad.l + i/(vals.length-1)*cW;
    const toY = v => pad.t + cH - ((v-70)/30)*cH;
    const toYd = v => pad.t + cH - (v/20)*cH;

    ctx.beginPath(); vals.forEach((v,i) => i===0?ctx.moveTo(toX(i),toY(v)):ctx.lineTo(toX(i),toY(v)));
    ctx.strokeStyle=BLUE; ctx.lineWidth=2; ctx.stroke();
    ctx.beginPath(); dvals.forEach((v,i) => i===0?ctx.moveTo(toX(i),toYd(v)):ctx.lineTo(toX(i),toYd(v)));
    ctx.strokeStyle=ORANGE; ctx.lineWidth=1.5; ctx.setLineDash([3,3]); ctx.stroke(); ctx.setLineDash([]);

    ctx.fillStyle=SECONDARY; ctx.font='9px JetBrains Mono';
    d.forEach((x,i) => { if(i%7===0) ctx.fillText(x.date, toX(i)-14, H-6); });
  });

  // Delay histogram
  drawChart('an-delay', (ctx, W, H) => {
    const bins = ['0-5', '5-15', '15-30', '30-60', '60+'];
    const vals = [45, 28, 16, 8, 3];
    const maxV = Math.max(...vals) * 1.2;
    const bW = (W - 60) / bins.length - 8;
    const pad = {l:40, r:16, t:16, b:30};
    const cH = H - pad.t - pad.b;
    vals.forEach((v, i) => {
      const x = pad.l + i*(bW+8);
      const bH = (v/maxV)*cH;
      const y = pad.t + cH - bH;
      const grad = ctx.createLinearGradient(0, y, 0, y+bH);
      grad.addColorStop(0, BLUE); grad.addColorStop(1, BLUE+'44');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.roundRect(x, y, bW, bH, 4); ctx.fill();
      ctx.fillStyle='#fff'; ctx.font='10px JetBrains Mono'; ctx.textAlign='center';
      ctx.fillText(v+'%', x+bW/2, y-5);
      ctx.fillStyle=SECONDARY; ctx.font='9px Outfit';
      ctx.fillText(bins[i], x+bW/2, H-8);
    });
    ctx.textAlign='left';
  });

  // Heatmap
  drawChart('an-heat', (ctx, W, H) => {
    const zones = ['North','South','East','West'];
    const hours = [6,9,12,15,18,21];
    const cellW = (W-60)/hours.length, cellH = (H-40)/zones.length;
    hours.forEach((h,hi) => {
      zones.forEach((z,zi) => {
        const val = Math.random();
        const r = Math.round(val * 255);
        ctx.fillStyle = `rgba(${r},${Math.round((1-val)*200)},80,0.8)`;
        ctx.fillRect(50+hi*cellW, 16+zi*cellH, cellW-2, cellH-2);
        ctx.fillStyle='rgba(255,255,255,0.8)'; ctx.font='9px JetBrains Mono'; ctx.textAlign='center';
        ctx.fillText(Math.round(val*100)+'%', 50+hi*cellW+cellW/2, 16+zi*cellH+cellH/2+3);
      });
    });
    ctx.textAlign='left';
    ctx.fillStyle=SECONDARY; ctx.font='9px Outfit';
    zones.forEach((z,i) => ctx.fillText(z, 2, 16+i*cellH+cellH/2+3));
    hours.forEach((h,i) => { ctx.textAlign='center'; ctx.fillText(h+'h', 50+i*cellW+cellW/2, H-4); });
    ctx.textAlign='left';
  });

  // Passenger load by type
  drawChart('an-pax', (ctx, W, H) => {
    const types = ['Express', 'Local', 'Freight', 'Metro'];
    const vals = [91, 74, 0, 87];
    const colors = [TEAL, BLUE, ORANGE, PURPLE];
    const bW = (W-80)/types.length-10;
    const maxH = H-50;
    types.forEach((t,i) => {
      const x = 40+i*(bW+10);
      const bH = (vals[i]/100)*maxH;
      const y = H-30-bH;
      ctx.fillStyle = DIM; ctx.fillRect(x, H-30-maxH, bW, maxH);
      const grad = ctx.createLinearGradient(0,y,0,y+bH);
      grad.addColorStop(0, colors[i]); grad.addColorStop(1, colors[i]+'44');
      ctx.fillStyle=grad; ctx.beginPath(); ctx.roundRect(x, y, bW, bH, 4); ctx.fill();
      ctx.fillStyle='#fff'; ctx.font='bold 11px JetBrains Mono'; ctx.textAlign='center';
      ctx.fillText(vals[i]+'%', x+bW/2, y-6);
      ctx.fillStyle=SECONDARY; ctx.font='10px Outfit';
      ctx.fillText(t, x+bW/2, H-8);
    });
    ctx.textAlign='left';
  });
}

// ─── ALERTS ───────────────────────────────────────
function renderAlerts() {
  const el = document.getElementById('alerts-list');
  if (!el) return;
  const alerts = state.alerts.length ? state.alerts : getMockAlerts();
  el.innerHTML = alerts.map(a => {
    const icons = {critical:'🚨', warning:'⚠️', info:'ℹ️'};
    return `<div class="alert-item ${a.acked ? 'acked' : ''}" id="alert-${a.id}">
      <div class="alert-icon ${a.level}">${icons[a.level]||'ℹ️'}</div>
      <div class="alert-body">
        <div class="alert-title">${a.title}</div>
        <div class="alert-msg">${a.message}</div>
        <div class="alert-footer">
          <span class="alert-time">${a.time}</span>
          ${!a.acked ? `<button class="alert-ack-btn" onclick="ackAlert('${a.id}')">Acknowledge</button>` : '<span style="color:var(--green);font-family:JetBrains Mono;font-size:0.65rem">✓ Acknowledged</span>'}
        </div>
      </div>
    </div>`;
  }).join('');

  drawAlertsChart(alerts);
}

async function ackAlert(id) {
  const a = state.alerts.find(x => x.id === id);
  if (a) a.acked = true;
  try { await fetch(`${API}/alerts/${id}/ack`, {method:'POST'}); } catch {}
  renderAlerts();
  updateAlertBadge(state.alerts.filter(x => !x.acked).length);
}

document.getElementById('ack-all-btn')?.addEventListener('click', () => {
  state.alerts.forEach(a => a.acked = true);
  renderAlerts();
  updateAlertBadge(0);
});

function drawAlertsChart(alerts) {
  const counts = {critical:0, warning:0, info:0};
  alerts.forEach(a => counts[a.level]++);
  drawChart('alerts-chart', (ctx, W, H) => {
    const data = [
      {label:'Critical', val:counts.critical, color:RED},
      {label:'Warning',  val:counts.warning,  color:ORANGE},
      {label:'Info',     val:counts.info,      color:BLUE},
    ];
    const maxV = Math.max(...data.map(d=>d.val), 1);
    const bW = (W-80)/data.length-12;
    data.forEach((d,i) => {
      const x = 40+i*(bW+12);
      const bH = (d.val/maxV)*(H-60);
      const y = H-40-bH;
      ctx.fillStyle=DIM; ctx.fillRect(x, H-40-(H-60), bW, H-60);
      const grad=ctx.createLinearGradient(0,y,0,y+bH);
      grad.addColorStop(0,d.color); grad.addColorStop(1,d.color+'44');
      ctx.fillStyle=grad; ctx.beginPath(); ctx.roundRect(x,y,bW,bH,4); ctx.fill();
      ctx.fillStyle='#fff'; ctx.font='bold 14px Syne'; ctx.textAlign='center';
      ctx.fillText(d.val, x+bW/2, y-8);
      ctx.fillStyle=SECONDARY; ctx.font='10px Outfit';
      ctx.fillText(d.label, x+bW/2, H-18);
    });
    ctx.textAlign='left';
  });

  const countEl = document.getElementById('alert-counts');
  if (countEl) {
    countEl.innerHTML = Object.entries(counts).map(([k,v]) =>
      `<div class="alert-count-row"><span style="color:${k==='critical'?RED:k==='warning'?ORANGE:BLUE}">${k.toUpperCase()}</span><span>${v}</span></div>`
    ).join('');
  }
}

function updateAlertBadge(count) {
  const badge = document.getElementById('alert-badge');
  const tbAlerts = document.getElementById('tb-alerts-val');
  if (badge) badge.textContent = count;
  if (tbAlerts) tbAlerts.textContent = count;
}

// ─── TRAIN ACTIONS ────────────────────────────────
async function callEmergency(trainId) {
  showToast(`🚨 Emergency triggered for ${trainId}`, 'critical');
  try {
    await fetch(`${API}/trains/${trainId}/emergency`, {method:'POST'});
  } catch {
    const t = state.trains.find(x => x.id === trainId);
    if (t) { t.status = 'emergency'; t.speed = 0; }
  }
  liveUpdate();
}

async function resumeTrain(trainId) {
  showToast(`▶ Resuming ${trainId}`, 'success');
  try {
    await fetch(`${API}/trains/${trainId}/resume`, {method:'POST'});
  } catch {
    const t = state.trains.find(x => x.id === trainId);
    if (t) { t.status = 'on_time'; t.speed = 80; }
  }
  liveUpdate();
}

function predictForTrain(trainId) {
  navigateTo('predict');
  setTimeout(() => {
    const sel = document.getElementById('pred-train');
    if (sel) { sel.value = trainId; renderPredictPage(); }
  }, 100);
}

document.getElementById('global-emergency')?.addEventListener('click', () => {
  showToast('🚨 GLOBAL EMERGENCY BROADCAST SENT', 'critical');
});

// ─── STATION SELECTS ──────────────────────────────
function populateStationSelects() {
  const stations = state.stations.length ? state.stations : getMockStations();
  const opts = stations.map(s => `<option value="${s.id}">${s.id} — ${s.name}</option>`).join('');
  ['opt-origin','opt-dest'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = opts;
  });
}

// ─── TOAST ────────────────────────────────────────
function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icons = {critical:'🚨', warning:'⚠️', info:'ℹ️', success:'✅'};
  toast.innerHTML = `<span>${icons[type]||'ℹ️'}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => { toast.style.opacity='0'; toast.style.transform='translateX(100%)'; setTimeout(()=>toast.remove(),300); }, 3500);
}

// ─── CLOCK ────────────────────────────────────────
function updateClock() {
  const now = new Date();
  document.getElementById('sys-time').textContent = now.toLocaleTimeString('en-IN',{hour12:false});
}

// ─── HELPERS ──────────────────────────────────────
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function animNum(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  const current = parseInt(el.textContent) || 0;
  const steps = 20;
  let step = 0;
  const interval = setInterval(() => {
    step++;
    el.textContent = Math.round(current + (target - current) * (step / steps));
    if (step >= steps) clearInterval(interval);
  }, 20);
}

// ─── MOCK DATA ────────────────────────────────────
function getMockTrains() {
  return [
    {id:"T001",name:"Rajdhani Express",type:"express",status:"on_time",  speed:130,current_station:"CHN",next_station:"BLR",progress:35,delay_minutes:0, priority:5,passengers:420,max_passengers:500,lat:13.48,lng:79.8,heading:315,track_id:"T1", eta:"14:32"},
    {id:"T002",name:"Shatabdi Express", type:"express",status:"delayed",  speed:95, current_station:"BLR",next_station:"HYD",progress:60,delay_minutes:12,priority:4,passengers:380,max_passengers:400,lat:15.2, lng:77.9,heading:25, track_id:"T2", eta:"16:44"},
    {id:"T003",name:"Duronto Express",  type:"express",status:"on_time",  speed:120,current_station:"MBM",next_station:"PNE",progress:20,delay_minutes:0, priority:5,passengers:455,max_passengers:460,lat:18.8, lng:73.2,heading:135,track_id:"T4", eta:"12:15"},
    {id:"T004",name:"Mail Express",     type:"local",  status:"delayed",  speed:60, current_station:"HYD",next_station:"MBM",progress:80,delay_minutes:28,priority:2,passengers:250,max_passengers:350,lat:17.9, lng:75.8,heading:300,track_id:"T3", eta:"18:02"},
    {id:"T005",name:"Garib Rath",       type:"local",  status:"on_time",  speed:85, current_station:"DLI",next_station:"JPR",progress:45,delay_minutes:0, priority:3,passengers:310,max_passengers:400,lat:27.5, lng:76.3,heading:230,track_id:"T7", eta:"15:20"},
    {id:"T006",name:"Freight-Alpha",    type:"freight",status:"stopped",  speed:0,  current_station:"AHM",next_station:"DLI",progress:0, delay_minutes:45,priority:1,passengers:0,  max_passengers:0,  lat:23.0, lng:72.6,heading:0,  track_id:"T6", eta:"HALTED"},
    {id:"T007",name:"Metro Link MAS",   type:"metro",  status:"on_time",  speed:75, current_station:"LKO",next_station:"KLK",progress:55,delay_minutes:0, priority:3,passengers:180,max_passengers:200,lat:24.8, lng:83.5,heading:90, track_id:"T9", eta:"20:30"},
    {id:"T008",name:"Vande Bharat",     type:"express",status:"emergency",speed:0,  current_station:"KLK",next_station:"LKO",progress:10,delay_minutes:90,priority:5,passengers:400,max_passengers:400,lat:22.8, lng:87.0,heading:270,track_id:"T9", eta:"EMERGENCY"},
  ];
}
function getMockTracks() {
  return [
    {id:"T1", from:"CHN",to:"BLR",status:"clear",     capacity:95},
    {id:"T2", from:"BLR",to:"HYD",status:"clear",     capacity:88},
    {id:"T3", from:"HYD",to:"MBM",status:"congested", capacity:62},
    {id:"T4", from:"MBM",to:"PNE",status:"clear",     capacity:91},
    {id:"T5", from:"MBM",to:"AHM",status:"clear",     capacity:79},
    {id:"T6", from:"AHM",to:"DLI",status:"blocked",   capacity:0},
    {id:"T7", from:"DLI",to:"JPR",status:"clear",     capacity:85},
    {id:"T8", from:"DLI",to:"LKO",status:"clear",     capacity:93},
    {id:"T9", from:"LKO",to:"KLK",status:"congested", capacity:55},
    {id:"T10",from:"CHN",to:"HYD",status:"clear",     capacity:87},
  ];
}
function getMockStations() {
  return [
    {id:"CHN",name:"Chennai Central"}, {id:"MBM",name:"Mumbai CST"},
    {id:"DLI",name:"New Delhi"}, {id:"KLK",name:"Kolkata Howrah"},
    {id:"BLR",name:"Bengaluru City"}, {id:"HYD",name:"Hyderabad Deccan"},
    {id:"PNE",name:"Pune Junction"}, {id:"AHM",name:"Ahmedabad Jn"},
    {id:"JPR",name:"Jaipur Junction"}, {id:"LKO",name:"Lucknow NR"},
  ];
}
function getMockAlerts() {
  return [
    {id:"A001",level:"critical",title:"Track T6 Blocked",message:"AHM→DLI track blocked. Freight-Alpha halted. Immediate reroute required.",time:"10 min ago",acked:false},
    {id:"A002",level:"critical",title:"Emergency: Vande Bharat",message:"Train T008 reported mechanical failure near Dhanbad. Emergency crew dispatched.",time:"5 min ago",acked:false},
    {id:"A003",level:"warning", title:"Congestion: T3 & T9",message:"HYD→MBM and LKO→KLK corridors at 55-62% capacity. Delay cascade risk HIGH.",time:"15 min ago",acked:false},
    {id:"A004",level:"warning", title:"Delay: T004 +28 min",message:"Mail Express delayed 28 minutes. Passengers at Hyderabad notified.",time:"22 min ago",acked:false},
    {id:"A005",level:"info",    title:"AI Prediction: Peak Hour",message:"AI predicts 34% congestion increase between 17:00-19:00 on T3 corridor.",time:"1 hr ago",acked:true},
  ];
}
function computeMockKPIs() {
  const trains = getMockTrains();
  return {
    trains_total: trains.length,
    on_time_pct: 62.5, avg_speed: 84.2,
    delayed_trains: 2, total_passengers: 2395,
    track_utilization: 76.3, active_alerts: 4, ai_accuracy: 94.7,
  };
}
function getMockNetworkStats() {
  const hourly = Array.from({length:24}, (_,h) => ({
    hour:`${h.toString().padStart(2,'0')}:00`,
    trains: Math.round(8 + Math.random()*8 + (h>=7&&h<=10||h>=17&&h<=20?6:0)),
    delays: Math.round(Math.random()*3),
    throughput: Math.round(75 + Math.random()*20),
  }));
  const daily = Array.from({length:30}, (_,i) => ({
    date: new Date(Date.now()-i*86400000).toLocaleDateString('en',{month:'short',day:'numeric'}),
    on_time_pct: Math.round(82 + Math.random()*12),
    avg_delay: Math.round(5 + Math.random()*12),
  })).reverse();
  return {
    hourly_flow: hourly, daily_performance: daily,
    delay_causes: [{cause:"Track Congestion",pct:38},{cause:"Maintenance",pct:24},{cause:"Weather",pct:18},{cause:"Signal Failure",pct:12},{cause:"Other",pct:8}],
    zone_utilization: [{zone:"North",utilization:78},{zone:"South",utilization:91},{zone:"East",utilization:65},{zone:"West",utilization:83}],
  };
}
function mockPrediction(trainId, trackId) {
  const prob = Math.round(Math.random()*80 + 5);
  return {
    train_id:trainId, delay_probability:prob,
    predicted_delay_minutes: Math.round(prob * 0.8),
    confidence: Math.round(88 + Math.random()*9),
    factors:{track_congestion:Math.round(Math.random()*60),peak_hour_impact:Math.random()<0.5?20:0,weather_factor:Math.round((Math.random()-0.5)*10),historical_avg:Math.round(5+Math.random()*20)},
    recommendation: prob>60?'REROUTE':prob>35?'MONITOR':'NOMINAL',
    alternative_tracks: ['T1','T2','T4'],
  };
}
function mockOptimize(origin, dest, priority) {
  return {
    origin, destination:dest,
    recommended:{route_id:'R_T1',path:[origin,dest],track_ids:['T1'],estimated_time_min:180+Math.round(Math.random()*60),score:88+priority*2,status:'clear',reason:'Direct clear track via T1'},
    alternatives:[
      {route_id:'R_T2T3',path:[origin,'HYD',dest],track_ids:['T2','T3'],estimated_time_min:220+Math.round(Math.random()*40),score:65,status:'congested',reason:'Via HYD — congested mid-segment'},
    ],
    ai_confidence: Math.round(89+Math.random()*8),
    optimized_at: new Date().toISOString(),
  };
}
function simulateMock() {
  state.trains.forEach(t => {
    if (t.status==='stopped'||t.status==='emergency') return;
    t.progress = Math.min(100, t.progress + Math.random() * 1.5);
    t.speed = Math.max(20, Math.min(160, t.speed + (Math.random()-0.5)*10));
    if (t.progress >= 100) { t.progress = 0; [t.current_station, t.next_station] = [t.next_station, t.current_station]; }
  });
  state.kpis = computeMockKPIs();
}

// ─── START ────────────────────────────────────────
runBoot();