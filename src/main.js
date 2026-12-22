// Einstiegspunkt: verdrahtet alle Events (kein Inline-onclick mehr),
// steuert die Tab-Navigation und startet die Session.

import { state } from './state.js';
import { initSync, syncNow, pull } from './sync.js';
import { initAuth, bootSession, enterApp, doLogout, resetGistId, forgetToken } from './auth.js';
import { renderDashboard, renderHeatmap, setDashMode, renderDashChart } from './views/dashboard.js';
import {
  addExercise,
  deleteExercise,
  renderExercises,
  editExerciseMuscles,
  renderDetectPreview,
  onDetectClick,
  initExercises,
} from './views/exercises.js';
import { initMuscleEditor } from './views/muscleeditor.js';
import { readSetInput } from './views/sets.js';
import {
  setTodayDate,
  populateLogSelect,
  onLogExerciseChange,
  addSet,
  removeSet,
  toggleWarmup,
  toggleWarmupSwitch,
  saveWorkout,
  renderTodaySummary,
  onSetInput,
  onLogDateChange,
  discardDraft,
} from './views/log.js';
import { populateFilterSelect, renderHistory, deleteWorkout } from './views/history.js';
import { populateChartSelect, setChartMode, renderChart } from './views/progress.js';
import { maybeShowWhatsNew, dismissWhatsNew, onWhatsNewClosed } from './whatsnew.js';
import { initGoal, maybeAskGoal, openGoalDialog } from './goal.js';
import { renderCoach, renderCoachCard, generateAnalysis } from './coach.js';
import { renderMuscleMap, onMuscleClick } from './views/musclemap.js';
import { initSettings, renderSettings } from './views/settings.js';
import { loadDemoData } from './demo.js';
import { hasRecentDraft } from './draft.js';
import { loadSession, hasRecentSession } from './session.js';
import { initPlans, renderPlanCard, onExerciseCreated, forgetParkedEditor } from './views/plans.js';
import { initTraining, enterTraining, beginTraining, refreshTraining } from './views/training.js';

let currentTab = 'dashboard';

function renderTab(name) {
  if (name === 'dashboard') {
    renderPlanCard();
    renderDashboard();
    renderMuscleMap();
    renderCoachCard();
  } else if (name === 'coach') renderCoach();
  else if (name === 'exercises') renderExercises();
  else if (name === 'log') {
    setTodayDate();
    populateLogSelect();
    renderTodaySummary();
    enterTraining();
  } else if (name === 'history') {
    populateFilterSelect();
    renderHistory();
  } else if (name === 'progress') {
    populateChartSelect();
    renderChart();
  } else if (name === 'settings') {
    renderSettings();
  }
}

function switchTab(name) {
  currentTab = name;
  forgetParkedEditor();
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.bn-item').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.getElementById('btn-settings').classList.toggle('active', name === 'settings');
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  renderTab(name);
}

// Nach einem Remote-Merge den sichtbaren Tab auffrischen – außer beim
// "Loggen"-Tab, um eine laufende Eingabe nicht zu überschreiben.
function refreshAfterSync() {
  if (currentTab !== 'log') renderTab(currentTab);
  else refreshTraining();
}

// Nach erfolgreichem Login: Dashboard (oder angefangene Eingabe) zeigen und im Hintergrund synchronisieren.
// Danach ggf. nach dem Trainingsziel fragen – aber erst nach "Was ist neu"
// (keine zwei Dialoge übereinander) und nach dem ersten Sync, damit ein
// zweites Gerät nicht nach einem Ziel fragt, das schon im Gist steht.
function afterLogin() {
  loadSession();
  // Mitten im Eintragen kurz weg gewesen: gleich dort weitermachen
  switchTab(hasRecentSession() || hasRecentDraft() ? 'log' : 'dashboard');
  const synced = syncNow().catch(() => {});
  const timeout = new Promise((res) => setTimeout(res, 4000)); // langsames Netz: nicht ewig warten
  const askGoal = () => Promise.race([synced, timeout]).then(maybeAskGoal);
  if (maybeShowWhatsNew()) onWhatsNewClosed(askGoal);
  else askGoal();
}

