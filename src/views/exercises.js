// Übungen: anlegen (Muskeln automatisch erkannt), Muskeln anpassen,
// löschen (mit Kaskade + Bestätigung), auflisten.
//
// Beim Anlegen werden die Muskeln in derselben Sprache bestimmt wie in der
// Muskel-Karte: Hauptmuskeln und mittrainierte Muskeln aus denselben 18
// Muskeln. Reihenfolge: eigene Auswahl -> am Namen erkannt (Regeln) -> KI
// (max. 20 pro Monat) -> sonst selbst wählen. Die grobe Gruppe (Brust,
// Rücken, ...) ergibt sich aus dem ersten Hauptmuskel.

import { state, activeExercises, activeWorkouts, exerciseById } from '../state.js';
import { save } from '../sync.js';
import { toast, escapeHtml } from '../utils.js';
import { musclesFor, detectMuscles, groupFor } from '../muscles.js';
import { canUseAI, classifyExercise, aiLeft, AI_MONTHLY_LIMIT } from '../classify.js';
import { AI_ENDPOINT } from '../coach.js';
import { describeMuscles } from './musclemap.js';
import { openMuscleEditor, selectionText } from './muscleeditor.js';

const $ = (id) => document.getElementById(id);

// Vor dem Anlegen im Editor gewählte Muskeln (überschreibt die Erkennung).
let pending = null;
let adding = false;
let onCreated = null; // Callback(übung) – z.B. um sie direkt in ein Training zu packen

export function initExercises(cb) {
  onCreated = cb;
}

// --- Anlegen ----------------------------------------------------------------

/** Vorschau unter dem Namensfeld: was erkennt die App, was passiert beim Hinzufügen? */
export function renderDetectPreview() {
  const el = $('ex-detect');
  if (!el) return;
  const name = $('ex-name').value.trim();
  const quota = `noch ${aiLeft()} von ${AI_MONTHLY_LIMIT} KI-Erkennungen diesen Monat`;

  if (pending) {
    el.innerHTML = `<span class="ex-ok">✓ Eigene Auswahl:</span> ${selectionText(pending)}
      · <button class="link-btn" data-act="pick">ändern</button> · <button class="link-btn" data-act="clear">zurücksetzen</button>`;
    return;
  }
  if (!name) {
    el.innerHTML = `<span class="mm-dim">Die Muskeln erkennt die App am Namen – anpassen kannst du sie jederzeit per Tipp auf die Übung.</span>`;
    return;
  }
  const rule = detectMuscles(name);
  if (rule) {
    el.innerHTML = `<span class="ex-ok">✓ Erkannt:</span> ${selectionText(rule)} · <button class="link-btn" data-act="pick">anpassen</button>`;
    return;
  }
  if (canUseAI()) {
    el.innerHTML = `<span class="mm-dim">Unbekannter Name – die KI ordnet die Muskeln beim Hinzufügen zu (${quota}).</span>
      <button class="link-btn" data-act="pick">Lieber selbst wählen</button>`;
  } else if (AI_ENDPOINT && !state.demo && aiLeft() <= 0) {
    el.innerHTML = `<span class="mm-dim">Unbekannter Name – dein KI-Kontingent für diesen Monat ist aufgebraucht (${AI_MONTHLY_LIMIT}/${AI_MONTHLY_LIMIT}).</span>
      <button class="link-btn" data-act="pick">Muskeln selbst wählen</button>`;
  } else {
    el.innerHTML = `<span class="mm-dim">Unbekannter Name – wähl die Muskeln selbst.</span> <button class="link-btn" data-act="pick">Muskeln wählen</button>`;
  }
}

/** Klicks in der Vorschau ("anpassen", "zurücksetzen" ...). */
export function onDetectClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  if (b.dataset.act === 'clear') {
    pending = null;
    renderDetectPreview();
    return;
  }
  const name = $('ex-name').value.trim();
  openMuscleEditor({
    name: name || 'Neue Übung',
    initial: pending || detectMuscles(name) || { primary: [], secondary: [] },
    onSave: (s) => {
      pending = s;
      renderDetectPreview();
    },
  });
}

function create(name, sel, source) {
  const now = Date.now();
  const ex = { id: now, name, muscle: groupFor(sel.primary), updatedAt: now, deleted: false };
  // Am Namen Erkanntes wird nicht gespeichert (verbessert sich mit der App);
  // selbst Gewähltes und KI-Ergebnisse schon.
  if (source !== 'rule') ex.muscles = { primary: sel.primary, secondary: sel.secondary, source };
  state.exercises.push(ex);
  save();
  pending = null;
  $('ex-name').value = '';
  renderExercises();
  renderDetectPreview();
  toast(source === 'ai' ? 'Übung hinzugefügt – Muskeln von der KI zugeordnet' : 'Übung hinzugefügt!');
  if (onCreated) onCreated(ex);
}

