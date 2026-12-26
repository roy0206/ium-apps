import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {DOW, cellCapacity, dayTitle, eventWhen, layoutMonth, parseDay, timeOf} from './lib.js';

/* ═══ 달 격자 — 넓은 칸 ═══════════════════════════════════════════════════════════════
 *
 * 6주 42칸, 일요일부터. 주 줄 하나가 CSS grid 하나다: 열 일곱, 줄은 [날짜 줄, lane 줄 cap 개, 나머지]. 칸 바탕(누르면 그
 * 날을 연다)이 모든 줄을 덮고, 그 위에 여러 날 띠(열을 가로지름)·하루짜리 칩·「+N」이 줄마다 선다. cap 은 주 줄 높이에서
 * 온다 — 칸이 크면 더 많이, 작으면 「+N」이 일찍.
 *
 * 기존 화면에서 가져온 것: 일요일 빨강·토요일 강조색·오늘 테두리·다른 달 흐림·지난 일정 흐림·시각은 제목 앞의 옅은 글자.
 */
const DATE_H = 18, LINE_H = 17;

export function MonthView({keys, cursor, today, selected, records, byDay, kbFocus, onOpenDay, onOpen, onMore}) {
  const weeksRef = useRef(null);
  const [box, setBox] = useState({w: 700, h: 480});
  useLayoutEffect(() => {
    const el = weeksRef.current; if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setBox({w: e.contentRect.width, h: e.contentRect.height}));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const cap = cellCapacity(box.h / 6, DATE_H, LINE_H);
  // 열이 좁으면 시각을 빼고 이름만 — 「이름이 먼저다」(기존 화면 R5). 시각은 title(hover)에 남는다.
  const showTime = box.w / 7 >= 104;
  const weeks = useMemo(() => layoutMonth(records, keys, cap), [records, keys, cap]);
  const ym = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;

  // 키보드로 날을 옮기면 초점도 그 칸으로(마우스로 누를 때는 건드리지 않는다)
  useEffect(() => {
    if (!kbFocus) return;
    const el = weeksRef.current && weeksRef.current.querySelector(`[data-day="${selected}"]`);
    if (el) el.focus({preventScroll: true});
  }, [kbFocus, selected, keys]);

  return (
    <div className="c-month" data-role="month" data-cap={cap}>
      <div className="c-dow">{DOW.map((d, i) => <span key={d} className={i === 0 ? 'sun' : i === 6 ? 'sat' : ''}><span className="c-tx">{d}</span></span>)}</div>
      <div className="c-weeks" ref={weeksRef} role="grid" aria-label="달력">
        {weeks.map((w) => (
          <div key={w.keys[0]} className="c-week" role="row"
               style={{gridTemplateRows: `${DATE_H}px repeat(${cap}, ${LINE_H}px) minmax(0, 1fr)`}}>
            {w.keys.map((k, i) => {
              const d = parseDay(k);
              const n = (byDay.get(k) || []).length;
              const cls = ['c-day', k.slice(0, 7) !== ym ? 'out' : '', k === today ? 'today' : '', k === selected ? 'sel' : '',
                           d.getDay() === 0 ? 'sun' : '', d.getDay() === 6 ? 'sat' : ''].filter(Boolean).join(' ');
              return (
                <div key={k} className={cls} role="gridcell" data-day={k} tabIndex={k === selected ? 0 : -1}
                     aria-selected={k === selected} aria-label={`${dayTitle(k, today)} — 일정 ${n}건`}
                     style={{gridColumn: i + 1, gridRow: '1 / -1'}} onClick={() => onOpenDay(k)} />);
            })}
            {w.keys.map((k, i) => {
              const d = parseDay(k);
              return <span key={'n' + k} className={'c-num' + (k === today ? ' today' : '') + (k.slice(0, 7) !== ym ? ' out' : '')} style={{gridColumn: i + 1, gridRow: 1}}
                           aria-hidden="true"><span className="c-tx c-ell">{d.getDate() === 1 ? `${d.getMonth() + 1}월 1일` : d.getDate()}</span></span>;
            })}
            {w.bands.map((b) => {
              const data = b.rec.data;
              const past = data.end.slice(0, 10) < today;
              return (
                <button key={'b' + b.rec.id} type="button" data-event-id={b.rec.id} data-role="band"
                        className={'c-band' + (b.contL ? ' cont-l' : '') + (b.contR ? ' cont-r' : '') + (past ? ' past' : '')
                                   + (data.status === 'cancelled' ? ' cancelled' : '') + (data.status === 'done' ? ' done' : '')}
                        style={{gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.row + 2}}
                        title={`${data.title} · ${eventWhen(data)}${data.location ? ' · ' + data.location : ''}`}
                        onClick={(e) => { e.stopPropagation(); onOpen(b.rec, w.keys[b.from]); }}>
                  <span className="c-tx c-ell">{showTime && !data.all_day && !b.contL ? <b>{timeOf(data.start)}</b> : null}{data.title}</span>
                </button>);
            })}
            {w.cells.map((c, i) => [
              ...c.chips.map(({rec, row}) => {
                const data = rec.data;
                return (
                  <button key={'c' + rec.id} type="button" data-event-id={rec.id} data-role="chip"
                          className={'c-chip' + (data.all_day ? ' allday' : '') + (c.key < today ? ' past' : '')
                                     + (data.status === 'cancelled' ? ' cancelled' : '') + (data.status === 'done' ? ' done' : '')}
                          style={{gridColumn: i + 1, gridRow: row + 2}}
                          title={`${data.title} · ${eventWhen(data)}${data.location ? ' · ' + data.location : ''}`}
                          onClick={(e) => { e.stopPropagation(); onOpen(rec, c.key); }}>
                    <span className="c-tx c-ell">{showTime && !data.all_day ? <b>{timeOf(data.start)}</b> : null}{data.title}</span>
                  </button>);
              }),
              c.more > 0 ? (
                <button key={'m' + c.key} type="button" className="c-more" data-role="more"
                        style={{gridColumn: i + 1, gridRow: c.moreRow + 2}} aria-label={`${dayTitle(c.key)} 일정 ${c.more}건 더 보기`}
                        onClick={(e) => { e.stopPropagation(); onMore(c.key); }}><span className="c-tx">+{c.more}</span></button>) : null,
            ])}
          </div>
        ))}
      </div>
    </div>
  );
}
