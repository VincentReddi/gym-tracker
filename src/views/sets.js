// Satz-Zeilen: gemeinsam genutzt vom Einzel-Formular (log.js) und vom
// laufenden Training (session.js) – Anzeige, Prüfung und Vorbelegung.

import { statsWorkouts } from '../state.js';
import { workSets } from '../utils.js';

export const emptySet = () => ({ kg: '', reps: '' });
export const isFilled = (sets) => sets.some((s) => s.kg !== '' || s.reps !== '');

// Beim Ausschalten entfernte Aufwärmsätze, damit Wiedereinschalten sie zurückholt
const removed = new WeakMap();

/**
 * Schalter "Aufwärmsatz": an = oben kommt ein Aufwärmsatz dazu (mit den Werten
 * vom letzten Mal, falls es welche gibt), aus = Aufwärmsätze raus.
 */
export function switchWarmup(sets, exId) {
  const warm = sets.filter((s) => s.warmup);
  if (warm.length) {
    removed.set(sets, warm);
    const work = sets.filter((s) => !s.warmup);
    sets.splice(0, sets.length, ...(work.length ? work : [emptySet()]));
    return;
  }
  const last = exId && lastWorkoutOf(exId);
  const known = removed.get(sets) || (last ? toInput(last.sets.filter((s) => s.warmup)) : []);
  sets.unshift(...(known.length ? known : [{ ...emptySet(), warmup: true }]));
}

/** Spaltenköpfe, Sätze und Aufwärm-Schalter in `el` zeichnen bzw. auffrischen. */
export function renderSetForm(el, sets) {
  if (!el.querySelector('.set-rows')) {
    el.innerHTML = `<div class="set-head"><span>Satz</span><span>Gewicht (kg)</span><span>Wdh.</span><span></span></div>
      <div class="set-rows"></div>
      <button type="button" class="warm-switch" role="switch" data-action="switch-warmup" title="Zählt nicht als Arbeitssatz">
        <span class="warm-track" aria-hidden="true"></span>Aufwärmsatz
      </button>`;
  }
  el.querySelector('.warm-switch').setAttribute('aria-checked', sets.some((s) => s.warmup));
  el.querySelector('.set-rows').innerHTML = setRowsHtml(sets);
}

/** Eingabezeilen: Satznummer (antippen = Aufwärmsatz), Gewicht, Wiederholungen, Löschen. */
function setRowsHtml(sets) {
  let n = 0; // Arbeitssätze zählen weiter, Aufwärmsätze heißen "W"
  return sets
    .map(
      (s, i) =>
        `<div class="set-grid${s.warmup ? ' is-warm' : ''}">
      <button type="button" class="set-num${s.warmup ? ' warm' : ''}" data-action="toggle-warmup" data-index="${i}"
        title="${s.warmup ? 'Aufwärmsatz – zählt nicht mit. Tippen für Arbeitssatz' : 'Tippen, um als Aufwärmsatz zu markieren'}"
        aria-label="${s.warmup ? 'Aufwärmsatz' : 'Satz ' + (n + 1)}">${s.warmup ? 'W' : ++n}</button>
      <input type="number" inputmode="decimal" min="0" step="0.5" value="${s.kg}" placeholder="kg" aria-label="Gewicht in kg" data-set-index="${i}" data-set-field="kg" />
      <input type="number" inputmode="numeric" min="0" value="${s.reps}" placeholder="Reps" aria-label="Wiederholungen" data-set-index="${i}" data-set-field="reps" />
      <button type="button" class="btn-ghost" data-action="del-set" data-index="${i}" aria-label="Satz entfernen">×</button>
    </div>`
    )
    .join('');
}

/** Nach "+ Satz": die neue Zeile in Sicht bringen, sonst wächst die Liste unbemerkt aus dem Bild. */
export function showLastSet(el) {
  const row = el.querySelector('.set-grid:last-child');
  if (row) row.scrollIntoView({ block: 'nearest' });
}

/** Erste Zeile, in der nur Gewicht oder nur Wiederholungen stehen – als Hinweis, sonst null. */
function incompleteSet(raw) {
  let n = 0;
  for (const s of raw) {
    if (!s.warmup) n++;
    const noKg = s.kg === '';
    const noReps = !(parseInt(s.reps) > 0);
    if (noKg === noReps) continue; // vollständig oder ganz leer
    const name = s.warmup ? 'Aufwärmsatz' : `Satz ${n}`;
    return noKg ? `${name}: Gewicht fehlt (ohne Gewicht: 0 eintragen)` : `${name}: Wiederholungen fehlen`;
  }
  return null;
}

/**
 * Eingaben prüfen: { sets } zum Speichern oder { error } mit dem Grund.
 * Ganz leere Zeilen fallen weg. Halb ausgefüllte werden gemeldet, statt still
 * zu verschwinden – außer mit `skipIncomplete` (Training früher abschließen).
 */
export function parseSets(raw, skipIncomplete = false) {
  const incomplete = !skipIncomplete && incompleteSet(raw);
  if (incomplete) return { error: incomplete };
  const valid = raw.filter((s) => s.kg !== '' && s.reps !== '' && parseFloat(s.kg) >= 0 && parseInt(s.reps) > 0);
  if (!valid.length) return { error: 'Mindestens einen gültigen Satz eingeben!' };
  if (valid.every((s) => s.warmup)) {
    return { error: 'Mindestens ein Arbeitssatz – nur Aufwärmen zählt nicht als Training.' };
  }
  return {
    sets: valid.map((s) => {
      const set = { kg: parseFloat(s.kg), reps: parseInt(s.reps) };
      if (s.warmup) set.warmup = true;
      return set;
    }),
  };
}

/**
 * Letztes Training dieser Übung – nur seit dem Statistik-Neustart, Gewichte
 * von den alten Geräten wären als Vorbelegung irreführend.
 */
export function lastWorkoutOf(exId) {
  return statsWorkouts()
    .filter((w) => w.exId === exId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0];
}

/** Gespeicherte Sätze als Eingabewerte. Aufwärmsätze bleiben als solche markiert. */
export const toInput = (sets) => sets.map((s) => ({ kg: String(s.kg), reps: String(s.reps), warmup: !!s.warmup }));

/** Kurzform der Arbeitssätze: "80 kg × 8, 8, 7" bzw. "80 × 8, 82,5 × 6 kg". */
export function setsText(w) {
  const sets = workSets(w);
  if (!sets.length) return '';
  const kg = (v) => v.toLocaleString('de');
  if (sets.every((s) => s.kg === sets[0].kg)) {
    const reps = sets.map((s) => s.reps).join(', ');
    return sets[0].kg ? `${kg(sets[0].kg)} kg × ${reps}` : `${reps} Wdh.`;
  }
  return sets.map((s) => `${kg(s.kg)} × ${s.reps}`).join(', ') + ' kg';
}
