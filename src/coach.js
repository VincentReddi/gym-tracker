// KI-Coach: Wochenanalyse. Frontend-Teil.
// Die eigentliche KI läuft über den Cloudflare Worker (siehe worker/README.md),
// damit der API-Key nie in den Browser gelangt.

import { activeWorkouts, exerciseById, isLegacy, setCoachResult, state } from './state.js';
import { pull, save } from './sync.js';
import { MUSCLES, setsByMuscle } from './muscles.js';
import { localDS, deDate, escapeHtml, workVolume, workMax } from './utils.js';

// >>> Nach dem Deploy des Workers hier die URL eintragen: <<<
export const AI_ENDPOINT = 'https://sunny-coyote-9490.vincentreddi.deno.net'; // Deno-Deploy-Proxy

// --- Zeit-/Wochen-Helfer (Woche = Montag..Sonntag) ---
function mondayOf(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const dow = d.getDay(); // 0 = Sonntag
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
  return d;
}
export function weekKey(date = new Date()) {
  return localDS(mondayOf(date));
}
export function isSunday(date = new Date()) {
  return date.getDay() === 0;
}
export function weekWorkouts(date = new Date()) {
  const start = mondayOf(date);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const s = localDS(start);
  const e = localDS(end);
  return activeWorkouts().filter((w) => w.date >= s && w.date < e);
}
export function weekTrainingDays(date = new Date()) {
  return new Set(weekWorkouts(date).map((w) => w.date)).size;
}
export function canAnalyze(date = new Date()) {
  return isSunday(date) && weekTrainingDays(date) >= 2;
}

// --- Datenaufbereitung für die KI (kompakt, strukturiert) ---
export function buildSummary(date = new Date()) {
  // Gewichte nur seit dem Statistik-Neustart auswerten. Liegt die ganze Woche
  // davor, bleibt sie in sich vergleichbar und wird komplett genommen.
  const all = weekWorkouts(date);
  const fresh = all.filter((w) => !isLegacy(w));
  const useFresh = fresh.length > 0;
  const wk = useFresh ? fresh : all;
  const byEx = {};
  for (const w of wk) {
    const ex = exerciseById(w.exId);
    const name = ex ? ex.name : 'Unbekannt';
    const muscle = ex ? ex.muscle : '—';
    const vol = workVolume(w);
    const max = workMax(w);
    if (!byEx[name]) {
      byEx[name] = { muskelgruppe: muscle, sessions: 0, volumen: 0, maxGewicht: 0, tage: [] };
    }
    byEx[name].sessions++;
    byEx[name].volumen += vol;
    byEx[name].maxGewicht = Math.max(byEx[name].maxGewicht, max);
    if (!byEx[name].tage.includes(deDate(w.date))) byEx[name].tage.push(deDate(w.date));
  }

  const muskelgruppen = {};
  for (const v of Object.values(byEx)) {
    muskelgruppen[v.muskelgruppe] = (muskelgruppen[v.muskelgruppe] || 0) + v.sessions;
  }

  const total = (list) =>
    Math.round(list.reduce((a, w) => a + workVolume(w), 0));

  const prevDate = new Date(date);
  prevDate.setDate(prevDate.getDate() - 7);

  // Sätze pro Muskel dieser Woche (alle Trainings – Sätze hängen nicht an
  // den Geräten). Alle Muskeln mit 0, damit die KI sieht, was fehlte.
  const { sets } = setsByMuscle(all, exerciseById);
  const muskel_saetze = {};
  for (const [key, m] of Object.entries(MUSCLES)) muskel_saetze[m.label] = Math.round((sets[key] || 0) * 2) / 2;

  return {
    ziel: state.settings.goal || '',
    muskel_saetze,
    trainingstage: weekTrainingDays(date),
    gesamtvolumen_kg: total(wk),
    vorwoche_volumen_kg: total(
      useFresh ? weekWorkouts(prevDate).filter((w) => !isLegacy(w)) : weekWorkouts(prevDate)
    ),
    muskelgruppen_sessions: muskelgruppen,
    uebungen: Object.entries(byEx).map(([name, v]) => ({
      name,
      muskelgruppe: v.muskelgruppe,
      sessions: v.sessions,
      volumen_kg: Math.round(v.volumen),
      max_gewicht_kg: v.maxGewicht,
      tage: v.tage,
    })),
  };
}

// --- Eine Analyse pro Woche --------------------------------------------------
// Die Analyse liegt in state.settings.coach und damit im Gist: Sie erscheint
// auf allen Geräten, und ist sie für diese Woche da, gibt es keine zweite.
// Das ist eine Sperre in der App, kein Schutz gegen Missbrauch – dafür sorgen
// Sonntags-Sperre und Rate-Limit im Proxy.

// Ältere Versionen speicherten die Analyse nur lokal unter diesem Schlüssel.
const legacyKey = (date) => `gym_analysis_${state.currentUser}_${weekKey(date)}`;

