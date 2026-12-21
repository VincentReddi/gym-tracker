// Trainings zusammenstellen: Karte auf der Startseite, Auswahl im
// Loggen-Tab und der Editor (Name, Übungen, Reihenfolge).

import {
  state,
  activeExercises,
  activePlans,
  activeWorkouts,
  exerciseById,
  planExercises,
  savePlan,
  deletePlan,
  PLAN_NAME_MAX,
} from '../state.js';
import { save } from '../sync.js';
import { getSession, doneItems, openItems } from '../session.js';
import { localDS, deDate, escapeHtml, toast } from '../utils.js';

const $ = (id) => document.getElementById(id);
const count = (n) => `${n} ${n === 1 ? 'Übung' : 'Übungen'}`;

const ICON = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  grip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 9h14M5 15h14"/></svg>',
};

let onStart = null; // Callback(plan)
let onResume = null;
let onNeedExercise = null; // "Neue Übung anlegen" -> Übungen-Tab
let onChange = null; // Trainings haben sich geändert

// --- Übersicht ----------------------------------------------------------------

/** "noch nicht gemacht", "zuletzt heute / gestern / vor 5 Tagen / am 01.10.2026" */
function lastDone(plan) {
  const last = activeWorkouts().reduce((max, w) => (w.planId === plan.id && w.date > max ? w.date : max), '');
  if (!last) return 'noch nicht gemacht';
  const days = Math.round((new Date(localDS(new Date())) - new Date(last)) / 86400000);
  if (days <= 0) return 'zuletzt heute';
  if (days === 1) return 'zuletzt gestern';
  return days < 30 ? `zuletzt vor ${days} Tagen` : `zuletzt am ${deDate(last)}`;
}

function planRow(plan) {
  const exs = planExercises(plan);
  const groups = [...new Set(exs.map((e) => e.muscle))].slice(0, 3).join(', ');
  return `<div class="pl-row">
    <div class="pl-info">
      <div class="pl-name">${escapeHtml(plan.name)}<button type="button" class="pl-edit" data-plan="edit" data-id="${plan.id}"
        aria-label="${escapeHtml(plan.name)} bearbeiten">${ICON.edit}</button></div>
      <div class="pl-sub">${count(exs.length)}${groups ? ' · ' + escapeHtml(groups) : ''}</div>
      <div class="pl-sub pl-dim">${lastDone(plan)}</div>
    </div>
    <button type="button" class="btn btn-primary pl-start" data-plan="start" data-id="${plan.id}"
      aria-label="${escapeHtml(plan.name)} starten"${exs.length ? '' : ' disabled'}>${ICON.play}Starten</button>
  </div>`;
}

/** Liste der Trainings bzw. Aufforderung, das erste zu erstellen. */
export function plansHtml() {
  const plans = activePlans();
  if (!plans.length) {
    return `<div class="pl-hero">
      <div class="pl-hero-title">Stell dir dein Training zusammen</div>
      <div class="pl-hero-text">Pack deine Übungen in der richtigen Reihenfolge rein. Im Gym drückst du nur noch auf Start und hakst eine nach der anderen ab.</div>
      <button type="button" class="btn btn-primary pl-big" data-plan="new">+ Training erstellen</button>
    </div>`;
  }
  return `<div class="card-header pl-head"><span class="card-title">Training starten</span>
      <button type="button" class="chart-btn" data-plan="new">+ Erstellen</button></div>
    ${plans.map(planRow).join('')}`;
}

/** Karte ganz oben auf der Startseite. */
export function renderPlanCard() {
  const s = getSession();
  $('plan-card').classList.toggle('is-live', !!s);
  if (!s) {
    $('plan-card').innerHTML = plansHtml();
    return;
  }
  const done = doneItems().length;
  const open = openItems();
  $('plan-card').innerHTML = `<div class="se-top">
      <div><div class="se-live"><i></i>Training läuft</div><div class="se-name">${escapeHtml(s.name)}</div></div>
      <div class="se-clock" data-session-clock></div>
    </div>
    <div class="pl-sub">${done} von ${done + open.length} Übungen geschafft${
      open.length ? ' · als Nächstes ' + escapeHtml(exerciseById(open[0].it.exId).name) : ''
    }</div>
    <button type="button" class="btn btn-primary pl-big" data-plan="resume">${ICON.play}Weiter trainieren</button>`;
}

function onPlanClick(e) {
  const b = e.target.closest('[data-plan]');
  if (!b) return;
  const act = b.dataset.plan;
  if (act === 'new') return openEditor();
  if (act === 'resume') return onResume();
  const plan = state.plans.find((p) => p.id === Number(b.dataset.id));
  if (!plan) return;
  if (act === 'edit') openEditor(plan);
  else if (act === 'start') onStart(plan);
}

