// Trainingsziel: 1–2 Sätze, worauf jemand hinarbeitet ("Ganzkörper
// gleichmäßig", "Fokus auf Beine und Po" ...). Der KI-Coach bekommt das Ziel
// als Kontext und richtet die Wochenanalyse danach aus – bei "Fokus Beine"
// ist wenig Oberkörper kein Mangel, bei "Ganzkörper" schon.
//
// Gespeichert in state.settings.goal und über den Gist synchronisiert. Wer
// noch kein Ziel hat, wird nach dem Update einmal gefragt; "Später" fragt
// frühestens am nächsten Tag erneut. Ändern geht jederzeit im Coach-Tab.

import { state, setGoal, GOAL_MAX } from './state.js';
import { save } from './sync.js';
import { localDS, toast } from './utils.js';

const EXAMPLES = [
  'Ganzkörper gleichmäßig trainieren',
  'Fokus auf Beine und Po',
  'Oberkörper und Arme aufbauen',
  'Mehr Kraft in den Grundübungen',
  'Fit und gesund bleiben, 3× pro Woche',
];

let onSaved = null;

export function initGoal(cb) {
  onSaved = cb;
  const input = document.getElementById('goal-input');
  input.maxLength = GOAL_MAX;
  input.addEventListener('input', updateCounter);
  document.getElementById('goal-examples').innerHTML = EXAMPLES.map(
    (e) => `<button type="button" class="goal-ex" data-goal-example="${e}">${e}</button>`
  ).join('');
  document.getElementById('goal-examples').addEventListener('click', (e) => {
    const b = e.target.closest('[data-goal-example]');
    if (!b) return;
    const cur = input.value.trim();
    const add = b.dataset.goalExample;
    // Beispiele lassen sich kombinieren ("Fokus Beine, Kraft steigern")
    input.value = cur ? `${cur.replace(/[.,;\s]+$/, '')}, ${add.charAt(0).toLowerCase()}${add.slice(1)}` : add;
    input.value = input.value.slice(0, GOAL_MAX);
    updateCounter();
    input.focus();
  });
  document.getElementById('btn-goal-save').addEventListener('click', saveGoal);
  document.getElementById('btn-goal-later').addEventListener('click', laterGoal);
}

function updateCounter() {
  const input = document.getElementById('goal-input');
  const n = input.value.length;
  document.getElementById('goal-count').textContent = `${n}/${GOAL_MAX}`;
  document.getElementById('btn-goal-save').disabled = !input.value.trim();
}

const snoozeKey = () => 'gym_goal_snooze_' + state.currentUser;

/** Beim Start: fragen, wenn noch kein Ziel gesetzt und heute nicht vertagt. */
export function maybeAskGoal() {
  if (state.demo || !state.currentUser || state.settings.goal) return;
  if (document.getElementById('whatsnew-screen')?.style.display === 'flex') return;
  try {
    if (localStorage.getItem(snoozeKey()) === localDS(new Date())) return;
  } catch (e) {
    /* ohne Speicher eben jedes Mal fragen */
  }
  openGoalDialog(false);
}

/** Dialog öffnen – `editing` = aus dem Coach-Tab heraus ändern. */
export function openGoalDialog(editing = true) {
  const input = document.getElementById('goal-input');
  input.value = state.settings.goal || '';
  document.getElementById('goal-title').textContent = editing ? 'Trainingsziel ändern' : 'Was ist dein Trainingsziel?';
  document.getElementById('btn-goal-later').textContent = editing ? 'Abbrechen' : 'Später';
  document.getElementById('btn-goal-later').dataset.editing = editing ? '1' : '';
  updateCounter();
  document.getElementById('goal-screen').style.display = 'flex';
  setTimeout(() => input.focus(), 50);
}

function hide() {
  document.getElementById('goal-screen').style.display = 'none';
}

function saveGoal() {
  const text = document.getElementById('goal-input').value.trim();
  if (!text) return;
  setGoal(text);
  save();
  hide();
  toast('Ziel gespeichert!');
  if (onSaved) onSaved();
}

function laterGoal() {
  if (!document.getElementById('btn-goal-later').dataset.editing) {
    try {
      localStorage.setItem(snoozeKey(), localDS(new Date()));
    } catch (e) {
      /* egal */
    }
  }
  hide();
}
