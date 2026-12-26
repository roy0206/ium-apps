/* ═══ 일정 앱 — 그리는 것과 무관한 계산 ═══════════════════════════════════════════════
 *
 * 날짜 셈·달 격자·띠와 칩의 배치·알람 시각·저장 본문. 화면(React)도 SDK 도 모른다 — 시험(`test/lib.test.js`,
 * node --test)이 이 파일만 붙잡고 확인한다.
 *
 * 자료의 모양은 `schemas/event.json` 이다: start·end 하나씩, 종일이면 `YYYY-MM-DD`(end 는 마지막 날, 그날 포함),
 * 아니면 `YYYY-MM-DDTHH:MM`(시간대 없는 벽시계 시각). 날짜 key 는 늘 `YYYY-MM-DD` 글자이고 비교는 글자 순서로 한다.
 */

export const DOW = ['일', '월', '화', '수', '목', '금', '토'];
/* 밤을 넘긴 시각 일정의 다음 날 문턱 — 기존 화면(`lib.jsx` NEXT_DAY_THRESHOLD)과 같은 관례. 끝이 다음 날 이 시각보다
   이르면(예: 23:00~01:00) 그 날 칸에는 서지 않는다. */
export const NEXT_DAY_THRESHOLD = '06:00';
export const STATUS_LABEL = {scheduled: '예정', done: '완료', cancelled: '취소'};

const pad2 = (n) => String(n).padStart(2, '0');

/* 지역 시각 기준 `YYYY-MM-DD` — toISOString() 은 UTC 로 잘라 자정 근처가 하루 밀린다. */
export const isoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const isoClock = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
export const isoMinute = (d) => `${isoDate(d)}T${isoClock(d)}`;
/* 날짜 글자 → 지역 자정. `new Date('2026-09-01')` 은 UTC 로 읽혀 하루 밀리므로 쪼개서 만든다. */
export function parseDay(key) {
  const [y, m, d] = String(key).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}
/* `YYYY-MM-DDTHH:MM` 또는 `YYYY-MM-DD`(→ 0시) → 지역 Date */
export function parseMinute(text) {
  const s = String(text);
  const d = parseDay(s);
  if (s.length >= 16) d.setHours(Number(s.slice(11, 13)), Number(s.slice(14, 16)), 0, 0);
  return d;
}
export const addDays = (key, n) => { const d = parseDay(key); d.setDate(d.getDate() + n); return isoDate(d); };
export const addMinutes = (text, n) => { const d = parseMinute(text); d.setMinutes(d.getMinutes() + n); return isoMinute(d); };
export const dayOf = (s) => String(s || '').slice(0, 10);
export const timeOf = (s) => (String(s || '').length >= 16 ? String(s).slice(11, 16) : '');
export const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 86400000);

export const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/* ── 달 ────────────────────────────────────────────────────────────── */

