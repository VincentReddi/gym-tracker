// Das gerade laufende Training: alle Übungen einer Vorlage, eine nach der
// anderen abzuhaken.
//
// Jede gespeicherte Übung ist sofort ein ganz normales Workout (und damit im
// Sync). Hier steht nur, was noch offen ist. Wie der Entwurf im Einzel-Formular
// liegt das im localStorage dieses Geräts: Schließt das Handy die Seite, geht
// es genau dort weiter.
//
// Format: { planId, name, date, startedAt, savedAt, items: [{ exId, sets, touched, workoutId, skipped }] }
//   touched:   selbst etwas eingegeben (sonst: Vorbelegung vom letzten Mal)
//   workoutId: gesetzt, sobald die Übung gespeichert ist

import { state, exerciseById, planExercises, addWorkout, statsWorkouts, PLAN_NAME_MAX } from './state.js';
import { save } from './sync.js';
import { cleanDraftSets, isDay } from './draft.js';
import { emptySet, isFilled, parseSets, lastWorkoutOf, toInput } from './views/sets.js';
import { localDS, workSets, workVolume, workMax } from './utils.js';

const HOUR = 60 * 60 * 1000;
const RESUME_MS = 3 * HOUR; // so lange startet die App direkt im Training
const IDLE_MS = 6 * HOUR; // danach gilt es als beendet – Gespeichertes ist längst eingetragen
const MAX_AGE_MS = 7 * 24 * HOUR; // mit ungespeicherten Eingaben bleibt es länger

let session = null;

const key = () => 'gym_session_' + state.currentUser;

function persist() {
  if (!session) return;
  session.savedAt = Date.now();
  if (state.demo || !state.currentUser) return;
  try {
    localStorage.setItem(key(), JSON.stringify(session));
  } catch (e) {
    /* Speicher voll/gesperrt: läuft dann nur bis zum Schließen der Seite */
  }
}

function drop() {
  session = null;
  if (state.demo || !state.currentUser) return;
  try {
    localStorage.removeItem(key());
  } catch (e) {
    /* egal */
  }
}

/** Beim Betreten der App: angefangenes Training dieses Profils holen. */
export function loadSession() {
  session = null;
  if (state.demo || !state.currentUser) return;
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem(key()) || 'null');
  } catch (e) {
    /* kaputt -> unten verwerfen */
  }
  if (!s || typeof s !== 'object' || !isDay(s.date) || !(Number(s.startedAt) > 0) || !Array.isArray(s.items)) {
    drop();
    return;
  }
  const today = localDS(new Date());
  session = {
    planId: Number(s.planId) || null,
    name: String(s.name || 'Training').slice(0, PLAN_NAME_MAX),
    date: s.date > today ? today : s.date,
    startedAt: Number(s.startedAt),
    savedAt: Number(s.savedAt) || 0,
    items: s.items
      .filter((it) => it && Number(it.exId) > 0)
      .map((it) => ({
        exId: Number(it.exId),
        sets: cleanDraftSets(it.sets),
        touched: !!it.touched,
        workoutId: Number(it.workoutId) || null,
        skipped: !!it.skipped,
      })),
  };
}

const workoutOf = (it) => it.workoutId && state.workouts.find((w) => w.id === it.workoutId && !w.deleted);
const exists = (it) => {
  const ex = exerciseById(it.exId);
  return !!ex && !ex.deleted;
};
const hasInput = (it) => it.touched && isFilled(it.sets);

/** Laufendes Training oder null. Ein vergessenes endet von selbst. */
export function getSession() {
  if (session && !state.demo) {
    const idle = Date.now() - session.savedAt;
    if (idle > MAX_AGE_MS || (idle > IDLE_MS && !openItems().some(({ it }) => hasInput(it)))) drop();
  }
  return session;
}

/** Vor Kurzem noch im Training? Dann startet die App gleich dort. */
export const hasRecentSession = () => !!getSession() && Date.now() - session.savedAt < RESUME_MS;

/** Einträge mit ihrem Platz in der Liste; `i` bleibt gleich, auch wenn andere wegfallen. */
const listed = () => (session ? session.items.map((it, i) => ({ it, i })).filter(({ it }) => exists(it)) : []);
export const openItems = () => listed().filter(({ it }) => !it.skipped && !workoutOf(it));
export const doneItems = () =>
  listed()
    .map(({ it, i }) => ({ it, i, workout: workoutOf(it) }))
    .filter((d) => d.workout);

