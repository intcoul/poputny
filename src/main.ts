import { stationTrack } from './station-walk.ts';
import './style.css';
import { GameTimers } from './game-timers';
import { trainRouteSpeed, trainRouteCruiseSpeed } from './route';
import { cabinTeaPhase, canSkipTaxi, canSkipTrain, Journey, newGame, snapshot, clock, currentStop, nextStop, phase } from './game';
import type { FrameActivity, GameState } from './game';
import { createWorld } from './world';
import type { GameWorld, WorldPose } from './world-contract';
import { TrainAudio } from './audio';
import { TIMES, STOPS } from './content';
import type { PassengerAction } from './passenger-actions';
import { journeyHint, phoneApps, taxiPhoneStatus } from './journey-ui';

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const app = document.querySelector<HTMLDivElement>('#app')!;
const checkingStages = import.meta.env.DEV && new URLSearchParams(location.search).has('checkpoints');
const saveKey = checkingStages ? 'popotny-checkpoints-v1' : 'popotny-journey-v1';
const audio = new TrainAudio();
let journey = new Journey();
let world: GameWorld;
let playing = false;
let paused = false;
const timers = new GameTimers();
let frozenAnimations: Animation[] = [];
let actionInProgress: FrameActivity = null;
let sceneLoading = false;
let resumeWake = false;
let inspectingBoard = false;
let modal: 'none' | 'panel' = 'none';
let actions: Record<string, () => void> = {};
let actionNumber = 0;
let savedGame: (GameState & { worldPose?: WorldPose }) | null = null;
let saveWarning = false;
let captionTimer = 0;
let lastSave = 0;
let lastFrame = performance.now();
let focusedId: string | null = null;
let focusedLabel = '';
let phoneContext = '';
let guideChangedAt = 0;

app.innerHTML = '<div id="menu"></div><div id="overlay"></div><div id="journey-guide" class="journey-guide" hidden></div><div id="film-focus" class="film-hint" hidden></div><div id="film-reticle" hidden></div><div id="film-caption" class="film-toast" role="status" hidden></div><div id="first-controls" class="film-onboarding" hidden></div><div id="morning-eyes" hidden><div class="upper-eyelid"></div><div class="lower-eyelid"></div></div><div id="loading" class="loading" role="status">Ночь перед дорогой...</div>';
const menu = document.querySelector<HTMLDivElement>('#menu')!;
const overlay = document.querySelector<HTMLDivElement>('#overlay')!;
const focus = document.querySelector<HTMLDivElement>('#film-focus')!;
const reticle = document.querySelector<HTMLDivElement>('#film-reticle')!;
const caption = document.querySelector<HTMLDivElement>('#film-caption')!;
const onboarding = document.querySelector<HTMLDivElement>('#first-controls')!;
const morningEyes = document.querySelector<HTMLDivElement>('#morning-eyes')!;
const guide = document.querySelector<HTMLDivElement>('#journey-guide')!;

function escape(text: string | number) {
  return String(text).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

function paragraphs(text: string) {
  return text.split('\n\n').map(paragraph => `<p>${escape(paragraph)}</p>`).join('');
}

function button(label: string, action: () => void, className = 'choice', disabled = false) {
  const id = `action-${actionNumber++}`;
  actions[id] = action;
  return `<button class="${className}" data-action="${id}"${disabled ? ' disabled' : ''}>${escape(label)}</button>`;
}

function showCaption(text: string) {
  timers.cancel(captionTimer);
  caption.textContent = text;
  caption.hidden = false;
  captionTimer = timers.schedule(() => { caption.hidden = true; }, Math.min(11000, Math.max(4200, text.length * 42)));
}

function flushMessages() {
  if (sceneLoading || !journey.messages.length) return;
  const message = journey.dialogueMessages.at(-1);
  const taxiArrived = journey.messages.some(text => text.startsWith('Такси остановилось'));
  const announcement = journey.messages.filter(text => text.startsWith('Прибываем:') || text.startsWith('До отправления')).at(-1);
  journey.messages.length = 0;
  journey.dialogueMessages.length = 0;
  if (taxiArrived) showCaption(journey.state.flags.goingToBeach ? 'Алексей: «Приехали. Дверь справа».' : 'Алексей: «Приехали. Вокзал впереди. Откройте дверь справа».');
  else if (announcement) {
    audio.announce(announcement, journey.state.location === 'train');
    showCaption(announcement);
  }
  else if (message) {
    const quotes = [...message.matchAll(/«[^»]+»/g)].map(match => match[0]);
    showCaption(quotes.join(' '));
  }
}

let washingEyes: boolean | null = null;
function save() {
  // Never restore a player halfway into the sink.
  if (!playing || !journey.state.started || washingEyes !== null) return;
  try {
    const pose = world?.capturePose();
    // closePanel saved the starting pose before the camera left the compartment.
    if (actionInProgress && journey.state.location === 'train' && !pose) return;
    const savedState = { ...journey.state, seated: journey.state.seated && !inspectingBoard, worldPose: pose?.location === journey.state.location ? pose : undefined };
    localStorage.setItem(saveKey, JSON.stringify(savedState));
    savedGame = savedState;
  } catch {
    if (!saveWarning) {
      saveWarning = true;
      showCaption('Браузер не смог сохранить поездку. Игра продолжится, пока открыта эта вкладка.');
    }
  }
}

function readSave() {
  try {
    const value = localStorage.getItem(saveKey);
    if (!value) return;
    const state = JSON.parse(value) as GameState & { worldPose?: WorldPose };
    if ((state.version === 1 || state.version === 2) && state.started && typeof state.minute === 'number') savedGame = { ...new Journey(state).state, worldPose: state.worldPose };
  } catch {
    showCaption('Сохранение не удалось прочитать. Можно начать новую поездку.');
  }
}

function wake() {
  resumeWake = false;
  if (!journey.state.flags.awake) journey.wakeUp();
  void physicalAction('wake', () => journey.switchBedsideLamp());
}

function riseFromBed() {
  void physicalAction('rise', () => {
    journey.getOutOfBed();
    updateFocus();
    guide.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1100, easing: 'ease-in-out' });
    showFirstControls();
  });
}

