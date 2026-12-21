// Satz-Zeilen: gemeinsam genutzt vom Einzel-Formular (log.js) und vom
// laufenden Training (session.js) – Anzeige, Prüfung und Vorbelegung.

import { statsWorkouts } from '../state.js';
import { workSets } from '../utils.js';

export const emptySet = () => ({ kg: '', reps: '' });
export const isFilled = (sets) => sets.some((s) => s.kg !== '' || s.reps !== '');

/** Eingabezeilen: Satznummer (antippen = Aufwärmsatz), Gewicht, Wiederholungen, Löschen. */
export function setRowsHtml(sets) {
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

/** Eingaben prüfen: { sets } zum Speichern oder { error } mit dem Grund. */
export function parseSets(raw) {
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
