import { stationTrack } from './station-walk.ts';
import { STOPS, GOODS, QUESTS, EVENTS, TIMES } from './content.ts';
import { trainRouteBiome } from './route.ts';
import { taxiRideSeconds, TAXI_ARRIVAL_SECONDS } from './taxi-parking.ts';
import type { HomeArea, TaxiStatus, WorldSnapshot } from './world-contract.ts';

export type FrameActivity = 'physical' | 'transition' | 'revealing' | null;

const cabinTeaDelay = 10;
const approachSeconds = 5;
const taxiSkipTarget = taxiRideSeconds - approachSeconds;
export const trainClockRate = 17;
const trainSkipTarget = (state: GameState) => nextStop(state).arrival - approachSeconds * trainClockRate / 60;

export function cabinTeaPhase(state: GameState): WorldSnapshot['cabinTeaPhase'] {
  const waiting = state.cabinTeaSecondsLeft > 1e-9;
  if (state.flags.cabinTeaDrunk) return waiting ? 'empty' : 'refill';
  return waiting ? 'steeping' : 'ready';
}

export function canSkipTrain(state: GameState) {
  return state.started && !state.missedTrain && state.location === 'train' && phase(state) === 'travel'
    && trainSkipTarget(state) - state.minute > 1e-9;
}

export function canSkipTaxi(state: GameState) {
  return state.started && !state.missedTrain && state.location === 'taxi' && state.taxiSeconds < taxiSkipTarget;
}

export type LogEntry = { minute: number; text: string };
export type Photo = { id: string; image: string; minute: number; label?: string };
export type Postcard = { station: string; text: string };
export type GameState = {
  version: number;
  started: boolean;
  minute: number;
  location: 'home' | 'taxi' | 'station' | 'train' | 'beach';
  homeArea: HomeArea;
  taxiArrivalSeconds: number;
  returnTaxiArrivalSeconds: number;
  taxiSeconds: number;
  securitySeconds: number;
  securityGatePassed: boolean;
  speed: number;
  money: number;
  hunger: number;
  energy: number;
  comfort: number;
  bladder: number;
  mood: number;
  inventory: Record<string, number>;
  flags: Record<string, boolean>;
  cabinLights: Record<string, boolean>;
  activeQuests: string[];
  completedQuests: string[];
  relationships: Record<string, number>;
  topics: string[];
  stamps: string[];
  souvenirs: string[];
  photos: Photo[];
  seenEvents: string[];
  log: LogEntry[];
  eventId: string | null;
  cabinTeaSecondsLeft: number;
  teaDeliveryAt: number | null;
  noodlesReadyAt: number | null;
  sleepUntil: number | null;
  missedTrain: boolean;
  bookPage: number;
  postcards: number;
  postcardDraft: Postcard | null;
  postedCards: Postcard[];
  cardWins: number;
  seated: boolean;
};

export function newGame(): GameState {
  return {
    version: 2, started: false, minute: TIMES.homeStart, location: 'home', homeArea: 'apartment', taxiArrivalSeconds: 0, returnTaxiArrivalSeconds: 0, taxiSeconds: 0, speed: 1,
    securitySeconds: 0, securityGatePassed: false,
    money: 4200, hunger: 78, energy: 82, comfort: 76, bladder: 88, mood: 72,
    inventory: { water: 1 },
    cabinLights: {},
    flags: { luggageStowed: false, awake: false, outOfBed: false, phoneTaken: false, bedsideLampOn: false, bathroomDoorOpen: false, wardrobeDoorOpen: false, homeWashed: false, dressed: false, readingLightOn: true, oppositeLightOn: true, taxiCabinLightOn: false, blanketOpen: false, cabinTeaDrunk: false },
    activeQuests: [], completedQuests: [],
    relationships: {}, topics: [], stamps: [], souvenirs: [], photos: [], seenEvents: [],
    log: [], eventId: null, cabinTeaSecondsLeft: 0, teaDeliveryAt: null, noodlesReadyAt: null, sleepUntil: null,
    missedTrain: false, bookPage: 0, postcards: 0, postcardDraft: null, postedCards: [], cardWins: 0, seated: false
  };
}

export function clock(minute: number): string {
  const rounded = Math.floor(minute) % 1440;
  return `${Math.floor(rounded / 60).toString().padStart(2, '0')}:${(rounded % 60).toString().padStart(2, '0')}`;
}

export function currentStop(state: GameState) {
  return STOPS.find(stop => state.minute >= stop.arrival && state.minute < stop.departure);
}

export function nextStop(state: GameState) {
  return STOPS.find(stop => stop.arrival > state.minute) ?? STOPS[STOPS.length - 1];
}

function platformStop(state: GameState) {
  if (state.location !== 'station') return undefined;
  if (!state.flags.boarded) return STOPS[0];
  if (state.missedTrain) return STOPS.find(stop => stop.departure === state.minute);
  return currentStop(state) ?? (state.minute >= TIMES.arrival ? STOPS[STOPS.length - 1] : undefined);
}

export function phase(state: GameState): WorldSnapshot['phase'] {
  if (state.location === 'home') return 'home';
  if (state.location === 'taxi') return 'taxi';
  if (state.location === 'beach') return 'arrived';
  if (state.missedTrain) return 'travel';
  if (state.minute >= TIMES.arrival) return 'arrived';
  if (state.minute < TIMES.boarding) return 'station';
  if (state.minute < TIMES.departure) return 'boarding';
  return currentStop(state) ? 'stop' : 'travel';
}

export function biome(state: GameState): string {
  if (state.location === 'beach') return 'beach';
  const minute = state.minute;
  if (state.location === 'station' || currentStop(state) || minute >= TIMES.arrival) return 'station';
  return trainRouteBiome(minute);
}

