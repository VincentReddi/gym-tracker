// Zentraler App-Zustand + localStorage-Persistenz + Merge-Logik.
//
// Datenmodell (mit `updatedAt` und Soft-Delete/Tombstone für konfliktfreien Sync):
//   Übung:   { id, name, muscle, muscles?, updatedAt, deleted }
//            `muscles` = { primary, secondary, source: 'user'|'ai' } – nur wenn
//            selbst festgelegt oder von der KI zugeordnet; sonst erkennt die App
//            die Muskeln am Namen (src/muscles.js).
//   Workout: { id, date, exId, sets:[{kg,reps}], planId?, updatedAt, deleted }
//            `planId` = Training, in dessen Ablauf der Eintrag entstand.
//   Training: { id, name, exIds:[Übungs-IDs in Reihenfolge], updatedAt, deleted }
//            Die Vorlage; das gerade laufende Training liegt in session.js.
//   Einstellungen: { resets, goal, goalUpdatedAt, coach, coachUpdatedAt, aiUsage }
//
// Jedes Einstellungsfeld hat einen eigenen Zeitstempel und wird einzeln
// abgeglichen. So überschreibt ein Gerät, das nur das Trainingsziel ändert,
// nicht den Statistik-Neustart eines anderen.
//
// `goal`: Trainingsziel in 1–2 Sätzen (Kontext für den KI-Coach).
// `aiUsage`: { month: 'YYYY-MM', count } – automatische Muskelerkennung per KI,
// begrenzt pro Monat und Profil (synchronisiert, damit jedes Gerät mitzählt).
// `coach`: { week, text, createdAt } – die Wochenanalyse. Liegt im Gist, damit
// sie auf allen Geräten erscheint und pro Woche nur einmal erzeugt wird.
//
// `resets` – Übungen neu starten (z.B. nach einem Gerätewechsel):
//   { [Übungs-ID]: { since: 'YYYY-MM-DD' | null, at: Zeitstempel } }
// Trainings einer Übung VOR `since` bleiben vollständig erhalten und zählen
// weiter für Heatmap und Trainingstage, fließen aber nicht mehr in Gewichte,
// Volumen, Bestleistungen und die Vorbelegung beim Loggen ein. Es wird nichts
// gelöscht. Rückgängig = `since: null` mit neuerem `at`, damit das Aufheben
// auch auf anderen Geräten ankommt. Abgeglichen wird pro Übung.
//
// Gelöscht wird nie hart aus dem Array entfernt, sondern als Tombstone markiert
// (deleted:true, updatedAt:jetzt). So bleibt eine Löschung geräteübergreifend
// bestehen und kann nicht durch einen älteren Sync "wiederauferstehen".

import { cleanSelection } from './muscles.js';

export const KEYS = {
  currentUser: 'gym_current_user',
  token: 'gym_token',
  exercises: 'gym_exercises',
  workouts: 'gym_workouts',
  plans: 'gym_plans',
  settings: 'gym_settings',
  cacheUser: 'gym_cache_user', // Besitzer des lokalen Caches (verhindert Nutzer-Vermischung)
  gist: (u) => 'gym_gist_' + u,
  activated: (u) => 'gym_activated_' + u,
};

export const state = {
  exercises: [],
  workouts: [],
  plans: [], // zusammengestellte Trainings
  settings: emptySettings(),
  sets: [], // Entwurf im "Loggen"-Tab
  currentUser: null,
  token: localStorage.getItem(KEYS.token) || '',
  gistId: null,
  gistFilename: 'gym_tracker_data.json',
  chartMode: 'weight',
  dashChartMode: 'weight',
  demo: false, // Demo-Modus: nichts wird persistiert/synchronisiert
  demoAnalysis: null,
};

export const GOAL_MAX = 280; // Zeichen – 1–2 Sätze
export const PLAN_NAME_MAX = 40;

export function emptySettings() {
  return { resets: {}, goal: '', goalUpdatedAt: 0, coach: null, coachUpdatedAt: 0, aiUsage: { month: '', count: 0 } };
}