// --- Editor -------------------------------------------------------------------

let edit = null; // { id, name, exIds } – was im Editor steht
// Editor kurz verlassen, um eine fehlende Übung anzulegen: 'return' = springt
// danach von selbst wieder auf, 'keep' = Auswahl bleibt fürs nächste Öffnen.
let parked = null;

function openEditor(plan) {
  if (parked && edit.id === (plan ? plan.id : null)) {
    edit.exIds = planExercises(edit).map((e) => e.id); // inzwischen Gelöschtes raus
  } else {
    edit = plan
      ? { id: plan.id, name: plan.name, exIds: planExercises(plan).map((e) => e.id) }
      : { id: null, name: '', exIds: [] };
  }
  parked = null;
  $('pe-title').textContent = edit.id ? 'Training bearbeiten' : 'Training erstellen';
  $('pe-name').value = edit.name;
  $('pe-ideas').style.display = edit.id ? 'none' : '';
  $('pe-delete').style.display = edit.id ? '' : 'none';
  renderEditor();
  $('plan-editor').style.display = 'flex';
  $('pe-card').scrollTop = 0;
}

function closeEditor() {
  $('plan-editor').style.display = 'none';
}

/** Übungen des letzten Trainingstags – als Startpunkt für ein neues Training. */
function lastDay() {
  const known = activeWorkouts().filter((w) => {
    const ex = exerciseById(w.exId);
    return ex && !ex.deleted;
  });
  const date = known.reduce((max, w) => (w.date > max ? w.date : max), '');
  const ids = known.filter((w) => w.date === date).sort((a, b) => a.id - b.id).map((w) => w.exId);
  return { date, exIds: [...new Set(ids)] };
}

function renderEditor() {
  const all = activeExercises();
  const last = edit.exIds.length ? null : lastDay();
  $('pe-list').innerHTML = edit.exIds.length
    ? edit.exIds
        .map((id, i) => {
          const ex = exerciseById(id);
          return `<div class="pe-row" data-id="${id}">
            <button type="button" class="pe-grip" aria-label="${escapeHtml(ex.name)} verschieben (ziehen oder Pfeiltasten)">${ICON.grip}</button>
            <span class="pe-no">${i + 1}</span>
            <span class="pe-name">${escapeHtml(ex.name)}</span>
            <button type="button" class="btn-ghost" data-pe="remove" aria-label="${escapeHtml(ex.name)} entfernen">×</button>
          </div>`;
        })
        .join('')
    : `<div class="pe-empty">Noch leer – tipp unten auf die Übungen, in der Reihenfolge, in der du sie machst.${
        last.exIds.length > 1
          ? `<button type="button" class="link-btn" data-pe="last">Vom ${deDate(last.date)} übernehmen (${count(last.exIds.length)})</button>`
          : ''
      }</div>`;

  const groups = {};
  all.forEach((e) => (groups[e.muscle] = groups[e.muscle] || []).push(e));
  $('pe-pool').innerHTML = all.length
    ? Object.entries(groups)
        .map(
          ([muscle, list]) => `<div class="restart-group">${escapeHtml(muscle)}</div><div class="me-chiprow">${list
            .map((e) => {
              const n = edit.exIds.indexOf(e.id) + 1;
              return `<button type="button" class="me-chip"${n ? ' data-role="p"' : ''} data-ex="${e.id}" aria-pressed="${!!n}">${
                n ? `<b class="pe-badge">${n}</b>` : ''
              }${escapeHtml(e.name)}</button>`;
            })
            .join('')}</div>`
        )
        .join('')
    : '<div class="pe-empty">Du hast noch keine Übungen angelegt.</div>';

  const btn = $('pe-save');
  btn.disabled = !edit.exIds.length;
  btn.textContent = edit.exIds.length ? `Speichern (${edit.exIds.length})` : 'Speichern';
}

/** Übung rein/raus. Die Liste darüber wächst dabei – der Finger bleibt trotzdem auf derselben Übung. */
function onPoolClick(e) {
  const chip = e.target.closest('[data-ex]');
  if (!chip) return;
  const id = Number(chip.dataset.ex);
  const top = chip.getBoundingClientRect().top;
  edit.exIds = edit.exIds.includes(id) ? edit.exIds.filter((x) => x !== id) : [...edit.exIds, id];
  renderEditor();
  $('pe-card').scrollTop += $('pe-pool').querySelector(`[data-ex="${id}"]`).getBoundingClientRect().top - top;
}

function onListClick(e) {
  const b = e.target.closest('[data-pe]');
  if (!b) return;
  if (b.dataset.pe === 'last') edit.exIds = lastDay().exIds;
  else edit.exIds = edit.exIds.filter((id) => id !== Number(b.closest('.pe-row').dataset.id));
  renderEditor();
}