/** Einmalig: lokal gespeicherte Analyse dieser Woche in den Sync übernehmen. */
function adoptLegacyAnalysis(date) {
  const week = weekKey(date);
  if (state.settings.coach && state.settings.coach.week === week) return;
  let text = null;
  try {
    text = localStorage.getItem(legacyKey(date));
  } catch (e) {
    return;
  }
  if (!text) return;
  setCoachResult(week, text);
  try {
    localStorage.removeItem(legacyKey(date));
  } catch (e) {
    /* egal */
  }
  save();
}

export function getCachedAnalysis(date = new Date()) {
  if (state.demo) return state.demoAnalysis;
  adoptLegacyAnalysis(date);
  const c = state.settings.coach;
  return c && c.week === weekKey(date) ? c.text : null;
}

/**
 * Die Analyse der Vorwoche – sie bleibt sichtbar, bis es am Sonntag die neue
 * gibt. Früher verschwand sie schon am Montag nach dem Erstellen.
 */
export function getLastWeekAnalysis(date = new Date()) {
  if (state.demo) return null;
  const prev = mondayOf(date);
  prev.setDate(prev.getDate() - 7);
  const c = state.settings.coach;
  return c && c.week === localDS(prev) ? c : null;
}

/** Wann gibt es die nächste Analyse? (Sonntag, YYYY-MM-DD) */
function nextAnalysisDay(date = new Date(), hasThisWeek = true) {
  const d = mondayOf(date);
  // Analyse dieser Woche da -> nächste Woche; sonst diesen Sonntag
  d.setDate(d.getDate() + (hasThisWeek ? 13 : 6));
  return localDS(d);
}

export async function requestAnalysis(date = new Date()) {
  if (state.demo) return state.demoAnalysis; // Demo: kein echter API-Aufruf
  if (!AI_ENDPOINT) throw new Error('not-configured');
  const res = await fetch(AI_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ summary: buildSummary(date) }),
  });
  if (!res.ok) {
    let code = 'request-failed';
    try {
      const j = await res.json();
      if (j && typeof j.error === 'string') code = j.error;
    } catch (e) {
      /* kein JSON */
    }
    throw new Error(code);
  }
  const data = await res.json();
  if (!data.text) throw new Error('empty');
  setCoachResult(weekKey(date), data.text);
  save();
  return data.text;
}

// --- Statusmodell ---
function coachStatus() {
  const days = weekTrainingDays();
  const cached = getCachedAnalysis();
  if (cached) return { kind: 'ready', days, cached };
  const last = getLastWeekAnalysis();
  if (isSunday() && days >= 2) return { kind: 'can-generate', days, last };
  if (last) return { kind: 'last', days, last };
  if (!isSunday()) return { kind: 'wait-sunday', days };
  return { kind: 'need-more', days };
}

/** Analyse der Vorwoche mit Hinweis, wann die nächste kommt. */
function lastAnalysisHtml(last) {
  return `<div class="coach-analysis">${analysisHtml(last.text)}</div>
      <div class="coach-meta">Analyse der Woche ab ${deDate(last.week)} · die nächste gibt's am Sonntag, ${deDate(
        nextAnalysisDay(new Date(), false)
      )}</div>`;
}

function analysisHtml(text) {
  return escapeHtml(text).replace(/\n/g, '<br>');
}

// --- Vollansicht (Coach-Tab) ---
/** Ziel-Bereich über der Analyse: zeigen und ändern. */
export function renderCoachGoal() {
  const el = document.getElementById('coach-goal');
  if (!el) return;
  const g = state.settings.goal;
  el.innerHTML = g
    ? `<div><div class="cg-label">🎯 Dein Ziel</div>${escapeHtml(g)}</div>
       <button class="btn" data-action="edit-goal">Ändern</button>`
    : `<div><div class="cg-label">🎯 Dein Ziel</div><span style="color:var(--text2);">Noch keins festgelegt – mit Ziel wird die Analyse persönlicher.</span></div>
       <button class="btn btn-primary" data-action="edit-goal">Festlegen</button>`;
}

