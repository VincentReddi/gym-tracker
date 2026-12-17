// Fortschritt: Chart pro Übung (Max-Gewicht oder Volumen) + Kennzahlen,
// dazu der Statistik-Neustart ("Neue Geräte seit ...").

import { state, activeWorkouts, activeExercises, statsWorkouts, isLegacy, setStatsSince } from '../state.js';
import { save } from '../sync.js';
import { deDate, escapeHtml, localDS, toast } from '../utils.js';
import { chartOptions, showChartOrHint } from './dashboard.js';

let chartInstance = null;

export function populateChartSelect() {
  const used = [...new Set(statsWorkouts().map((w) => w.exId))];
  const sel = document.getElementById('chart-exercise');
  const prev = sel.value;
  sel.innerHTML =
    '<option value="">Übung wählen</option>' +
    activeExercises()
      .filter((e) => used.includes(e.id))
      .map((e) => `<option value="${e.id}">${escapeHtml(e.name)}</option>`)
      .join('');
  if (prev) sel.value = prev;
}

export function setChartMode(mode) {
  state.chartMode = mode;
  document.getElementById('btn-weight').classList.toggle('active', mode === 'weight');
  document.getElementById('btn-volume').classList.toggle('active', mode === 'volume');
  renderChart();
}

export function renderChart() {
  const exId = parseInt(document.getElementById('chart-exercise').value);
  const metricsEl = document.getElementById('chart-metrics');
  const ctx = document.getElementById('progressChart').getContext('2d');
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }
  // Ganz ohne auswertbare Trainings (z.B. direkt nach einem Neustart) statt
  // einer leeren Chart-Fläche einen erklärenden Hinweis zeigen.
  showChartOrHint('progressChart', 'chart-empty', statsWorkouts().length > 0);
  if (!exId) {
    metricsEl.innerHTML = '';
    return;
  }
  const data = statsWorkouts()
    .filter((w) => w.exId === exId)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!data.length) {
    metricsEl.innerHTML = '<div class="empty">Keine Daten für diese Übung.</div>';
    return;
  }
  const values =
    state.chartMode === 'weight'
      ? data.map((w) => Math.max(...w.sets.map((s) => s.kg)))
      : data.map((w) => Math.round(w.sets.reduce((a, s) => a + s.kg * s.reps, 0)));
  chartInstance = new window.Chart(ctx, {
    type: 'line',
    data: {
      labels: data.map((w) => deDate(w.date)),
      datasets: [
        {
          label: state.chartMode === 'weight' ? 'Max. Gewicht (kg)' : 'Volumen (kg)',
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
  const max = Math.max(...values);
  const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  const diff = values.length > 1 ? values[values.length - 1] - values[0] : 0;
  metricsEl.innerHTML = `
    <div class="metric-card"><div class="metric-label">Bestleistung</div><div class="metric-val">${max} kg</div></div>
    <div class="metric-card"><div class="metric-label">Durchschnitt</div><div class="metric-val">${avg} kg</div></div>
    <div class="metric-card"><div class="metric-label">Fortschritt</div><div class="metric-val ${diff >= 0 ? 'stat-positive' : 'stat-negative'}">${diff >= 0 ? '+' : ''}${diff} kg</div></div>
  `;
}

// --- Statistik-Neustart ("Neue Geräte seit ...") ---------------------------
// Nicht-destruktiv: es wird nur ein Datum gespeichert (state.settings) und mit
// dem Gist synchronisiert. Ältere Trainings bleiben in Heatmap und Verlauf.

export function renderStatsReset() {
  const since = state.settings.statsSince;
  const status = document.getElementById('stats-reset-status');
  const dateInput = document.getElementById('stats-reset-date');
  const resetBtn = document.getElementById('btn-stats-reset');
  const undoBtn = document.getElementById('btn-stats-undo');
  if (!status) return;

  const today = localDS(new Date());
  dateInput.max = today;
  dateInput.value = since || today;

  if (since) {
    const n = activeWorkouts().filter(isLegacy).length;
    status.innerHTML = `Statistik zählt seit <b style="color:var(--text);">${deDate(since)}</b>.
      ${n} ältere ${n === 1 ? 'Eintrag bleibt' : 'Einträge bleiben'} in Heatmap und Verlauf,
      ${n === 1 ? 'zählt' : 'zählen'} aber nicht mehr für Gewichte, Volumen und Bestleistungen.`;
    resetBtn.textContent = 'Datum ändern';
    undoBtn.style.display = '';
  } else {
    status.innerHTML = `Neue Geräte im Gym? Dann sind alte Gewichte nicht mehr vergleichbar.
      Starte Gewichte, Volumen und Bestleistungen ab einem Datum neu — deine
      <b style="color:var(--text);">Übungen</b> und alle <b style="color:var(--text);">Trainingstage in der Heatmap</b> bleiben erhalten.`;
    resetBtn.textContent = 'Statistik neu starten';
    undoBtn.style.display = 'none';
  }
}

function refreshAfterStatsChange() {
  populateChartSelect();
  renderChart();
  renderStatsReset();
}

export function applyStatsReset() {
  const date = document.getElementById('stats-reset-date').value;
  if (!date) {
    toast('Datum wählen!');
    return;
  }
  if (date > localDS(new Date())) {
    toast('Das Datum darf nicht in der Zukunft liegen.');
    return;
  }
  if (date === state.settings.statsSince) {
    toast('Die Statistik zählt bereits ab diesem Tag.');
    return;
  }
  const n = activeWorkouts().filter((w) => w.date < date).length;
  const ok = confirm(
    `Statistik ab ${deDate(date)} neu starten?\n\n` +
      `${n} ältere ${n === 1 ? 'Eintrag bleibt' : 'Einträge bleiben'} in Heatmap und Verlauf erhalten, ` +
      `${n === 1 ? 'zählt' : 'zählen'} aber nicht mehr für Gewichte, Volumen und Bestleistungen.\n\n` +
      'Es wird nichts gelöscht – lässt sich jederzeit rückgängig machen.'
  );
  if (!ok) return;
  setStatsSince(date);
  save();
  refreshAfterStatsChange();
  toast('Statistik neu gestartet!');
}

export function undoStatsReset() {
  if (!confirm('Neustart aufheben? Alle alten Gewichte zählen dann wieder für die Statistik.')) return;
  setStatsSince(null);
  save();
  refreshAfterStatsChange();
  toast('Neustart aufgehoben.');
}
