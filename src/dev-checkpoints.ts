import { Journey } from './game';
import type { GameState } from './game';
import { TIMES, STOPS } from './content';
import { routeSceneryScale, trainRouteMinute, tunnelStart } from './route';

export function installCheckpoints(startAt: (state: GameState, place: string) => void) {
  const controls = document.createElement('details');
  controls.style.cssText = 'position:fixed;top:8px;right:8px;z-index:9999;background:#172c32;color:white;padding:8px;font:13px sans-serif;max-width:240px;max-height:90vh;overflow:auto';
  const title = document.createElement('summary');
  title.textContent = 'Проверка этапов · только разработка';
  controls.append(title);
  const stages = ['Такси перед вокзалом', 'Вход и досмотр', 'Посадка', 'Купе и постель', 'Ночная стоянка', 'Ночная стоянка · снаружи', 'Конечная', 'Такси до пляжа у вокзала', 'Такси · после конечной', 'Ночной пляж', 'У моря · финал', 'Лестница', 'Двор · такси подъезжает', 'Такси · начало', 'Такси · центр', 'Поезд · окраина', 'Поезд · поля', 'Поезд · река', 'Поезд · тоннель', 'Поезд · горная галерея', 'За минуту до отправления', 'Подъезд к Речной'];
  for (const stage of stages) {
    const button = document.createElement('button');
    button.textContent = stage;
    button.style.cssText = 'display:block;margin:6px 0;padding:7px;color:white;background:#34515b;border:1px solid #78939a;width:100%';
    button.onclick = () => {
      const beach = stage === 'Ночной пляж' || stage === 'У моря · финал';
      const journey = new Journey();
      journey.start();
      journey.wakeUp();
      journey.switchBedsideLamp();
      journey.getOutOfBed();
      journey.washAtHome();
      journey.getDressed();
      journey.takePhone();
      journey.state.flags.documents = true;
      journey.state.flags.packed = true;
      journey.callTaxi();
      journey.openApartmentDoor();
      journey.reachHomeArea('stairwell');
      if (stage === 'Лестница') {
        controls.open = false;
        startAt(journey.state, 'home');
        return;
      }
      journey.openBuildingDoor();
      journey.reachHomeArea('courtyard');
      if (stage === 'Двор · такси подъезжает') {
        journey.state.taxiArrivalSeconds = 10;
        controls.open = false;
        startAt(journey.state, 'home');
        return;
      }
      journey.advance(15);
      journey.openTaxiDoor();
      journey.startTaxi();
      if (stage === 'Такси · начало' || stage === 'Такси · центр') {
        if (stage === 'Такси · центр') journey.state.taxiSeconds = 53;
        controls.open = false;
        startAt(journey.state, 'taxi');
        return;
      }
      if (stage === 'Такси перед вокзалом') {
        journey.state.taxiSeconds = 112;
        journey.state.minute = TIMES.boarding - 3;
        controls.open = false;
        startAt(journey.state, 'taxi');
        return;
      }
      journey.skipTaxiRide();
      journey.advance(5);
      journey.openTaxiDoor();
      journey.exitTaxi();
      journey.state.minute = TIMES.boarding;
      let place = 'station';
      if (stage !== 'Вход и досмотр') {
        journey.scanBaggage();
        journey.passSecurityGate();
        journey.advance(8);
        journey.takeBaggage();
      }
      if (stages.indexOf(stage) >= 3) {
        journey.checkDocuments();
        journey.board();
        if (stage !== 'Купе и постель') journey.stowLuggage();
        journey.state.minute = 148;
        place = 'berth';
      }
      if (stage === 'Ночная стоянка' || stage === 'Ночная стоянка · снаружи') { journey.state.minute = STOPS[2].arrival; place = 'conductor'; }
      if (stage === 'Ночная стоянка · снаружи') { journey.leave(); place = 'station'; }
      if (stage === 'Конечная' || stage === 'Такси до пляжа у вокзала' || stage === 'Такси · после конечной' || beach) {
        journey.state.minute = TIMES.arrival;
        place = 'conductor';
      }
      if (stage === 'Такси до пляжа у вокзала' || stage === 'Такси · после конечной' || beach) {
        journey.collectLuggage();
        journey.leave();
        journey.leaveFinalStation();
        journey.callReturnTaxi();
        journey.advance(15);
        place = 'return-taxi';
      }
      if (stage === 'Такси · после конечной') {
        journey.openReturnTaxiDoor();
        journey.boardReturnTaxi();
        controls.open = false;
        startAt(journey.state, 'taxi');
        return;
      }
      if (beach) {
        journey.openReturnTaxiDoor();
        journey.boardReturnTaxi();
        journey.skipTaxiRide();
        journey.advance(5);
        journey.openTaxiDoor();
        journey.arriveBeach();
        if (stage === 'У моря · финал') journey.finishJourney();
        place = 'beach';
      }
      if (stage === 'За минуту до отправления') journey.state.minute = TIMES.departure - 1;
      if (stage === 'Подъезд к Речной') journey.state.minute = STOPS[1].arrival - 4;
      if (stage === 'Поезд · окраина') journey.state.minute = 124;
      if (stage === 'Поезд · поля') journey.state.minute = 132;
      if (stage === 'Поезд · река') journey.state.minute = 156;
      if (stage === 'Поезд · тоннель') journey.state.minute = trainRouteMinute(tunnelStart + 80);
      if (stage === 'Поезд · горная галерея') journey.state.minute = trainRouteMinute(Math.round(86600 * routeSceneryScale) + 80);
      controls.open = false;
      startAt(journey.state, place);
    };
    controls.append(button);
  }
  document.body.append(controls);
}
