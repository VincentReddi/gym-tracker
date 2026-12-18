// Einstellungen (Zahnrad oben rechts): alles, was man selten braucht, an
// einem Ort statt verstreut über Header, Karten und Start-Screen.
//
// - Training:     Übungen neu starten (z.B. nach neuen Geräten)
// - KI-Coach:     Trainingsziel
// - Muskel-Karte: Körper (männlich/weiblich)
// - Profil & Sync: Abmelden, Abgleich, GitHub-Token, Gist neu suchen
// - App:          Version, "Was ist neu", Quellcode

import { state, activeExercises, restartOf, restartExercises, undoRestart } from '../state.js';
import { save, syncNow } from '../sync.js';
import { labelFor, saveToken, removeToken, resetGistFor } from '../auth.js';
import { openGoalDialog } from '../goal.js';
import { showWhatsNew, APP_VERSION } from '../whatsnew.js';
import { aiUsed, AI_MONTHLY_LIMIT } from '../classify.js';
import { getBodyModel, setBodyModel } from './musclemap.js';
import { localDS, deDate, escapeHtml, toast } from '../utils.js';

const $ = (id) => document.getElementById(id);

// --- Seite ------------------------------------------------------------------
export function renderSettings() {
  if (!$('tab-settings')) return;

  // Training
  const restarted = activeExercises().filter((e) => restartOf(e.id));
  $('set-restart-sub').textContent = restarted.length
    ? `${restarted.length} ${restarted.length === 1 ? 'Übung' : 'Übungen'} neu gestartet. Z. B. nach neuen Geräten im Gym.`
    : 'Werte einzelner Übungen neu beginnen – z. B. nach neuen Geräten im Gym.';

  $('set-ai-quota').textContent = state.demo
    ? 'Im Demo-Modus erkennt die App Übungen nur am Namen.'
    : `${aiUsed()} von ${AI_MONTHLY_LIMIT} KI-Erkennungen diesen Monat genutzt. Übungen, die die App schon am Namen erkennt (z. B. „Bankdrücken"), zählen nicht.`;

  // KI-Coach
  $('set-goal').innerHTML = state.settings.goal
    ? escapeHtml(state.settings.goal)
    : '<span class="mm-dim">Noch keins festgelegt.</span>';
  $('btn-set-goal').textContent = state.settings.goal ? 'Ändern' : 'Festlegen';

  // Muskel-Karte
  const model = getBodyModel();
  document.querySelectorAll('#set-body [data-body]').forEach((b) => b.classList.toggle('active', b.dataset.body === model));

  // Profil & Sync
  $('set-profile').textContent = state.demo ? 'Demo-Modus' : labelFor(state.currentUser);
  $('btn-logout').textContent = state.demo ? 'Demo verlassen' : 'Abmelden';
  if (state.demo) {
    $('set-sync').textContent = 'Im Demo-Modus wird nichts gespeichert oder synchronisiert.';
  } else if (state.token) {
    const last = ($('sync-status') && $('sync-status').textContent) || '';
    $('set-sync').textContent = 'Über deinen privaten GitHub-Gist' + (last ? ` · ${last}` : '');
  } else {
    $('set-sync').textContent = 'Kein Token – deine Daten liegen nur auf diesem Gerät.';
  }
  $('btn-sync-now').style.display = state.token && !state.demo ? '' : 'none';
  $('set-token-row').style.display = state.demo ? 'none' : '';
  $('set-token').placeholder = state.token ? 'Token gespeichert – zum Ersetzen neuen eingeben' : 'github_pat_…';
  // Token entfernen / Gist neu suchen ergeben nur mit Token Sinn
  $('set-token-links').style.display = state.token ? '' : 'none';

  // App
  $('set-version').textContent = APP_VERSION;
}

// --- Dialog "Übungen neu starten" -------------------------------------------
function openRestart() {
  const exs = activeExercises();
  if (!exs.length) {
    toast('Noch keine Übungen angelegt.');
    return;
  }
  const today = localDS(new Date());
  $('restart-date').value = today;
  $('restart-date').max = today;
  $('restart-list').innerHTML = ''; // ohne Häkchen vom letzten Mal starten
  renderRestartList();
  $('restart-screen').style.display = 'flex';
}

