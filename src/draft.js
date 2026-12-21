// Entwurf im "Loggen"-Tab: was eingetippt, aber noch nicht gespeichert ist.
//
// Handys werfen eine Webseite im Hintergrund oft aus dem Speicher; beim
// Zurückkommen lädt sie neu und das Formular wäre leer. Deshalb landet jede
// Änderung sofort im localStorage dieses Geräts (pro Profil, nicht im Gist)
// und wird beim Öffnen des Tabs wiederhergestellt.
//
// Format: { exId, date, sets, touched, startedOn, savedAt }
//   touched:   selbst etwas eingegeben (nicht nur eine Übung gewählt)
//   startedOn: Kalendertag, an dem die Eingabe begonnen wurde

import { state } from './state.js';
import { localDS } from './utils.js';

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // ältere Entwürfe verfallen
const RESUME_MS = 3 * 60 * 60 * 1000; // so lange startet die App direkt im Loggen-Tab

const key = () => 'gym_draft_' + state.currentUser;
export const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
// Nur Zahlen (als Text, wie im Eingabefeld) – der Wert landet wieder im HTML.
const num = (v) => (v !== '' && v != null && Number.isFinite(Number(v)) ? String(v) : '');

/** Sätze aus dem Speicher prüfen (Entwurf und laufendes Training). */
export const cleanDraftSets = (sets) =>
  (Array.isArray(sets) ? sets : []).map((s) => ({
    kg: num(s && s.kg),
    reps: num(s && s.reps),
    warmup: !!(s && s.warmup),
  }));

export function clearDraft() {
  try {
    localStorage.removeItem(key());
  } catch (e) {
    /* egal */
  }
}

/** Gültiger Entwurf dieses Profils oder null. */
export function readDraft() {
  if (state.demo || !state.currentUser) return null;
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem(key()) || 'null');
  } catch (e) {
    /* kaputt -> unten verwerfen */
  }
  if (!d || typeof d !== 'object') return null;
  const today = localDS(new Date());
  const valid = isDay(d.date) && isDay(d.startedOn) && Array.isArray(d.sets) && Number(d.savedAt) > 0;
  // Nur eine Übung gewählt: am nächsten Tag nicht mehr interessant.
  if (!valid || Date.now() - d.savedAt > MAX_AGE_MS || (!d.touched && d.startedOn !== today)) {
    clearDraft();
    return null;
  }
  return {
    exId: Number(d.exId) || null,
    date: d.date > today ? today : d.date,
    sets: cleanDraftSets(d.sets),
    touched: !!d.touched,
    startedOn: d.startedOn,
    savedAt: Number(d.savedAt),
  };
}

/** Aktuelle Eingabe festhalten. Ohne Übung und ohne Werte gibt es nichts zu merken. */
export function writeDraft({ exId, date, sets, touched }) {
  if (state.demo || !state.currentUser) return;
  const filled = sets.some((s) => s.kg !== '' || s.reps !== '');
  if (!exId && !filled) return clearDraft();
  const isTouched = touched && filled;
  const today = localDS(new Date());
  const prev = readDraft();
  const startedOn = isTouched && prev && prev.touched && (!prev.exId || prev.exId === exId) ? prev.startedOn : today;
  try {
    localStorage.setItem(
      key(),
      JSON.stringify({ exId: exId || null, date: date || today, sets, touched: isTouched, startedOn, savedAt: Date.now() })
    );
  } catch (e) {
    /* Speicher voll/gesperrt: dann eben ohne Entwurf */
  }
}

/** Kurz rausgegangen? Dann beim Start gleich wieder in den Loggen-Tab. */
export function hasRecentDraft() {
  const d = readDraft();
  if (!d || Date.now() - d.savedAt > RESUME_MS) return false;
  return !d.exId || state.exercises.some((e) => e.id === d.exId && !e.deleted);
}