function updateFocus() {
  const hint = journeyHint(journey.state, world?.getPlace());
  if (guide.textContent !== hint) { guide.textContent = hint; guideChangedAt = timers.now; }
  guide.hidden = !playing || paused || sceneLoading || !hint || !!overlay.querySelector('.film-dialogue');
  if (journey.state.location === 'train' && phase(journey.state) === 'travel' && journey.state.flags.luggageStowed && journey.state.flags.foundBerth && timers.now - guideChangedAt > 14000) guide.hidden = true;
  const waking = playing && journey.state.location === 'home' && !journey.state.flags.outOfBed;
  morningEyes.classList.toggle('washing', washingEyes !== null);
  morningEyes.hidden = !waking && washingEyes === null;
  morningEyes.classList.toggle('eyes-open', washingEyes === null ? !!journey.state.flags.awake : !washingEyes);
  if (washingEyes !== null || journey.state.location === 'taxi' && world?.isTransitioning()) guide.hidden = true;
  if (waking && !sceneLoading && !actionInProgress && modal === 'none') {
    focus.hidden = false; reticle.hidden = true;
    if (!journey.state.flags.awake) onboarding.hidden = true;
    const wakingHint = journey.state.flags.bedsideLampOn
      ? '<kbd>F</kbd><span>Встать с кровати</span>'
      : '<kbd>F</kbd><span>Открыть глаза</span>';
    if (focus.innerHTML !== wakingHint) {
      focus.innerHTML = wakingHint;
      if (journey.state.flags.bedsideLampOn) {
        focus.animate([{ opacity: 0 }, { opacity: 1 }], {
          delay: 120, duration: 1150, easing: 'ease-in-out', fill: 'backwards'
        });
      }
    }
    return;
  }
  if (journey.state.location === 'beach') { focus.hidden = reticle.hidden = true; return; }
  const flags = journey.state.flags;
  let label = focusedLabel;
  if (focusedId === 'taxi-radio') label = flags.radioOff ? 'Включить радио' : 'Выключить радио';
  if (focusedId === 'window-curtain') label = flags.curtainClosed ? 'Поднять штору' : 'Опустить штору';
  if (focusedId === 'bench') label = journey.state.seated ? 'Встать со скамьи' : 'Сесть на скамью';
  if (focusedId === 'home-taxi-door' && flags.taxiDoorOpen) label = 'Сесть на заднее сиденье';
  if (focusedId === 'conductor' && journey.state.missedTrain) label = 'Дежурная по станции';
  const actionHint = `${focusedId ? `<kbd>F</kbd><span>${escape(label)}</span>` : ''}${journey.state.seated ? `<kbd>Пробел</kbd><span>${inspectingBoard ? 'Отойти от табло' : 'Встать'}</span>` : ''}`;
  const platformHint = canSmokeOnPlatform() ? '<kbd>C</kbd><span>Достать сигарету</span>' : '';
  focus.hidden = sceneLoading || !!actionInProgress || !playing || modal !== 'none' || !actionHint && !platformHint;
  reticle.hidden = focus.hidden || !focusedId;
  if (focus.hidden) return;
  if (focus.innerHTML !== actionHint + platformHint) focus.innerHTML = actionHint + platformHint;
}

function setSceneLoading(loading: boolean) {
  sceneLoading = loading;
  const layer = document.querySelector('#scene-transition');
  if (loading) {
    if (!layer) {
      const cover = document.createElement('div');
      cover.id = 'scene-transition';
      app.append(cover);
    }
    onboarding.hidden = true;
  } else layer?.remove();
  world?.setActive(playing && modal === 'none' && !paused && !actionInProgress && !sceneLoading);
  updateFocus();
}

function closePanel() {
  overlay.innerHTML = '';
  modal = 'none';
  actions = {};
  world?.setActive(playing && !paused && !actionInProgress && !sceneLoading);
  updateFocus();
  save();
  canvas.focus();
}

function preparePanel(mode: 'panel' = 'panel') {
  modal = mode;
  actions = {};
  actionNumber = 0;
  focus.hidden = true;
  reticle.hidden = true;
  onboarding.hidden = true;
  guide.hidden = true;
  world?.setActive(false);
}

function panel(title: string, render: () => string, className = '', subtitle = '') {
  preparePanel();
  overlay.innerHTML = `<div class="modal-backdrop"><section class="panel ${className}" role="dialog" aria-modal="true" aria-label="${escape(title)}"><header class="panel-header">${subtitle ? `<div class="eyebrow">${escape(subtitle)}</div>` : ''}<h2>${escape(title)}</h2><button class="close" data-close aria-label="Закрыть">×</button></header><div class="panel-body">${render()}</div></section></div>`;
}

function film(speaker: string, text: string, options: { label: string; action: () => void }[], closeLabel = 'Закончить разговор') {
  preparePanel();
  overlay.innerHTML = `<section class="film-dialogue" role="dialog" aria-label="${escape(speaker)}"><div class="film-dialogue-inner"><div class="speaker-label">${escape(speaker)}</div><div class="spoken-line">${paragraphs(text)}</div><div class="dialogue-options">${options.map(option => button(option.label, option.action, '')).join('')}${button(closeLabel, closePanel, '')}</div></div></section>`;
}

