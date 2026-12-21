// Dashboard: Heatmap, Monatskennzahlen, Fortschritts-Chart, letzte Sessions.

import { state, activeWorkouts, activeExercises, exerciseById, statsWorkouts, isLegacy, restartOf } from '../state.js';
import { localDS, deDate, escapeHtml, workVolume, workMax } from '../utils.js';

let dashChartInstance = null;

export function renderDashboard() {
  const now = new Date();
  const thisMonth = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const inMonth = (w) => w.date.startsWith(thisMonth);
  // Trainings und Übungen zählen Häufigkeit -> alle Einträge.
  // Volumen hängt an den Gewichten -> nur seit dem Statistik-Neustart.
  const mw = activeWorkouts().filter(inMonth);
  const mwStats = statsWorkouts().filter(inMonth);
  document.getElementById('dash-month-title').textContent = now.toLocaleDateString('de-DE', {
    month: 'long',
    year: 'numeric',
  });
  document.getElementById('dash-total-sessions').textContent = new Set(mw.map((w) => w.date)).size;
  document.getElementById('dash-total-vol').textContent = Math.round(
    mwStats.reduce((a, w) => a + workVolume(w), 0)
  ).toLocaleString('de');
  document.getElementById('dash-total-ex').textContent = new Set(mw.map((w) => w.exId)).size;
  renderHeatmap();
  populateDashChartSelect();
  renderDashChart();
  renderLastSessions();
}

export function renderHeatmap() {
  const workouts = activeWorkouts();
  const sel = document.getElementById('heatmap-range');
  const WEEKS = sel ? parseInt(sel.value) : 26;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayDS = localDS(today);
  const countMap = {};
  workouts.forEach((w) => {
    countMap[w.date] = (countMap[w.date] || 0) + 1;
  });

  const start = new Date(today);
  const dow = start.getDay();
  start.setDate(start.getDate() - (dow === 0 ? 6 : dow - 1));
  start.setDate(start.getDate() - (WEEKS - 1) * 7);

  const cols = [];
  const monthAt = {}; // Spalte -> Monatsname
  let cur = new Date(start);
  let lastMonth = -1;

  for (let w = 0; w < WEEKS; w++) {
    const cells = [];
    for (let d = 0; d < 7; d++) {
      const ds = localDS(cur);
      const isFuture = ds > todayDS;
      const count = countMap[ds] || 0;
      const label = cur.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
      cells.push({ ds, count: isFuture ? -1 : count, label });
      if (d === 0 && cur.getMonth() !== lastMonth && !isFuture) {
        lastMonth = cur.getMonth();
        monthAt[w] = cur.toLocaleDateString('de-DE', { month: 'short' });
      }
      cur.setDate(cur.getDate() + 1);
    }
    cols.push(cells);
  }

  // Ein Platz pro Spalte, gleich breit wie die Zellen (CSS): so steht jeder
  // Monatsname genau über seiner Spalte. Früher wurde mit festen 16 px pro
  // Spalte gerechnet – auf dem Handy sind es 14 px, und die Namen wanderten
  // nach rechts ("Nov" über der Dezember-Woche).
  // Beginnt der nächste Monat gleich in der Nachbarspalte, passt der erste Name nicht mehr hin.
  if (monthAt[1] || monthAt[2]) delete monthAt[0];
  const mr = document.getElementById('heatmap-month-row');
  mr.innerHTML = cols.map((_, w) => `<div class="hm-month-lbl">${monthAt[w] || ''}</div>`).join('');
  mr.style.display = 'flex';

  document.getElementById('heatmap-day-labels').innerHTML = ['Mo', '', 'Mi', '', 'Fr', '', 'So']
    .map((l) => `<div class="hm-day-lbl">${l}</div>`)
    .join('');

  const tipMap = {};
  const grid = document.getElementById('heatmap-grid');
  grid.innerHTML = cols
    .map(
      (cells) =>
        `<div class="heatmap-col">${cells
          .map((c) => {
            if (c.count === -1) return `<div class="heatmap-cell" style="opacity:0.15;"></div>`;
            let tipHtml;
            if (c.count === 0) {
              tipHtml = `<strong>${c.label}</strong>Kein Training`;
            } else {
              const lines = workouts
                .filter((w) => w.date === c.ds)
                .map((w) => {
                  const ex = exerciseById(w.exId);
                  const name = ex ? escapeHtml(ex.name) : '?';
                  if (isLegacy(w)) return `${name} <span style="opacity:0.6;">· vor Neustart</span>`;
                  return `${name} - ${workMax(w)} kg`;
                });
              tipHtml = `<strong>${c.label}</strong>${lines.join('<br>')}`;
            }
            tipMap[c.ds] = tipHtml;
            return `<div class="heatmap-cell" data-active="${c.count > 0 ? 1 : 0}" data-ds="${c.ds}"></div>`;
          })
          .join('')}</div>`
    )
    .join('');

  const tip = document.getElementById('hm-tooltip');
  grid.querySelectorAll('.heatmap-cell[data-ds]').forEach((cell) => {
    cell.addEventListener('mouseenter', (e) => {
      tip.innerHTML = tipMap[cell.dataset.ds] || '';
      tip.style.display = 'block';
      placeTip(tip, e.clientX, e.clientY);
    });
    cell.addEventListener('mousemove', (e) => placeTip(tip, e.clientX, e.clientY));
    cell.addEventListener('mouseleave', hideTip);
  });
  wireTipHiding();
}

