import { stationTrack } from './station-walk.ts';
import { canSkipTaxi, canSkipTrain, morningTask, clock, currentStop, nextStop, phase, snapshot } from './game.ts';
import type { GameState } from './game.ts';
import { TIMES } from './content.ts';

export function phoneApps(state: GameState) {
  const apps: string[] = [];
  if (state.location === 'home' || state.location === 'taxi' || state.location === 'station' && state.flags.leftFinalStation) apps.push('taxi');
  if (state.flags.goingToBeach || (state.location !== 'train' && phase(state) === 'arrived')) return apps;
  if (state.flags.documents) apps.push('ticket');
  if (state.flags.board || state.flags.boarded) apps.push('schedule');
  return apps;
}

export function duration(seconds: number) {
  const remaining = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(remaining / 60)}`.padStart(2, '0') + ':' + `${remaining % 60}`.padStart(2, '0');
}

export function journeyHint(state: GameState, place = '') {
  if (state.location === 'beach') return '';
  if (state.location === 'home') {
    if (!state.flags.outOfBed) return '';
    if (state.homeArea === 'stairwell') return state.flags.buildingDoorOpen ? 'Выйдите во двор.' : 'Спуститесь по лестнице и откройте дверь подъезда.';
    if (state.homeArea === 'courtyard') {
      if (!state.flags.taxi) return 'Откройте телефон клавишей Tab и вызовите такси до вокзала.';
      if (state.taxiArrivalSeconds < 15) return `Такси подъедет через ${duration(15 - state.taxiArrivalSeconds)}. Дождитесь машины у подъезда.`;
      if (state.flags.taxiDoorOpen) return 'Дверь открыта. Сядьте на заднее сиденье.';
      return 'Такси у бордюра. Подойдите к правой задней двери и откройте её.';
    }
    const task = morningTask(state);
    if (task) return task;
    if (state.flags.apartmentDoorOpen) return 'Спуститесь во двор.';
    return 'Вещи готовы. Откройте дверь квартиры и спуститесь во двор.';
  }
  if (state.location === 'taxi') {
    const { taxiStatus, taxiRemainingSeconds } = snapshot(state);
    if (taxiStatus === 'stopped' && state.flags.taxiDoorOpen) {
      return state.flags.goingToBeach ? 'Выйдите из машины.' : 'Выйдите на тротуар у вокзала.';
    }
    const skip = canSkipTaxi(state) ? ' Пропустить дорогу можно в телефоне (Tab).' : '';
    if (state.flags.goingToBeach) return taxiStatus === 'driving'
      ? `В дороге ещё ${duration(taxiRemainingSeconds)}.${skip}`
      : 'Машина остановилась. Откройте заднюю дверь и выходите.';
    return taxiStatus === 'driving'
      ? `До вокзала ${duration(taxiRemainingSeconds)}.${skip}`
      : 'Вокзал. Откройте правую заднюю дверь и выйдите на тротуар клавишами W A S D.';
  }
  if (state.missedTrain) return state.flags.boarded ? 'Поезд отправился. Откройте телефон (Tab), чтобы продолжить поездку со следующей станции.' : `Поезд отправился. Откройте телефон (Tab), чтобы повторить посадку с ${clock(TIMES.boarding)}.`;
  if (phase(state) === 'arrived') {
    if (state.location === 'train') return !state.flags.luggageStowed
      ? 'Белогорье — конечная. Вещи с вами. Можно выйти на перрон.'
      : 'Белогорье — конечная. Заберите свою сумку с верхней полки в купе 9–12.';
    if (state.flags.luggageStowed) return 'Заберите сумку с верхней полки в купе 9–12.';
    if (!state.flags.leftFinalStation) return 'Выйдите в город через вокзал.';
    if (!state.flags.returnTaxiOrdered) return 'Откройте телефон (Tab) и закажите такси.';
    return state.returnTaxiArrivalSeconds < 15 ? `Такси подъедет через ${duration(15 - state.returnTaxiArrivalSeconds)}.`
      : 'Такси на стоянке слева от выхода. Подойдите к правой задней двери и садитесь.';
  }
  if (state.location === 'station') {
    if (!state.flags.security) {
      if (!state.flags.securityBagOnBelt) return 'Досмотр на входе в вокзал. Поставьте сумку на ленту справа от рамки.';
      if (!state.securityGatePassed) return 'Пройдите через рамку. Сумка будет с другой стороны сканера.';
      return state.securitySeconds < 8 ? 'Дождитесь сумки у выхода ленты.' : 'Заберите сумку с выходной стороны сканера.';
    }
    const stop = currentStop(state);
    const away = ['Платформа 2', 'Платформа 3', 'Запасной путь', 'Подземный переход'].includes(place);
    const wayToTrain = place === 'Подземный переход'
      ? 'Поднимитесь к вокзалу. Ваш поезд на пути 1, вагон 07.'
      : 'Вернитесь через переход к вокзалу. Ваш поезд на пути 1, вагон 07.';
    if (stop?.id === 'lesnogorsk' && state.flags.boarded && away) return `Отправление в ${clock(stop.departure)}. ${wayToTrain}`;
    if (state.flags.boarded) {
      const here = stop ?? nextStop(state);
      const track = stationTrack(here.name);
      const onPlatform = track === 1 ? !away : place === `Платформа ${track}`;
      const route = onPlatform ? '' : place === 'Подземный переход'
        ? ` Поднимитесь на платформу ${track}.` : ` Вернитесь через переход на платформу ${track}.`;
      return `${here.name}. Отправление в ${clock(here.departure)}. Путь ${track}, вагон 07.${route}`;
    }
    if (state.minute < TIMES.boarding) return state.seated
      ? `Путь 1. Посадка в ${clock(TIMES.boarding)}. В телефоне (Tab) можно подождать до посадки. Пробел — встать.`
      : `Посадка в ${clock(TIMES.boarding)}. ${away ? wayToTrain : 'Путь 1, вагон 07 у здания вокзала.'}`;
    if (away) return wayToTrain;
    if (state.flags.passport) return 'Заходите в вагон 07 на первом пути. Место 9 — третье купе слева.';
    return 'Посадка в поезд № 028 на пути 1. Подойдите к проводнице у двери вагона 07.';
  }
  if (!state.flags.luggageStowed) return place === 'Купе 9–12'
    ? 'Положите сумку на верхнюю полку без подушки.'
    : 'Пройдите в купе 9–12 вагона 07 и положите сумку на верхнюю полку.';
  if (!state.flags.foundBerth) return 'Место 9 — третье купе слева. Постель приготовлена: можно сесть или лечь у окна.';
  const stop = currentStop(state);
  if (stop) return `${stop.name}. Путь ${stationTrack(stop.name)}. Отправление ${clock(stop.departure)}. Время — на телефоне (Tab). Можно выйти на перрон или дождаться отправления через телефон.`;
  const next = nextStop(state);
  const arrival = `Следующая станция — ${next.name}, ${clock(next.arrival)}.`;
  return canSkipTrain(state) ? arrival + ' Пропустить дорогу можно в телефоне (Tab).' : arrival;
}

export function taxiPhoneStatus(state: GameState) {
  if (state.location === 'station' && state.flags.leftFinalStation) return !state.flags.returnTaxiOrdered ? 'Ночной заказ' : state.returnTaxiArrivalSeconds < 15 ? `Машина подъедет через ${duration(15 - state.returnTaxiArrivalSeconds)}` : 'Машина на стоянке слева от выхода';
  const view = snapshot(state);
  if (state.flags.goingToBeach) return view.taxiStatus === 'driving' ? `В пути ещё ${duration(view.taxiRemainingSeconds)}` : 'Машина остановилась';
  if (view.taxiStatus === 'uncalled') return 'Дом → Железнодорожный вокзал';
  if (view.taxiStatus === 'approaching') return `Алексей подъедет через ${duration(view.taxiArrivalRemainingSeconds)}`;
  if (view.taxiStatus === 'waiting') return 'Алексей ожидает у подъезда';
  if (view.taxiStatus === 'driving') return `До вокзала ${duration(view.taxiRemainingSeconds)}`;
  return 'Поездка завершена · 450 ₽';
}