// Demo-Modus: vorbefüllte Daten, rein im Speicher (nichts wird gespeichert).
function startDemo() {
  state.demo = true;
  state.currentUser = 'demo';
  state.token = '';
  loadDemoData();
  loadSession();
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('header-user').textContent = 'Demo';
  document.getElementById('demo-banner').style.display = 'flex';
  const ss = document.getElementById('sync-status');
  if (ss) ss.textContent = '';
  switchTab('dashboard');
  document.getElementById('demo-intro').style.display = 'flex';
}

function exitDemo() {
  state.demo = false;
  state.demoAnalysis = null;
  document.getElementById('demo-banner').style.display = 'none';
  doLogout();
}

/**
 * App kommt aus dem Hintergrund zurück. Auf dem Handy wird die PWA dabei meist
 * nicht neu geladen – "heute" kann inzwischen ein anderer Tag sein (Datumsfeld,
 * Heatmap, "vor X Tagen"), und auf anderen Geräten kann geloggt worden sein.
 */
function onResume() {
  if (document.visibilityState !== 'visible' || !state.currentUser) return;
  if (currentTab === 'log') {
    // Nicht komplett neu rendern: das würde einen angefangenen Eintrag verwerfen.
    setTodayDate();
    renderTodaySummary();
    refreshTraining();
  } else {
    renderTab(currentTab);
  }
  if (!state.demo) {
    pull().then((changed) => {
      if (changed) refreshAfterSync();
    });
  }
}