// --- Normalisierung / Rückwärtskompatibilität ---
// Alte Datensätze haben weder `updatedAt` noch `deleted`. Als Startwert für
// `updatedAt` nehmen wir die vorhandene `id` (ist ein Date.now()-Zeitstempel).
function normEx(e) {
  const ex = {
    id: e.id,
    name: e.name,
    muscle: e.muscle,
    updatedAt: e.updatedAt ?? e.id ?? Date.now(),
    deleted: e.deleted ?? false,
  };
  const m = e.muscles && cleanSelection(e.muscles);
  if (m) ex.muscles = m;
  return ex;
}
function normWo(w) {
  const wo = {
    id: w.id,
    date: w.date,
    exId: w.exId,
    sets: w.sets || [],
    updatedAt: w.updatedAt ?? w.id ?? Date.now(),
    deleted: w.deleted ?? false,
  };
  if (Number(w.planId) > 0) wo.planId = Number(w.planId);
  return wo;
}
function normPlan(p) {
  const ids = (Array.isArray(p.exIds) ? p.exIds : []).map(Number).filter((id) => id > 0);
  return {
    id: Number(p.id),
    name: String(p.name || 'Training').slice(0, PLAN_NAME_MAX),
    exIds: [...new Set(ids)],
    updatedAt: Number(p.updatedAt) || Number(p.id),
    deleted: !!p.deleted,
  };
}
const normPlans = (list) =>
  (Array.isArray(list) ? list : []).filter((p) => p && Number(p.id) > 0).map(normPlan);

const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function normSettings(s) {
  if (!s || typeof s !== 'object') return emptySettings();
  const c = s.coach;
  const coach =
    c && typeof c === 'object' && isDay(c.week) && typeof c.text === 'string'
      ? { week: c.week, text: c.text.slice(0, 5000), createdAt: Number(c.createdAt) || 0 }
      : null;
  const resets = {};
  if (s.resets && typeof s.resets === 'object' && !Array.isArray(s.resets)) {
    for (const [id, r] of Object.entries(s.resets)) {
      if (!/^\d+$/.test(id) || !r || typeof r !== 'object') continue;
      resets[id] = { since: isDay(r.since) ? r.since : null, at: Number(r.at) || 0 };
    }
  }
  const u = s.aiUsage;
  const aiUsage =
    u && typeof u === 'object' && /^\d{4}-\d{2}$/.test(u.month)
      ? { month: u.month, count: Math.max(0, Math.floor(Number(u.count) || 0)) }
      : { month: '', count: 0 };
  return {
    resets,
    aiUsage,
    goal: typeof s.goal === 'string' ? s.goal.slice(0, GOAL_MAX) : '',
    goalUpdatedAt: Number(s.goalUpdatedAt) || 0,
    coach,
    coachUpdatedAt: Number(s.coachUpdatedAt) || 0,
  };
}

// --- Selektoren (blenden Tombstones aus) ---
export const activeExercises = () => state.exercises.filter((e) => !e.deleted);
/** Alle Trainings – für Heatmap, Trainingstage und den Verlauf. */
export const activeWorkouts = () => state.workouts.filter((w) => !w.deleted);
/** Ab wann zählt diese Übung neu? 'YYYY-MM-DD' oder null (nie neu gestartet). */
export const restartOf = (exId) => {
  const r = state.settings.resets[exId];
  return r && r.since ? r.since : null;
};
/** Training liegt vor dem Neustart seiner Übung. */
export const isLegacy = (w) => {
  const since = restartOf(w.exId);
  return !!since && w.date < since;
};
/** Nur Trainings seit dem Neustart – für alles, was Gewichte auswertet. */
export const statsWorkouts = () => activeWorkouts().filter((w) => !isLegacy(w));

