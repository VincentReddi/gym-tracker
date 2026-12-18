// Muskelerkennung per KI für neue Übungen.
//
// Zuerst versucht die App es immer mit den Regeln aus muscles.js (sofort,
// kostenlos, offline). Nur wenn die den Namen nicht kennen, fragt sie die KI
// über den Proxy – und auch das höchstens 20-mal pro Monat und Profil. Der
// Zähler liegt in den synchronisierten Einstellungen, damit jedes Gerät
// mitzählt. Der Proxy kennt keine Nutzer; er bremst zusätzlich pro IP.

import { AI_ENDPOINT } from './coach.js';
import { state, aiUsedIn, noteAiUse } from './state.js';
import { save } from './sync.js';
import { cleanSelection } from './muscles.js';

export const AI_MONTHLY_LIMIT = 20;

function monthNow() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

/** Wie viele KI-Erkennungen sind diesen Monat noch frei? */
export function aiLeft() {
  return Math.max(0, AI_MONTHLY_LIMIT - aiUsedIn(monthNow()));
}

export function aiUsed() {
  return aiUsedIn(monthNow());
}

/** Darf gerade per KI erkannt werden? (Proxy eingerichtet, kein Demo, Kontingent frei) */
export function canUseAI() {
  return !!AI_ENDPOINT && !state.demo && aiLeft() > 0;
}

/**
 * Muskeln einer Übung per KI bestimmen. Liefert { primary, secondary, source: 'ai' }.
 * Wirft bei Fehlern; 'unknown', wenn die KI den Namen nicht als Übung erkennt.
 */
export async function classifyExercise(name) {
  if (!canUseAI()) throw new Error(state.demo ? 'demo' : aiLeft() <= 0 ? 'quota' : 'not-configured');
  const res = await fetch(AI_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ classify: { name } }),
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
  // Die KI hat geantwortet -> zählt fürs Monatskontingent, auch wenn sie den
  // Namen nicht erkannt hat (die Anfrage hat trotzdem gekostet).
  noteAiUse(monthNow());
  save();
  const sel = cleanSelection(data, 'ai');
  if (!sel) throw new Error('unknown');
  return sel;
}