export function snapshot(state: GameState): WorldSnapshot {
  const journeyPhase = phase(state);
  const stop = state.flags.boarded ? platformStop(state) ?? currentStop(state) : STOPS[0];
  let taxiStatus: TaxiStatus = 'uncalled';
  if (state.flags.taxi) taxiStatus = state.taxiArrivalSeconds < TAXI_ARRIVAL_SECONDS ? 'approaching' : 'waiting';
  if (state.location === 'taxi') taxiStatus = state.taxiSeconds < taxiRideSeconds ? 'driving' : 'stopped';
  if (state.flags.taxi && (state.location === 'station' || state.location === 'train')) taxiStatus = 'finished';
  return {
    minute: state.minute, phase: journeyPhase, location: state.location, biome: state.missedTrain ? 'station' : biome(state),
    stationName: (stop ?? nextStop(state)).name,
    moving: !state.missedTrain && (journeyPhase === 'travel' || taxiStatus === 'driving'), bedding: !!state.flags.bedding,
    homeArea: state.homeArea,
    awake: !!state.flags.awake,
    outOfBed: !!state.flags.outOfBed,
    phoneTaken: !!state.flags.phoneTaken,
    bedsideLampOn: !!state.flags.bedsideLampOn,
    taxiCabinLightOn: !!state.flags.taxiCabinLightOn,
    blanketOpen: !!state.flags.blanketOpen,
    cabinTeaDrunk: !!state.flags.cabinTeaDrunk,
    cabinTeaPhase: cabinTeaPhase(state),
    cabinTeaSteepProgress: state.flags.cabinTeaDrunk ? 0 : Math.min(1, Math.max(0, 1 - state.cabinTeaSecondsLeft / cabinTeaDelay)),
    goingToBeach: !!state.flags.goingToBeach,
    returnTaxiDoorOpen: !!state.flags.returnTaxiDoorOpen,
    returnTaxiArrivalProgress: Math.min(1, state.returnTaxiArrivalSeconds / TAXI_ARRIVAL_SECONDS),
    leftFinalStation: !!state.flags.leftFinalStation,
    atBeach: !!state.flags.atBeach,
    bathroomDoorOpen: !!state.flags.bathroomDoorOpen,
    wardrobeDoorOpen: !!state.flags.wardrobeDoorOpen,
    homeWashed: !!state.flags.homeWashed,
    dressed: !!state.flags.dressed,
    apartmentDoorOpen: !!state.flags.apartmentDoorOpen,
    buildingDoorOpen: !!state.flags.buildingDoorOpen,
    taxiDoorOpen: !!state.flags.taxiDoorOpen,
    taxiStatus, taxiArrivalProgress: Math.min(1, state.taxiArrivalSeconds / TAXI_ARRIVAL_SECONDS), taxiRideProgress: Math.min(1, state.taxiSeconds / taxiRideSeconds),
    taxiRemainingSeconds: Math.ceil(Math.max(0, taxiRideSeconds - state.taxiSeconds)),
    taxiArrivalRemainingSeconds: Math.ceil(Math.max(0, TAXI_ARRIVAL_SECONDS - state.taxiArrivalSeconds)),
    documentsTaken: !!state.flags.documents,
    documentsChecked: !!state.flags.passport,
    conductorOnPlatform: !state.flags.boarded && (
      journeyPhase === 'station' || journeyPhase === 'boarding' || (journeyPhase === 'taxi' && !state.flags.goingToBeach)
    ),
    packed: !!state.flags.packed,
    securityStage: state.flags.security ? 'collected' : state.securitySeconds >= 8 ? 'ready' : state.flags.securityBagOnBelt ? 'scanning' : 'unscanned',
    securityProgress: Math.min(1, state.securitySeconds / 8),
    securityGatePassed: state.securityGatePassed,
    foodAvailable: false,
    foodId: null,
    drinkAvailable: false,
    cabinLights: state.cabinLights,
    readingLightOn: state.flags.readingLightOn !== false,
    oppositeLightOn: state.flags.oppositeLightOn !== false,
    curtainClosed: !!state.flags.curtainClosed,
    teaReady: false,
    luggageStowed: !!state.flags.luggageStowed,
    luggageCollected: !!state.flags.luggageCollected,
    journeyComplete: !!state.flags.journeyComplete,
    photoCount: 0,
    bookPage: 0,
    seated: state.seated, sleeping: state.sleepUntil !== null,
    weather: 'clear'
  };
}

export function migrateSavedMinute(minute: number) {
  const timeline = [
    [300, TIMES.homeStart], [340, TIMES.stationArrival], [350, TIMES.boarding], [360, TIMES.departure],
    [560, 162], [620, 202], [935, 218], [955, 238], [1260, 270], [1320, 290], [1560, 315], [1620, 330], [1800, TIMES.arrival],
  ];
  if (minute <= timeline[0][0]) return TIMES.homeStart;
  for (let index = 1; index < timeline.length; index++) {
    const [oldStart, newStart] = timeline[index - 1];
    const [oldEnd, newEnd] = timeline[index];
    if (minute <= oldEnd) return newStart + (minute - oldStart) * (newEnd - newStart) / (oldEnd - oldStart);
  }
  return TIMES.arrival;
}

// Hints suggest the next unfinished task. Only leaving requires all five.
export function morningTask(state: GameState): string {
  const flags = state.flags;
  if (!flags.homeWashed) return 'Умойтесь у раковины в ванной.';
  if (!flags.dressed) return 'Оденьтесь в гардеробной.';
  if (!flags.documents) return 'Возьмите паспорт и билет со стола.';
  if (!flags.packed) return 'Заберите дорожную сумку.';
  if (!flags.phoneTaken) return 'Возьмите телефон с тумбочки у кровати.';
  return '';
}

export class Journey {
  state: GameState;
  messages: string[] = [];
  dialogueMessages: string[] = [];
  private nearestWardrobeDistance = Infinity;