/** Zusammengestellte Trainings (ohne gelöschte). */
export const activePlans = () => state.plans.filter((p) => !p.deleted);
/** Übungen eines Trainings in Reihenfolge – inzwischen gelöschte fallen weg. */
export const planExercises = (plan) => plan.exIds.map(exerciseById).filter((e) => e && !e.deleted);

/** Training anlegen (ohne `id`) oder ändern. */
export function savePlan({ id, name, exIds }) {
  const now = Date.now();
  const plan = normPlan({ id: id || now, name, exIds, updatedAt: now });
  const i = state.plans.findIndex((p) => p.id === plan.id);
  if (i < 0) state.plans.push(plan);
  else state.plans[i] = plan;
  return plan;
}

/** Training löschen (Tombstone). Die eingetragenen Workouts bleiben. */
export function deletePlan(id) {
  const plan = state.plans.find((p) => p.id === id);
  if (plan) Object.assign(plan, { deleted: true, updatedAt: Date.now() });
}

/** Workout eintragen. Die ID ist ein Zeitstempel und auch dann eindeutig, wenn mehrere auf einmal kommen. */
export function addWorkout({ date, exId, sets, planId }) {
  const now = Date.now();
  const id = state.workouts.reduce((max, w) => Math.max(max, w.id + 1), now);
  const w = normWo({ id, date, exId, sets, planId, updatedAt: now });
  state.workouts.push(w);
  return w;
}

/** Wie viele KI-Erkennungen wurden im Monat `month` ('YYYY-MM') schon genutzt? */
export function aiUsedIn(month) {
  const u = state.settings.aiUsage;
  return u && u.month === month ? u.count : 0;
}

/** Eine KI-Erkennung im Monat `month` mitzählen. */
export function noteAiUse(month) {
  state.settings = { ...state.settings, aiUsage: { month, count: aiUsedIn(month) + 1 } };
}

/** Übungen ab `since` (YYYY-MM-DD) neu starten. */
export function restartExercises(exIds, since) {
  const at = Date.now();
  const resets = { ...state.settings.resets };
  for (const id of exIds) resets[id] = { since, at };
  state.settings = { ...state.settings, resets };
}

/** Neustart einer Übung aufheben – alte Werte zählen wieder. */
export function undoRestart(exId) {
  const resets = { ...state.settings.resets, [exId]: { since: null, at: Date.now() } };
  state.settings = { ...state.settings, resets };
}

/** Trainingsziel setzen (leer = entfernen). */
export function setGoal(text) {
  const goal = String(text || '').replace(/\s+/g, ' ').trim().slice(0, GOAL_MAX);
  state.settings = { ...state.settings, goal, goalUpdatedAt: Date.now() };
}

/** Wochenanalyse des Coaches speichern (eine pro Woche, synchronisiert). */
export function setCoachResult(week, text, createdAt = Date.now()) {
  state.settings = { ...state.settings, coach: { week, text, createdAt }, coachUpdatedAt: Date.now() };
}

// Namensauflösung: auch gelöschte Übungen finden (für alte Verlaufseinträge).
export const exerciseById = (id) => state.exercises.find((e) => e.id === id);

// --- Persistenz ---
export function persistLocal() {
  if (state.demo) return; // im Demo-Modus nichts speichern
  localStorage.setItem(KEYS.exercises, JSON.stringify(state.exercises));
  localStorage.setItem(KEYS.workouts, JSON.stringify(state.workouts));
  localStorage.setItem(KEYS.plans, JSON.stringify(state.plans));
  localStorage.setItem(KEYS.settings, JSON.stringify(state.settings));
  localStorage.setItem(KEYS.cacheUser, state.currentUser || '');
}

/**
 * Lädt den lokalen Cache – aber nur, wenn er diesem Nutzer gehört.
 * Bei einem anderen Nutzer (geteilter Browser) starten wir leer und holen
 * frisch aus dem Gist, statt fremde Daten anzuzeigen.
 */
