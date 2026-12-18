// Loggen: Workout mit mehreren Sätzen erfassen.

import { state, activeExercises, activeWorkouts, statsWorkouts, isLegacy } from '../state.js';
import { save } from '../sync.js';
import { localDS, deDate, toast, escapeHtml, workSets, workVolume } from '../utils.js';

// Kalendertag, an dem das Datumsfeld zuletzt auf "heute" gesetzt wurde.
let filledOn = null;

/**
 * Datumsfeld auf heute setzen – beim Betreten des Tabs und wenn die App aus
 * dem Hintergrund zurückkommt. Ein heute bewusst gewähltes anderes Datum
 * (Nachtragen) bleibt erhalten. Ist seitdem aber ein neuer Tag angebrochen,
 * geht es zurück auf heute: Früher blieb das Feld einfach stehen, und ein
 * Training, das man nach einer Nacht im Hintergrund loggte, landete am Vortag.
 */
export function setTodayDate() {
  const d = document.getElementById('log-date');
  const today = localDS(new Date());
  d.max = today;
  if (!d.value || filledOn !== today) {
    d.value = today;
    filledOn = today;
  }
}

export function populateLogSelect() {
  document.getElementById('log-exercise').innerHTML =
    '<option value="">- Übung wählen -</option>' +
    activeExercises().map((e) => `<option value="${e.id}">${escapeHtml(e.name)}</option>`).join('');
  // Frischer Zustand beim Betreten des Tabs: ein leerer Satz, kein Hinweis.
  state.sets = [{ kg: '', reps: '' }];
  renderSets();
  hidePrefillHint();
}

/**
 * Beim Wählen einer Übung: die Sätze mit den Werten des letzten Trainings
 * dieser Übung vorbelegen (falls vorhanden), sonst ein leerer Satz.
 */
export function onLogExerciseChange() {
  const exId = parseInt(document.getElementById('log-exercise').value);
  if (!exId) {
    state.sets = [{ kg: '', reps: '' }];
    renderSets();
    hidePrefillHint();
    return;
  }
  // Vorbelegung nur aus Trainings seit dem Statistik-Neustart – Gewichte von
  // den alten Geräten wären hier irreführend.
  const byNewest = (a, b) => b.date.localeCompare(a.date) || b.id - a.id;
  const last = statsWorkouts()
    .filter((w) => w.exId === exId)
    .sort(byNewest)[0];
  if (last) {
    // Aufwärmsätze vom letzten Mal bleiben als solche markiert
    state.sets = last.sets.map((s) => ({ kg: String(s.kg), reps: String(s.reps), warmup: !!s.warmup }));
    renderSets();
    showPrefillHint(`↩ Werte vom ${deDate(last.date)} übernommen – anpassen & speichern.`);
    return;
  }
  state.sets = [{ kg: '', reps: '' }];
  renderSets();
  const hadOld = activeWorkouts().some((w) => w.exId === exId && isLegacy(w));
  if (hadOld) showPrefillHint('Erstes Training seit dem Neustart – alte Gewichte werden nicht übernommen.');
  else hidePrefillHint();
}

function showPrefillHint(text) {
  const el = document.getElementById('log-prefill-hint');
  if (!el) return;
  el.textContent = text;
  el.style.display = 'block';
}

function hidePrefillHint() {
  const el = document.getElementById('log-prefill-hint');
  if (el) el.style.display = 'none';
}

export function addSet() {
  state.sets.push({ kg: '', reps: '' });
  renderSets();
}

/** Satz als Aufwärmsatz markieren bzw. wieder zum Arbeitssatz machen. */
export function toggleWarmup(i) {
  if (!state.sets[i]) return;
  state.sets[i].warmup = !state.sets[i].warmup;
  renderSets();
}

export function removeSet(i) {
  state.sets.splice(i, 1);
  renderSets();
}