function perform(action: () => boolean | void, sound: 'click' | 'door' | 'wash' = 'click') {
  const previousLocation = journey.state.location;
  const result = action();
  if (world && previousLocation !== journey.state.location) world.update(snapshot(journey.state), 0);
  const failure = result === false ? journey.messages.at(-1) : null;
  audio.play(sound);
  flushMessages();
  if (failure) showCaption(failure);
  save();
}

async function physicalAction(action: PassengerAction, commit: () => boolean | void) {
  if (actionInProgress || sceneLoading) return;
  closePanel();
  actionInProgress = 'physical';
  world.setActive(false);
  try {
    await world.playAction(action);
    perform(commit);
  } catch (error) {
    console.error(error);
    showCaption('Не удалось закончить действие. Можно попробовать ещё раз.');
  } finally {
    actionInProgress = null;
    world.setActive(playing && modal === 'none' && !paused && !sceneLoading);
  }
}

function smokingFlag() {
  const stop = currentStop(journey.state) ?? (journey.state.minute >= TIMES.arrival ? STOPS[STOPS.length - 1] : STOPS[0]);
  return `smokedAt:${stop.id}`;
}

function canSmokeOnPlatform() {
  return ['Перрон', 'Платформа 2', 'Платформа 3'].includes(world.getPlace()) && journey.state.flags.boarded && phase(journey.state) === 'stop' && !journey.state.flags[smokingFlag()];
}

async function smokeOnPlatform() {
  const flag = smokingFlag();
  if (!canSmokeOnPlatform()) return;
  journey.state.flags[flag] = true;
  save();
  document.body.classList.add('smoking');
  try { await physicalAction('smoke', () => {}); }
  finally { document.body.classList.remove('smoking'); }
}

function showFinaleTitles() {
  // Both animations share the game's pause/resume handling, including their delays.
  for (const [index, text] of ['конец путешествия', 'или новое начало?'].entries()) {
    const title = document.createElement('div');
    title.className = 'finale-title';
    title.textContent = text;
    title.style.animationDelay = index ? '4.6s' : '0s';
    title.style.animationDuration = index ? '4.6s' : '4.1s';
    title.addEventListener('animationend', () => title.remove(), { once: true });
    app.append(title);
  }
}

async function beachFinale() {
  if (actionInProgress || journey.state.flags.journeyComplete) return;
  actionInProgress = 'transition';
  // The beach shot starts as soon as the passenger is outside.
  world.setActive(false);
  world.update(snapshot(journey.state), 0);
  document.body.classList.add('beach-finale');
  try {
    await new Promise<void>(resolve => {
      const started = timers.now;
      const waitForScene = () => {
        if (!paused && (!sceneLoading || timers.now - started > 20000)) resolve();
        else window.requestAnimationFrame(waitForScene);
      };
      waitForScene();
    });
    if (!journey.state.seated) {
      await world.walkToSea();
      journey.state.seated = true;
    }
    save();
    await new Promise<void>(resolve => timers.schedule(resolve, 1600));
    document.body.classList.add('smoking');
    await world.playAction('smoke');
    journey.finishJourney();
    journey.messages.length = 0;
    audio.setBeachFinaleMusic(true);
    showFinaleTitles();
    save();
  } finally {
    document.body.classList.remove('smoking');
    actionInProgress = null;
    world.setActive(playing && modal === 'none' && !paused && !sceneLoading);
  }
}

const movementHint = '<kbd>W A S D</kbd> ходьба<br><kbd>← ↑ ↓ →</kbd> обзор стрелками или мышью с зажатой левой кнопкой<br><kbd>F</kbd> действие';
let controlsTimer: number;

function showFirstControls(hint = movementHint) {
  timers.cancel(controlsTimer);
  onboarding.innerHTML = hint;
  onboarding.hidden = false;
  for (const animation of onboarding.getAnimations()) animation.currentTime = 0;
  controlsTimer = timers.schedule(() => { onboarding.hidden = true; }, 14000);
}

function start(continued: boolean) {
  app.querySelectorAll('.finale-title').forEach(title => title.remove());
  timers.cancel(captionTimer);
  timers.cancel(controlsTimer);
  caption.hidden = true;
  onboarding.hidden = true;
  const resumePose = continued ? savedGame?.worldPose : undefined;
  journey = new Journey(continued && savedGame ? { ...savedGame } : newGame());
  resumeWake = journey.state.location === 'home' && !!journey.state.flags.awake && !journey.state.flags.bedsideLampOn && !journey.state.flags.outOfBed;
  // Older completed saves predate the seated flag on the beach.
  if (journey.state.location === 'beach' && journey.state.flags.journeyComplete) journey.state.seated = true;
  document.body.classList.toggle('beach-finale', journey.state.location === 'beach' && journey.state.seated);
  audio.setBeachFinaleMusic(!!journey.state.flags.journeyComplete);
  playing = true;
  resumeGame();
  audio.setPaused(false);
  inspectingBoard = false;
  menu.innerHTML = '';
  closePanel();
  if (!continued) journey.start();
  world.update(snapshot(journey.state), 0);
  world.goTo(journey.state.location === 'train' && journey.state.seated ? 'berth' : journey.state.location);
  const restoredPose = resumePose && world.restorePose(resumePose);
  if (!restoredPose && journey.state.seated && journey.state.location !== 'beach') world.setView(journey.state.sleepUntil !== null ? 'lie' : 'sit');
  if (journey.state.location === 'beach' && !journey.state.flags.journeyComplete) timers.schedule(() => { void beachFinale(); }, 0);
  void audio.start().catch(() => showCaption('Звук недоступен. Поездка продолжится без звука.'));
  flushMessages();
  save();
}

