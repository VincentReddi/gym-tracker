// Training durchgehen (Loggen-Tab): alle Übungen untereinander, Gespeichertes
// verschwindet aus der Liste. Dazu der Umschalter "Einzelne Übung / Training".

import { activeExercises, exerciseById } from '../state.js';
import {
  getSession,
  openItems,
  doneItems,
  unsavedItems,
  startSession,
  addExtra,
  skipItem,
  changeSets,
  completeItem,
  reopenItem,
  setSessionDate,
  elapsed,
  finishSession,
} from '../session.js';
import { plansHtml } from './plans.js';
import { emptySet, readSetInput, renderSetForm, showLastSet, switchWarmup, lastWorkoutOf, setsText } from './sets.js';
import { localDS, deDate, escapeHtml, exerciseOptions, toast } from '../utils.js';

const $ = (id) => document.getElementById(id);
const CHECK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4.5 4.5L19 7"/></svg>';

let mode = 'single'; // 'single' | 'training'
let current = null; // aufgeklappte Übung (Platz in der Liste)
let onDone = null; // Callback nach dem Abschließen

// --- Umschalter -----------------------------------------------------------------

/** Beim Betreten des Tabs: Läuft ein Training, steht es vorne. */
export function enterTraining() {
  if (getSession()) mode = 'training';
  renderTraining();
}

export function renderTraining() {
  document.querySelectorAll('#log-mode [data-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === mode);
    b.setAttribute('aria-pressed', b.dataset.mode === mode);
  });
  const live = !!getSession();
  $('log-mode').classList.toggle('is-live', live);
  $('log-single').style.display = mode === 'single' ? '' : 'none';
  $('plan-picker').style.display = mode === 'training' && !live ? '' : 'none';
  $('session-view').style.display = mode === 'training' && live ? '' : 'none';
  if (mode !== 'training') return;
  if (live) renderSession();
  else $('plan-picker').innerHTML = plansHtml();
}

/**
 * Daten vom anderen Gerät oder App zurück aus dem Hintergrund: nur auffrischen,
 * wenn gerade niemand Werte eintippt.
 */
export function refreshTraining() {
  const shown = $('session-view').style.display !== 'none';
  if (mode === 'training' && !(shown && getSession())) renderTraining();
}

export function beginTraining(plan) {
  startSession(plan);
  mode = 'training';
  current = null;
}

// --- Laufendes Training ------------------------------------------------------------

function exerciseCard(it, i, no) {
  const ex = exerciseById(it.exId);
  const last = lastWorkoutOf(it.exId);
  const open = i === current;
  const info = last ? `Zuletzt ${setsText(last)}` : 'Noch keine Werte – das ist dein erstes Mal';
  return `<div class="card se-ex${open ? ' is-open' : ''}" data-item="${i}">
    <button type="button" class="se-ex-head" data-se="toggle" aria-expanded="${open}">
      <span class="se-no">${no}</span>
      <span class="se-ex-info"><span class="se-ex-name">${escapeHtml(ex.name)}</span><span class="se-ex-sub">${info}</span></span>
      <span class="se-chev" aria-hidden="true"></span>
    </button>
    ${
      open
        ? `<div class="se-body">
      <div class="se-sets"></div>
      <div class="set-actions">
        <button type="button" class="btn" data-se="add-set">+ Satz</button>
        <button type="button" class="btn btn-primary" data-se="save">${CHECK}Speichern</button>
      </div>
      <button type="button" class="link-btn se-skip" data-se="skip">Heute auslassen</button>
    </div>`
        : ''
    }
  </div>`;
}

function extraSelect(open) {
  const inList = new Set(open.map(({ it }) => it.exId));
  const options = activeExercises().filter((e) => !inList.has(e.id));
  if (!options.length) return '';
  return `<select id="session-extra" aria-label="Extra-Übung hinzufügen">
    <option value="">+ Extra-Übung hinzufügen</option>
    ${exerciseOptions(options)}
  </select>`;
}

