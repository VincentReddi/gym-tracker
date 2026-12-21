// Profil-Auswahl, Token-Verwaltung, Logout.
//
// Sicherheit (ehrlich eingeordnet):
// Dies ist eine statische Seite ohne eigenen Server. Jede Prüfung würde im
// Browser des Besuchers laufen, also in Code, den er lesen und verändern kann.
// Ein clientseitiges Passwort wäre deshalb nur Deko – und ein veröffentlichter
// Passwort-Hash wäre sogar ein echtes Risiko (offline knackbar). Es gibt hier
// darum bewusst KEIN Passwort und KEINE Hashes im Quelltext.
//
// Was die Daten tatsächlich schützt, ist der GitHub-Token: ohne ihn lädt und
// speichert die App nichts Remotes (siehe sync.js). Der Token liegt nur im
// localStorage des jeweiligen Geräts und kommt nie ins Repository.
// Für echte Mehrbenutzer-Authentifizierung bräuchte es ein Backend.

import { state, KEYS, loadLocalForUser, emptySettings } from './state.js';
import { cancelPendingSync, flushSync } from './sync.js';
import { cap } from './utils.js';

// --- Profile ------------------------------------------------------------
// Ein Profil = ein Gist-Dateiname. Wer das Projekt selbst betreibt, passt
// diese Liste an (und die <option>-Einträge in index.html).
//
// `file` ist frei wählbar; die hier eingetragenen Namen sind historisch
// gewachsen und stehen nur so drin, damit bereits bestehende Gists
// weiterhin gefunden werden.
const PROFILES = {
  vincent: 'gym_tracker_data.json',
  sophia: 'gym_tracker_sophia.json',
  celina: 'gym_tracker_celina.json',
  wolfgang: 'gym_tracker_wolfgang2.json',
};

const DEFAULT_PROFILE = 'vincent';

function gistFileFor(profile) {
  return PROFILES[profile] || `gym_tracker_${profile}.json`;
}

/**
 * Anzeigename eines Profils. Einzige Quelle ist die <option>-Beschriftung in
 * index.html – so steht der Name genau an einer Stelle und taucht nicht
 * zusaetzlich hier im Code auf. Wer eigene Namen moechte, aendert dort die
 * <option>-Texte; der Header uebernimmt sie automatisch.
 */
export function labelFor(profile) {
  const opt = document.querySelector(`#login-user option[value="${profile}"]`);
  const text = opt && opt.textContent.trim();
  return text || cap(profile);
}

function isKnownProfile(profile) {
  return Object.prototype.hasOwnProperty.call(PROFILES, profile);
}

let onLoggedIn = null; // Callback(profile) – nach dem Betreten der App

export function initAuth(cb) {
  onLoggedIn = cb;
}

// --- Start-Screen UI ----------------------------------------------------
export function showLogin() {
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('login-token').value = '';
  const hasToken = !!localStorage.getItem(KEYS.token);
  // Token-Feld nur zeigen, solange noch kein Token gespeichert ist.
  document.getElementById('token-field-wrap').style.display = hasToken ? 'none' : 'block';
  document.getElementById('btn-forget-token').style.display = hasToken ? 'block' : 'none';
}

export function hideLogin() {
  document.getElementById('login-screen').style.display = 'none';
}

/** Gespeicherte Gist-ID eines Profils vergessen – beim nächsten Sync wird neu gesucht. */
export function resetGistFor(profile) {
  localStorage.removeItem(KEYS.gist(profile));
  if (state.currentUser === profile) state.gistId = null;
}

/** Start-Screen: Gist-ID für das dort gewählte Profil zurücksetzen. */
export function resetGistId() {
  const profile = document.getElementById('login-user').value;
  resetGistFor(profile);
  alert(
    'Gist-ID für ' + labelFor(profile) + ' zurückgesetzt. Beim nächsten Speichern wird neu gesucht bzw. ein neuer Gist erstellt.'
  );
}

/** Token auf diesem Gerät speichern. */
export function saveToken(token) {
  const t = String(token || '').trim();
  if (!t) return false;
  localStorage.setItem(KEYS.token, t);
  state.token = t;
  return true;
}

/** Token von diesem Gerät entfernen, ohne Rückfrage (die stellt der Aufrufer). */
export function removeToken() {
  cancelPendingSync();
  localStorage.removeItem(KEYS.token);
  state.token = '';
}

/** Start-Screen: Token von diesem Gerät entfernen (z.B. geteiltes/fremdes Gerät). */
export function forgetToken() {
  if (!confirm('GitHub-Token von diesem Gerät entfernen? Ohne Token wird nicht mehr synchronisiert.')) {
    return;
  }
  removeToken();
  showLogin();
}

// --- App betreten -------------------------------------------------------
export function enterApp() {
  const profile = document.getElementById('login-user').value;
  const tokenInput = document.getElementById('login-token').value.trim();

  if (tokenInput) saveToken(tokenInput);
  finishLogin(profile);
}

export function finishLogin(profile) {
  const name = isKnownProfile(profile) ? profile : DEFAULT_PROFILE;
  state.currentUser = name;
  localStorage.setItem(KEYS.currentUser, name);
  state.gistFilename = gistFileFor(name);
  const storedGist = localStorage.getItem(KEYS.gist(name));
  // Ältere Versionen konnten "undefined" als Gist-ID speichern -> verwerfen.
  if (storedGist === 'undefined' || storedGist === 'null') localStorage.removeItem(KEYS.gist(name));
  state.gistId = storedGist && storedGist !== 'undefined' && storedGist !== 'null' ? storedGist : null;
  document.getElementById('header-user').textContent = labelFor(name);
  hideLogin();
  loadLocalForUser(name);
  if (onLoggedIn) onLoggedIn(name);
}

export async function doLogout() {
  // Erst hochladen, was noch fehlt: Meldet sich danach auf diesem Gerät ein
  // anderes Profil an, überschreibt es den lokalen Speicher.
  if (!(await flushSync())) {
    const go = confirm(
      'Deine letzten Änderungen sind noch nicht im Gist (keine Verbindung?).\n\n' +
        'Öffnest du nach dem Abmelden auf diesem Gerät ein anderes Profil, gehen sie verloren. Trotzdem abmelden?'
    );
    if (!go) return;
  }
  cancelPendingSync();
  state.currentUser = null;
  localStorage.removeItem(KEYS.currentUser);
  state.exercises = [];
  state.workouts = [];
  state.plans = [];
  state.settings = emptySettings();
  showLogin();
}

/**
 * Startzustand herstellen: kein gewähltes Profil -> Start-Screen,
 * sonst die bestehende Session direkt fortsetzen.
 */
export function bootSession() {
  const profile = localStorage.getItem(KEYS.currentUser);
  if (!profile || !isKnownProfile(profile)) {
    showLogin();
    return;
  }
  finishLogin(profile);
}