/**
 * Tooltip neben den Finger/Mauszeiger setzen – aber immer ganz im Bild:
 * Rechts kein Platz -> links davon; oben kein Platz -> darunter.
 */
function placeTip(tip, x, y) {
  const m = 8;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  let left = x + 14;
  if (left + w > vw - m) left = x - w - 14;
  left = Math.max(m, Math.min(left, vw - w - m));
  let top = y - h - 10;
  if (top < m) top = y + 18;
  top = Math.max(m, Math.min(top, vh - h - m));
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
}

function hideTip() {
  const tip = document.getElementById('hm-tooltip');
  if (tip) tip.style.display = 'none';
}

// Auf dem Handy gibt es kein "Maus verlässt Zelle": beim Scrollen oder Tippen
// daneben das Tooltip schließen, statt es stehen zu lassen.
let tipHidingWired = false;
function wireTipHiding() {
  if (tipHidingWired) return;
  tipHidingWired = true;
  window.addEventListener('scroll', hideTip, { passive: true });
  document.querySelector('.heatmap-wrap')?.addEventListener('scroll', hideTip, { passive: true });
  document.addEventListener(
    'touchstart',
    (e) => {
      if (!e.target.closest('.heatmap-cell')) hideTip();
    },
    { passive: true }
  );
}

export function populateDashChartSelect() {
  const sel = document.getElementById('dash-chart-exercise');
  const used = [...new Set(activeWorkouts().map((w) => w.exId))];
  const withStats = new Set(statsWorkouts().map((w) => w.exId));
  const exs = activeExercises().filter((e) => used.includes(e.id));
  const prev = sel.value;
  sel.innerHTML =
    '<option value="">Übung wählen</option>' +
    exs.map((e) => `<option value="${e.id}">${escapeHtml(e.name)}</option>`).join('');
  if (prev && exs.some((e) => String(e.id) === prev)) sel.value = prev;
  else if (exs.length) sel.value = (exs.find((e) => withStats.has(e.id)) || exs[0]).id;
}

export function setDashMode(mode) {
  state.dashChartMode = mode;
  document.getElementById('dash-btn-weight').classList.toggle('active', mode === 'weight');
  document.getElementById('dash-btn-volume').classList.toggle('active', mode === 'volume');
  renderDashChart();
}

export function renderDashChart() {
  const exId = parseInt(document.getElementById('dash-chart-exercise').value);
  const ctx = document.getElementById('dashChart').getContext('2d');
  if (dashChartInstance) {
    dashChartInstance.destroy();
    dashChartInstance = null;
  }
  const data = exId
    ? statsWorkouts()
        .filter((w) => w.exId === exId)
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];
  showChartOrHint('dashChart', 'dash-chart-empty', data.length > 0, exId ? restartHint(exId) : null);
  if (!data.length) return;
  const values =
    state.dashChartMode === 'weight'
      ? data.map((w) => workMax(w))
      : data.map((w) => Math.round(workVolume(w)));
  dashChartInstance = new window.Chart(ctx, {
    type: 'line',
    data: {
      labels: data.map((w) => deDate(w.date)),
      datasets: [
        {
          data: values,
          borderColor: '#c8ff00',
          backgroundColor: 'rgba(200,255,0,0.06)',
          pointBackgroundColor: '#c8ff00',
          pointBorderColor: '#0d0d0d',
          pointBorderWidth: 2,
          pointRadius: 5,
          tension: 0.35,
          fill: true,
        },
      ],
    },
    options: chartOptions(),
  });
}