function showMenu() {
  app.querySelectorAll('.finale-title').forEach(title => title.remove());
  document.body.classList.remove('beach-finale');
  audio.stopSpeech();
  playing = false;
  resumeGame();
  audio.setPaused(true);
  modal = 'none';
  overlay.innerHTML = '';
  focus.hidden = true;
  reticle.hidden = true;
  onboarding.hidden = true;
  guide.hidden = true;
  world?.setActive(false);
  menu.innerHTML = `<section class="start-screen"><div class="brand">ПОЕЗД № 028</div><div class="start-copy"><h1>Попутный</h1><div class="start-actions">${savedGame ? '<button class="primary" data-menu="continue">Продолжить поездку</button>' : ''}<button class="${savedGame ? 'secondary' : 'primary'}" data-menu="new">${savedGame ? 'Начать заново' : 'Отправиться в путь'}</button></div></div><footer class="start-footer"><div><strong>Лесногорск — Белогорье</strong>${clock(TIMES.departure)} · вагон 07 · место 9</div></footer></section>`;
}

// Keep the current phone, dialogue or cutscene intact underneath the pause menu.
const pauseMenu = document.createElement('dialog');
pauseMenu.className = 'film-pause';
pauseMenu.setAttribute('aria-label', 'Пауза');
pauseMenu.innerHTML = '<header class="panel-header"><h2>Пауза</h2><button class="close" aria-label="Закрыть">×</button></header><div class="panel-body"><div class="actions"><button class="primary" autofocus>Вернуться в поездку</button><button class="secondary">Сохранить и выйти в меню</button></div></div>';
document.body.append(pauseMenu);
const exitButton = pauseMenu.querySelector<HTMLButtonElement>('.secondary')!;
exitButton.onclick = () => { save(); showMenu(); };
pauseMenu.querySelectorAll<HTMLButtonElement>('.primary, .close').forEach(button => button.onclick = resumeGame);
pauseMenu.oncancel = event => { event.preventDefault(); resumeGame(); };

function pause() {
  if (!playing || paused) return;
  paused = true;
  audio.setPaused(true);
  world.setActive(false);
  world.setPaused(true);
  frozenAnimations = document.getAnimations().filter(animation => animation.playState === 'running');
  for (const animation of frozenAnimations) animation.pause();
  // A running action has a pending commit and cannot be abandoned halfway.
  exitButton.hidden = !!actionInProgress || sceneLoading;
  pauseMenu.showModal();
}

function resumeGame() {
  if (!paused) return;
  paused = false;
  pauseMenu.close();
  for (const animation of frozenAnimations) animation.play();
  frozenAnimations = [];
  lastFrame = performance.now();
  world.setPaused(false);
  audio.setPaused(!playing);
  world.setActive(playing && modal === 'none' && !actionInProgress && !sceneLoading);
  if (playing && modal === 'none') canvas.focus();
}

function phonePanel(title: string, render: () => string, home = false) {
  preparePanel();
  const back = home ? '' : button('‹', showPhone, 'phone-back');
  const time = home ? '' : `<time class="phone-clock">${clock(journey.state.minute)}</time>`;
  overlay.innerHTML = `<div class="modal-backdrop phone-backdrop">
    <section class="panel phone-panel" role="dialog" aria-modal="true" aria-label="${escape(title)}">
      <header class="panel-header">${time}${back}<h2>${escape(title)}</h2>
        <button class="close" data-close aria-label="Закрыть телефон">×</button>
      </header>
      <div class="panel-body" tabindex="0">${render()}</div>
    </section>
  </div>`;
  overlay.querySelector('.phone-back')?.setAttribute('aria-label', 'Назад к телефону');
}

function showTicket() {
  phonePanel('Ваш билет', () => `<div class="ticket"><div class="eyebrow">Пассажирский поезд № 028</div><div class="ticket-route">Лесногорск<br>Белогорье</div><div class="ticket-grid"><div><small>Отправление</small><strong>${clock(TIMES.departure)}</strong></div><div><small>Прибытие</small><strong>${clock(TIMES.arrival)} · этой ночью</strong></div><div><small>Вагон</small><strong>07 · купейный</strong></div><div><small>Место</small><strong>9 · нижняя полка</strong></div></div></div><p>В Лесногорске посадка с ${clock(TIMES.boarding)} на пути 1 у здания вокзала. Ваше купе третье слева. Приготовьте паспорт и билет.</p>${phase(journey.state) === 'arrived' ? '<p>Вы приехали в Белогорье. Не забудьте зарядку, документы и дорожные воспоминания.</p>' : ''}`);
}

function showSchedule() {
  phonePanel('Расписание', () => `<p class="muted">Поезд № 028</p>${STOPS.map(stop => `<div data-stop="${stop.id}" class="route-stop ${currentStop(journey.state)?.id === stop.id ? 'current' : ''}"><strong>${escape(stop.name)} · путь ${stationTrack(stop.name)}</strong><div class="station-time">${clock(stop.arrival)}${stop.departure > stop.arrival ? ` — ${clock(stop.departure)}` : ''}</div><p>${escape(stop.description)}</p></div>`).join('')}`);
}

function skipRide() {
  void passTime(() => journey.state.location === 'taxi' ? journey.skipTaxiRide() : journey.skipToNextStop(), 'skip');
}