/* 늘 6주(42칸), 일요일부터 — 달마다 높이가 달라지면 넘길 때 화면이 튄다(기존 화면 그대로). */
export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  return Array.from({length: 42}, (_, i) => isoDate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
}
export const monthTitle = (year, month) => `${year}년 ${month + 1}월`;
export const monthShort = (year, month) => `${month + 1}월`;
export function shiftMonth(cur, step) {
  const d = new Date(cur.year, cur.month + step, 1);
  return {year: d.getFullYear(), month: d.getMonth()};
}
/* 「12월 25일 (금)」 — 오늘·내일·어제는 그 말을 앞에 붙인다(today 를 줄 때만). */
export function dayTitle(key, today) {
  const d = parseDay(key);
  const base = `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
  if (!today) return base;
  const n = daysBetween(today, key);
  const word = n === 0 ? '오늘' : n === 1 ? '내일' : n === -1 ? '어제' : '';
  const year = d.getFullYear() !== parseDay(today).getFullYear() ? `${d.getFullYear()}년 ` : '';
  return word ? `${word} · ${base}` : year + base;
}

/* 이 달의 query 범위 — 격자 첫 칸부터 마지막 칸 다음 날 0시 전까지. 겹치는 일정 = start < 끝 && end >= 처음
   (usage.md 「찾기」). 기간의 끝을 다음 날 날짜로 주는 까닭: "2026-12-31T10:00" < "2027-01-01". */
export function gridRange(keys) {
  return {from: keys[0], to: addDays(keys[keys.length - 1], 1)};
}
export const overlaps = (data, from, to) => !!data && String(data.start) < to && String(data.end) >= from;

/* ── 일정 하나가 서는 날 ──────────────────────────────────────────────── */

/* 화면에 서는 [첫 날, 마지막 날]. 끝이 시작보다 앞인 망가진 자료는 하루짜리로 본다. 시각 일정이 밤을 넘겨 다음 날
   문턱(06:00) 전에 끝나면 그 날은 빼고, 끝이 정확히 다음 날 0시이면 그 날도 뺀다. */
export function eventDays(data) {
  const first = dayOf(data.start);
  let last = dayOf(data.end) || first;
  if (!DATE_RE.test(first)) return null;
  if (!DATE_RE.test(last) || last < first) last = first;
  if (!data.all_day && last > first && timeOf(data.end) < NEXT_DAY_THRESHOLD) last = addDays(last, -1);
  if (last < first) last = first;
  return {first, last};
}
export const isMultiDay = (data) => { const s = eventDays(data); return !!s && s.last > s.first; };
export const isCancelled = (data) => !!data && data.status === 'cancelled';

/* 같은 날 안의 순서: 종일 먼저, 그다음 시작 시각, 같으면 제목. */
export function compareEvents(a, b) {
  const ad = a.data, bd = b.data;
  if (!!ad.all_day !== !!bd.all_day) return ad.all_day ? -1 : 1;
  return String(ad.start).localeCompare(String(bd.start)) || String(ad.end).localeCompare(String(bd.end))
    || String(ad.title).localeCompare(String(bd.title)) || String(a.id).localeCompare(String(b.id));
}

/* 칸·목록에 서는 시각 글 — 「종일」·「14:00–15:00」·여러 날이면 날짜까지. */
export function eventWhen(data) {
  const s = eventDays(data);
  const md = (k) => { const d = parseDay(k); return `${d.getMonth() + 1}/${d.getDate()}`; };
  if (data.all_day) return s && s.last > s.first ? `${md(s.first)}–${md(s.last)} 종일` : '종일';
  const st = timeOf(data.start), et = timeOf(data.end);
  if (dayOf(data.start) === dayOf(data.end)) return et && et !== st ? `${st}–${et}` : st;
  return `${md(dayOf(data.start))} ${st} – ${md(dayOf(data.end))} ${et}`;
}
/* 한 날(key) 안에서의 시각 글 — 여러 날 일정의 가운데 날은 「종일」, 마지막 날은 「~10:00」. */
export function eventWhenOn(data, key) {
  const s = eventDays(data);
  if (!s || s.first === s.last) return eventWhen(data);
  if (data.all_day) return `종일 (${daysBetween(s.first, key) + 1}/${daysBetween(s.first, s.last) + 1}일)`;
  if (key === s.first) return `${timeOf(data.start)}~`;
  if (key === dayOf(data.end)) return `~${timeOf(data.end)}`;
  if (key === s.last) return `~다음 날 ${timeOf(data.end)}`;
  return '종일';
}

/* ── 달 격자 위의 배치 ─────────────────────────────────────────────────
 *
 * 여러 날 일정은 주 줄마다 **띠** 하나(그 주에서 이어지는 칸을 가로지른다), 하루짜리는 그 날 칸의 **칩**이다.
 * 칸 하나의 줄 수(cap)는 화면 높이에서 온다. 주마다:
 *   · 띠를 「이 주에서 먼저 서는 조각, 같으면 긴 조각」 순서로 비어 있는 가장 위 줄에 앉히고(기존 학사 띠 셈),
 *     이어서 칩을 날마다(종일 먼저·시각 순) 그 칸의 비어 있는 가장 위 줄에 앉힌다 — 띠가 없는 칸은 칩이 위에서부터 찬다.
 *   · 줄 cap 이상에 앉은 것이 있는 칸은 넘친 칸이다. 넘친 칸의 마지막 줄(cap-1)은 「+N」 자리라 거기 앉은 것도 가린다.
 *     가린 것이 띠면 그 띠가 걸친 다른 칸도 넘친 칸이 된다(끝까지 되풀이).
 *   · 「+N」 = 그 칸에 걸친 것 중 가려진 수.
 * 돌려주는 것: weeks[w] = {keys, bands: [{rec, row, from, to, contL, contR}], cells: [{key, chips: [{rec, row}], more,
 * moreRow}]} — from/to 는 그 주 안의 열(0~6), contL/contR 은 띠가 앞 주·다음 주로 이어지는지. */
export function layoutMonth(records, keys, cap) {
  cap = Math.max(1, cap | 0);
  const multi = [], single = new Map();
  for (const rec of records) {
    const s = eventDays(rec.data);
    if (!s || s.last < keys[0] || s.first > keys[keys.length - 1]) continue;
    if (s.last > s.first) multi.push({rec, ...s});
    else { if (!single.has(s.first)) single.set(s.first, []); single.get(s.first).push(rec); }
  }
  for (const list of single.values()) list.sort(compareEvents);
  const weeks = [];
  for (let w = 0; w * 7 < keys.length; w++) {
    const week = keys.slice(w * 7, w * 7 + 7);
    const bands = [];
    for (const b of multi) {
      if (b.last < week[0] || b.first > week[6]) continue;
      const from = Math.max(0, week.findIndex((k) => k >= b.first));
      let to = 6;
      while (to > from && week[to] > b.last) to--;
      bands.push({rec: b.rec, from, to, contL: b.first < week[0], contR: b.last > week[6], band: true});
    }
    bands.sort((a, b) => a.from - b.from || (b.to - b.from) - (a.to - a.from) || compareEvents(a.rec, b.rec));
    const items = [...bands];
    week.forEach((k, i) => { for (const rec of single.get(k) || []) items.push({rec, from: i, to: i, band: false}); });
    const rows = [];
    for (const it of items) {
      let row = 0;
      while (row < rows.length && rows[row].slice(it.from, it.to + 1).some(Boolean)) row++;
      if (row === rows.length) rows.push(Array(7).fill(false));
      for (let i = it.from; i <= it.to; i++) rows[row][i] = true;
      it.row = row;
    }
    const over = Array(7).fill(false);
    for (const it of items) if (it.row >= cap) for (let i = it.from; i <= it.to; i++) over[i] = true;
    const hidden = (it) => it.row >= cap || (it.row === cap - 1 && over.slice(it.from, it.to + 1).some(Boolean));
    for (let changed = true; changed;) {
      changed = false;
      for (const it of items) {
        if (!hidden(it)) continue;
        for (let i = it.from; i <= it.to; i++) if (!over[i]) { over[i] = true; changed = true; }
      }
    }
    const cells = week.map((k, i) => {
      const here = items.filter((it) => it.from <= i && it.to >= i);
      return {key: k, chips: here.filter((it) => !it.band && !hidden(it)).map((it) => ({rec: it.rec, row: it.row})),
              more: here.filter(hidden).length, moreRow: cap - 1};
    });
    weeks.push({keys: week, bands: bands.filter((b) => !hidden(b)), cells});
  }
  return weeks;
}

/* 날짜 → 그 날에 서는 일정 전부(여러 날 일정은 걸친 날마다). 하루 창·좁은 목록·「+N」의 재료. */
export function eventsByDay(records) {
  const map = new Map();
  for (const rec of records) {
    const s = eventDays(rec.data);
    if (!s) continue;
    for (let k = s.first, n = 0; k <= s.last && n < 400; k = addDays(k, 1), n++) {
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(rec);
    }
  }
  for (const list of map.values()) list.sort(compareEvents);
  return map;
}

/* 칸 하나의 줄 수 — 주 줄 높이(px)에서 날짜 줄을 빼고 줄 높이로 나눈다. */
export const cellCapacity = (weekH, dateH = 18, lineH = 17) => Math.max(1, Math.floor((weekH - dateH - 2) / lineH));

/* ── 시각 적기 ─────────────────────────────────────────────────────── */

/* 사람이 적은 시각 → `HH:MM`. 비면 ''. 못 읽으면 null(빈 값과 다르다). 기존 화면의 parseClock 그대로. */
export function parseClock(text) {
  const raw = String(text == null ? '' : text).trim();
  if (!raw) return '';
  const pm = /(오후|[pP]\.?[mM])/.test(raw);
  const am = /(오전|[aA]\.?[mM])/.test(raw);
  let hour = null, minute = 0;
  const split = /(\d{1,2})\s*[:시.]\s*(\d{1,2})?/.exec(raw);
  const digits = raw.replace(/[^0-9]/g, '');
  if (split) { hour = Number(split[1]); minute = split[2] === undefined ? 0 : Number(split[2]); }
  else if (digits.length === 4) { hour = Number(digits.slice(0, 2)); minute = Number(digits.slice(2)); }
  else if (digits.length === 3) { hour = Number(digits.slice(0, 1)); minute = Number(digits.slice(1)); }
  else if (digits.length >= 1 && digits.length <= 2) hour = Number(digits);
  if (hour === null || Number.isNaN(hour) || Number.isNaN(minute)) return null;
  if (pm && hour < 12) hour += 12;
  if (am && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return `${pad2(hour)}:${pad2(minute)}`;
}

/* ── 알람 ───────────────────────────────────────────────────────────
 *
 * 자료는 `alarms: [{minutes_before}]` 하나다. 기준 시각은 **시작**이고, 종일 일정의 시작은 그 날 0시로 본다
 * (그래서 종일 일정의 「전날 09:00」 = 900분 전). 울리는 일은 아직 없다 — 화면은 설정·저장·표시까지. */
export const MAX_ALARMS = 10;
export const MAX_MINUTES = 40320;
export const TIMED_PRESETS = [0, 5, 10, 15, 30, 60, 120, 1440, 2880, 10080];
export const ALLDAY_PRESETS = [0, 360, 900, 2340, 9540];

export const alarmBase = (data) => (data.all_day ? `${dayOf(data.start)}T00:00` : String(data.start));
export const alarmAt = (data, minutes) => addMinutes(alarmBase(data), -minutes);

export function alarmLabel(minutes, allDay) {
  const m = Number(minutes) || 0;
  if (allDay) {
    // 0시 기준에서 m 분 앞 = k 일 전의 어느 시각
    const k = Math.ceil(m / 1440);
    const clock = (k * 1440 - m) % 1440;
    const hh = pad2(Math.floor(clock / 60)), mm = pad2(clock % 60);
    const day = k === 0 ? '당일' : k === 1 ? '전날' : k === 7 ? '1주 전' : `${k}일 전`;
    return `${day} ${hh}:${mm}`;
  }
  if (m === 0) return '시작할 때';
  if (m % 10080 === 0) return `${m / 10080}주 전`;
  if (m % 1440 === 0) return `${m / 1440}일 전`;
  if (m % 60 === 0) return `${m / 60}시간 전`;
  if (m > 60) return `${Math.floor(m / 60)}시간 ${m % 60}분 전`;
  return `${m}분 전`;
}

/* 다가오는 알람 — now(`YYYY-MM-DDTHH:MM`) 이후에 울릴 것, 이른 것부터. 취소·완료한 일정은 뺀다. */
export function upcomingAlarms(records, now, limit = 200) {
  const out = [];
  for (const rec of records) {
    const d = rec.data;
    if (!d || !Array.isArray(d.alarms) || !d.alarms.length) continue;
    if (d.status === 'cancelled' || d.status === 'done') continue;
    for (const a of d.alarms) {
      const at = alarmAt(d, a.minutes_before);
      if (at >= now) out.push({rec, minutes: a.minutes_before, at});
    }
  }
  out.sort((a, b) => a.at.localeCompare(b.at) || compareEvents(a.rec, b.rec) || a.minutes - b.minutes);
  return out.slice(0, limit);
}

/* ── 편집기의 초안과 저장 본문 ──────────────────────────────────────────── */

/* 새 일정의 기본: 오늘이면 다음 정시부터 한 시간, 아니면 09:00–10:00. */
export function newDraft(dayKey, now) {
  const today = isoDate(now);
  let st = '09:00';
  if (dayKey === today) {
    const h = now.getHours() + 1;
    st = h <= 23 ? `${pad2(h)}:00` : '23:00';
  }
  const end = addMinutes(`${dayKey}T${st}`, 60);
  return {id: null, version: null, title: '', allDay: false, startDate: dayKey, startTime: st,
          endDate: dayOf(end), endTime: timeOf(end), location: '', note: '', status: 'scheduled', alarms: []};
}

export function draftFrom(rec) {
  const d = rec.data;
  return {id: rec.id, version: rec.version, title: d.title || '', allDay: !!d.all_day,
          startDate: dayOf(d.start), startTime: timeOf(d.start) || '09:00',
          endDate: dayOf(d.end) || dayOf(d.start), endTime: timeOf(d.end),
          location: d.location || '', note: d.note || '', status: d.status || 'scheduled',
          alarms: (d.alarms || []).map((a) => a.minutes_before)};
}

/* 초안 → {data, errors}. 본체가 못 하는 검사(끝 ≥ 시작)를 여기서 한다. 시각 일정의 끝 시각을 비우면 한 시간짜리
   (기존 화면의 「종료를 비우면 한 시간짜리」). base 를 주면 거기 있던 다른 칸(모르는 판의 칸 포함)을 지킨다. */
export function buildData(draft, base) {
  const errors = [];
  const title = String(draft.title || '').trim();
  if (!title) errors.push('제목을 적어 주세요');
  if (title.length > 200) errors.push('제목은 200자까지입니다');
  if (!DATE_RE.test(draft.startDate || '')) errors.push('시작 날짜가 비었습니다');
  let start, end;
  if (draft.allDay) {
    const ed = DATE_RE.test(draft.endDate || '') ? draft.endDate : draft.startDate;
    start = draft.startDate; end = ed;
  } else {
    if (!CLOCK_RE.test(draft.startTime || '')) errors.push('시작 시각을 10:00 처럼 적어 주세요');
    start = `${draft.startDate}T${draft.startTime}`;
    const ed = DATE_RE.test(draft.endDate || '') ? draft.endDate : draft.startDate;
    if (!draft.endTime) end = CLOCK_RE.test(draft.startTime || '') ? addMinutes(start, 60) : start;
    else if (!CLOCK_RE.test(draft.endTime)) { errors.push('끝 시각을 10:00 처럼 적어 주세요'); end = start; }
    else end = `${ed}T${draft.endTime}`;
  }
  if (!errors.length && end < start) errors.push('끝이 시작보다 앞입니다');
  const alarms = [...new Set((draft.alarms || []).map(Number).filter((m) => Number.isInteger(m) && m >= 0 && m <= MAX_MINUTES))]
    .sort((a, b) => a - b).slice(0, MAX_ALARMS);
  const data = {...(base || {})};
  data.title = title; data.start = start; data.end = end; data.all_day = !!draft.allDay;
  data.status = draft.status || 'scheduled';
  const opt = (k, v) => { if (v) data[k] = v; else delete data[k]; };
  opt('location', String(draft.location || '').trim().slice(0, 200));
  opt('note', String(draft.note || '').slice(0, 5000));
  if (alarms.length) data.alarms = alarms.map((m) => ({minutes_before: m})); else delete data.alarms;
  return {data, errors};
}

/* 시작을 옮기면 끝도 같은 길이만큼 따라간다(달력 앱의 관례). */
export function moveStart(draft, startDate, startTime) {
  const next = {...draft, startDate, startTime: startTime ?? draft.startTime};
  if (draft.allDay) {
    const len = DATE_RE.test(draft.endDate) && DATE_RE.test(draft.startDate) ? Math.max(0, daysBetween(draft.startDate, draft.endDate)) : 0;
    next.endDate = addDays(startDate, len);
    return next;
  }
  if (CLOCK_RE.test(draft.startTime) && CLOCK_RE.test(next.startTime) && CLOCK_RE.test(draft.endTime || '') && DATE_RE.test(draft.endDate)) {
    const len = (parseMinute(`${draft.endDate}T${draft.endTime}`) - parseMinute(`${draft.startDate}T${draft.startTime}`)) / 60000;
    const end = addMinutes(`${startDate}T${next.startTime}`, Math.max(0, len));
    next.endDate = dayOf(end); next.endTime = timeOf(end);
  } else next.endDate = startDate;
  return next;
}

/* 「새 일정」이 어느 날로 열리나 — 고른 날 → 이 달의 오늘 → 이 달 1일(기존 화면의 newEventDay). */
export function newEventDay(cursor, selected, today) {
  const ym = `${cursor.year}-${pad2(cursor.month + 1)}`;
  if (selected && selected.slice(0, 7) === ym) return selected;
  if (today.slice(0, 7) === ym) return today;
  return `${ym}-01`;
}

/* 키보드로 고른 날 옮기기 — 달 밖으로 나가면 화면도 그 달로. */
export function moveSelection(key, dx) { return addDays(key, dx); }
export const cursorOf = (key) => { const d = parseDay(key); return {year: d.getFullYear(), month: d.getMonth()}; };
