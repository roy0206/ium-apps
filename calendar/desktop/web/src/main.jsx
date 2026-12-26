import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {App as AntApp, Button, Checkbox, ConfigProvider, Segmented, Tooltip, Typography} from 'antd';
import {BellOutlined, CalendarOutlined, EyeInvisibleOutlined, EyeOutlined, LeftOutlined, PlusOutlined,
        RightOutlined} from '@ant-design/icons';
import koKR from 'antd/locale/ko_KR';
import dayjs from 'dayjs';
import 'dayjs/locale/ko';
import {cssVars, frameTheme} from './theme.js';
import {Tip} from './ui.jsx';
import {addDays, cursorOf, eventsByDay, gridRange, isCancelled, isoDate, isoMinute,
        monthGrid, monthShort, monthTitle, newEventDay, shiftMonth, upcomingAlarms} from './lib.js';
import * as store from './store.js';
import {MonthView} from './MonthView.jsx';
import {NarrowView} from './NarrowView.jsx';
import {AlarmsView} from './AlarmsView.jsx';
import {DaySheet, EventEditor} from './Editor.jsx';
import './proto.css';
import './app.css';

dayjs.locale('ko');

/* ═══ 일정 앱 — desktop 화면 ═══════════════════════════════════════════════════════════
 *
 * 본체와는 틀이 넣어 주는 window.ium(SDK)으로만 말한다. 같은 앱이 칸 여럿에 동시에 설 수 있으므로 보는 달·고른 날·
 * 화면(달력/알람)은 **칸마다 제 상태**이고, 자료는 store 하나(`store.js`)가 알림으로 맞춘다.
 *
 * 폭에 따라 셋: 넓으면 달 격자(MonthView), 좁거나 낮으면 작은 달 + 일정 목록(NarrowView). 맨 윗줄 양끝은 틀의
 * 고정 단추(왼쪽 위 ⠿, 오른쪽 위 ⋯ ✕) 자리라 SDK 가 준 치수(--ium-inset-*)만큼 비운다.
 */

const ALARM_DAYS = 60;              // 알람 보기가 읽는 앞날(일). 알람은 시작 28일 전까지라 그 안의 시작만 본다

const HEAD_TIP = [
  ['날 누르기', '빈 날이면 새 일정, 일정이 있으면 그 날 목록'],
  ['키보드', '화살표 날 옮기기 · Enter 열기 · N 새 일정 · PageUp/PageDown 달 · T 오늘 · Delete 지우기(일정에 초점)'],
  ['여러 날', '주마다 가로 띠 하나 · 칸이 모자라면 「+N」'],
  ['알람', '설정·저장·보기까지 — 아직 울리지는 않습니다'],
];

function useSize(ref) {
  const [size, setSize] = useState({w: window.innerWidth, h: window.innerHeight});
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setSize({w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height)}));
    ro.observe(el); return () => ro.disconnect();
  }, [ref]);
  return size;
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  return now;
}

