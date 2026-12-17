// Muskel-Karte: Körper von vorne und hinten, eingefärbt nach Trainingsvolumen.
//
// Gezählt werden Sätze pro Muskel (Hauptmuskel voll, Nebenmuskel halb, siehe
// muscles.js) und auf "pro Woche" umgerechnet, damit 7 Tage, 30 Tage und
// 3 Monate dieselbe Farbskala nutzen. Volle Farbe ab 12 Sätzen pro Woche –
// grob der Bereich, ab dem ein Muskel als gut ausgelastet gilt.

import { state, activeWorkouts, exerciseById } from '../state.js';
import { BODY } from '../bodypaths.js';
import { MUSCLES, muscleVolume, lastTrained } from '../muscles.js';
import { localDS, escapeHtml } from '../utils.js';

const FULL_AT = 12; // Sätze pro Woche für volle Farbe
const NEGLECTED_AFTER = 10; // Tage ohne Training, ab denen ein Muskel auffällt

// Körperfläche (MuscleMap-Name) -> Muskel der App
const PART_TO_MUSCLE = {};
for (const [key, m] of Object.entries(MUSCLES)) for (const p of m.parts) PART_TO_MUSCLE[p] = key;

let selected = null; // angetippter Muskel

const modelKey = () => 'gym_body_' + (state.currentUser || 'demo');

function getModel() {
  try {
    return localStorage.getItem(modelKey()) === 'female' ? 'female' : 'male';
  } catch (e) {
    return 'male';
  }
}

export function toggleBodyModel() {
  const next = getModel() === 'male' ? 'female' : 'male';
  try {
    localStorage.setItem(modelKey(), next);
  } catch (e) {
    /* privat/voll – dann eben nur für diese Sitzung nicht gemerkt */
  }
  renderMuscleMap();
}

/** Farbe für `perWeek` Sätze: von gedämpftem Oliv bis zum App-Akzent. */
function heatColor(perWeek) {
  const t = Math.min(1, perWeek / FULL_AT);
  const v = 0.18 + 0.82 * t; // auch wenig Training soll sichtbar sein
  const lo = [0x3a, 0x45, 0x10];
  const hi = [0xc8, 0xff, 0x00];
  const c = lo.map((a, i) => Math.round(a + (hi[i] - a) * v));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function figure(model, side, perWeek) {
  const body = BODY[model][side];
  const base = [];
  const overlays = [];
  for (const [part, paths] of Object.entries(body.parts)) {
    const muscle = PART_TO_MUSCLE[part];
    const def = muscle && MUSCLES[muscle];
    const val = muscle ? perWeek[muscle] || 0 : 0;
    // Teilflächen (vordere/hintere Schulter) nur zeichnen, wenn sie etwas zeigen
    if (def && def.overlay && val <= 0) continue;
    let attrs;
    if (!muscle) attrs = 'class="mm-neutral"';
    else {
      const cls = 'mm-muscle' + (selected === muscle ? ' mm-selected' : '');
      const fill = val > 0 ? ` style="fill:${heatColor(val)}"` : '';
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
    return `<b>${label}</b> · in diesem Zeitraum nicht trainiert`;
  }
  const per = vol.byExercise[selected] || {};
  const list = Object.entries(per)
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => `${escapeHtml(name)} <span class="mm-dim">${fmt(n)}</span>`)
    .join(' · ');
  const perWeek = days > 7 ? ` <span class="mm-dim">(≈ ${fmt(vol.perWeek[selected])} pro Woche)</span>` : '';
  return `<b>${label}</b> · ${fmt(sets)} Sätze${perWeek}<div class="mm-exlist">${list}</div>`;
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
  const model = getModel();

  wrap.innerHTML = figure(model, 'front', vol.perWeek) + figure(model, 'back', vol.perWeek);
  document.getElementById('btn-body-model').textContent = model === 'male' ? '♂' : '♀';
  document.getElementById('btn-body-model').title =
    model === 'male' ? 'Körper: männlich (tippen zum Wechseln)' : 'Körper: weiblich (tippen zum Wechseln)';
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
  return 'Trifft: ' + names(m.primary) + (m.secondary.length ? ' · nebenbei: ' + names(m.secondary) : '');
}
