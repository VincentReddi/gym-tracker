// Muskel-Karte: Körper von vorne und hinten, eingefärbt nach Trainingsvolumen.
//
// Gezählt werden Sätze pro Muskel (Hauptmuskel voll, Nebenmuskel halb, siehe
// muscles.js) und auf "pro Woche" umgerechnet, damit 7 Tage, 30 Tage und
// 3 Monate dieselbe Skala nutzen. Die Farben folgen den Zonen aus muscles.js
// (Studienlage): grün heißt 10–20 Sätze pro Woche, der Zielbereich für Aufbau.

import { state, activeWorkouts, exerciseById } from '../state.js';
import { BODY } from '../bodypaths.js';
import { MUSCLES, ZONES, HELPER_ZONE, HELPER_MUSCLES, zoneForMuscle, muscleVolume, lastTrained } from '../muscles.js';
import { localDS, escapeHtml } from '../utils.js';

const NEGLECTED_AFTER = 10; // Tage ohne Training, ab denen ein Muskel auffällt

// Körperfläche (MuscleMap-Name) -> Muskel der App
const PART_TO_MUSCLE = {};
for (const [key, m] of Object.entries(MUSCLES)) for (const p of m.parts) PART_TO_MUSCLE[p] = key;

let selected = null; // angetippter Muskel

const modelKey = () => 'gym_body_' + (state.currentUser || 'demo');

/** Körper der Muskel-Karte ('male' | 'female'), pro Profil auf diesem Gerät. */
export function getBodyModel() {
  try {
    return localStorage.getItem(modelKey()) === 'female' ? 'female' : 'male';
  } catch (e) {
    return 'male';
  }
}

/** Körper wählen (Einstellungen). */
export function setBodyModel(model) {
  try {
    localStorage.setItem(modelKey(), model === 'female' ? 'female' : 'male');
  } catch (e) {
    /* privat/voll – dann eben nicht gemerkt */
  }
}

/** Legende: eine Farbe pro Zone, mit Satzbereich. */
export function legendHtml() {
  return (
    ZONES.filter((z) => z.key !== 'none')
      .map(
        (z) =>
          `<span class="mm-chip"><i style="background:${z.color}"></i>${z.range}${
            z.key === 'optimal' ? ' <b>Zielbereich</b>' : ''
          }</span>`
      )
      .join('') + `<span class="mm-chip"><i style="background:${HELPER_ZONE.color}"></i>${HELPER_ZONE.range}</span>`
  );
}

/**
 * Ein Körper (vorne oder hinten) als SVG. `fillFor(muskel)` liefert die Farbe
 * oder null (= nicht eingefärbt). Wird von der Muskel-Karte (Farbe nach
 * Volumen) und vom Muskel-Editor (Farbe nach Rolle) genutzt – dieselbe
 * Grafik, dieselben Muskeln.
 */
export function bodyFigure(model, side, fillFor, highlight = null) {
  const body = BODY[model][side];
  const base = [];
  const overlays = [];
  for (const [part, paths] of Object.entries(body.parts)) {
    const muscle = PART_TO_MUSCLE[part];
    const def = muscle && MUSCLES[muscle];
    const color = muscle ? fillFor(muscle) : null;
    // Teilflächen (vordere/hintere Schulter) nur zeichnen, wenn sie etwas zeigen
    if (def && def.overlay && !color) continue;
    let attrs;
    if (!muscle) attrs = 'class="mm-neutral"';
    else {
      const cls = 'mm-muscle' + (highlight === muscle ? ' mm-selected' : '');
      const fill = color ? ` style="fill:${color}"` : '';
      attrs = `class="${cls}"${fill} data-muscle="${muscle}"`;
    }
    const svg = paths.map((d) => `<path d="${d}" ${attrs}></path>`).join('');
    (def && def.overlay ? overlays : base).push(svg);
  }
  const label = side === 'front' ? 'Vorderseite' : 'Rückseite';
  return `<figure class="mm-fig">
    <svg viewBox="${body.viewBox}" role="img" aria-label="Muskel-Karte ${label}">${base.join('')}${overlays.join('')}</svg>
    <figcaption>${label}</figcaption>
  </figure>`;
}

function fmt(n) {
  const r = Math.round(n * 10) / 10;
  return String(r).replace('.', ',');
}