export function renderCoach() {
  const el = document.getElementById('coach-content');
  if (!el) return;
  renderCoachGoal();
  const st = coachStatus();

  if (st.kind === 'ready') {
    el.innerHTML = `
      <div class="coach-analysis">${analysisHtml(st.cached)}</div>
      <div class="coach-meta">Analyse der Woche ab ${deDate(weekKey())} · die nächste gibt's am Sonntag, ${deDate(
        nextAnalysisDay()
      )}</div>`;
    return;
  }
  if (st.kind === 'can-generate') {
    el.innerHTML = AI_ENDPOINT
      ? `<div class="empty" style="padding:1.5rem 0 1rem;">Starke Woche mit ${st.days} Trainings! 💪<br>Hol dir deine persönliche KI-Analyse.</div>
         <button class="btn btn-primary" data-action="coach-generate">🤖 Wochen-Analyse erstellen</button>
         <div class="coach-note">Die Analyse gibt's einmal pro Woche – trag vorher alle Trainings dieser Woche ein.</div>`
      : notConfiguredHtml();
    return;
  }
  if (st.kind === 'last') {
    el.innerHTML = lastAnalysisHtml(st.last);
    return;
  }
  if (st.kind === 'need-more') {
    el.innerHTML = `<div class="empty">Diese Woche erst ${st.days} Training${st.days === 1 ? '' : 's'}.<br>Ab <strong>2 Trainings</strong> gibt's Sonntags deine KI-Analyse.</div>`;
    return;
  }
  // wait-sunday
  el.innerHTML = `<div class="empty">🤖 Deine KI-Wochenanalyse gibt's <strong>jeden Sonntag</strong>.<br>Diese Woche bisher: ${st.days} Training${st.days === 1 ? '' : 's'} (min. 2 nötig).</div>`;
}

function notConfiguredHtml() {
  return `<div class="empty">🤖 KI-Coach ist bereit — es fehlt nur noch der Worker-Endpoint.<br>
    <span style="font-size:12px;color:var(--text3);">Siehe <code>worker/README.md</code>, dann <code>AI_ENDPOINT</code> in <code>src/coach.js</code> setzen.</span></div>`;
}

function errorText(code) {
  if (code === 'only_sunday') return 'Die Analyse gibt es nur sonntags.';
  if (code === 'rate_limited') return 'Gerade laufen zu viele Anfragen. Versuch es in ein paar Minuten nochmal.';
  return 'Analyse konnte nicht geladen werden. Versuch es gleich nochmal.';
}

let generating = false;

export async function generateAnalysis() {
  const el = document.getElementById('coach-content');
  if (!el || generating) return;
  if (!AI_ENDPOINT) {
    el.innerHTML = notConfiguredHtml();
    return;
  }
  if (
    !confirm(
      'Die KI-Analyse gibt es einmal pro Woche.\n\nHast du alle Trainings dieser Woche eingetragen?'
    )
  ) {
    return;
  }
  generating = true;
  el.innerHTML = '<div class="empty">Analysiere deine Woche… 🤖</div>';
  try {
    // Vielleicht hat ein anderes Gerät die Analyse dieser Woche schon erstellt.
    if (state.token) await pull().catch(() => false);
    if (!getCachedAnalysis()) await requestAnalysis();
  } catch (e) {
    const code = e && e.message;
    el.innerHTML = `<div class="coach-error">${errorText(code)}</div>${
      code === 'only_sunday'
        ? ''
        : '<button class="btn" data-action="coach-generate" style="margin-top:12px;">Erneut versuchen</button>'
    }`;
    return;
  } finally {
    generating = false;
  }
  renderCoach();
  renderCoachCard();
}

// --- Featured-Karte auf dem Dashboard ---
export function renderCoachCard() {
  const el = document.getElementById('coach-card');
  if (!el) return;
  const st = coachStatus();
  let inner;

  if (st.kind === 'last') {
    const preview = st.last.text.replace(/\s+/g, ' ').slice(0, 90);
    inner = `<div class="coach-card-title">🤖 Deine letzte Wochen-Analyse</div>
      <div class="coach-card-sub">${escapeHtml(preview)}…</div>
      <button class="btn coach-card-btn" data-tab="coach">Ansehen</button>`;
  } else if (st.kind === 'ready') {
    const preview = st.cached.replace(/\s+/g, ' ').slice(0, 90);
    inner = `<div class="coach-card-title">✨ Deine Wochen-Analyse ist da</div>
      <div class="coach-card-sub">${escapeHtml(preview)}…</div>
      <button class="btn btn-primary coach-card-btn" data-tab="coach">Ansehen</button>`;
  } else if (st.kind === 'can-generate') {
    inner = `<div class="coach-card-title">🤖 KI-Coach bereit</div>
      <div class="coach-card-sub">${st.days} Trainings diese Woche — hol dir deine persönliche Analyse.</div>
      <button class="btn btn-primary coach-card-btn" data-tab="coach">Jetzt erstellen</button>`;
  } else {
    const need = Math.max(0, 2 - st.days);
    inner = `<div class="coach-card-title">🤖 KI-Coach</div>
      <div class="coach-card-sub">${
        st.kind === 'need-more' || st.kind === 'wait-sunday'
          ? `Sonntags gibt's deine Wochenanalyse${need > 0 ? ` — noch ${need} Training${need === 1 ? '' : 's'}` : ''}.`
          : "Sonntags gibt's deine Wochenanalyse."
      }</div>
      <button class="btn coach-card-btn" data-tab="coach">Mehr</button>`;
  }
  el.innerHTML = inner;
}