async function passTime(action: () => boolean | void, mode: 'wait' | 'skip' | 'departure' = 'wait') {
  if (actionInProgress || sceneLoading) return;
  closePanel();
  actionInProgress = 'transition';
  world.setActive(false);
  const transition = document.createElement('div');
  transition.className = 'journey-cut';
  app.append(transition);
  try {
    await transition.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, fill: 'forwards' }).finished;
    // Leaving the courtyard is a camera cut, with no clock jump or UI click.
    if (mode === 'departure') action();
    else perform(action);
    if (mode !== 'wait') {
      await world.prepareRide(snapshot(journey.state));
      actionInProgress = 'revealing';
      await transition.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, fill: 'forwards' }).finished;
    } else {
      await transition.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0, offset: 1 }], { duration: 1300, fill: 'forwards' }).finished;
    }
  } finally {
    transition.remove();
    actionInProgress = null;
    world.setActive(playing && modal === 'none' && !paused && !sceneLoading);
  }
}

function travelChoice() {
  const state = journey.state;
  if (state.missedTrain) return { label: state.flags.boarded ? 'Продолжить поездку со следующей станции' : `Повторить посадку с ${clock(TIMES.boarding)}`, action: recoverTrain };
  if (canSkipTaxi(state)) return { label: state.flags.goingToBeach ? 'Пропустить дорогу' : 'Пропустить дорогу до вокзала', action: skipRide };
  if (canSkipTrain(state)) return { label: `Пропустить дорогу до станции ${nextStop(state).name}`, action: skipRide };
  const stop = currentStop(state);
  if (state.location === 'train' && stop && stop.departure > state.minute) return { label: `Дождаться отправления в ${clock(stop.departure)}`, action: () => { void passTime(() => journey.wait(Math.max(0, stop.departure - state.minute))); } };
  if (state.location === 'station' && state.seated && !inspectingBoard && !state.flags.boarded && state.minute < TIMES.boarding) return { label: 'Подождать до начала посадки', action: () => { void passTime(() => journey.wait(TIMES.boarding - state.minute)); } };
  return null;
}

function phoneState() {
  return [travelChoice()?.label, ...phoneApps(journey.state), journey.state.flags.taxi, journey.state.flags.returnTaxiOrdered, snapshot(journey.state).taxiStatus].join(':');
}

function showPhone() {
  if (!journey.state.flags.phoneTaken) {
    showCaption('Телефон лежит на тумбочке у кровати.');
    return;
  }
  phoneContext = phoneState();
  phonePanel('Телефон', () => {
    const state = journey.state;
    const apps = phoneApps(state);
    const travel = travelChoice();
    const outsideFinalStation = state.location === 'station' && state.flags.leftFinalStation;
    const ride = outsideFinalStation ? `<div class="taxi-card"><strong>Такси</strong><p id="taxi-phone-status">${escape(taxiPhoneStatus(state))}</p>${state.flags.returnTaxiOrdered ? '' : button('Вызвать такси · 450 ₽', () => { perform(() => journey.callReturnTaxi()); showPhone(); }, 'primary')}</div>` : apps.includes('taxi') ? `<div class="taxi-card"><strong>Такси · ${state.flags.goingToBeach ? 'по городу' : 'до вокзала'}</strong><p id="taxi-phone-status">${escape(taxiPhoneStatus(state))}</p>${state.flags.taxi ? '<small>Алексей · серебристый седан</small>' : button('Вызвать такси · 450 ₽', () => { perform(() => journey.callTaxi()); showPhone(); }, 'primary')}</div>` : '';
    return `<div class="phone-time">${clock(state.minute)}</div>${ride}<div class="actions">${travel ? button(travel.label, travel.action, 'primary') : ''}${apps.includes('ticket') ? button('Билет · вагон 07, место 9', showTicket, 'secondary') : ''}${apps.includes('schedule') ? button('Расписание поезда', showSchedule, 'secondary') : ''}</div>`;
  }, true);
}


function showArrival() {
  perform(() => journey.leaveFinalStation(), 'door');
}


function presentDocuments() {
  if (journey.state.missedTrain) { showConductor(); return; }
  if (!journey.state.flags.security || journey.state.minute < TIMES.boarding) {
    perform(() => journey.checkDocuments());
    closePanel();
    return;
  }
  if (!journey.state.flags.passport) void physicalAction('documents', () => journey.checkDocuments());
}

function boardTrain() {
  if (journey.canBoard()) {
    world.openTrainDoor();
    audio.play('door');
    closePanel();
  } else perform(() => journey.board());
}

function recoverTrain() {
  void passTime(() => {
    journey.catchTrain();
    if (journey.state.location === 'train') world.enterTrain();
    else world.enterStation();
  });
}

function showConductor() {
  if (journey.state.missedTrain) {
    const firstBoarding = !journey.state.flags.boarded;
    film('Поезд отправился', firstBoarding ? 'Можно вернуться к началу посадки и попробовать снова.' : 'Можно продолжить поездку со следующей станции.', [{ label: firstBoarding ? `Повторить посадку с ${clock(TIMES.boarding)}` : 'Продолжить поездку', action: recoverTrain }]);
    return;
  }
  if (journey.state.location === 'station' && !journey.state.flags.boarded) presentDocuments();
}

function sit(view: 'sit' | 'lie' | 'upper') {
  closePanel();
  if (!world.setView(view)) return;
  journey.state.seated = true;
  journey.state.flags.restaurantSeat = view === 'sit' && world.getPlace() === 'Вагон-ресторан';
  closePanel();
}