export function loadLocalForUser(user) {
  const owner = localStorage.getItem(KEYS.cacheUser);
  if (owner && owner === user) {
    state.exercises = JSON.parse(localStorage.getItem(KEYS.exercises) || '[]').map(normEx);
    state.workouts = JSON.parse(localStorage.getItem(KEYS.workouts) || '[]').map(normWo);
    state.plans = normPlans(JSON.parse(localStorage.getItem(KEYS.plans) || '[]'));
    state.settings = normSettings(JSON.parse(localStorage.getItem(KEYS.settings) || 'null'));
  } else {
    state.exercises = [];
    state.workouts = [];
    state.plans = [];
    state.settings = emptySettings();
  }
}

// --- Merge (letzter Schreibzugriff pro Datensatz gewinnt) ---
function mergeById(localArr, remoteArr) {
  const map = new Map();
  for (const r of localArr) map.set(r.id, r);
  for (const r of remoteArr) {
    const cur = map.get(r.id);
    if (!cur || (r.updatedAt || 0) >= (cur.updatedAt || 0)) map.set(r.id, r);
  }
  return [...map.values()];
}

/**
 * Wie mergeById, aber bei gleichem Zeitstempel gewinnt der Stand MIT `muscles`:
 * Ältere App-Versionen kennen das Feld nicht und lassen es beim Speichern weg,
 * ohne die Übung zu ändern. Ohne diese Regel ginge die Zuordnung dabei verloren.
 */
function mergeExercises(localArr, remoteArr) {
  const map = new Map();
  for (const r of localArr) map.set(r.id, r);
  for (const r of remoteArr) {
    const cur = map.get(r.id);
    const ru = r.updatedAt || 0;
    const cu = cur ? cur.updatedAt || 0 : -1;
    if (!cur || ru > cu) map.set(r.id, r);
    else if (ru === cu) map.set(r.id, !r.muscles && cur.muscles ? cur : r);
  }
  return [...map.values()];
}

/** Führt entfernte Daten in den lokalen Zustand: pro Datensatz gewinnt das jüngste `updatedAt`. */
export function mergeInto(remoteExercises, remoteWorkouts, remoteSettings, remotePlans) {
  state.exercises = mergeExercises(state.exercises.map(normEx), (remoteExercises || []).map(normEx));
  state.workouts = mergeById(state.workouts.map(normWo), (remoteWorkouts || []).map(normWo));
  // Fehlen die Trainings im Gist (ältere App-Version), bleiben die lokalen bestehen.
  state.plans = mergeById(normPlans(state.plans), normPlans(remotePlans));
  // Einstellungen: pro Feld gewinnt der jüngere Zeitstempel. Fehlen sie im
  // Gist (z.B. weil ein Gerät mit älterer App-Version gespeichert hat), bleibt
  // der lokale Stand erhalten und wird beim nächsten Push wieder mitgeschrieben.
  const r = normSettings(remoteSettings);
  const l = normSettings(state.settings);
  // KI-Zähler: neuerer Monat gewinnt, im selben Monat der höhere Stand.
  const aiUsage =
    r.aiUsage.month > l.aiUsage.month
      ? r.aiUsage
      : r.aiUsage.month === l.aiUsage.month
        ? { month: l.aiUsage.month, count: Math.max(l.aiUsage.count, r.aiUsage.count) }
        : l.aiUsage;
  const resets = { ...l.resets };
  for (const [id, rr] of Object.entries(r.resets)) {
    if (!resets[id] || rr.at > resets[id].at) resets[id] = rr;
  }
  state.settings = {
    resets,
    aiUsage,
    ...(r.goalUpdatedAt > l.goalUpdatedAt
      ? { goal: r.goal, goalUpdatedAt: r.goalUpdatedAt }
      : { goal: l.goal, goalUpdatedAt: l.goalUpdatedAt }),
    ...(r.coachUpdatedAt > l.coachUpdatedAt
      ? { coach: r.coach, coachUpdatedAt: r.coachUpdatedAt }
      : { coach: l.coach, coachUpdatedAt: l.coachUpdatedAt }),
  };
}
