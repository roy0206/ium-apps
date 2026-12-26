import {useEffect, useRef} from 'react';
import {Button} from 'antd';
import {BellOutlined, PlusOutlined} from '@ant-design/icons';
import {DOW, dayOf, dayTitle, eventWhenOn, parseDay, timeOf} from './lib.js';

/* ═══ 좁은 칸 — 작은 달 + 일정 목록(agenda) ═══════════════════════════════════════════════
 *
 * 사이드카(200px~)나 낮은 칸에서는 날 칸에 제목이 들어가지 않는다. 기존 화면의 폰 판단과 같다: 달은 **있다는 사실만
 * 점으로**, 이름은 그 아래 목록에서 읽는다(「개요 먼저」). 높이가 모자라면 작은 달을 빼고 목록만 둔다.
 * 목록은 이 달에서 일정이 있는 날 + 고른 날 + 오늘(이 달이면). 여러 날 일정은 걸친 날마다 한 줄(「~10:00」·「2/3일」).
 */
export function NarrowView({keys, cursor, today, selected, byDay, height, width, kbFocus, onSelect, onOpenDay, onOpen, onNew}) {
  const ym = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;
  const showMini = height >= 330;
  const listRef = useRef(null);
  const miniRef = useRef(null);

  const days = [];
  for (const k of keys) {
    if (k.slice(0, 7) !== ym) continue;
    const n = (byDay.get(k) || []).length;
    if (n || k === selected || k === today) days.push(k);
  }

  // 고른 날이 바뀌면 목록을 그 날로 굴린다. 자료가 늦게 와 앞의 날들이 끼어들면 한 번 더(사람이 굴린 뒤의 동기 알림에는 다시 굴리지 않는다).
  const scrolledFor = useRef('');
  useEffect(() => {
    const el = listRef.current && listRef.current.querySelector(`[data-agenda-day="${selected}"]`);
    const key = `${ym}|${selected}|${days.length > 1 ? 'data' : 'empty'}`;
    // scrollIntoView 는 조상(칸 전체)까지 굴려 맨 윗줄이 밀린다 — 목록 상자만 굴린다
    if (el && scrolledFor.current !== key) { listRef.current.scrollTop = el.offsetTop - listRef.current.offsetTop; scrolledFor.current = key; }
  }, [selected, ym, days.length]);
  useEffect(() => {
    if (!kbFocus) return;
    const el = miniRef.current && miniRef.current.querySelector(`[data-day="${selected}"]`);
    if (el) el.focus({preventScroll: true});
  }, [kbFocus, selected]);

  return (
    <div className="c-narrow" data-role="narrow">
      {showMini ? (
        <div className="c-mini" ref={miniRef} role="grid" aria-label="달력">
          {DOW.map((d, i) => <span key={d} className={'c-mini-dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '')}>{d}</span>)}
          {keys.map((k) => {
            const d = parseDay(k);
            const n = (byDay.get(k) || []).length;
            const cls = ['c-mini-day', k.slice(0, 7) !== ym ? 'out' : '', k === today ? 'today' : '', k === selected ? 'sel' : '',
                         d.getDay() === 0 ? 'sun' : '', d.getDay() === 6 ? 'sat' : ''].filter(Boolean).join(' ');
            return (
              <button key={k} type="button" className={cls} data-day={k} tabIndex={k === selected ? 0 : -1}
                      aria-label={`${dayTitle(k, today)} — 일정 ${n}건`} aria-selected={k === selected}
                      onClick={() => (n ? onSelect(k) : onOpenDay(k))}>
                <span className="c-tx">{d.getDate()}</span>{n ? <i className="c-dot" /> : null}
              </button>);
          })}
        </div>) : null}
      <div className="c-agenda" ref={listRef} data-role="agenda">
        {days.length === 0 ? <p className="p-empty-line">이 달에 일정이 없습니다</p> : null}
        {days.map((k) => {
          const list = byDay.get(k) || [];
          return (
            <section key={k} className={'c-ag-day' + (k === selected ? ' sel' : '') + (k === today ? ' today' : '')} data-agenda-day={k}>
              <header className="c-ag-head" onClick={() => onSelect(k)}>
                <span className="c-tx c-ell">{dayTitle(k, today)}</span>
                <Button size="small" type="text" icon={<PlusOutlined />} aria-label={`${dayTitle(k)} 새 일정`}
                        onClick={(e) => { e.stopPropagation(); onNew(k); }} />
              </header>
              {list.length === 0 ? <p className="c-ag-empty">일정 없음</p> : null}
              {list.map((rec) => {
                const d = rec.data;
                return (
                  <button key={rec.id} type="button" className={'c-ag-row' + (k < today ? ' past' : '')
                            + (d.status === 'cancelled' ? ' cancelled' : '') + (d.status === 'done' ? ' done' : '')}
                          data-event-id={rec.id} data-role="agenda-row" onClick={() => onOpen(rec, k)}>
                    <span className="c-ag-when c-tx" title={eventWhenOn(d, k)}>
                      {width < 300 && !d.all_day && dayOf(d.start) === dayOf(d.end) ? timeOf(d.start) : eventWhenOn(d, k)}</span>
                    <span className="c-ag-title c-tx c-ell">{d.title}{d.alarms && d.alarms.length ? <BellOutlined className="c-bell" aria-label="알람" /> : null}</span>
                    {d.location ? <span className="c-ag-loc c-tx c-ell">{d.location}</span> : null}
                  </button>);
              })}
            </section>);
        })}
      </div>
    </div>
  );
}