function stand() {
  if (!world.setView('walk')) return;
  inspectingBoard = false;
  journey.state.seated = false;
  journey.state.sleepUntil = null;
  journey.state.flags.restaurantSeat = false;
  closePanel();
}

function showBerth() {
  journey.state.flags.foundBerth = true;
  film('Ваша полка · место 9', 'Нижняя полка у окна', [
    { label: 'Сесть у окна', action: () => sit('sit') },
    { label: 'Лечь и смотреть в окно', action: () => sit('lie') },
    { label: 'Лечь на верхнюю полку', action: () => sit('upper') },
  ], 'Отойти от полки');
}

function showWindow() {
  const stop = currentStop(journey.state);
  const next = nextStop(journey.state);
  const destination = phase(journey.state) === 'arrived' ? 'Белогорье · конечная станция' : stop ? `${stop.name} · стоянка до ${clock(stop.departure)}` : `${next.name} · прибытие ${clock(next.arrival)}`;
  film('У окна', destination, [
    { label: 'Сесть и смотреть', action: () => sit('sit') },
    ...(world.getPlace() === 'Купе 9–12' ? [{ label: 'Лечь на нижнюю полку', action: () => sit('lie') }, { label: 'Лечь на верхнюю полку', action: () => sit('upper') }] : []),
  ], 'Отойти от окна');
}

function mainInteraction(id: string | null): boolean {
  if (!id) return false;
  if (id === 'stow-luggage') return journey.state.location === 'train' && phase(journey.state) !== 'arrived' && !journey.state.flags.luggageStowed;
  if (id === 'luggage') return phase(journey.state) === 'arrived' && !!journey.state.flags.luggageStowed;
  if (id === 'board') return journey.state.location === 'station';
  if (id === 'conductor' || id === 'platform') return journey.state.location === 'station' && (!journey.state.flags.boarded || journey.state.missedTrain);
  return id.startsWith('ceiling-light-') || id.startsWith('vestibule-') || id.startsWith('compartment-door-') || ['home-bathroom-door', 'home-wardrobe-door', 'home-clothes', 'home-sink', 'home-bedside-lamp', 'reading-light', 'opposite-light', 'cabin-tea', 'brew-tea', 'berth-blanket', 'window-curtain', 'home-passport', 'home-bag', 'home-phone', 'train-phone', 'home-door', 'building-door', 'home-taxi-door', 'home-taxi-seat', 'taxi-door', 'return-taxi-door', 'taxi-cabin-light', 'taxi-radio', 'security', 'security-drop', 'security-pickup', 'platform', 'train-door', 'upper-berth', 'berth', 'seat', 'window', 'table', 'restaurant-seat', 'journey-exit', 'bench'].includes(id);
}

function interact(id: string) {
  if (!playing || modal !== 'none' || actionInProgress || sceneLoading || !mainInteraction(id)) return;
  if (id === 'home-bedside-lamp') { perform(() => journey.switchBedsideLamp()); return; }
  if (id === 'home-bathroom-door') { perform(() => journey.openBathroomDoor(), 'door'); return; }
  if (id === 'home-wardrobe-door') { perform(() => journey.openWardrobeDoor(), 'door'); return; }
  if (id === 'home-sink') { void physicalAction('wash', () => journey.washAtHome()); return; }
  if (id === 'home-clothes') { void physicalAction('dress', () => journey.getDressed()); return; }
  if (id.startsWith('ceiling-light-')) {
    perform(() => {
      const lights = journey.state.cabinLights;
      lights[id] = lights[id] === false;
    });
    return;
  }
  if (id === 'reading-light' || id === 'opposite-light') {
    const key = id === 'reading-light' ? 'readingLightOn' : 'oppositeLightOn';
    perform(() => { journey.state.flags[key] = journey.state.flags[key] === false; });
    return;
  }
  if (id === 'cabin-tea' && cabinTeaPhase(journey.state) === 'ready') { void physicalAction('drink', () => journey.drinkCabinTea()); return; }
  if (id === 'brew-tea' && journey.state.flags.luggageStowed && cabinTeaPhase(journey.state) === 'refill') {
    void physicalAction('brew-tea', () => journey.brewCabinTea());
    return;
  }
  if (id === 'berth-blanket') { perform(() => { journey.state.flags.blanketOpen = !journey.state.flags.blanketOpen; }); return; }
  if (id === 'window-curtain') { perform(() => { journey.state.flags.curtainClosed = !journey.state.flags.curtainClosed; }); return; }
  if (id === 'home-passport') { void physicalAction('documents', () => { journey.state.flags.documents = true; }); return; }
  if (id === 'home-bag') { void physicalAction('bag', () => { journey.state.flags.packed = true; }); return; }
  if (id === 'home-phone') {
    if (!journey.state.flags.phoneTaken) void physicalAction('phone', () => journey.takePhone());
    return;
  }
  if (id === 'train-phone') { showPhone(); return; }
  if (id === 'home-door') { perform(() => journey.openApartmentDoor(), 'door'); return; }
  if (id === 'building-door') { perform(() => journey.openBuildingDoor(), 'door'); return; }
  if (id === 'home-taxi-door') { perform(() => journey.state.flags.taxiDoorOpen ? journey.startTaxi() : journey.openTaxiDoor(), 'door'); return; }
  if (id === 'taxi-door') {
    perform(() => journey.openTaxiDoor(), 'door');
    return;
  }
  if (id === 'return-taxi-door') { perform(() => journey.state.flags.returnTaxiDoorOpen ? journey.boardReturnTaxi() : journey.openReturnTaxiDoor(), 'door'); return; }
  if (id === 'taxi-cabin-light') { perform(() => { journey.state.flags.taxiCabinLightOn = !journey.state.flags.taxiCabinLightOn; }); return; }
  if (id === 'home-taxi-seat') { perform(() => journey.startTaxi(), 'door'); return; }
  if (id === 'taxi-radio') { perform(() => { journey.state.flags.radioOff = !journey.state.flags.radioOff; }); return; }
  if (id.startsWith('vestibule-')) { world.toggleVestibuleDoor(id); audio.play('door'); save(); return; }
  if (id.startsWith('compartment-door-')) { world.toggleCabinDoor(id); audio.play('door'); return; }
  if (id === 'security') {
    const speech = journey.state.flags.security ? 'Всё в порядке. Проходите' : 'Сумку на ленту справа, пожалуйста';
    showCaption(`Сотрудник досмотра: «${speech}».`);
    return;
  }
  if (id === 'security-drop') { void physicalAction('place-bag', () => journey.scanBaggage()); return; }
  if (id === 'security-pickup') {
    if (journey.state.securitySeconds < 8 || !journey.state.securityGatePassed) { perform(() => journey.takeBaggage()); return; }
    void physicalAction('collect-bag', () => journey.takeBaggage());
    return;
  }
  if (id === 'board') {
    journey.readBoard(); flushMessages();
    inspectingBoard = true;
    journey.state.seated = true;
    world.inspectBoard();
    closePanel();
    return;
  }
  if (id === 'conductor' || id === 'platform') { showConductor(); return; }
  if (id === 'train-door') {
    if (journey.state.location === 'station') boardTrain();
    else if (journey.canLeave()) { world.openTrainDoor(); audio.play('door'); }
    else perform(() => journey.leave(), 'door');
    return;
  }
  if (id === 'upper-berth') { sit('upper'); return; }
  if (id === 'berth') { showBerth(); return; }
  if (id === 'seat' || id === 'restaurant-seat') { sit('sit'); return; }

  if (id === 'window') { showWindow(); return; }
  if (id === 'table' && world.getPlace() === 'Купе 9–12') { showBerth(); return; }
  if (id === 'table') { sit('sit'); return; }
  if (id === 'stow-luggage') { void physicalAction('stow-luggage', () => journey.stowLuggage()); return; }
  if (id === 'luggage') {
    if (phase(journey.state) === 'arrived' && journey.state.flags.luggageStowed) void physicalAction('collect-luggage', () => journey.collectLuggage());
    return;
  }

  if (id === 'journey-exit') { showArrival(); return; }

  if (id === 'bench') { if (journey.state.seated) stand(); else sit('sit'); return; }
}