export async function addExercise() {
  if (adding) return;
  const name = $('ex-name').value.trim();
  if (!name) {
    toast('Bitte einen Namen eingeben!');
    return;
  }
  if (activeExercises().find((e) => e.name.toLowerCase() === name.toLowerCase())) {
    toast('Übung existiert bereits.');
    return;
  }

  if (pending) return create(name, pending, 'user');
  const rule = detectMuscles(name);
  if (rule) return create(name, rule, 'rule');

  if (canUseAI()) {
    adding = true;
    const btn = $('btn-add-exercise');
    btn.disabled = true;
    btn.textContent = 'KI ordnet zu …';
    try {
      const ai = await classifyExercise(name);
      return create(name, ai, 'ai');
    } catch (e) {
      toast(e.message === 'unknown' ? 'Die KI kennt diese Übung nicht – bitte Muskeln wählen' : 'KI nicht erreichbar – bitte Muskeln wählen');
    } finally {
      adding = false;
      btn.disabled = false;
      btn.textContent = 'Übung hinzufügen';
      renderDetectPreview();
    }
  }

  // Nicht erkannt: Muskeln selbst wählen, danach anlegen.
  openMuscleEditor({
    name,
    initial: { primary: [], secondary: [] },
    onSave: (s) => create(name, s, 'user'),
  });
}

// --- Bearbeiten --------------------------------------------------------------

export function editExerciseMuscles(id) {
  const ex = exerciseById(id);
  if (!ex) return;
  openMuscleEditor({
    name: ex.name,
    group: ex.muscle,
    initial: musclesFor(ex),
    onSave: (s) => {
      ex.muscles = { primary: s.primary, secondary: s.secondary, source: 'user' };
      ex.muscle = groupFor(s.primary);
      ex.updatedAt = Date.now();
      save();
      renderExercises();
      toast('Muskeln gespeichert');
    },
  });
}

// --- Löschen ----------------------------------------------------------------

export function deleteExercise(id) {
  const ex = exerciseById(id);
  if (!ex) return;
  // Kaskade: zugehörige Workouts werden mitgelöscht – vorher klar ansagen.
  const affected = activeWorkouts().filter((w) => w.exId === id);
  const msg = affected.length
    ? `„${ex.name}" und ${affected.length} ${
        affected.length === 1 ? 'zugehörigen Trainingseintrag' : 'zugehörige Trainingseinträge'
      } werden unwiderruflich gelöscht. Fortfahren?`
    : `„${ex.name}" wirklich löschen?`;
  if (!confirm(msg)) return;

  const now = Date.now();
  ex.deleted = true;
  ex.updatedAt = now;
  affected.forEach((w) => {
    w.deleted = true;
    w.updatedAt = now;
  });
  save();
  renderExercises();
  toast('Übung gelöscht.');
}

// --- Liste ------------------------------------------------------------------

export function renderExercises() {
  renderDetectPreview();
  const el = $('exercise-list');
  const exs = activeExercises();
  if (!exs.length) {
    el.innerHTML = '<div class="empty">Noch keine Übungen erstellt.</div>';
    return;
  }
  const groups = {};
  exs.forEach((e) => {
    if (!groups[e.muscle]) groups[e.muscle] = [];
    groups[e.muscle].push(e);
  });
  el.innerHTML =
    Object.entries(groups)
      .map(
        ([muscle, list]) =>
          `<div class="muscle-section">
      <div class="muscle-label">${escapeHtml(muscle)}</div>
      <div>${list
        .map((e) => {
          const m = musclesFor(e);
          const mark = m.source === 'ai' ? '<span class="ex-mark" title="Muskeln von der KI zugeordnet">KI</span>' : '';
          return `<span class="exercise-chip"><button class="chip-edit" data-action="edit-exercise" data-id="${e.id}" title="${escapeHtml(
            describeMuscles(m)
          )} – tippen zum Anpassen">${escapeHtml(e.name)}${mark}</button><button class="btn-ghost" data-action="del-exercise" data-id="${e.id}" style="font-size:16px;" aria-label="Löschen">×</button></span>`;
        })
        .join('')}</div>
    </div>`
      )
      .join('') + '<div class="ex-hint">Tipp auf eine Übung, um ihre Muskeln anzupassen.</div>';
}