function CalendarApp() {
  const {message} = AntApp.useApp();
  const rootRef = useRef(null);
  const size = useSize(rootRef);
  const now = useNow();
  const today = isoDate(now);
  const sv = store.useStoreVersion();

  const [view, setView] = useState('month');                     // 'month' | 'alarms'
  const [cursor, setCursor] = useState(() => cursorOf(today));
  const [selected, setSelected] = useState(today);
  const [showCancelled, setShowCancelled] = useState(false);
  const [editor, setEditor] = useState(null);                    // {id | null, day}
  const [sheet, setSheet] = useState(null);                      // 날짜 key
  const [loadErr, setLoadErr] = useState(null);
  const [kbFocus, setKbFocus] = useState(0);                     // 키보드로 옮겼을 때만 초점을 따라가게

  const narrow = size.w < 460 || size.h < 260;
  const tier = size.w >= 640 ? 'wide' : size.w >= 420 ? 'mid' : size.w >= 240 ? 'narrow' : 'tiny';

  const keys = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor.year, cursor.month]);
  const range = useMemo(() => gridRange(keys), [keys]);

  const load = useCallback(async () => {
    try {
      store.start(() => message.info({content: '연결이 다시 붙어 새로 읽었습니다', key: 'resync', duration: 2}));
      await store.loadRange('month', range.from, range.to);
      setLoadErr(null);
    } catch (e) { setLoadErr(e); }
  }, [range.from, range.to, message]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (view !== 'alarms') return;
    store.loadRange('alarms', today, addDays(today, ALARM_DAYS)).catch((e) => setLoadErr(e));
  }, [view, today]);

  const visible = useMemo(() => store.allRecords().filter((r) => showCancelled || !isCancelled(r.data)),
    [sv, showCancelled]);                                       // eslint-disable-line react-hooks/exhaustive-deps
  const byDay = useMemo(() => eventsByDay(visible), [visible]);
  const alarms = useMemo(() => upcomingAlarms(store.allRecords().filter((r) => r.data.start < addDays(today, ALARM_DAYS)), isoMinute(now)),
    [sv, now, today]);                                          // eslint-disable-line react-hooks/exhaustive-deps

  /* ── 조작 ── */
  const goMonth = useCallback((step) => {
    const n = shiftMonth(cursor, step);
    const last = new Date(n.year, n.month + 1, 0).getDate();
    const d = Math.min(Number(selected.slice(8, 10)), last);
    setCursor(n);
    setSelected(`${n.year}-${String(n.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }, [cursor, selected]);
  const goToday = useCallback(() => { setView('month'); setCursor(cursorOf(today)); setSelected(today); }, [today]);
  const select = useCallback((key, fromKeyboard) => {
    setSelected(key);
    const c = cursorOf(key);
    setCursor((cur) => (cur.year === c.year && cur.month === c.month ? cur : c));
    if (fromKeyboard) setKbFocus((n) => n + 1);
  }, []);
  const openNew = useCallback((day) => { setSheet(null); setEditor({id: null, day}); }, []);
  const openEvent = useCallback((rec, day) => { setSheet(null); setEditor({id: rec.id, day: day || rec.data.start.slice(0, 10)}); }, []);
  /* 날 열기 — 빈 날이면 바로 새 일정, 일정이 있으면 그 날 목록 */
  const openDay = useCallback((key) => {
    select(key);
    if ((byDay.get(key) || []).length) setSheet(key); else openNew(key);
  }, [byDay, select, openNew]);

  const removeWithUndo = useCallback(async (rec) => {
    const title = rec.data.title;
    try {
      const res = await store.deleteEvent(rec.id, rec.version);
      const mk = `del-${res.tx}`;
      const undo = async () => {
        message.destroy(mk);
        try { await store.revertTx(res.tx); message.success({content: '되돌렸습니다', duration: 2}); }
        catch (e) { message.error({content: e.status === 409 ? '되돌리지 못했습니다 — 그사이 같은 일정이 다시 바뀌었습니다' : `되돌리지 못했습니다 — ${store.errorText(e)}`, duration: 4}); }
      };
      message.open({key: mk, type: 'success', duration: 8, content: (
        <span data-role="undo-toast">「{title}」 지웠습니다 <Button size="small" type="link" data-role="undo" onClick={undo}>되돌리기</Button></span>)});
      return true;
    } catch (e) {
      message.error({content: e.status === 409 ? '다른 곳에서 먼저 바뀌어 지우지 않았습니다 — 다시 확인해 주세요' : `지우지 못했습니다 — ${store.errorText(e)}`, duration: 4});
      return false;
    }
  }, [message]);

  /* ── 틀: 문서 이름·앱 menu ── */
  useEffect(() => { window.ium.setDocumentTitle(view === 'alarms' ? '알람' : monthTitle(cursor.year, cursor.month)); },
    [view, cursor.year, cursor.month]);
  const act = useRef({});
  act.current = {goMonth, goToday, openNew, setView, setShowCancelled, cursor, selected, today};
  useEffect(() => {
    window.ium.setMenu([{label: '일정', items: [
      {id: 'new', label: '새 일정', shortcut: 'Ctrl+N'},
      {id: 'today', label: '오늘로'},
      {id: 'prev', label: '이전 달'},
      {id: 'next', label: '다음 달'},
      {separator: true},
      {id: 'view-month', label: (view === 'month' ? '✓ ' : '') + '달력 보기'},
      {id: 'view-alarms', label: (view === 'alarms' ? '✓ ' : '') + '알람 보기'},
      {separator: true},
      {id: 'cancelled', label: (showCancelled ? '✓ ' : '') + '취소한 일정 보기'},
    ]}]);
  }, [view, showCancelled]);
  useEffect(() => {
    window.ium.onMenu((id) => {
      const a = act.current;
      if (id === 'new') { a.setView('month'); a.openNew(newEventDay(a.cursor, a.selected, a.today)); }
      if (id === 'today') a.goToday();
      if (id === 'prev') { a.setView('month'); a.goMonth(-1); }
      if (id === 'next') { a.setView('month'); a.goMonth(1); }
      if (id === 'view-month') a.setView('month');
      if (id === 'view-alarms') a.setView('alarms');
      if (id === 'cancelled') a.setShowCancelled((v) => !v);
    });
  }, []);

  /* ── 키보드 — 대화 상자가 없고 입력 칸 밖일 때 ── */
  const kb = useRef({});
  kb.current = {editor, sheet, view, selected, byDay, select, openDay, openNew, goMonth, goToday, removeWithUndo};
  useEffect(() => {
    const onKey = (e) => {
      const s = kb.current;
      if (s.editor || s.sheet || e.defaultPrevented) return;
      if (e.target.closest && e.target.closest('input, textarea, [contenteditable], .ant-select, .ant-picker, .ant-modal')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const id = e.target.closest && e.target.closest('[data-event-id]')?.getAttribute('data-event-id');
      if (e.key === 'Delete' && id) {
        const rec = store.getRecord(id); if (rec) { e.preventDefault(); s.removeWithUndo(rec); }
        return;
      }
      if (s.view !== 'month') return;
      const step = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7}[e.key];
      if (step) { e.preventDefault(); s.select(addDays(s.selected, step), true); return; }
      if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); s.goMonth(e.key === 'PageUp' ? -1 : 1); setKbFocus((n) => n + 1); return; }
      if (e.key === 't' || e.key === 'T' || e.key === 'Home') { e.preventDefault(); s.goToday(); setKbFocus((n) => n + 1); return; }
      if (e.key === 'n' || e.key === 'N') { e.preventDefault(); s.openNew(s.selected); return; }
      if (e.key === 'Enter' && !id && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); s.openDay(s.selected); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* ── 그리기 ── */
  const bar = (
    <Toolbar tier={tier} view={view} cursor={cursor} today={today} showCancelled={showCancelled}
             onPrev={() => goMonth(-1)} onNext={() => goMonth(1)} onToday={goToday} onView={setView}
             onCancelled={setShowCancelled} onNew={() => { setView('month'); openNew(newEventDay(cursor, selected, today)); }}
             alarmCount={alarms.length} />
  );
  const body = view === 'alarms'
    ? <AlarmsView alarms={alarms} today={today} narrow={size.w < 420} onOpen={(rec) => openEvent(rec)} />
    : narrow
      ? <NarrowView keys={keys} cursor={cursor} today={today} selected={selected} byDay={byDay} height={size.h} width={size.w}
                    kbFocus={kbFocus} onSelect={select} onOpenDay={openDay} onOpen={openEvent} onNew={openNew} />
      : <MonthView keys={keys} cursor={cursor} today={today} selected={selected} records={visible} byDay={byDay}
                   kbFocus={kbFocus} onOpenDay={openDay} onOpen={openEvent} onMore={(k) => { select(k); setSheet(k); }} />;
  return (
    <div className="c-app" ref={rootRef} data-role="calendar" data-mode={view === 'alarms' ? 'alarms' : narrow ? 'narrow' : 'month'}>
      {bar}
      {loadErr ? (
        <div className="c-err" data-role="load-error">
          <Typography.Text type="danger">일정을 읽지 못했습니다 — {store.errorText(loadErr)}</Typography.Text>
          <Button size="small" type="link" onClick={load}>다시</Button>
        </div>) : null}
      {body}
      {sheet ? <DaySheet day={sheet} today={today} records={byDay.get(sheet) || []} onClose={() => setSheet(null)}
                         onOpen={(rec) => openEvent(rec, sheet)} onNew={() => openNew(sheet)} onDelete={removeWithUndo} /> : null}
      {editor ? <EventEditor key={editor.id || 'new'} id={editor.id} day={editor.day} now={now} onClose={() => setEditor(null)}
                             onDelete={async (rec) => { if (await removeWithUndo(rec)) setEditor(null); }} /> : null}
    </div>
  );
}

function Toolbar({tier, view, cursor, today, showCancelled, onPrev, onNext, onToday, onView, onCancelled, onNew, alarmCount}) {
  const sameYear = String(cursor.year) === today.slice(0, 4);
  const small = tier === 'narrow' || tier === 'tiny';
  const title = small ? (sameYear ? monthShort(cursor.year, cursor.month) : `${String(cursor.year).slice(2)}년 ${cursor.month + 1}월`)
    : monthTitle(cursor.year, cursor.month);
  const icon = (label, ic, onClick, extra = {}) => (
    <Tooltip title={label} mouseEnterDelay={0.5}><Button size="small" type="text" icon={ic} aria-label={label} onClick={onClick} {...extra} /></Tooltip>);
  return (
    <div className={'c-bar t-' + tier} data-role="toolbar">
      {view === 'alarms'
        ? <>{tier !== 'wide' ? icon('달력으로', <LeftOutlined />, () => onView('month'), {'data-role': 'back'}) : null}
            <h2 className="c-title c-tx c-ell" data-role="month-title">알람</h2></>
        : <>
            {icon('이전 달', <LeftOutlined />, onPrev, {'data-role': 'prev'})}
            <h2 className="c-title c-tx c-ell" data-role="month-title">{title}</h2>
            {icon('다음 달', <RightOutlined />, onNext, {'data-role': 'next'})}
            {tier === 'tiny' ? null
              : small ? icon('오늘', <CalendarOutlined />, onToday, {'data-role': 'today'})
              : <Button size="small" onClick={onToday} data-role="today">오늘</Button>}
          </>}
      <span className="c-grow" />
      {tier === 'wide' ? (
        <>
          <Segmented size="small" value={view} onChange={onView} data-role="view-switch"
                     options={[{value: 'month', label: <span className="c-tx">달력</span>},
                              {value: 'alarms', label: <span className="c-tx">{alarmCount ? `알람 ${alarmCount}` : '알람'}</span>}]} />
          {view === 'month'
            ? <Checkbox checked={showCancelled} onChange={(e) => onCancelled(e.target.checked)} data-role="show-cancelled">취소한 것도</Checkbox>
            : null}
          <Tip items={HEAD_TIP} />
          <Button size="small" type="primary" icon={<PlusOutlined />} onClick={onNew} data-role="new">새 일정</Button>
        </>
      ) : (
        <>
          {tier === 'mid' && view === 'month'
            ? icon(showCancelled ? '취소한 일정 숨기기' : '취소한 일정 보기', showCancelled ? <EyeOutlined /> : <EyeInvisibleOutlined />,
                   () => onCancelled(!showCancelled), {'data-role': 'show-cancelled', className: showCancelled ? 'on' : ''})
            : null}
          {tier === 'mid' && view === 'month' ? icon('알람 보기', <BellOutlined />, () => onView('alarms'), {'data-role': 'alarms'}) : null}
          {icon('새 일정', <PlusOutlined />, onNew, {'data-role': 'new', type: 'primary'})}
        </>
      )}
    </div>
  );
}

/* 글자 세로 가운데 — 줄 높이를 정해 둔 한 줄 칸(input·Select·DatePicker)은 text-box-trim 을 쓸 수 없다(<input> 은 잘라내면
   glyph 가 잘린다). 그 칸에서 글자는 「(ascent − descent)/2 − (ink 위 − ink 아래)/2」 만큼 가운데보다 내려가 있다 — ascent·descent
   는 맨 앞 font 의 것(layout 이 쓰는 값 그대로 canvas 가 준다), ink 는 실제로 그린 한글·Latin. font 를 적어 두지 않고 지금 쓰는
   font 로 잰다(Windows 의 Segoe UI + 맑은 고딕이든 이 container 의 DejaVu + Noto 든). 0.5px 단위로 둥근다. */
function measureTextShift(fontFamily) {
  try {
    const c = document.createElement('canvas').getContext('2d');
    c.font = `13px ${fontFamily}`;
    const m = c.measureText('일정 저장 취소 Hx');
    const s = Math.round(((m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * 2) / 2;
    return Number.isFinite(s) ? Math.max(-3, Math.min(3, s)) : 0;
  } catch (e) { return 0; }
}

function Root() {
  useLayoutEffect(() => {
    const vars = cssVars(false);
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
    const s = measureTextShift(vars['--p-font']);
    const r = document.documentElement.style;
    r.setProperty('--c-shift', `${s}px`);                                   // + 면 글자가 낮다 → 그만큼 올린다
    r.setProperty('--c-up2', `${Math.max(0, s) * 2}px`); r.setProperty('--c-dn2', `${Math.max(0, -s) * 2}px`);
    r.setProperty('--c-sh2', `${Math.abs(s) * 2}px`);
    document.documentElement.dataset.textShift = String(s);
  }, []);
  return (
    <ConfigProvider locale={koKR} theme={frameTheme(false)}
                    getPopupContainer={(node) => (node && node.closest && node.closest('.ant-modal-body, .ant-drawer-body')) || document.body}>
      <AntApp className="p-root" message={{maxCount: 3, top: 30}}><CalendarApp /></AntApp>
    </ConfigProvider>
  );
}


/* 대화 상자·서랍 안에서 popup 이 열리면 그 popup 이 보이게 그 상자를 굴린다 — 낮은 칸(최소 140px)에서 popup 이 아래로 열려
   보이지 않던 것(반응형 전수 2026-12-25). antd 가 자리를 잡은 뒤(class 가 바뀐 뒤 160ms) 한 번 굴린다. */
const POP_SEL = '.ant-picker-dropdown, .ant-select-dropdown, .ant-dropdown';
function revealPopupsInLayers() {
  if (window.__iumRevealPopups) return; window.__iumRevealPopups = true;
  const timers = new WeakMap();
  const later = (el) => {
    clearTimeout(timers.get(el));
    timers.set(el, setTimeout(() => {
      if (!el.isConnected || /-hidden\b/.test(el.className) || !el.closest('.ant-modal-wrap, .ant-drawer-body')) return;
      el.scrollIntoView({block: 'nearest', inline: 'nearest'});
    }, 160));
  };
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'attributes') { if (m.target instanceof Element && m.target.matches(POP_SEL)) later(m.target); continue; }
      for (const n of m.addedNodes) {
        if (!(n instanceof Element)) continue;
        if (n.matches(POP_SEL)) later(n);
        n.querySelectorAll && n.querySelectorAll(POP_SEL).forEach(later);
      }
    }
  }).observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style']});
}

window.ium.ready.then(() => { revealPopupsInLayers(); createRoot(document.getElementById('root')).render(<Root />); });