overlay.addEventListener('click', event => {
  if (sceneLoading) return;
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!target) return;
  if (target.hasAttribute('data-close')) { closePanel(); return; }
  const action = actions[target.dataset.action ?? ''];
  if (!action) return;
  audio.play('click');
  try { action(); } catch (error) { console.error(error); showCaption('Не удалось выполнить действие. Можно закрыть окно и попробовать ещё раз.'); }
});

menu.addEventListener('click', event => {
  if (sceneLoading) return;
  const choice = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-menu]')?.dataset.menu;
  if (choice === 'continue') start(true);
  if (choice === 'new') {
    if (savedGame) film('Новая поездка', 'Текущее сохранение будет заменено, когда начнётся новое путешествие.', [{ label: 'Начать новую поездку', action: () => start(false) }], 'Отмена');
    else start(false);
  }
});

window.addEventListener('keydown', event => {
  if (paused) {
    if (event.code === 'Escape' && !event.repeat) { event.preventDefault(); resumeGame(); }
    event.stopImmediatePropagation();
    return;
  }
  if (playing && event.code === 'Escape' && !event.repeat && (actionInProgress || sceneLoading)) {
    event.preventDefault();
    pause();
    return;
  }
  if (!playing || sceneLoading || event.repeat || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (document.body.classList.contains('smoking') && (event.code === 'Escape' || event.code === 'Space')) { event.preventDefault(); world.stopAction(); return; }
  if (actionInProgress) return;
  if (event.code === 'KeyC' && modal === 'none' && canSmokeOnPlatform()) { event.preventDefault(); void smokeOnPlatform(); return; }
  if (event.code === 'Escape') { event.preventDefault(); if (inspectingBoard && modal === 'none') { stand(); return; } if (modal !== 'none') closePanel(); else pause(); return; }
  if (modal !== 'none') return;
  if (journey.state.location === 'beach') {
    if (event.code === 'Tab') event.preventDefault();
    return;
  }
  if (journey.state.location === 'home' && !journey.state.flags.outOfBed) {
    if (event.code === 'KeyF') {
      event.preventDefault(); event.stopImmediatePropagation();
      if (journey.state.flags.bedsideLampOn) riseFromBed();
      else wake();
    }
    return;
  }
  if ((event.code === 'Space' || event.code === 'KeyF' && !focusedId) && journey.state.seated) { event.preventDefault(); event.stopImmediatePropagation(); stand(); return; }
  if (event.code === 'Tab') { event.preventDefault(); if (!world.isTransitioning()) showPhone(); }
}, true);

window.addEventListener('beforeunload', save);
function pauseOnLeave() {
  if (!playing || paused) return;
  save();
  pause();
}
window.addEventListener('blur', pauseOnLeave);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseOnLeave(); });