  constructor(state = newGame()) {
    const defaults = newGame();
    const pastApartment = state.location !== 'home' || (state.homeArea ?? 'apartment') !== 'apartment' || !!state.flags.apartmentDoorOpen;
    const legacyMorning = state.flags.phoneTaken === undefined;
    this.state = {
      ...defaults, ...state,
      speed: 1,
      flags: {
        ...defaults.flags, ...state.flags,
        oppositeLightOn: (state.flags.oppositeLightOn ?? state.flags.readingLightOn) !== false,
        photo: !!state.photos.length,
        awake: state.flags.awake ?? state.started,
        outOfBed: state.flags.outOfBed ?? state.started,
        phoneTaken: pastApartment || (state.flags.phoneTaken ?? !!state.flags.taxi),
        bedsideLampOn: !!(state.flags.bedsideLampOn || (legacyMorning && state.flags.homeLightOn)),
        homeWashed: pastApartment || (state.flags.homeWashed ?? state.started),
        dressed: pastApartment || (legacyMorning ? state.version === 1 && state.started : !!state.flags.dressed),
        // Before manual placement, boarding automatically put the bag on the shelf.
        luggageStowed: state.flags.luggageStowed ?? (!!state.flags.boarded && !state.flags.luggageCollected),
        bedding: !!state.flags.boarded || !!state.flags.bedding
      },
      homeArea: state.homeArea ?? 'apartment',
      taxiArrivalSeconds: state.taxiArrivalSeconds ?? (state.flags.taxi ? TAXI_ARRIVAL_SECONDS : 0),
      returnTaxiArrivalSeconds: state.returnTaxiArrivalSeconds ?? 0,
      securitySeconds: state.securitySeconds ?? (state.flags.security ? 8 : 0),
      securityGatePassed: state.securityGatePassed ?? !!state.flags.security
    };
    if (state.version === 1) {
      this.state.version = 2;
      this.state.minute = migrateSavedMinute(state.minute);
      const obsoleteTikhiyBorStop = state.minute >= 920 && state.minute < 980 && (state.minute < 935 || state.minute >= 955);
      if (state.location === 'station' && state.flags.boarded && !state.missedTrain && obsoleteTikhiyBorStop) this.state.minute = STOPS[2].arrival;
      for (const timer of ['teaDeliveryAt', 'noodlesReadyAt', 'sleepUntil'] as const) {
        const due = state[timer];
        if (due !== null) this.state[timer] = Math.min(TIMES.arrival, this.state.minute + Math.max(0, due - state.minute));
      }
      this.state.photos = state.photos.map(photo => ({ ...photo, minute: migrateSavedMinute(photo.minute) }));
      this.state.log = state.log.map(entry => ({ ...entry, minute: migrateSavedMinute(entry.minute) }));
    }
    // A saved walk on the retired platform needs a real stop to board from.
    if (this.state.location === 'station' && this.state.flags.boarded && this.state.minute >= 315 && this.state.minute <= 330) {
      const previousStop = STOPS.find(stop => stop.id === 'stepnaya')!;
      this.state.minute = previousStop.arrival + Math.min(15, this.state.minute - 315);
    }
    if (this.state.eventId === 'predgornaya-hour') this.state.eventId = null;
    if (!this.state.flags.boarded && this.state.location !== 'beach') this.state.minute = Math.min(this.state.minute, TIMES.boarding);
    if (this.state.missedTrain) {
      const missedStop = STOPS.find(stop => stop.departure === this.state.minute);
      if (missedStop) this.state.minute = missedStop.departure - 1 / 60;
      this.state.missedTrain = false;
    }
  }

  tell(text: string) {
    this.messages.push(text);
    this.state.log.unshift({ minute: this.state.minute, text });
    this.state.log = this.state.log.slice(0, 80);
  }

  say(text: string) {
    this.tell(text);
    this.dialogueMessages.push(text);
  }

  start() {
    this.state.started = true;
    this.tell('Час ночи. Пора просыпаться и собираться на поезд.');
  }