function renderSession() {
  const s = getSession();
  const open = openItems();
  const done = doneItems();
  if (!open.some(({ i }) => i === current)) current = open.length ? open[0].i : null;
  const today = localDS(new Date());

  $('session-view').innerHTML = `<div class="card se-head is-live">
      <div class="se-top">
        <div><div class="se-live"><i></i>${s.date === today ? 'Training läuft' : `Training vom ${deDate(s.date)}`}</div>
          <div class="se-name">${escapeHtml(s.name)}</div></div>
        <div class="se-clock" data-session-clock></div>
      </div>
      <div class="se-bar" role="img" aria-label="${done.length} von ${done.length + open.length} Übungen geschafft">${'<i class="on"></i>'.repeat(
        done.length
      )}${'<i></i>'.repeat(open.length)}</div>
      <div class="se-count">${done.length} von ${done.length + open.length} geschafft</div>
      ${
        done.length
          ? `<div class="se-done">${done
              .map(
                ({ it, i }) =>
                  `<button type="button" class="se-chip" data-se="reopen" data-item="${i}" title="Antippen zum Ändern">${CHECK}${escapeHtml(
                    exerciseById(it.exId).name
                  )}</button>`
              )
              .join('')}</div>`
          : ''
      }
    </div>
    ${
      open.length
        ? open.map(({ it, i }, n) => exerciseCard(it, i, done.length + n + 1)).join('')
        : `<div class="card se-all"><div class="se-all-title">${done.length ? 'Alles geschafft! 🎉' : 'Keine Übung mehr offen'}</div>
            <div class="pl-sub">${done.length ? 'Noch Luft? Häng eine Extra-Übung dran – oder schließ das Training ab.' : 'Häng eine Übung dran oder beende das Training.'}</div></div>`
    }
    <div class="se-end">
      ${extraSelect(open)}
      <button type="button" class="btn${open.length ? '' : ' btn-primary'}" data-se="finish">Training abschließen</button>
      <label class="se-date">Datum <input type="date" id="session-date" value="${s.date}" max="${today}" /></label>
    </div>`;
  if (current !== null) renderSetForm(itemCard(current).querySelector('.se-sets'), s.items[current].sets);
  tick();
}

const itemCard = (i) => $('session-view').querySelector(`.se-ex[data-item="${i}"]`);