/** Vorbelegung: Werte vom letzten Mal, sonst ein leerer Satz. */
function newItem(exId) {
  const last = lastWorkoutOf(exId);
  return { exId, sets: last ? toInput(last.sets) : [emptySet()], touched: false, workoutId: null, skipped: false };
}

export function startSession(plan) {
  const now = Date.now();
  session = {
    planId: plan.id,
    name: plan.name,
    date: localDS(new Date(now)),
    startedAt: now,
    savedAt: now,
    items: planExercises(plan).map((e) => newItem(e.id)),
  };
  persist();
}

/** Extra-Übung nur für heute; die Vorlage bleibt, wie sie ist. Gibt ihren Platz zurück. */
export function addExtra(exId) {
  session.items.push(newItem(exId));
  persist();
  return session.items.length - 1;
}

export function skipItem(i) {
  session.items[i].skipped = true;
  persist();
}

export function changeSets(i, change) {
  const it = session && session.items[i];
  if (!it) return;
  change(it.sets);
  it.touched = true;
  persist();
}

/** Übung speichern. Gibt eine Fehlermeldung zurück oder null, wenn es geklappt hat. */
export function completeItem(i, skipIncomplete = false) {
  const it = session.items[i];
  if (workoutOf(it)) return null; // Doppeltipp
  const { sets, error } = parseSets(it.sets, skipIncomplete);
  if (error) return error;
  it.workoutId = addWorkout({ date: session.date, exId: it.exId, sets, planId: session.planId }).id;
  save();
  persist();
  return null;
}

/** Gespeicherte Übung wieder öffnen: Der Eintrag wird zurückgenommen, die Werte stehen wieder im Formular. */
export function reopenItem(i) {
  const it = session.items[i];
  const w = workoutOf(it);
  if (!w) return;
  w.deleted = true;
  w.updatedAt = Date.now();
  Object.assign(it, { workoutId: null, sets: toInput(w.sets), touched: true });
  save();
  persist();
}

/** Training an einem anderen Tag nachtragen – schon Gespeichertes zieht mit um. */
export function setSessionDate(date) {
  if (!isDay(date) || date > localDS(new Date())) return false;
  session.date = date;
  const done = doneItems();
  for (const { workout } of done) Object.assign(workout, { date, updatedAt: Date.now() });
  if (done.length) save();
  persist();
  return true;
}

/** Offene Übungen, in denen schon brauchbare eigene Werte stehen. */
export const unsavedItems = () => openItems().filter(({ it }) => hasInput(it) && !parseSets(it.sets, true).error);

/** Sekunden seit dem Start oder null, wenn für einen anderen Tag nachgetragen wird. */
export function elapsed(until = Date.now()) {
  if (!session || session.date !== localDS(new Date(session.startedAt))) return null;
  return Math.max(0, Math.floor((until - session.startedAt) / 1000));
}

/** Training beenden. Gibt die Zusammenfassung zurück oder null, wenn nichts gespeichert wurde. */
export function finishSession() {
  const workouts = doneItems().map((d) => d.workout);
  let result = null;
  if (workouts.length) {
    // "Abschließen" vergessen: Dauer nur bis zur letzten gespeicherten Übung
    const lastSave = Math.max(...workouts.map((w) => w.updatedAt));
    const ids = new Set(workouts.map((w) => w.id));
    const before = statsWorkouts().filter((w) => !ids.has(w.id) && w.date <= session.date);
    const records = workouts
      .map((w) => ({
        name: exerciseById(w.exId).name,
        kg: workMax(w),
        prev: Math.max(0, ...before.filter((b) => b.exId === w.exId).map(workMax)),
      }))
      .filter((r) => r.prev > 0 && r.kg > r.prev);
    result = {
      name: session.name,
      seconds: elapsed(Date.now() - lastSave > HOUR / 2 ? lastSave : Date.now()),
      exercises: workouts.length,
      sets: workouts.reduce((a, w) => a + workSets(w).length, 0),
      volume: Math.round(workouts.reduce((a, w) => a + workVolume(w), 0)),
      records,
    };
  }
  drop();
  return result;
}