function frame(now: number) {
  if (paused) { requestAnimationFrame(frame); return; }
  const elapsedSeconds = Math.max(0, Math.min(5, (now - lastFrame) / 1000));
  const seconds = Math.min(0.1, elapsedSeconds);
  lastFrame = now;
  timers.advance(elapsedSeconds * 1000);
  if (world) {
    if (playing) {
      if (!sceneLoading && !world.isTransitioning()) {
        if (resumeWake && modal === 'none') wake();
        journey.advanceFrame(elapsedSeconds, actionInProgress);
      }
      const state = snapshot(journey.state);
      world.update(state, sceneLoading ? 0 : seconds);
      const subpageClock = overlay.querySelector('.phone-clock');
      if (subpageClock && subpageClock.textContent !== clock(journey.state.minute)) {
        subpageClock.textContent = clock(journey.state.minute);
        const stop = currentStop(journey.state);
        overlay.querySelectorAll<HTMLElement>('[data-stop]').forEach(row => row.classList.toggle('current', row.dataset.stop === stop?.id));
      }
      const phoneTime = document.querySelector('.phone-time');
      if (phoneTime) {
        if (phoneContext !== phoneState()) showPhone();
        else {
          const time = clock(journey.state.minute);
          if (phoneTime.textContent !== time) phoneTime.textContent = time;
          const taxiStatus = document.querySelector('#taxi-phone-status');
          const status = taxiPhoneStatus(journey.state);
          if (taxiStatus && taxiStatus.textContent !== status) taxiStatus.textContent = status;
        }
      }
      audio.setEnvironment(state.location, state.homeArea);
      audio.setRadioEnabled(!journey.state.flags.radioOff);
      audio.update(state.moving, state.location !== 'station' || world.getPlace() === 'Зал вокзала', state.weather === 'snow', state.location === 'taxi' ? world.getTaxiSpeedKmh() : trainRouteSpeed(state.minute) / trainRouteCruiseSpeed, world.getExteriorTaxi(),
        sceneLoading || actionInProgress === 'transition' ? null : world.getPassingTrainMix());
      if (import.meta.env.DEV && checkingStages) {
        canvas.dataset.gameMinute = journey.state.minute.toFixed(2);
        canvas.dataset.gameLocation = journey.state.location;
        canvas.dataset.speech = JSON.stringify(audio.getSpeechStatus());
      }
      flushMessages();
      updateFocus();
      if (now - lastSave > 15000) { lastSave = now; save(); }
    } else {
      const preview = newGame();
      preview.location = 'station';
      preview.minute = TIMES.stationArrival;
      world.update(snapshot(preview), sceneLoading ? 0 : seconds);
      audio.setEnvironment('station');
      audio.update(false, false, false, 1);
    }
  }
  requestAnimationFrame(frame);
}

async function initialize() {
  readSave();
  try {
    world = await createWorld(canvas, {
      loading: stage => { document.querySelector('#loading')!.textContent = stage; },
      sceneLoading: setSceneLoading,
      leaveCourtyard: enterStreet => { void passTime(enterStreet, 'departure'); },
      interact,
      focus: (id, label) => { focusedId = mainInteraction(id) ? id : null; focusedLabel = focusedId ? label : ''; updateFocus(); },
      moved: place => {
        if (place === 'Подземный переход') audio.hearTrainOverhead();
        if (place !== 'Купе 9–12' || journey.state.flags.foundBerth) return;
        journey.state.flags.foundBerth = true;
      },
      homeAreaChanged: area => {
        if (journey.reachHomeArea(area) && area === 'courtyard' && !journey.state.flags.sprintHintShown) {
          journey.state.flags.sprintHintShown = true;
          showFirstControls('<kbd>Shift</kbd> ускорение');
        }
      },
      homePosition: (x, z, floor) => { if (journey.followHomeDoors(x, z, floor)) audio.play('door'); },
      crossedTrainDoor: direction => {
        const crossed = direction === 'board' ? journey.board() : journey.leave();
        if (crossed) { audio.play('door'); queueMicrotask(save); }
        return crossed;
      },
      swallowed: () => audio.play('sip'),
      pouringTea: () => audio.play('pour'),
      waterStarted: () => audio.play('wash'),
      washingEyes: (closed, squint) => {
        washingEyes = closed;
        morningEyes.classList.toggle('drying', squint > 0);
        morningEyes.style.setProperty('--squint', String(squint));
      },
      stepped: surface => { audio.playStep(surface, world.getPlace() === 'Подземный переход'); },
      seatRefused: message => { showCaption(message); },
      passedSecurityGate: () => { journey.passSecurityGate(); },
      exitedTaxi: () => {
        const beach = !!journey.state.flags.goingToBeach;
        const exited = beach ? journey.arriveBeach() : journey.exitTaxi();
        if (exited) {
          timers.cancel(captionTimer);
          caption.hidden = true;
          queueMicrotask(save);
          if (beach) timers.schedule(() => { void beachFinale(); }, 0);
        }
        return exited;
      },
    });
    world.setActive(false);
    document.querySelector('#loading')?.remove();
    showMenu();
    if (import.meta.env.DEV && checkingStages) {
      const { installCheckpoints } = await import('./dev-checkpoints');
      installCheckpoints((state, place) => {
        savedGame = state;
        start(true);
        world.goTo(place);
      });
    }
    requestAnimationFrame(frame);
  } catch (error) {
    console.error(error);
    document.querySelector('#loading')?.remove();
    app.innerHTML = '<section class="start-screen"><div class="start-copy"><h1>Попутный</h1><p class="intro">Не удалось открыть 3D-сцену. Проверьте, включено ли аппаратное ускорение в браузере, и перезагрузите страницу.</p><button class="primary" id="reload">Попробовать ещё раз</button></div></section>';
    document.querySelector('#reload')?.addEventListener('click', () => location.reload());
  }
}

void initialize();