/** Reihenfolge per Ziehen am Griff (Maus und Finger). */
function onGripDown(e) {
  const grip = e.target.closest('.pe-grip');
  if (!grip || e.button > 0) return;
  e.preventDefault();
  grip.focus({ preventScroll: true });
  const row = grip.closest('.pe-row');
  const list = row.parentElement;
  const scroller = $('pe-card');
  const pos = (ev) => ev.clientY + scroller.scrollTop;
  let from = pos(e);
  grip.setPointerCapture(e.pointerId);
  row.classList.add('is-drag');

  const move = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    // Am Rand des Dialogs mitscrollen
    const box = scroller.getBoundingClientRect();
    if (ev.clientY < box.top + 50) scroller.scrollTop -= 8;
    else if (ev.clientY > box.bottom - 110) scroller.scrollTop += 8;
    // Nachbarn wandern um die gezogene Zeile herum; sie selbst bleibt im DOM
    // stehen, sonst verliert der Browser den Finger.
    const step = row.offsetHeight + 6;
    while (pos(ev) - from > step / 2 && row.nextElementSibling) {
      list.insertBefore(row.nextElementSibling, row);
      from += step;
    }
    while (from - pos(ev) > step / 2 && row.previousElementSibling) {
      list.insertBefore(row.previousElementSibling, row.nextElementSibling);
      from -= step;
    }
    row.style.transform = `translateY(${pos(ev) - from}px)`;
  };
  const end = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    grip.removeEventListener('pointermove', move);
    grip.removeEventListener('pointerup', end);
    grip.removeEventListener('pointercancel', end);
    edit.exIds = [...list.querySelectorAll('.pe-row')].map((r) => Number(r.dataset.id));
    renderEditor();
  };
  grip.addEventListener('pointermove', move);
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
}

function onGripKey(e) {
  const dir = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  const row = dir && e.target.closest('.pe-grip') && e.target.closest('.pe-row');
  if (!row) return;
  e.preventDefault();
  const id = Number(row.dataset.id);
  const i = edit.exIds.indexOf(id);
  const j = i + dir;
  if (j < 0 || j >= edit.exIds.length) return;
  [edit.exIds[i], edit.exIds[j]] = [edit.exIds[j], edit.exIds[i]];
  renderEditor();
  $('pe-list').querySelector(`[data-id="${id}"] .pe-grip`).focus();
}

function saveEditor() {
  if (!edit.exIds.length) return;
  const name = $('pe-name').value.replace(/\s+/g, ' ').trim() || `Training ${activePlans().length + (edit.id ? 0 : 1)}`;
  savePlan({ id: edit.id, name, exIds: edit.exIds });
  save();
  closeEditor();
  onChange();
  toast(`„${name}“ gespeichert`);
}

function removePlan() {
  const plan = state.plans.find((p) => p.id === edit.id);
  if (!confirm(`„${plan.name}“ löschen? Deine eingetragenen Workouts bleiben erhalten.`)) return;
  deletePlan(plan.id);
  save();
  closeEditor();
  onChange();
  toast('Training gelöscht');
}

/** Neue Übung wurde angelegt – kam die Bitte aus dem Editor, geht es dort mit ihr weiter. */
export function onExerciseCreated(ex) {
  if (parked !== 'return') return;
  edit.exIds.push(ex.id);
  openEditor(edit.id ? edit : undefined);
}

/** Übungen-Tab ohne neue Übung verlassen: Der Editor springt nicht mehr von selbst auf. */
export function forgetParkedEditor() {
  if (parked) parked = 'keep';
}

// --- Verdrahtung ----------------------------------------------------------------
export function initPlans(callbacks) {
  ({ onStart, onResume, onNeedExercise, onChange } = callbacks);
  $('plan-card').addEventListener('click', onPlanClick);
  $('plan-picker').addEventListener('click', onPlanClick);

  $('pe-name').maxLength = PLAN_NAME_MAX;
  $('pe-name').addEventListener('input', () => (edit.name = $('pe-name').value));
  $('pe-ideas').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) $('pe-name').value = edit.name = b.textContent;
  });
  $('pe-pool').addEventListener('click', onPoolClick);
  $('pe-list').addEventListener('click', onListClick);
  $('pe-list').addEventListener('pointerdown', onGripDown);
  $('pe-list').addEventListener('keydown', onGripKey);
  $('pe-new-exercise').addEventListener('click', () => {
    closeEditor();
    onNeedExercise();
    parked = 'return';
  });
  $('pe-delete').addEventListener('click', removePlan);
  $('pe-cancel').addEventListener('click', closeEditor);
  $('pe-save').addEventListener('click', saveEditor);
}