/** Übung aufklappen und in Sicht bringen. */
function show(i) {
  current = i;
  renderSession();
  const el = itemCard(current);
  if (!el) return;
  const box = el.getBoundingClientRect();
  if (box.top < 70 || box.bottom > innerHeight - 90) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

/** Karte zuklappen lassen, dann zur nächsten offenen Übung. */
function leave(i) {
  const next = openItems().find((o) => o.i > i) || openItems()[0];
  const go = () => {
    if (getSession() && mode === 'training') show(next ? next.i : null);
  };
  const card = itemCard(i);
  if (!card || matchMedia('(prefers-reduced-motion: reduce)').matches) return go();
  card.style.height = card.offsetHeight + 'px';
  card.offsetHeight; // Ausgangshöhe festschreiben, damit der Übergang greift
  card.classList.add('is-leaving');
  setTimeout(go, 320);
}

function onSessionClick(e) {
  const b = e.target.closest('[data-se], [data-action]');
  if (!b || !getSession()) return;
  if (b.dataset.se === 'finish') return askFinish();
  const card = b.closest('[data-item]');
  if (card.classList.contains('is-leaving')) return;
  const i = Number(card.dataset.item);
  const editSets = (change) => {
    changeSets(i, change);
    renderSetForm(card.querySelector('.se-sets'), getSession().items[i].sets);
  };
  const n = Number(b.dataset.index);
  switch (b.dataset.se || b.dataset.action) {
    case 'toggle':
      if (i === current) return; // eine Übung ist immer offen
      return show(i);
    case 'add-set':
      editSets((sets) => sets.push(emptySet()));
      return showLastSet(card);
    case 'del-set':
      return editSets((sets) => sets.splice(n, 1));
    case 'switch-warmup':
      return editSets((sets) => switchWarmup(sets, getSession().items[i].exId));
    case 'toggle-warmup':
      return editSets((sets) => (sets[n].warmup = !sets[n].warmup));
    case 'save': {
      const error = completeItem(i);
      if (error) return toast(error);
      toast('Gespeichert!');
      return leave(i);
    }
    case 'skip':
      skipItem(i);
      return leave(i);
    case 'reopen':
      if (!confirm(`„${b.textContent.trim()}“ noch mal öffnen? Der gespeicherte Eintrag wird zurückgenommen, die Werte bleiben im Formular.`)) return;
      reopenItem(i);
      return show(i);
  }
}

function onSessionInput(e) {
  const t = e.target;
  const card = t.closest('[data-item]');
  if (!card || !t.dataset.setField) return;
  changeSets(Number(card.dataset.item), (sets) => (sets[Number(t.dataset.setIndex)][t.dataset.setField] = readSetInput(t)));
}

function onSessionChange(e) {
  if (e.target.id === 'session-extra' && e.target.value) show(addExtra(Number(e.target.value)));
  if (e.target.id === 'session-date') {
    if (!setSessionDate(e.target.value)) toast('Das Datum liegt in der Zukunft.');
    renderSession();
  }
}

// --- Uhr ------------------------------------------------------------------------------

const two = (n) => String(n).padStart(2, '0');

function tick() {
  const els = document.querySelectorAll('[data-session-clock]');
  if (!els.length || !getSession()) return;
  const sec = elapsed();
  const h = sec === null ? 0 : Math.floor(sec / 3600);
  const text = sec === null ? '' : `${h ? h + ':' : ''}${two(Math.floor(sec / 60) % 60)}:${two(sec % 60)}`;
  els.forEach((el) => (el.textContent = text));
}

// --- Abschließen ------------------------------------------------------------------------

function dialog(html) {
  $('session-dialog').innerHTML = html;
  $('session-screen').style.display = 'flex';
  $('session-dialog').scrollTop = 0;
}

const names = (items) => items.map(({ it }) => escapeHtml(exerciseById(it.exId).name)).join(', ');

function askFinish() {
  const open = openItems();
  if (!open.length) return finish();
  const unsaved = unsavedItems();
  const done = doneItems().length;
  dialog(`<div class="modal-title">${done || unsaved.length ? 'Training abschließen?' : 'Training abbrechen?'}</div>
    <div class="modal-text">${
      done ? `${done} von ${done + open.length} Übungen sind gespeichert.` : 'Du hast noch keine Übung gespeichert.'
    }</div>
    ${unsaved.length ? `<div class="modal-text">Eingetippt, aber noch nicht gespeichert: <b>${names(unsaved)}</b></div>` : ''}
    <div class="goal-actions se-dialog-actions">
      ${unsaved.length ? '<button type="button" class="btn btn-primary" data-end="save">Speichern &amp; abschließen</button>' : ''}
      <button type="button" class="btn${unsaved.length ? '' : ' btn-primary'}" data-end="finish">${
        unsaved.length ? 'Ohne diese Werte abschließen' : done ? 'Abschließen' : 'Abbrechen'
      }</button>
      <button type="button" class="btn" data-end="back">Weiter trainieren</button>
    </div>`);
}

function finish() {
  const r = finishSession();
  mode = 'single';
  current = null;
  if (!r) return close();
  const min = r.seconds === null ? null : Math.max(1, Math.round(r.seconds / 60));
  const time = min === null ? '–' : min < 60 ? `${min} min` : `${Math.floor(min / 60)}:${two(min % 60)} h`;
  const stat = (label, val) => `<div class="metric-card"><div class="metric-label">${label}</div><div class="metric-val">${val}</div></div>`;
  dialog(`<div class="se-trophy" aria-hidden="true">💪</div>
    <div class="modal-title se-sum-title">${escapeHtml(r.name)} geschafft!</div>
    <div class="se-stats">
      ${stat('Dauer', time)}${stat('Übungen', r.exercises)}${stat('Sätze', r.sets)}${stat('Volumen (kg)', r.volume.toLocaleString('de'))}
    </div>
    ${r.records
      .map(
        (x) => `<div class="se-record"><span aria-hidden="true">🏆</span><span><b>Neue Bestleistung: ${escapeHtml(x.name)}</b><br />
          ${x.kg.toLocaleString('de')} kg <span class="mm-dim">(vorher ${x.prev.toLocaleString('de')} kg)</span></span></div>`
      )
      .join('')}
    <div class="goal-actions"><button type="button" class="btn btn-primary" data-end="close" style="flex:1;">Fertig</button></div>`);
}

function close() {
  $('session-screen').style.display = 'none';
  onDone();
}

function onDialogClick(e) {
  const b = e.target.closest('[data-end]');
  if (!b) return;
  const act = b.dataset.end;
  if (act === 'back') $('session-screen').style.display = 'none';
  else if (act === 'close') close();
  else {
    if (act === 'save') unsavedItems().forEach(({ i }) => completeItem(i, true));
    finish();
  }
}

// --- Verdrahtung ---------------------------------------------------------------------------
export function initTraining(callbacks) {
  onDone = callbacks.onDone;
  $('log-mode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b) return;
    mode = b.dataset.mode;
    renderTraining();
  });
  $('session-view').addEventListener('click', onSessionClick);
  $('session-view').addEventListener('input', onSessionInput);
  $('session-view').addEventListener('change', onSessionChange);
  $('session-dialog').addEventListener('click', onDialogClick);
  setInterval(tick, 1000);
}
