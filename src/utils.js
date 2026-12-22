// Kleine Helfer ohne eigenen Zustand.

import { groupExercises } from './muscles.js';

/** Date -> lokaler ISO-Datumsstring (YYYY-MM-DD), ohne UTC-Verschiebung. */
export function localDS(d) {
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

/** ISO-Datum -> deutsches Format TT.MM.JJJJ. */
export function deDate(ds) {
  const [y, m, d] = ds.split('-');
  return `${d}.${m}.${y}`;
}

/** Erster Buchstabe groß. */
export function cap(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** HTML-escapen, damit Nutzereingaben (z.B. Übungsnamen) das Markup nicht zerlegen. */
export function escapeHtml(s) {
  return String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}

/** <option>-Liste für Übungs-Auswahlfelder, gruppiert nach Muskelgruppe. */
export function exerciseOptions(exercises) {
  return groupExercises(exercises)
    .map(
      ([group, list]) =>
        `<optgroup label="${escapeHtml(group)}">${list
          .map((e) => `<option value="${e.id}">${escapeHtml(e.name)}</option>`)
          .join('')}</optgroup>`
    )
    .join('');
}

/** Kurze Toast-Meldung unten rechts. */
export function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.style.opacity = '1';
  t.style.transform = 'translateY(0)';
  setTimeout(() => {
    t.style.opacity = '0';
    t.style.transform = 'translateY(8px)';
  }, 2200);
}

// --- Sätze ---------------------------------------------------------------
// Ein Satz kann als Aufwärmsatz markiert sein ({ kg, reps, warmup: true }).
// Aufwärmsätze werden gespeichert und angezeigt, zählen aber nirgends mit:
// nicht für Volumen, Max-Gewicht, Bestleistungen, Muskel-Karte oder Coach.

/** Gewicht zum Anzeigen, mit deutschem Komma: 52.5 -> "52,5". */
export const kgText = (v) => Number(v).toLocaleString('de');

/** Arbeitssätze eines Eintrags (ohne Aufwärmsätze). */
export function workSets(w) {
  return (w.sets || []).filter((s) => !s.warmup);
}

/** Volumen (kg × Wdh.) der Arbeitssätze. */
export function workVolume(w) {
  return workSets(w).reduce((a, s) => a + s.kg * s.reps, 0);
}

/** Höchstes Gewicht der Arbeitssätze (0, falls keine). */
export function workMax(w) {
  const kg = workSets(w).map((s) => s.kg);
  return kg.length ? Math.max(...kg) : 0;
}