function infoHtml(vol, days) {
  if (!selected) {
    return '<span class="mm-hint">Tippe auf einen Muskel für Details.</span>';
  }
  const label = MUSCLES[selected].label;
  const sets = vol.sets[selected] || 0;
  if (!sets) {
    return `<b>${label}</b> · in diesem Zeitraum nicht trainiert <span class="mm-dim">(Richtwert: 10–20 Sätze pro Woche)</span>`;
  }
  const zone = zoneForMuscle(vol.perWeek[selected], selected);
  const verdict = {
    low: 'wenig für Muskelaufbau – zum Erhalten reicht oft schon wenig, für Aufbau sind 10–20 Sätze pro Woche üblich',
    mid: 'solider Reiz – für Einsteiger oft schon genug, für weiteren Aufbau sind 10–20 Sätze pro Woche üblich',
    optimal: 'im Zielbereich für Muskelaufbau (10–20 Sätze pro Woche)',
    high: 'hohes Volumen – über 20 bringt meist nur noch wenig zusätzlich, achte auf Erholung',
    helper:
      'Hilfsmuskel – arbeitet meist nebenbei mit und ist selten ein eigenes Ziel. Für gezielten Aufbau gilt der allgemeine Richtwert von 10–20 Sätzen pro Woche.',
  }[zone.key];
  // Großer Muskel, aber nur über andere Übungen trainiert: Farbe bleibt ehrlich,
  // der Hinweis erklärt, woher die Sätze kommen.
  const onlyIndirect =
    !HELPER_MUSCLES.includes(selected) && !(vol.direct[selected] > 0)
      ? '<div class="mm-verdict" style="padding-left:16px;">nur über andere Übungen mittrainiert (zählt halb)</div>'
      : '';
  const per = vol.byExercise[selected] || {};
  const list = Object.entries(per)
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => `${escapeHtml(name)} <span class="mm-dim">${fmt(n)}</span>`)
    .join(' · ');
  const perWeek = days > 7 ? ` <span class="mm-dim">(≈ ${fmt(vol.perWeek[selected])} pro Woche)</span>` : '';
  return `<b>${label}</b> · ${fmt(sets)} Sätze${perWeek}
    <div class="mm-verdict"><i style="background:${zone.color}"></i>${verdict}</div>${onlyIndirect}
    <div class="mm-exlist">${list}</div>`;
}

function neglectedHtml(today) {
  const last = lastTrained(activeWorkouts(), exerciseById);
  const keys = Object.keys(last);
  if (!keys.length) return '';
  // Kalendertage in lokaler Zeit (Math.round fängt Sommer-/Winterzeit ab)
  const midnight = (ds) => {
    const [y, m, d] = ds.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const since = (ds) => Math.round((midnight(today) - midnight(ds)) / 86400000);
  const late = keys
    .map((k) => ({ k, days: since(last[k]) }))
    .filter((x) => x.days >= NEGLECTED_AFTER)
    .sort((a, b) => b.days - a.days)
    .slice(0, 4);
  if (!late.length) {
    return `<div class="mm-neglect mm-ok">Jeder Muskel, den du trainierst, war in den letzten ${NEGLECTED_AFTER} Tagen dran.</div>`;
  }
  return `<div class="mm-neglect"><span class="mm-dim">Länger nicht trainiert:</span> ${late
    .map((x) => `<b>${MUSCLES[x.k].label}</b> <span class="mm-dim">seit ${x.days} Tagen</span>`)
    .join(' · ')}</div>`;
}

export function renderMuscleMap() {
  const wrap = document.getElementById('muscle-figs');
  if (!wrap) return;
  const days = parseInt(document.getElementById('muscle-range').value) || 7;
  const today = localDS(new Date());
  // Alle Trainings: Sätze hängen nicht an den Geräten, ein Statistik-Neustart
  // ändert hier also nichts.
  const vol = muscleVolume(activeWorkouts(), exerciseById, days, today);
  const model = getBodyModel();

  const fill = (m) => (vol.perWeek[m] > 0 ? zoneForMuscle(vol.perWeek[m], m).color : null);
  wrap.innerHTML = bodyFigure(model, 'front', fill, selected) + bodyFigure(model, 'back', fill, selected);
  const legend = document.getElementById('muscle-legend');
  if (legend && !legend.dataset.ready) {
    legend.innerHTML = legendHtml();
    legend.dataset.ready = '1';
  }
  document.getElementById('muscle-info').innerHTML = infoHtml(vol, days);
  document.getElementById('muscle-neglected').innerHTML = neglectedHtml(today);
}

/** Klick/Tipp auf einen Muskel: Details zeigen, erneuter Tipp hebt auf. */
export function onMuscleClick(e) {
  const el = e.target.closest('[data-muscle]');
  const m = el ? el.dataset.muscle : null;
  selected = m && m !== selected ? m : null;
  renderMuscleMap();
}

/** Für die Übungsliste: lesbare Kurzbeschreibung der getroffenen Muskeln. */
export function describeMuscles(m) {
  const names = (ks) => ks.map((k) => MUSCLES[k].label).join(', ');
  if (!m.primary.length) return 'Keine Muskeln zugeordnet';
  const origin = { ai: ' · von der KI zugeordnet', user: ' · selbst festgelegt' }[m.source] || '';
  return 'Trifft: ' + names(m.primary) + (m.secondary.length ? ' · nebenbei: ' + names(m.secondary) : '') + origin;
}