  wakeUp(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea !== 'apartment' || this.state.flags.awake) return false;
    this.state.flags.awake = true;
    return true;
  }

  getOutOfBed(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea !== 'apartment' || !this.state.flags.awake || !this.state.flags.bedsideLampOn || this.state.flags.outOfBed) return false;
    this.state.flags.outOfBed = true;
    return true;
  }

  switchBedsideLamp(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea !== 'apartment' || !this.state.flags.awake) return false;
    this.state.flags.bedsideLampOn = !this.state.flags.bedsideLampOn;
    return true;
  }

  takePhone(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea !== 'apartment' || !this.state.flags.outOfBed || this.state.flags.phoneTaken) return false;
    this.state.flags.phoneTaken = true;
    return true;
  }

  openBathroomDoor(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea !== 'apartment' || !this.state.flags.outOfBed) return false;
    this.state.flags.bathroomDoorOpen = !this.state.flags.bathroomDoorOpen;
    return true;
  }

  washAtHome(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea !== 'apartment' || !this.state.flags.outOfBed) return false;
    if (this.state.flags.homeWashed) return false;
    this.state.flags.homeWashed = true;
    return true;
  }

  openWardrobeDoor(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea !== 'apartment' || !this.state.flags.outOfBed) return false;
    this.nearestWardrobeDistance = Infinity;
    this.state.flags.wardrobeDoorOpen = !this.state.flags.wardrobeDoorOpen;
    return true;
  }

  getDressed(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea !== 'apartment' || !this.state.flags.outOfBed || this.state.flags.dressed) return false;
    this.state.flags.dressed = true;
    return true;
  }

  // The cup follows actual play time, including at the terminus. Skipping
  // a trip or waiting for departure advances the timetable alone.
  private advanceCabinTea(seconds: number) {
    this.state.cabinTeaSecondsLeft = Math.max(0, this.state.cabinTeaSecondsLeft - seconds);
  }

  advanceFrame(elapsedSeconds: number, activity: FrameActivity = null) {
    const train = this.state.location === 'train';
    // Onboard actions lock the controls, but the timetable and scenery keep
    // moving. A time skip still holds the clock until the new scene is ready.
    if (activity === 'transition' || (activity === 'physical' && !train)) {
      this.advanceCabinTea(elapsedSeconds);
      return;
    }
    const moving = train ? phase(this.state) === 'travel'
      : this.state.location === 'taxi' && this.state.taxiSeconds < taxiRideSeconds;
    // A delayed frame must not fast-forward past the approach. Explicit skips
    // still advance the full requested interval through advanceClock / wait.
    this.advance(moving ? Math.min(elapsedSeconds, 0.06) : elapsedSeconds, train ? trainClockRate : 1);
  }

  advance(seconds: number, clockRate = 1) {
    this.advanceCabinTea(seconds);
    this.advanceClock(seconds, clockRate);
  }

  private advanceClock(seconds: number, clockRate = 1) {
    const state = this.state;
    if (!state.started) return;
    if (state.location === 'station' && state.flags.securityBagOnBelt && state.securitySeconds < 8) state.securitySeconds = Math.min(8, state.securitySeconds + seconds);
    if (state.location === 'station' && phase(state) === 'arrived' && state.flags.returnTaxiOrdered && state.returnTaxiArrivalSeconds < TAXI_ARRIVAL_SECONDS) {
      state.returnTaxiArrivalSeconds = Math.min(TAXI_ARRIVAL_SECONDS, state.returnTaxiArrivalSeconds + seconds);
      if (state.returnTaxiArrivalSeconds === TAXI_ARRIVAL_SECONDS) this.tell('Такси на стоянке слева от выхода.');
    }
    if (state.missedTrain || state.flags.atBeach || phase(state) === 'arrived') return;
    if (state.location === 'home' && state.flags.taxi && state.taxiArrivalSeconds < TAXI_ARRIVAL_SECONDS) {
      state.taxiArrivalSeconds = Math.min(TAXI_ARRIVAL_SECONDS, state.taxiArrivalSeconds + seconds);
      if (state.taxiArrivalSeconds === TAXI_ARRIVAL_SECONDS) this.tell('Такси подъехало к дому. Водитель ждёт у подъезда.');
    }
    if (state.location === 'taxi') {
      const previousTaxiSeconds = state.taxiSeconds;
      const duration = taxiRideSeconds;
      const drivingSeconds = Math.min(seconds, Math.max(0, duration - previousTaxiSeconds));
      state.taxiSeconds += drivingSeconds;
      state.minute = state.flags.goingToBeach ? state.minute + seconds * clockRate / 60 : Math.min(TIMES.boarding, state.minute + drivingSeconds * clockRate / 60);
      if (previousTaxiSeconds < duration && state.taxiSeconds === duration) this.tell(state.flags.goingToBeach ? 'Такси остановилось. Откройте заднюю дверь и выходите.' : 'Такси остановилось у вокзала. Откройте пассажирскую дверь, выходите на тротуар.');
      return;
    }
    const before = state.minute;
    const sleeping = state.sleepUntil !== null;
    const elapsed = seconds * clockRate / 60;
    const platformDeparture = state.location === 'station' && state.flags.boarded ? STOPS.find(stop => stop.departure > before)?.departure : undefined;
    const boardingLimit = state.flags.boarded ? TIMES.arrival : TIMES.boarding;
    state.minute = Math.min(TIMES.arrival, state.minute + elapsed, state.sleepUntil ?? TIMES.arrival, platformDeparture === undefined ? TIMES.arrival : platformDeparture - 1 / 60, boardingLimit);
    if (sleeping && state.minute >= state.sleepUntil!) {
      state.sleepUntil = null;
      state.flags.sleep = true;
      this.tell('Вы проснулись. За окном всё ещё ночь, а поезд всё так же отбивает такт.');
    }
    if (state.location === 'station' || state.location === 'train') {
      for (const stop of STOPS) {
        if (before < stop.arrival && state.minute >= stop.arrival && (state.minute < stop.departure || stop === STOPS.at(-1)) && stop !== STOPS[0]) {
          const announcement = stop === STOPS[STOPS.length - 1]
            ? 'Конечная станция. Не забывайте свои вещи.'
            : `Стоянка ${stop.departure - stop.arrival} минут. Отправление в ${clock(stop.departure)}. Можно выйти на перрон.`;
          this.tell(`Прибываем: ${stop.name}. ${announcement}`);
        }
        if (before < stop.departure - 5 && state.minute >= stop.departure - 5 && state.minute < stop.departure && stop.departure < TIMES.arrival) {
          this.tell(`До отправления со станции ${stop.name} пять минут. Пожалуйста, займите свои места.`);
        }
      }
    }
  }

  addItem(id: string, count = 1) {
    this.state.inventory[id] = (this.state.inventory[id] ?? 0) + count;
  }

  buy(id: string): boolean {
    const good = GOODS.find(good => good.id === id);
    if (!good) return false;
    if (good.shop === 'station' && this.state.location !== 'station') {
      this.tell('Вокзальный киоск находится на перроне. Купить здесь можно во время остановки.');
      return false;
    }
    if (good.shop === 'restaurant' && this.state.location !== 'train') {
      this.tell('За этой покупкой нужно подойти в вагон-ресторан.');
      return false;
    }
    if (good.shop === 'conductor' && this.state.location !== 'train' && (this.state.location !== 'station' || this.state.missedTrain)) {
      this.tell('За этой покупкой нужно подойти к проводнице своего вагона.');
      return false;
    }
    if (good.shop === 'restaurant' && (this.state.minute < TIMES.restaurantOpen || this.state.minute >= TIMES.restaurantClose)) {
      this.tell('Ночное меню вагона-ресторана доступно с 02:00 до 05:50. Сейчас можно купить напитки и снеки у проводницы.');
      return false;
    }
    if (this.state.money < good.price) { this.tell('На эту покупку не хватает денег.'); return false; }
    this.state.money -= good.price;
    this.addItem(id);
    this.tell(`Куплено: ${good.name}. Покупка лежит в рюкзаке.`);
    return true;
  }

  use(id: string): boolean {
    if (!this.state.inventory[id]) return false;
    const good = GOODS.find(good => good.id === id);
    if (!good) return false;
    if (id === 'dry-noodles' || id === 'tea-bag') { this.tell('Сначала понадобится кипяток из титана.'); return false; }
    this.state.inventory[id]--;
    this.state.hunger = Math.min(100, this.state.hunger + good.hunger);
    this.state.energy = Math.min(100, this.state.energy + good.energy);
    this.state.comfort = Math.min(100, this.state.comfort + good.comfort);
    this.state.mood = Math.min(100, this.state.mood + 4);
    if (id === 'tea') this.state.flags.tea = true;
    if (good.shop === 'restaurant' && good.hunger >= 20 && this.state.seated && this.state.flags.restaurantSeat) this.state.flags.meal = true;
    this.tell(`${good.name}. ${good.description}`);
    this.checkQuests();
    return true;
  }

  brew(id: string): boolean {
    if (this.state.location !== 'train') { this.tell('Кипяток можно набрать у титана внутри вагона.'); return false; }
    if (id !== 'tea-bag' && id !== 'dry-noodles') return false;
    if (!this.state.inventory[id]) { this.tell('Сначала купите пакетик чая или лапшу у проводницы.'); return false; }
    if (id === 'tea-bag') { this.state.inventory[id]--; this.addItem('tea'); this.tell('Вы налили кипяток из титана. Чай медленно окрашивает воду в янтарный цвет.'); }
    if (id === 'dry-noodles') {
      if (this.state.noodlesReadyAt !== null) { this.tell('Первая порция ещё заваривается.'); return false; }
      if (this.state.minute + 3 > TIMES.arrival) { this.tell('До конечной осталось меньше трёх минут. Лапша не успеет настояться — сохраните её на потом.'); return false; }
      this.state.inventory[id]--; this.state.noodlesReadyAt = this.state.minute + 3; this.tell('Вы залили лапшу кипятком и прикрыли крышку. Через несколько минут можно будет поесть у своего столика.'); }
    return true;
  }

  drinkCabinTea(): boolean {
    if (this.state.location !== 'train' || cabinTeaPhase(this.state) !== 'ready') return false;
    this.state.flags.cabinTeaDrunk = true;
    this.state.cabinTeaSecondsLeft = cabinTeaDelay;
    return true;
  }

  brewCabinTea(): boolean {
    if (this.state.location !== 'train' || !this.state.flags.luggageStowed || cabinTeaPhase(this.state) !== 'refill') return false;
    this.state.flags.cabinTeaDrunk = false;
    this.state.cabinTeaSecondsLeft = cabinTeaDelay;
    return true;
  }

  orderTea(): boolean {
    if (this.state.location !== 'train' && (this.state.location !== 'station' || this.state.missedTrain)) { this.tell('Заказать чай можно у проводницы своего вагона.'); return false; }
    if (this.state.teaDeliveryAt !== null) { this.tell('Чай ещё заваривается. Заберите его у проводницы через три минуты после заказа.'); return false; }
    if (this.state.flags.teaReady) { this.tell('Ваш чай уже готов. Сначала заберите его у проводницы.'); return false; }
    if (this.state.minute + 3 > TIMES.arrival) { this.say('«Мы уже подъезжаем к конечной. Новый чай приготовить не успею», — говорит проводница.'); return false; }
    const price = GOODS.find(good => good.id === 'tea')!.price;
    if (this.state.money < price) { this.tell('На чай не хватает денег.'); return false; }
    this.state.money -= price;
    this.state.teaDeliveryAt = this.state.minute + 3;
    this.say('«Чай будет готов через три минуты. Заберите его здесь, у моего купе», — говорит проводница.');
    return true;
  }

  collectTea(): boolean {
    if (this.state.location !== 'train') { this.tell('Забрать чай можно у проводницы внутри своего вагона.'); return false; }
    if (!this.state.flags.teaReady) { this.tell(this.state.teaDeliveryAt !== null ? 'Чай ещё заваривается.' : 'Сначала закажите чай у проводницы.'); return false; }
    this.state.flags.teaReady = false;
    this.addItem('tea');
    this.tell('Вы забрали стакан чая в подстаканнике. Осторожно, горячий.');
    return true;
  }

  callTaxi(): boolean {
    if (this.state.location !== 'home' || !this.state.flags.phoneTaken || this.state.flags.taxi) return false;
    if (this.state.money < 450) { this.tell('Поездка стоит 450 ₽. В кошельке не хватает денег.'); return false; }
    this.state.flags.taxi = true;
    this.state.taxiArrivalSeconds = 0;
    this.tell('Водитель принял заказ и едет к вашему подъезду. Машину будет видно из двора.');
    return true;
  }

  openApartmentDoor(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea === 'courtyard' || this.state.flags.apartmentDoorOpen) return false;
    const remaining = morningTask(this.state);
    if (remaining) { this.tell(remaining); return false; }
    this.state.flags.apartmentDoorOpen = true;
    if (this.state.homeArea === 'apartment') this.tell('Вы открыли дверь квартиры. Дальше — лестничная площадка и ступени вниз.');
    return true;
  }

  openBuildingDoor(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea === 'apartment' || this.state.flags.buildingDoorOpen) return false;
    this.state.flags.buildingDoorOpen = true;
    if (this.state.homeArea === 'stairwell') this.tell('Дверь подъезда открыта. С улицы тянет прохладным ночным воздухом.');
    return true;
  }

  reachHomeArea(area: HomeArea): boolean {
    if (this.state.location !== 'home') return false;
    const previous = this.state.homeArea;
    if (previous === area) return true;
    const crossesApartmentDoor = previous === 'apartment' && area === 'stairwell' || previous === 'stairwell' && area === 'apartment';
    const crossesBuildingDoor = previous === 'stairwell' && area === 'courtyard' || previous === 'courtyard' && area === 'stairwell';
    if (crossesApartmentDoor && !this.state.flags.apartmentDoorOpen || crossesBuildingDoor && !this.state.flags.buildingDoorOpen) return false;
    if (!crossesApartmentDoor && !crossesBuildingDoor) return false;
    if (crossesApartmentDoor) this.state.flags.closeApartmentOnExit = area === 'stairwell';
    if (crossesBuildingDoor) this.state.flags.closeBuildingOnExit = area === 'courtyard';
    this.state.homeArea = area;
    return true;
  }

  // Wait until the player clears the swinging leaf, including when walking slowly.
  followHomeDoors(x: number, z: number, floor: number) {
    const { flags, homeArea } = this.state;
    let closed = false;
    const close = (door: string) => {
      if (flags[door]) closed = true;
      flags[door] = false;
    };
    if (homeArea === 'apartment' && x > 3.76) {
      flags[z < 0 ? 'insideBathroom' : 'insideWardrobe'] = true;
    }
    if (flags.wardrobeDoorOpen) {
      // The door can be opened from across the room. Let the player approach
      // before closing it, and keep it open anywhere inside the wardrobe.
      const distance = Math.hypot(x - 3.55, z - 1.55);
      this.nearestWardrobeDistance = Math.min(this.nearestWardrobeDistance, distance);
      const movedAway = distance > Math.max(1.45, this.nearestWardrobeDistance + 0.45);
      const outside = x < 3.28 || z < 0;
      if (homeArea !== 'apartment' || (outside && movedAway)) close('wardrobeDoorOpen');
    }
    if (x < 3.28 || homeArea !== 'apartment') {
      if (flags.insideBathroom) close('bathroomDoorOpen');
      if (flags.insideWardrobe) close('wardrobeDoorOpen');
      flags.insideBathroom = flags.insideWardrobe = false;
    }
    if (flags.closeApartmentOnExit && (z > 5.04 || floor < -0.25 || (z > 3.8 && Math.abs(x - 1.45) > 1.6))) {
      close('apartmentDoorOpen');
      close('bathroomDoorOpen');
      close('wardrobeDoorOpen');
      flags.closeApartmentOnExit = false;
    }
    if (flags.closeBuildingOnExit && (x < -5.35 || Math.abs(z - 4.2) > 2.1)) {
      close('buildingDoorOpen');
      flags.closeBuildingOnExit = false;
    }
    return closed;
  }

  openTaxiDoor(): boolean {
    const state = this.state;
    if (state.flags.taxiDoorOpen) return false;
    if (state.location === 'home') {
      if (state.homeArea !== 'courtyard') { this.tell('Сначала выйдите во двор и подойдите к машине.'); return false; }
      if (!state.flags.taxi || state.taxiArrivalSeconds < TAXI_ARRIVAL_SECONDS) { this.tell('Такси ещё не подъехало. Дождитесь остановки машины у подъезда.'); return false; }
    } else if (state.location === 'taxi') {
      if (state.taxiSeconds < taxiRideSeconds) { this.tell('Машина ещё движется. Дверь можно открыть после остановки.'); return false; }
    } else return false;
    state.flags.taxiDoorOpen = true;
    this.tell(state.location === 'home' ? 'Пассажирская дверь открыта. Можно сесть на заднее сиденье.' : state.flags.goingToBeach ? 'Вы открыли дверь такси. Можно выходить.' : 'Вы открыли дверь такси. Перед вами тротуар у вокзала.');
    return true;
  }

  leaveFinalStation(): boolean {
    if (this.state.location !== 'station' || phase(this.state) !== 'arrived' || this.state.flags.luggageStowed) return false;
    this.state.flags.leftFinalStation = true;
    return true;
  }

  callReturnTaxi(): boolean {
    if (this.state.location !== 'station' || phase(this.state) !== 'arrived' || !this.state.flags.leftFinalStation || this.state.flags.returnTaxiOrdered || this.state.money < 450) return false;
    this.state.money -= 450;
    this.state.flags.returnTaxiOrdered = true;
    this.state.returnTaxiArrivalSeconds = 0;
    this.tell('Такси заказано. Стоянка слева от выхода из вокзала.');
    return true;
  }

  openReturnTaxiDoor(): boolean {
    if (this.state.location !== 'station' || !this.state.flags.leftFinalStation || this.state.returnTaxiArrivalSeconds < TAXI_ARRIVAL_SECONDS || this.state.flags.returnTaxiDoorOpen) return false;
    this.state.flags.returnTaxiDoorOpen = true;
    return true;
  }

  boardReturnTaxi(): boolean {
    if (this.state.location !== 'station' || this.state.returnTaxiArrivalSeconds < TAXI_ARRIVAL_SECONDS || !this.state.flags.returnTaxiDoorOpen) return false;
    this.state.location = 'taxi';
    this.state.flags.goingToBeach = true;
    this.state.flags.taxiDoorOpen = false;
    this.state.taxiSeconds = 0;
    return true;
  }

  arriveBeach(): boolean {
    if (this.state.location !== 'taxi' || !this.state.flags.goingToBeach || this.state.taxiSeconds < taxiRideSeconds || !this.state.flags.taxiDoorOpen) return false;
    this.state.location = 'beach';
    this.state.flags.atBeach = true;
    this.state.flags.taxiDoorOpen = false;
    return true;
  }

  startTaxi(): boolean {
    if (this.state.location !== 'home' || this.state.homeArea !== 'courtyard') { this.tell('Чтобы сесть в такси, выйдите во двор и подойдите к машине.'); return false; }
    if (!this.state.flags.packed || !this.state.flags.documents || !this.state.flags.taxi) { this.tell('Перед выходом возьмите паспорт, соберите сумку и вызовите такси с телефона.'); return false; }
    if (this.state.taxiArrivalSeconds < TAXI_ARRIVAL_SECONDS) { this.tell('Такси ещё в пути. Дождитесь машины у подъезда.'); return false; }
    if (!this.state.flags.taxiDoorOpen) { this.tell('Сначала откройте пассажирскую дверь такси.'); return false; }
    if (this.state.money < 450) { this.tell('Поездка стоит 450 ₽. Проверьте кошелёк перед вызовом такси.'); return false; }
    this.state.money -= 450;
    this.state.location = 'taxi';
    this.state.flags.taxiDoorOpen = false;
    this.state.taxiSeconds = 0;
    this.say('Вы сели на заднее сиденье. Водитель убрал звук радио: «На вокзал? Успеем, город ещё пустой».');
    return true;
  }

  exitTaxi(): boolean {
    if (this.state.location !== 'taxi' || this.state.flags.goingToBeach) return false;
    if (this.state.taxiSeconds < taxiRideSeconds) { this.tell('Подождите, пока водитель остановится у вокзала.'); return false; }
    if (!this.state.flags.taxiDoorOpen) { this.tell('Сначала откройте пассажирскую дверь.'); return false; }
    this.state.location = 'station';
    this.state.flags.taxiDoorOpen = false;
    this.tell('Вы вышли на тротуар у вокзала. Сумка и документы с вами. Пройдите к досмотру.');
    return true;
  }

  skipTaxiRide(clockRate = 1): boolean {
    if (!canSkipTaxi(this.state)) return false;
    this.state.flags.taxiDoorOpen = false;
    this.advanceClock(taxiSkipTarget - this.state.taxiSeconds, clockRate);
    return true;
  }

  skipToNextStop(): boolean {
    if (!canSkipTrain(this.state)) return false;
    this.wait(trainSkipTarget(this.state) - this.state.minute);
    return true;
  }

  readBoard() {
    this.state.flags.board = true;
    if (!this.state.flags.boarded) { this.tell('Поезд № 028, Лесногорск — Белогорье. Путь 1 у здания вокзала. Посадка с 01:50, отправление в 02:00. Вагон 07, место 9 — нижнее.'); return; }
    if (phase(this.state) === 'arrived') { this.tell(`Белогорье. Путь ${stationTrack('Белогорье')}. Конечная станция. Не забудьте вещи и документы.`); return; }
    const stop = currentStop(this.state);
    if (stop) this.tell(`${stop.name}. Поезд № 028 отправляется в ${clock(stop.departure)} с пути ${stationTrack(stop.name)}. Ваш вагон 07, место 9.`);
    else { const next = nextStop(this.state); this.tell(`Следующая станция — ${next.name}. Прибытие в ${clock(next.arrival)}, отправление в ${clock(next.departure)}.`); }
  }

  scanBaggage(): boolean {
    const state = this.state;
    if (state.location !== 'station') return false;
    if (!state.flags.packed) { this.tell('Сначала возьмите свою собранную сумку.'); return false; }
    if (state.flags.security || state.flags.securityBagOnBelt) return false;
    state.securitySeconds = 0;
    state.securityGatePassed = false;
    state.flags.securityBagOnBelt = true;
    this.say('«Проходите через рамку. Сумку заберёте с другой стороны».');
    return true;
  }

  passSecurityGate(): boolean {
    if (this.state.location !== 'station' || !this.state.flags.securityBagOnBelt) return false;
    this.state.securityGatePassed = true;
    return true;
  }

  takeBaggage(): boolean {
    const state = this.state;
    if (state.location !== 'station' || !state.flags.securityBagOnBelt || state.flags.security) return false;
    if (state.securitySeconds < 8) { this.tell('Сумка ещё проходит через сканер.'); return false; }
    if (!state.securityGatePassed) { this.tell('Сначала пройдите через рамку досмотра.'); return false; }
    state.flags.security = true;
    state.flags.securityBagOnBelt = false;
    this.say('«Спасибо, проходите».');
    return true;
  }

  checkDocuments(): boolean {
    if (this.state.missedTrain) { this.tell('Поезд уже отправился. Обратитесь к дежурному на перроне.'); return false; }
    if (!this.state.flags.security) { this.say('«Пройдите, пожалуйста, досмотр на входе в вокзал. Потом возвращайтесь к нашему вагону».'); return false; }
    if (this.state.minute < TIMES.boarding) { this.say('«Посадку откроем в час пятьдесят. Ваш вагон здесь, можете пока присесть на скамейку».'); return false; }
    if (this.state.flags.passport) return true;
    this.state.flags.passport = true;
    this.say('«Всё верно. Седьмой вагон, девятое место, нижнее. Третье купе слева. Хорошей дороги!»');
    return true;
  }

  canBoard(): boolean {
    if (this.state.location !== 'station' || !this.state.flags.passport) return false;
    const currentPhase = phase(this.state);
    if (currentPhase === 'arrived') return !!this.state.flags.boarded;
    return currentPhase === 'boarding' || currentPhase === 'stop';
  }

  board(): boolean {
    if (!this.canBoard()) {
      this.tell(this.state.flags.passport ? 'Посадка возможна только с перрона во время стоянки.' : 'Сначала покажите билет и паспорт проводнице у входа.');
      return false;
    }
    const returning = this.state.flags.boarded;
    this.state.location = 'train';
    this.state.flags.boarded = true;
    this.state.flags.bedding = true;
    this.tell(returning ? 'Вы вернулись в свой вагон.' : 'Ваше место 9. Положите сумку на верхнюю полку в купе 9–12.');
    return true;
  }

  canLeave(): boolean {
    return this.state.location === 'train' && phase(this.state) !== 'travel';
  }

  leave(): boolean {
    if (!this.canLeave()) { this.tell('Выйти из вагона можно только после остановки поезда.'); return false; }
    this.state.location = 'station';
    this.state.seated = false;
    this.state.sleepUntil = null;
    this.state.flags.restaurantSeat = false;
    this.tell(phase(this.state) === 'arrived' ? 'Вы на платформе Белогорья.' : `Вы на станции ${(currentStop(this.state) ?? nextStop(this.state)).name}. Следите за временем отправления.`);
    return true;
  }

  stowLuggage(): boolean {
    const { location, flags } = this.state;
    if (location !== 'train' || !flags.boarded || !flags.packed || flags.luggageStowed || phase(this.state) === 'arrived') return false;
    flags.luggageStowed = true;
    flags.foundBerth = true;
    return true;
  }

  collectLuggage(): boolean {
    if (this.state.location !== 'train' || phase(this.state) !== 'arrived') { this.tell('Сумку можно забрать со своего места после прибытия в Белогорье.'); return false; }
    if (!this.state.flags.luggageStowed) { this.tell('Сумка уже с вами.'); return false; }
    this.state.flags.luggageStowed = false;
    this.state.flags.luggageCollected = true;
    this.tell('Вы забрали свою сумку. Теперь можно выйти из поезда.');
    return true;
  }

  finishJourney(): boolean {
    if (this.state.location !== 'beach' || !this.state.flags.atBeach) return false;
    if (this.state.flags.journeyComplete) return false;
    this.state.flags.journeyComplete = true;
    return true;
  }

  catchTrain() {
    this.state.missedTrain = false;
    if (!this.state.flags.boarded) {
      this.state.minute = TIMES.boarding;
      this.tell('Возврат к началу посадки.');
      return;
    }
    const stop = nextStop(this.state);
    this.state.money = Math.max(0, this.state.money - 450);
    this.state.location = 'train';
    this.wait(stop.arrival - this.state.minute);
    this.tell(`Вы догнали поезд на станции ${stop.name}. Трансфер обошёлся в 450 ₽; если денег было меньше, остаток покрыла страховка билета.`);
  }

  prepareBed() {
    if (this.state.flags.bedding) { this.tell('Ваша постель уже готова. Можно прилечь.'); return; }
    this.state.flags.bedding = true;
    this.state.comfort = Math.min(100, this.state.comfort + 15);
    this.tell('Матрас развёрнут, простыня заправлена, подушка в свежей наволочке. Теперь это ваш маленький дом в дороге.');
    this.checkQuests();
  }

  sleep(hours: number): boolean {
    if (this.state.location !== 'train' || phase(this.state) === 'arrived') { this.tell('Спать можно на своей полке во время поездки.'); return false; }
    if (!this.state.flags.bedding) { this.tell('Сначала расстелите постель.'); return false; }
    if (hours <= 0) return false;
    this.state.sleepUntil = Math.min(TIMES.arrival, this.state.minute + hours * 60);
    this.state.seated = true;
    this.tell(`Вы устраиваетесь на полке. Будильник на ${clock(this.state.sleepUntil)}.`);
    this.wait(this.state.sleepUntil - this.state.minute);
    return true;
  }

  wash() { this.state.comfort = Math.min(100, this.state.comfort + 18); this.tell('Прохладная вода освежает. В зеркале — человек, который уже немного полюбил дорогу.'); }

  stamp() {
    const stop = platformStop(this.state);
    if (!stop) return;
    if (this.state.stamps.includes(stop.id)) { this.tell('Штамп этой станции уже есть в вашем дневнике.'); return; }
    this.state.stamps.push(stop.id);
    this.tell(`В дневнике появился штамп «${stop.name}». У каждой остановки свой характер.`);
    this.checkQuests();
  }

  souvenir() {
    const stop = platformStop(this.state);
    if (!stop) return;
    if (this.state.souvenirs.includes(stop.id)) { this.tell('Сувенир с этой станции уже у вас.'); return; }
    if (this.state.money < 120) { this.tell('Сувенир стоит 120 ₽.'); return; }
    this.state.money -= 120;
    this.state.souvenirs.push(stop.id);
    this.tell(`На память: ${stop.souvenir}.`);
    this.checkQuests();
  }

  buyPostcard(): boolean {
    if (!platformStop(this.state)) { this.tell('Открытку с маркой можно купить в киоске на станции.'); return false; }
    if (this.state.money < 40) { this.tell('Открытка с маркой стоит 40 ₽.'); return false; }
    this.state.money -= 40;
    this.addItem('blank-postcard');
    this.tell('Открытка с маркой лежит в сумке. Теперь можно написать несколько слов.');
    return true;
  }

  writePostcard(text: string): boolean {
    if (!this.state.postcardDraft && !this.state.inventory['blank-postcard']) { this.tell('Сначала купите открытку с маркой в станционном киоске.'); return false; }
    const message = text.trim();
    if (!message) { this.tell('Напишите несколько слов на открытке.'); return false; }
    if (message.length > 280) { this.tell('На открытке поместится не больше 280 знаков.'); return false; }
    if (this.state.postcardDraft) this.state.postcardDraft.text = message;
    else {
      this.state.inventory['blank-postcard']--;
      this.state.postcardDraft = { station: this.state.location === 'station' ? snapshot(this.state).stationName : 'В поезде', text: message };
    }
    this.tell('Открытка подписана. На станции её можно опустить в почтовый ящик.');
    return true;
  }

  postPostcard(): boolean {
    if (!platformStop(this.state)) { this.tell('Почтовый ящик находится на станции.'); return false; }
    if (!this.state.postcardDraft) { this.tell('Сначала подпишите открытку из сумки.'); return false; }
    this.state.postedCards.push({ station: snapshot(this.state).stationName, text: this.state.postcardDraft.text });
    this.state.postcardDraft = null;
    this.state.postcards++;
    this.state.flags.postcards = true;
    this.tell('Вы опустили открытку в почтовый ящик.');
    this.checkQuests();
    return true;
  }

  takePhoto(image: string): string {
    const stop = currentStop(this.state);
    let place = 'В поезде';
    if (this.state.location === 'station') place = snapshot(this.state).stationName;
    else if (phase(this.state) === 'arrived') place = `Поезд · ${STOPS.at(-1)!.name}`;
    else if (stop) place = `Поезд · ${stop.name}`;
    const label = `${place} · ${clock(this.state.minute)}`;
    this.state.photos.push({ id: `photo-${this.state.photos.length + 1}`, image, minute: this.state.minute, label });
    this.state.flags.photo = true;
    this.state.mood = Math.min(100, this.state.mood + 5);
    this.tell(`Снимок сохранён: ${label}.`);
    this.checkQuests();
    return label;
  }

  acceptQuest(id: string) {
    if (this.state.activeQuests.includes(id) || this.state.completedQuests.includes(id)) return;
    const quest = QUESTS.find(quest => quest.id === id);
    if (!quest) return;
    this.state.activeQuests.push(id);
    this.tell(`Новая история: ${quest.title}. ${quest.description}`);
    this.checkQuests();
  }

  talk(npcId: string, topicId: string) {
    const key = `${npcId}:${topicId}`;
    if (this.state.topics.includes(key)) return;
    this.state.topics.push(key);
    this.state.relationships[npcId] = Math.min(100, (this.state.relationships[npcId] ?? 0) + 14);
    this.state.mood = Math.min(100, this.state.mood + 4);
  }

  checkQuests() {
    for (const quest of QUESTS) {
      if (!this.state.activeQuests.includes(quest.id)) continue;
      let done = !!this.state.flags[quest.condition];
      if (quest.condition === 'stamp-count-3') done = this.state.stamps.length >= 3;
      if (quest.condition === 'souvenir-count-2') done = this.state.souvenirs.length >= 2;
      if (!done) continue;
      this.state.activeQuests = this.state.activeQuests.filter(id => id !== quest.id);
      this.state.completedQuests.push(quest.id);
      this.state.mood = Math.min(100, this.state.mood + 8);
      this.tell(`${quest.title}: ${quest.completion}`);
    }
  }

  chooseEvent(index: number) {
    const event = EVENTS.find(event => event.id === this.state.eventId);
    const choice = event?.choices[index];
    if (!event || !choice) return;
    if (choice.effect === 'money') this.state.money = Math.max(0, this.state.money + choice.amount);
    else if (choice.effect !== 'none') this.state[choice.effect] = Math.max(0, Math.min(100, this.state[choice.effect] + choice.amount));
    this.state.seenEvents.push(event.id);
    this.state.eventId = null;
    this.tell(choice.result);
  }

  wait(minutes: number) {
    if (minutes <= 0) return;
    const until = this.state.minute + minutes;
    while (this.state.minute < until) {
      const before = this.state.minute;
      this.advanceClock((until - before) * 60);
      if (this.state.minute === before) break;
    }
  }
}