function renderLastSessions() {
  const el = document.getElementById('dash-last-sessions');
  const workouts = statsWorkouts();
  if (!workouts.length) {
    el.innerHTML = `<div class="empty">${emptyStatsText()}</div>`;
    return;
  }
  const lastPerEx = {};
  workouts.forEach((w) => {
    if (!lastPerEx[w.exId] || w.date > lastPerEx[w.exId].date) lastPerEx[w.exId] = w;
  });
  el.innerHTML = Object.values(lastPerEx)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((w) => {
      const ex = exerciseById(w.exId);
      const maxKg = workMax(w);
      const daysAgo = daysSince(w.date);
      const agoStr = daysAgo === 0 ? 'Heute' : daysAgo === 1 ? 'Gestern' : `vor ${daysAgo} Tagen`;
      return `<div class="last-session-card">
      <div>
        <div class="ls-name">${ex ? escapeHtml(ex.name) : 'Gelöschte Übung'} <span class="tag" style="margin-left:4px;">${ex ? escapeHtml(ex.muscle) : ''}</span></div>
        <div class="ls-sets">${setLines(w)}</div>
      </div>
      <div class="ls-right">
        <div class="ls-date">${agoStr}</div>
        <div class="ls-max">${maxKg} kg</div>
        <div class="ls-maxlabel">Max</div>
      </div>
    </div>`;
    })
    .join('');
}

/** Ganze Kalendertage seit `ds` (YYYY-MM-DD), in lokaler Zeit gerechnet. */
function daysSince(ds) {
  const [y, m, d] = ds.split('-').map(Number);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // Math.round fängt die Stunde Versatz bei Sommer-/Winterzeit ab.
  return Math.round((today - new Date(y, m - 1, d)) / 86400000);
}

/**
 * Leertext für Auswertungen. Nach einem Statistik-Neustart soll klar sein,
 * dass die alten Trainings nicht weg sind, sondern nur nicht mehr mitzählen.
 */
export function emptyStatsText() {
  if (activeWorkouts().length) {
    return `Seit dem Neustart noch keine neuen Werte.<br><span style="font-size:12px;">Ältere Trainings stehen weiter in Heatmap und Verlauf.</span>`;
  }
  return 'Noch kein Training geloggt.';
}

/** Hinweis für eine neu gestartete Übung ohne neue Trainings (sonst null). */
export function restartHint(exId) {
  const since = restartOf(exId);
  if (!since) return null;
  return `Neu gestartet am ${deDate(since)} – seitdem noch kein Training.<br><span style="font-size:12px;">Die alten Werte stehen weiter im Verlauf.</span>`;
}

/** Chart-Fläche zeigen oder stattdessen einen Hinweis (statt einer leeren Fläche). */
export function showChartOrHint(canvasId, hintId, hasData, text = null) {
  const wrap = document.getElementById(canvasId)?.closest('.chart-wrap');
  const hint = document.getElementById(hintId);
  if (wrap) wrap.style.display = hasData ? '' : 'none';
  if (hint) {
    hint.style.display = hasData ? 'none' : 'block';
    if (!hasData) hint.innerHTML = text || emptyStatsText();
  }
}

/** Satzliste "W  20 kg × 12 · S1 60 kg × 10 ..." – Aufwärmsätze als W, gedimmt. */
function setLines(w) {
  let n = 0;
  return w.sets
    .map((s) =>
      s.warmup
        ? `<span class="set-warm"><span style="margin-right:6px;">W</span>${s.kg} kg × ${s.reps} Reps</span>`
        : `<span style="color:var(--text3);margin-right:6px;">S${++n}</span>${s.kg} kg × ${s.reps} Reps`
    )
    .join('<br>');
}

/** Gemeinsame Chart.js-Optionen für die Linien-Charts (Dashboard + Fortschritt). */
export function chartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#1f1f1f',
        borderColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        titleColor: '#888',
        bodyColor: '#f0f0f0',
        padding: 10,
      },
    },
    scales: {
      x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#555', font: { size: 11 } } },
      y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#555', font: { size: 11 } } },
    },
  };
}