function wireEvents() {
  document.addEventListener('visibilitychange', onResume);
  // iOS stellt Seiten teils aus dem Back-Forward-Cache wieder her, ohne visibilitychange.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) onResume();
  });

  // --- Header / Navigation ---
  document.getElementById('btn-settings').addEventListener('click', () => switchTab('settings'));
  initSettings({ onLogout: () => (state.demo ? exitDemo() : doLogout()) });
  document.querySelector('.tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (btn && btn.dataset.tab) switchTab(btn.dataset.tab);
  });
  document.querySelector('.bottom-nav').addEventListener('click', (e) => {
    const btn = e.target.closest('.bn-item');
    if (btn && btn.dataset.tab) switchTab(btn.dataset.tab);
  });

  // --- Dashboard ---
  document.getElementById('heatmap-range').addEventListener('change', renderHeatmap);
  document.getElementById('dash-btn-weight').addEventListener('click', () => setDashMode('weight'));
  document.getElementById('dash-btn-volume').addEventListener('click', () => setDashMode('volume'));
  document.getElementById('dash-chart-exercise').addEventListener('change', renderDashChart);
  document.getElementById('muscle-range').addEventListener('change', renderMuscleMap);
  document.getElementById('muscle-figs').addEventListener('click', onMuscleClick);

  // --- Übungen ---
  document.getElementById('btn-add-exercise').addEventListener('click', addExercise);
  document.getElementById('ex-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addExercise();
  });
  document.getElementById('ex-name').addEventListener('input', renderDetectPreview);
  document.getElementById('ex-detect').addEventListener('click', onDetectClick);
  document.getElementById('exercise-list').addEventListener('click', (e) => {
    const del = e.target.closest('[data-action="del-exercise"]');
    if (del) return deleteExercise(parseInt(del.dataset.id));
    const edit = e.target.closest('[data-action="edit-exercise"]');
    if (edit) editExerciseMuscles(parseInt(edit.dataset.id));
  });
  initMuscleEditor();
  initExercises(onExerciseCreated);

  // --- Trainings (Vorlagen und Durchgehen) ---
  initPlans({
    onStart: (plan) => {
      beginTraining(plan);
      switchTab('log');
      window.scrollTo(0, 0);
    },
    onResume: () => switchTab('log'),
    onNeedExercise: () => {
      switchTab('exercises');
      document.getElementById('ex-name').focus();
    },
    onChange: () => renderTab(currentTab),
  });
  initTraining({
    onDone: () => {
      switchTab('dashboard');
      window.scrollTo(0, 0);
    },
  });

  // --- Loggen ---
  document.getElementById('log-exercise').addEventListener('change', onLogExerciseChange);
  document.getElementById('btn-add-set').addEventListener('click', addSet);
  document.getElementById('btn-save-workout').addEventListener('click', saveWorkout);
  document.getElementById('log-date').addEventListener('change', onLogDateChange);
  document.getElementById('log-prefill-hint').addEventListener('click', (e) => {
    if (e.target.closest('[data-action="discard-draft"]')) discardDraft();
  });
  document.getElementById('btn-show-history').addEventListener('click', () => switchTab('history'));
  const setsC = document.getElementById('sets-container');
  setsC.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.setField !== undefined && t.dataset.setIndex !== undefined) {
      onSetInput(parseInt(t.dataset.setIndex), t.dataset.setField, readSetInput(t));
    }
  });
  setsC.addEventListener('click', (e) => {
    const del = e.target.closest('[data-action="del-set"]');
    if (del) return removeSet(parseInt(del.dataset.index));
    if (e.target.closest('[data-action="switch-warmup"]')) return toggleWarmupSwitch();
    const warm = e.target.closest('[data-action="toggle-warmup"]');
    if (warm) toggleWarmup(parseInt(warm.dataset.index));
  });

  // --- Verlauf ---
  document.getElementById('filter-exercise').addEventListener('change', renderHistory);
  document.getElementById('history-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="del-workout"]');
    if (btn) deleteWorkout(parseInt(btn.dataset.id));
  });

  // --- Fortschritt ---
  document.getElementById('chart-exercise').addEventListener('change', renderChart);
  document.getElementById('btn-weight').addEventListener('click', () => setChartMode('weight'));
  document.getElementById('btn-volume').addEventListener('click', () => setChartMode('volume'));

  // --- KI-Coach ---
  document.getElementById('coach-content').addEventListener('click', (e) => {
    if (e.target.closest('[data-action="coach-generate"]')) generateAnalysis();
  });
  document.getElementById('coach-goal').addEventListener('click', (e) => {
    if (e.target.closest('[data-action="edit-goal"]')) openGoalDialog(true);
  });
  document.getElementById('coach-card').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (btn) switchTab(btn.dataset.tab);
  });

  // --- Start-Screen / Profil ---
  document.getElementById('btn-login').addEventListener('click', enterApp);
  document.getElementById('login-token').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') enterApp();
  });
  document.getElementById('btn-reset-gist').addEventListener('click', resetGistId);
  document.getElementById('btn-forget-token').addEventListener('click', forgetToken);
  document.getElementById('btn-demo').addEventListener('click', startDemo);
  document.getElementById('btn-demo-exit').addEventListener('click', exitDemo);
  document.getElementById('btn-demo-intro-ok').addEventListener('click', () => {
    document.getElementById('demo-intro').style.display = 'none';
  });

  // --- Was ist neu ---
  document.getElementById('btn-whatsnew-close').addEventListener('click', dismissWhatsNew);
}

// Service Worker registrieren (PWA / Offline). Liegt hier statt als
// Inline-Script in index.html, damit die CSP ohne 'unsafe-inline' auskommt.
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

function boot() {
  registerServiceWorker();
  initGoal(() => {
    if (currentTab === 'coach' || currentTab === 'settings') renderTab(currentTab);
  });
  initSync(refreshAfterSync);
  initAuth(afterLogin);
  wireEvents();
  if (new URLSearchParams(location.search).has('demo')) {
    startDemo();
    return;
  }
  bootSession();
}

// `type="module"`-Skripte laufen deferred – das DOM steht hier bereits.
boot();
