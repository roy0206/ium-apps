import {BellOutlined} from '@ant-design/icons';
import {Tip} from './ui.jsx';
import {alarmLabel, dayOf, dayTitle, eventWhen, isMultiDay, timeOf} from './lib.js';

/* ═══ 알람 보기 — 다가오는 알람 ════════════════════════════════════════════════════════════
 *
 * 일정마다 걸어 둔 알람(시작 몇 분 전)을 울릴 시각으로 펴서 이른 것부터. 앞으로 60일 안에 시작하는 일정만 본다
 * (알람은 시작 28일 전까지라 그 바깥의 알람은 지금 울릴 일이 없다). 취소·완료한 일정의 알람은 서지 않는다.
 * 줄을 누르면 그 일정의 편집기. 기존 화면의 알람 화면(한 번·매주·타이머·소리)은 다른 자료라 옮기지 않았다.
 */
const TIP = [
  ['무엇', '일정에 걸어 둔 알람을 울릴 시각 순으로'],
  ['범위', '앞으로 60일 안에 시작하는 일정 · 취소·완료한 것은 빠집니다'],
  ['소리', '아직 울리지 않습니다 — 설정·저장까지(routine 이 생기면 붙습니다)'],
];

/* 일정이 언제인지 — 알람 날과 시작 날이 다르면 날을 붙인다(여러 날 종일은 eventWhen 이 이미 날짜를 말한다). */
function startText(d, alarmDay) {
  const sd = dayOf(d.start);
  if (d.all_day) return isMultiDay(d) ? eventWhen(d) : (sd === alarmDay ? '종일' : `${dayTitle(sd)} 종일`);
  return sd === alarmDay ? `${eventWhen(d)} 시작` : `${dayTitle(sd)} ${eventWhen(d)}`;
}

export function AlarmsView({alarms, today, narrow, onOpen}) {
  const groups = [];
  for (const a of alarms) {
    const k = dayOf(a.at);
    if (!groups.length || groups[groups.length - 1].k !== k) groups.push({k, items: []});
    groups[groups.length - 1].items.push(a);
  }
  return (
    <div className={'c-alarms' + (narrow ? ' narrow' : '')} data-role="alarms">
      <header className="p-head l3">
        <h3 className="p-head-title">다가오는 알람{alarms.length ? <span className="p-sec-n">{alarms.length}</span> : null}<Tip items={TIP} /></h3>
      </header>
      {groups.length === 0 ? <p className="p-empty-line">다가오는 알람이 없습니다 — 일정 편집기의 「알람」에서 겁니다</p> : null}
      {groups.map((g) => (
        <section key={g.k} className="c-al-day">
          <div className="c-al-head"><span className="c-tx c-ell">{dayTitle(g.k, today)}</span></div>
          {g.items.map((a) => {
            const d = a.rec.data;
            return (
              <button key={a.rec.id + ':' + a.minutes} type="button" className="c-al-row" data-event-id={a.rec.id} data-role="alarm-row"
                      onClick={() => onOpen(a.rec)}>
                <BellOutlined className="c-al-ico" />
                <b className="c-al-at c-tx">{timeOf(a.at)}</b>
                <span className="c-al-title c-tx c-ell">{d.title}</span>
                <span className="c-al-meta c-tx c-ell">{alarmLabel(a.minutes, d.all_day)} · {startText(d, g.k)}</span>
              </button>);
          })}
        </section>
      ))}
    </div>
  );
}