export function renderSets() {
  let n = 0; // Arbeitssätze zählen weiter, Aufwärmsätze heißen "W"
  document.getElementById('sets-container').innerHTML = state.sets
    .map(
      (s, i) =>
        `<div class="set-grid${s.warmup ? ' is-warm' : ''}">
      <button type="button" class="set-num${s.warmup ? ' warm' : ''}" data-action="toggle-warmup" data-index="${i}"
        title="${s.warmup ? 'Aufwärmsatz – zählt nicht mit. Tippen für Arbeitssatz' : 'Tippen, um als Aufwärmsatz zu markieren'}"
        aria-label="${s.warmup ? 'Aufwärmsatz' : 'Satz ' + (n + 1)}">${s.warmup ? 'W' : ++n}</button>
      <input type="number" inputmode="decimal" min="0" step="0.5" value="${s.kg}" placeholder="kg" data-set-index="${i}" data-set-field="kg" />
      <input type="number" inputmode="numeric" min="0" value="${s.reps}" placeholder="Reps" data-set-index="${i}" data-set-field="reps" />
      <button class="btn-ghost" data-action="del-set" data-index="${i}">×</button>
    </div>`
    )
    .join('');
}

export function saveWorkout() {
  const date = document.getElementById('log-date').value;
  const exId = parseInt(document.getElementById('log-exercise').value);
  if (!date || !exId) {
    toast('Datum und Übung wählen!');
    return;
  }
  if (date > localDS(new Date())) {
    toast('Das Datum liegt in der Zukunft.');
    return;
  }
  const validSets = state.sets.filter(
    (s) => s.kg !== '' && s.reps !== '' && parseFloat(s.kg) >= 0 && parseInt(s.reps) > 0
  );
  if (!validSets.length) {
    toast('Mindestens einen gültigen Satz eingeben!');
    return;
  }
  if (validSets.every((s) => s.warmup)) {
    toast('Mindestens ein Arbeitssatz – nur Aufwärmen zählt nicht als Training.');
    return;
  }
  const now = Date.now();
  state.workouts.push({
    id: now,
    date,
    exId,
    sets: validSets.map((s) => {
      const set = { kg: parseFloat(s.kg), reps: parseInt(s.reps) };
      if (s.warmup) set.warmup = true;
      return set;
    }),
    updatedAt: now,
    deleted: false,
  });
  save();
  state.sets = [{ kg: '', reps: '' }];
  renderSets();
  hidePrefillHint();
  renderTodaySummary();
  toast('Workout gespeichert!');
}

export function renderTodaySummary() {
  const today = document.getElementById('log-date')?.value || localDS(new Date());
  const todayW = activeWorkouts().filter((w) => w.date === today);
  const el = document.getElementById('today-summary');
  if (!todayW.length) {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'block';
  // Nur Arbeitssätze zählen; Aufwärmsätze werden daneben genannt
  const totalSets = todayW.reduce((a, w) => a + workSets(w).length, 0);
  const warmups = todayW.reduce((a, w) => a + w.sets.length - workSets(w).length, 0);
  const totalVol = Math.round(todayW.reduce((a, w) => a + workVolume(w), 0));
  const maxWeight = Math.max(0, ...todayW.flatMap((w) => workSets(w).map((s) => s.kg)));
  document.getElementById('today-metrics').innerHTML = `
    <div class="metric-card"><div class="metric-label">Sätze</div><div class="metric-val">${totalSets}</div>${
      warmups ? `<div class="metric-sub">+ ${warmups} Aufwärm${warmups === 1 ? 'satz' : 'sätze'}</div>` : ''
    }</div>
    <div class="metric-card"><div class="metric-label">Volumen (kg)</div><div class="metric-val">${totalVol.toLocaleString('de')}</div></div>
    <div class="metric-card"><div class="metric-label">Max. Gewicht</div><div class="metric-val">${maxWeight} kg</div></div>
  `;
}
