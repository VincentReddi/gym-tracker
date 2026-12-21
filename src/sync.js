// Synchronisation mit GitHub Gists – mit Merge (kein last-write-wins-Datenverlust)
// und entprelltem Push (nicht mehr bei jeder Einzeländerung).

import { state, KEYS, persistLocal, mergeInto } from './state.js';

const DEBOUNCE_MS = 1500;
const GIST_API = 'https://api.github.com/gists';

let syncTimer = null;
let dirty = false; // lokale Änderungen, die noch nicht im Gist sind
let onSyncApplied = null; // Callback zum Neuzeichnen nach einem Remote-Merge

export function initSync(cb) {
  onSyncApplied = cb;
}

function authHeaders() {
  return { Authorization: `token ${state.token}` };
}

function timeStr() {
  return new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

export function setSyncStatus(msg, color) {
  const el = document.getElementById('sync-status');
  if (!el) return;
  el.textContent = msg;
  el.style.color = color || 'var(--text3)';
}

/**
 * Schreibt sofort in den lokalen Cache und plant einen entprellten Full-Sync.
 * Lokal ist damit sofort persistent; die Netzwerk-Runde passiert gebündelt.
 */
export function save() {
  if (state.demo) return; // Demo: keine Persistenz, kein Sync
  persistLocal();
  dirty = true;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    syncNow();
  }, DEBOUNCE_MS);
}

/** Bricht einen geplanten (entprellten) Sync ab – z.B. beim Logout. */
export function cancelPendingSync() {
  clearTimeout(syncTimer);
  syncTimer = null;
}

/**
 * Einen geplanten Sync sofort ausführen und abwarten – vor dem Abmelden.
 * Sonst ginge ein gerade geloggtes Training nie hoch, und meldet sich danach
 * ein anderes Profil an, überschreibt es den lokalen Speicher.
 * Gibt zurück, ob alles oben ist.
 */
export async function flushSync() {
  cancelPendingSync();
  if (!dirty || !state.token || state.demo) return true;
  return syncNow();
}

/**
 * Voller Sync: erst pullen+mergen, dann den zusammengeführten Stand pushen.
 * Gibt zurück, ob der Abgleich geklappt hat.
 */
export async function syncNow() {
  if (state.demo) return true;
  if (!state.token) {
    setSyncStatus('Kein Token – nur lokal', 'var(--danger)');
    return false;
  }
  const r = await pullState();
  // Konnte der Gist nicht gelesen werden, NICHT pushen: Der Push ersetzt die
  // ganze Datei, und Trainings anderer Geräte, die hier noch fehlen, wären
  // aus dem Gist verschwunden. Lokal bleibt alles; der nächste Sync holt es nach.
  if (r.error) return false;
  const ok = await push();
  if (r.changed && onSyncApplied) onSyncApplied();
  return ok;
}

async function ensureGistId() {
  if (state.gistId) return;
  setSyncStatus('Suche Gist...', 'var(--text2)');
  try {
    const r = await fetch(`${GIST_API}?per_page=100`, { headers: authHeaders() });
    if (r.ok) {
      const list = await r.json();
      const found = list.find((g) => g.files && g.files[state.gistFilename]);
      if (found) {
        state.gistId = found.id;
        localStorage.setItem(KEYS.gist(state.currentUser), found.id);
      }
    }
  } catch (e) {
    /* offline / kein Netz – still ignorieren, lokal bleibt erhalten */
  }
}

function forgetGistId() {
  state.gistId = null;
  localStorage.removeItem(KEYS.gist(state.currentUser));
}

/** Holt den Remote-Stand und merged ihn hinein. Gibt zurück, ob sich lokal etwas geändert hat. */
export async function pull() {
  return (await pullState()).changed;
}

/**
 * Wie pull(), meldet aber zusätzlich, ob das Lesen gescheitert ist.
 * { changed, error } – error=false heißt: gelesen ODER es gibt noch keinen
 * Gist bzw. keine Datei (dann legt push() sie an).
 */
async function pullState() {
  const fail = () => ({ changed: false, error: true });
  if (!state.token) return fail();
  await ensureGistId();
  if (!state.gistId) return { changed: false, error: false };
  setSyncStatus('Laden...', 'var(--text2)');
  try {
    let res = await fetch(`${GIST_API}/${state.gistId}`, { headers: authHeaders() });
    if (res.status === 404) {
      // Gespeicherte Gist-ID ist ungültig (Gist gelöscht oder ID kaputt):
      // vergessen und per Dateiname neu suchen, statt für immer zu scheitern.
      forgetGistId();
      await ensureGistId();
      if (!state.gistId) return { changed: false, error: false }; // push() legt einen neuen Gist an
      res = await fetch(`${GIST_API}/${state.gistId}`, { headers: authHeaders() });
    }
    if (!res.ok) {
      setSyncStatus('Gist nicht erreichbar', 'var(--danger)');
      return fail();
    }
    const json = await res.json();
    const file = json.files && json.files[state.gistFilename];
    if (!file) return { changed: false, error: false };
    let content = file.content;
    // Ab 1 MB liefert die API nur den Anfang der Datei (truncated) – dann die
    // vollständige Fassung über raw_url holen (geheime Gists: URL genügt).
    if (file.truncated) {
      const raw = await fetch(file.raw_url);
      if (!raw.ok) throw new Error('raw');
      content = await raw.text();
    }
    if (!content) return { changed: false, error: false };
    const data = JSON.parse(content);
    const snapshot = () => JSON.stringify([state.exercises, state.workouts, state.plans, state.settings]);
    const before = snapshot();
    mergeInto(data.exercises || [], data.workouts || [], data.settings, data.plans);
    persistLocal();
    setSyncStatus('Geladen ' + timeStr(), 'var(--success)');
    return { changed: snapshot() !== before, error: false };
  } catch (e) {
    setSyncStatus('Fehler beim Laden', 'var(--danger)');
    return fail();
  }
}

/** Schreibt den kompletten lokalen Stand (inkl. Tombstones und Einstellungen) in den Gist. Gibt zurück, ob es geklappt hat. */
export async function push() {
  if (!state.token) return false;
  setSyncStatus('Speichern...', 'var(--text2)');
  // Kompakt (ohne Einrückung): halb so groß, die Datei bleibt lange unter der
  // 1-MB-Grenze, ab der die Gist-API nur noch gekürzt liefert.
  const data = JSON.stringify({
    exercises: state.exercises,
    workouts: state.workouts,
    plans: state.plans,
    settings: state.settings,
  });
  try {
    let res;
    if (state.gistId) {
      res = await fetch(`${GIST_API}/${state.gistId}`, {
        method: 'PATCH',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: { [state.gistFilename]: { content: data } } }),
      });
    } else {
      res = await fetch(GIST_API, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Gym Tracker Data',
          public: false,
          files: { [state.gistFilename]: { content: data } },
        }),
      });
      const json = await res.json().catch(() => ({}));
      // Nur eine echte ID merken. Früher landete bei einem Fehler (z.B. Token
      // abgelaufen) der Text "undefined" im Speicher, und jeder weitere Sync
      // lief gegen /gists/undefined ins Leere.
      if (res.ok && json.id) {
        state.gistId = json.id;
        localStorage.setItem(KEYS.gist(state.currentUser), state.gistId);
      }
    }
    if (res.ok) {
      dirty = false;
      setSyncStatus('Gespeichert ' + timeStr(), 'var(--success)');
    } else setSyncStatus('Fehler beim Speichern', 'var(--danger)');
    return res.ok;
  } catch (e) {
    setSyncStatus('Netzwerkfehler', 'var(--danger)');
    return false;
  }
}