function renderRestartList() {
  const checked = new Set([...document.querySelectorAll('#restart-list input:checked')].map((i) => i.value));
  const groups = {};
  for (const e of activeExercises()) (groups[e.muscle] = groups[e.muscle] || []).push(e);
  $('restart-list').innerHTML = Object.entries(groups)
    .map(
      ([muscle, list]) =>
        `<div class="restart-group">${escapeHtml(muscle)}</div>` +
        list
          .map((e) => {
            const since = restartOf(e.id);
            const status = since
              ? `<span class="restart-state">neu seit ${deDate(since)} · <button class="link-btn" data-undo="${e.id}">rückgängig</button></span>`
              : '';
            return `<div class="restart-row">
              <label><input type="checkbox" value="${e.id}"${checked.has(String(e.id)) ? ' checked' : ''} /><span>${escapeHtml(e.name)}</span></label>
              ${status}
            </div>`;
          })
          .join('')
    )
    .join('');
  updateApplyButton();
}

function selectedIds() {
  return [...document.querySelectorAll('#restart-list input:checked')].map((i) => Number(i.value));
}

function updateApplyButton() {
  const n = selectedIds().length;
  const btn = $('btn-restart-apply');
  btn.disabled = n === 0;
  btn.textContent = n === 0 ? 'Neu starten' : `${n} ${n === 1 ? 'Übung' : 'Übungen'} neu starten`;
}

function applyRestart() {
  const ids = selectedIds();
  const date = $('restart-date').value;
  if (!ids.length) return;
  if (!date) {
    toast('Datum wählen!');
    return;
  }
  if (date > localDS(new Date())) {
    toast('Das Datum darf nicht in der Zukunft liegen.');
    return;
  }
  restartExercises(ids, date);
  save();
  closeRestart();
  renderSettings();
  toast(`${ids.length} ${ids.length === 1 ? 'Übung' : 'Übungen'} neu gestartet`);
}

function closeRestart() {
  $('restart-screen').style.display = 'none';
}

// --- Verdrahtung -------------------------------------------------------------
export function initSettings({ onLogout }) {
  // Training
  $('btn-open-restart').addEventListener('click', openRestart);
  $('btn-restart-cancel').addEventListener('click', closeRestart);
  $('btn-restart-apply').addEventListener('click', applyRestart);
  $('btn-restart-all').addEventListener('click', () => {
    document.querySelectorAll('#restart-list input[type="checkbox"]').forEach((i) => (i.checked = true));
    updateApplyButton();
  });
  $('btn-restart-none').addEventListener('click', () => {
    document.querySelectorAll('#restart-list input[type="checkbox"]').forEach((i) => (i.checked = false));
    updateApplyButton();
  });
  $('restart-list').addEventListener('change', updateApplyButton);
  $('restart-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-undo]');
    if (!b) return;
    undoRestart(Number(b.dataset.undo));
    save();
    renderRestartList();
    renderSettings();
    toast('Neustart aufgehoben – die alten Werte zählen wieder.');
  });

  // KI-Coach
  $('btn-set-goal').addEventListener('click', () => openGoalDialog(true));

  // Muskel-Karte
  $('set-body').addEventListener('click', (e) => {
    const b = e.target.closest('[data-body]');
    if (!b) return;
    setBodyModel(b.dataset.body);
    renderSettings();
  });

  // Profil & Sync
  $('btn-logout').addEventListener('click', onLogout);
  $('btn-sync-now').addEventListener('click', async () => {
    $('btn-sync-now').disabled = true;
    try {
      await syncNow();
    } finally {
      $('btn-sync-now').disabled = false;
      renderSettings();
    }
  });
  $('btn-token-save').addEventListener('click', () => {
    if (!saveToken($('set-token').value)) {
      toast('Bitte einen Token eingeben.');
      return;
    }
    $('set-token').value = '';
    toast('Token gespeichert');
    renderSettings();
    syncNow().then(renderSettings);
  });
  $('set-forget-token').addEventListener('click', () => {
    if (!confirm('GitHub-Token von diesem Gerät entfernen? Ohne Token wird nicht mehr synchronisiert.')) return;
    removeToken();
    toast('Token entfernt');
    renderSettings();
  });
  $('set-reset-gist').addEventListener('click', () => {
    if (!confirm('Gespeicherte Gist-Verknüpfung vergessen und beim nächsten Abgleich neu suchen?')) return;
    resetGistFor(state.currentUser);
    toast('Wird beim nächsten Abgleich neu gesucht');
  });

  // App
  $('btn-show-whatsnew').addEventListener('click', showWhatsNew);
}
