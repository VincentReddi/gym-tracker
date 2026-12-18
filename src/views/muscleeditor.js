// Muskel-Editor: welche Muskeln trifft eine Übung?
//
// Spricht bewusst dieselbe Sprache wie die Muskel-Karte: dieselbe
// Körpergrafik, dieselben 18 Muskeln, dieselbe Zählweise (Hauptmuskel voll,
// mittrainiert halb). Tippen auf einen Muskel – am Körper oder in der Liste –
// schaltet weiter: aus -> Hauptmuskel -> mittrainiert -> aus.

import { MUSCLES, MUSCLE_REGIONS, cleanSelection, detectMuscles } from '../muscles.js';
import { canUseAI, classifyExercise, aiLeft, AI_MONTHLY_LIMIT } from '../classify.js';
import { bodyFigure, getBodyModel } from './musclemap.js';
import { escapeHtml, toast } from '../utils.js';

const PRIMARY_COLOR = '#c8ff00';
const SECONDARY_COLOR = '#5f7a0a';

const $ = (id) => document.getElementById(id);

let sel = { primary: [], secondary: [] };
let ctx = null; // { name, group, onSave }
let busy = false;

/**
 * Editor öffnen.
 * - name:    Übungsname (Titel + automatische Erkennung)
 * - group:   bisherige Muskelgruppe (hilft der Erkennung, z.B. bei "Butterfly")
 * - initial: Startauswahl { primary, secondary }
 * - onSave:  wird mit { primary, secondary } aufgerufen
 */
export function openMuscleEditor({ name, group, initial, onSave }) {
  ctx = { name, group, onSave };
  sel = {
    primary: [...((initial && initial.primary) || [])],
    secondary: [...((initial && initial.secondary) || [])],
  };
  $('me-title').textContent = name || 'Muskeln festlegen';
  render();
  $('muscle-editor').style.display = 'flex';
}

function close() {
  $('muscle-editor').style.display = 'none';
  ctx = null;
}

function roleOf(key) {
  if (sel.primary.includes(key)) return 'p';
  if (sel.secondary.includes(key)) return 's';
  return '';
}

function cycle(key) {
  const role = roleOf(key);
  sel.primary = sel.primary.filter((k) => k !== key);
  sel.secondary = sel.secondary.filter((k) => k !== key);
  if (role === '') sel.primary.push(key);
  else if (role === 'p') sel.secondary.push(key);
  render();
}

function render() {
  const model = getBodyModel();
  const fill = (m) => ({ p: PRIMARY_COLOR, s: SECONDARY_COLOR }[roleOf(m)] || null);
  $('me-figs').innerHTML = bodyFigure(model, 'front', fill) + bodyFigure(model, 'back', fill);

  $('me-chips').innerHTML = MUSCLE_REGIONS.map(
    (r) =>
      `<div class="restart-group">${r.label}</div><div class="me-chiprow">${r.keys
        .map((k) => `<button type="button" class="me-chip" data-key="${k}" data-role="${roleOf(k)}">${MUSCLES[k].label}</button>`)
        .join('')}</div>`
  ).join('');

  const ai = canUseAI();
  $('me-auto').textContent = busy ? 'Erkenne …' : 'Automatisch erkennen';
  $('me-auto-note').textContent = ai
    ? `Erst am Namen, sonst per KI (noch ${aiLeft()} von ${AI_MONTHLY_LIMIT} diesen Monat).`
    : 'Erkennt bekannte Übungen am Namen.';
  $('me-save').disabled = sel.primary.length === 0;
  $('me-save').textContent = sel.primary.length === 0 ? 'Mind. 1 Hauptmuskel' : 'Speichern';
}

async function autoDetect() {
  if (!ctx || busy) return;
  const rule = detectMuscles(ctx.name, ctx.group);
  if (rule) {
    sel = { primary: [...rule.primary], secondary: [...rule.secondary] };
    render();
    toast('Am Namen erkannt');
    return;
  }
  if (!canUseAI()) {
    toast(aiLeft() <= 0 ? 'KI-Kontingent für diesen Monat aufgebraucht' : 'Name nicht erkannt – bitte selbst wählen');
    return;
  }
  busy = true;
  render();
  try {
    const ai = await classifyExercise(ctx.name);
    sel = { primary: [...ai.primary], secondary: [...ai.secondary] };
    toast('Von der KI zugeordnet');
  } catch (e) {
    toast(e.message === 'unknown' ? 'Die KI kennt diese Übung nicht – bitte selbst wählen' : 'KI gerade nicht erreichbar');
  } finally {
    busy = false;
    if (ctx) render();
  }
}

function saveSelection() {
  const clean = cleanSelection(sel, 'user');
  if (!clean || !ctx) return;
  const cb = ctx.onSave;
  close();
  cb({ primary: clean.primary, secondary: clean.secondary });
}

export function initMuscleEditor() {
  $('me-figs').addEventListener('click', (e) => {
    const p = e.target.closest('[data-muscle]');
    if (p) cycle(p.dataset.muscle);
  });
  $('me-chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-key]');
    if (b) cycle(b.dataset.key);
  });
  $('me-auto').addEventListener('click', autoDetect);
  $('me-cancel').addEventListener('click', close);
  $('me-save').addEventListener('click', saveSelection);
}

/** Kurztext einer Auswahl, z.B. für die Vorschau beim Anlegen. */
export function selectionText(s) {
  const names = (ks) => ks.map((k) => escapeHtml(MUSCLES[k].label)).join(', ');
  return `<b>${names(s.primary)}</b>${s.secondary.length ? ` <span class="mm-dim">· nebenbei: ${names(s.secondary)}</span>` : ''}`;
}
