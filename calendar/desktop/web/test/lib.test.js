// 일정 앱의 계산 시험 — node --test (container 안, network 없음). 화면·SDK 없이 lib.js 만.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/lib.js';

const rec = (id, data) => ({id, version: 1, data: {status: 'scheduled', ...data}});

test('monthGrid: 42칸, 일요일부터, 달 경계', () => {
  const g = L.monthGrid(2026, 11);                       // 2026년 12월 1일 = 화요일
  assert.equal(g.length, 42);
  assert.equal(g[0], '2026-11-29');
  assert.equal(g[2], '2026-12-01');
  assert.equal(g[41], '2027-01-09');
  assert.equal(L.parseDay(g[0]).getDay(), 0);
  const f = L.monthGrid(2026, 1);                        // 2026년 2월 1일 = 일요일 → 첫 칸이 1일
  assert.equal(f[0], '2026-02-01');
});

test('날짜 셈: 해 넘김·윤년·달 넘김', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(L.addMinutes('2026-12-31T23:30', 60), '2027-01-01T00:30');
  assert.equal(L.addMinutes('2026-12-01T00:10', -30), '2026-11-30T23:40');
  assert.deepEqual(L.shiftMonth({year: 2026, month: 11}, 1), {year: 2027, month: 0});
  assert.deepEqual(L.shiftMonth({year: 2026, month: 0}, -1), {year: 2025, month: 11});
  assert.equal(L.daysBetween('2026-12-30', '2027-01-02'), 3);
});

test('gridRange·overlaps: 글자 비교로 기간과 겹치는 일정', () => {
  const r = L.gridRange(L.monthGrid(2026, 11));
  assert.deepEqual(r, {from: '2026-11-29', to: '2027-01-10'});
  assert.ok(L.overlaps({start: '2027-01-09T23:00', end: '2027-01-10T01:00'}, r.from, r.to));
  assert.ok(!L.overlaps({start: '2027-01-10', end: '2027-01-10'}, r.from, r.to));
  assert.ok(L.overlaps({start: '2026-11-01', end: '2026-11-29'}, r.from, r.to));
  assert.ok(!L.overlaps({start: '2026-11-01', end: '2026-11-28T23:59'}, r.from, r.to));
});

test('eventDays: 종일 여러 날·밤 넘김 문턱·망가진 끝', () => {
  assert.deepEqual(L.eventDays({start: '2026-12-26', end: '2026-12-28', all_day: true}), {first: '2026-12-26', last: '2026-12-28'});
  assert.deepEqual(L.eventDays({start: '2026-12-24T23:00', end: '2026-12-25T01:00', all_day: false}), {first: '2026-12-24', last: '2026-12-24'});
  assert.deepEqual(L.eventDays({start: '2026-12-24T22:00', end: '2026-12-25T10:00', all_day: false}), {first: '2026-12-24', last: '2026-12-25'});
  assert.deepEqual(L.eventDays({start: '2026-12-24T10:00', end: '2026-12-25T00:00', all_day: false}), {first: '2026-12-24', last: '2026-12-24'});
  assert.deepEqual(L.eventDays({start: '2026-12-24T10:00', end: '2026-12-20T00:00', all_day: false}), {first: '2026-12-24', last: '2026-12-24'});
  assert.ok(L.isMultiDay({start: '2026-12-24T22:00', end: '2026-12-25T10:00'}));
  assert.ok(!L.isMultiDay({start: '2026-12-24', end: '2026-12-24', all_day: true}));
});

test('eventWhen·eventWhenOn', () => {
  assert.equal(L.eventWhen({start: '2026-12-23T14:00', end: '2026-12-23T15:00'}), '14:00–15:00');
  assert.equal(L.eventWhen({start: '2026-12-23', end: '2026-12-23', all_day: true}), '종일');
  assert.equal(L.eventWhen({start: '2026-12-26', end: '2026-12-28', all_day: true}), '12/26–12/28 종일');
  const night = {start: '2026-12-24T22:00', end: '2026-12-26T10:00'};
  assert.equal(L.eventWhenOn(night, '2026-12-24'), '22:00~');
  assert.equal(L.eventWhenOn(night, '2026-12-25'), '종일');
  assert.equal(L.eventWhenOn(night, '2026-12-26'), '~10:00');
  assert.equal(L.eventWhenOn({start: '2026-12-26', end: '2026-12-28', all_day: true}, '2026-12-27'), '종일 (2/3일)');
});

test('compareEvents: 종일 먼저, 시각 순', () => {
  const a = rec('a', {title: '나', start: '2026-12-25T09:00', end: '2026-12-25T10:00', all_day: false});
  const b = rec('b', {title: '가', start: '2026-12-25', end: '2026-12-25', all_day: true});
  const c = rec('c', {title: '다', start: '2026-12-25T08:00', end: '2026-12-25T09:00', all_day: false});
  assert.deepEqual([a, b, c].sort(L.compareEvents).map((r) => r.id), ['b', 'c', 'a']);
});

test('layoutMonth: 여러 날은 주마다 띠, 주를 넘으면 잘려 이어짐', () => {
  const keys = L.monthGrid(2026, 11);
  const trip = rec('trip', {title: '여행', start: '2026-12-04', end: '2026-12-07', all_day: true});   // 금~월: 두 주에 걸침
  const w = L.layoutMonth([trip], keys, 4);
  const w0 = w[0].bands, w1 = w[1].bands;                // 첫 주: 11/29~12/05, 둘째 주: 12/06~12/12
  assert.equal(w0.length, 1); assert.equal(w0[0].from, 5); assert.equal(w0[0].to, 6);
  assert.equal(w0[0].contL, false); assert.equal(w0[0].contR, true);
  assert.equal(w1.length, 1); assert.equal(w1[0].from, 0); assert.equal(w1[0].to, 1);
  assert.equal(w1[0].contL, true); assert.equal(w1[0].contR, false);
});

test('layoutMonth: 겹치는 띠는 다른 줄, 칩은 그 칸의 빈 줄부터', () => {
  const keys = L.monthGrid(2026, 11);
  const a = rec('a', {title: 'A', start: '2026-12-14', end: '2026-12-16', all_day: true});
  const b = rec('b', {title: 'B', start: '2026-12-15', end: '2026-12-17', all_day: true});
  const c = rec('c', {title: 'C', start: '2026-12-18', end: '2026-12-19', all_day: true});   // a 와 안 겹침 → 줄 0
  const chip = rec('x', {title: '회의', start: '2026-12-15T14:00', end: '2026-12-15T15:00', all_day: false});
  const lone = rec('y', {title: '혼자', start: '2026-12-13T14:00', end: '2026-12-13T15:00', all_day: false});
  const w = L.layoutMonth([a, b, c, chip, lone], keys, 5)[2];  // 12/13~12/19
  const row = Object.fromEntries(w.bands.map((p) => [p.rec.id, p.row]));
  assert.deepEqual(row, {a: 0, b: 1, c: 0});
  assert.deepEqual(w.cells[2].chips.map((x) => x.row), [2]);   // 12/15: 띠 둘 아래
  assert.deepEqual(w.cells[0].chips.map((x) => x.row), [0]);   // 12/13: 띠가 없으니 맨 위
  assert.equal(w.cells[2].more, 0);
});

test('layoutMonth: 넘치면 마지막 줄이 「+N」(가려진 띠 포함)', () => {
  const keys = L.monthGrid(2026, 11);
  const day = '2026-12-25';
  const list = [1, 2, 3, 4, 5].map((i) => rec('e' + i, {title: 'E' + i, start: `${day}T0${i}:00`, end: `${day}T0${i}:30`, all_day: false}));
  let w = L.layoutMonth(list, keys, 3)[3];              // 12/20~12/26, 금 = 열 5
  let cell = w.cells[5];
  assert.equal(cell.chips.length, 2); assert.equal(cell.more, 3); assert.equal(cell.moreRow, 2);
  w = L.layoutMonth(list, keys, 5)[3]; cell = w.cells[5];
  assert.equal(cell.chips.length, 5); assert.equal(cell.more, 0);
  // 띠 셋이 줄을 다 먹고 칩까지 있으면: 마지막 줄의 띠를 가리고 「+N」 — 그 띠가 걸친 옆 칸도 「+1」
  const bands = [1, 2, 3].map((i) => rec('b' + i, {title: 'B' + i, start: '2026-12-24', end: '2026-12-26', all_day: true}));
  w = L.layoutMonth([...bands, list[0]], keys, 3)[3];
  assert.equal(w.bands.length, 2);
  assert.equal(w.cells[5].chips.length, 0); assert.equal(w.cells[5].more, 2);   // 가려진 띠 1 + 칩 1
  assert.equal(w.cells[4].more, 1); assert.equal(w.cells[6].more, 1);
  // cap 1: 줄 하나 — 칩 하나면 그대로, 둘이면 「+2」
  w = L.layoutMonth(list.slice(0, 1), keys, 1)[3]; assert.equal(w.cells[5].chips.length, 1);
  w = L.layoutMonth(list.slice(0, 2), keys, 1)[3]; assert.equal(w.cells[5].chips.length, 0); assert.equal(w.cells[5].more, 2);
});

test('eventsByDay: 여러 날 일정은 걸친 날마다', () => {
  const m = L.eventsByDay([rec('t', {title: 't', start: '2026-12-30', end: '2027-01-02', all_day: true})]);
  assert.deepEqual([...m.keys()], ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
});

test('cellCapacity', () => {
  assert.equal(L.cellCapacity(100), 4);
  assert.equal(L.cellCapacity(20), 1);
  assert.equal(L.cellCapacity(53), 1);
  assert.equal(L.cellCapacity(54), 2);
});

test('parseClock: 기존 화면과 같은 읽기', () => {
  assert.equal(L.parseClock('10:00'), '10:00');
  assert.equal(L.parseClock('1030'), '10:30');
  assert.equal(L.parseClock('930'), '09:30');
  assert.equal(L.parseClock('오후 3시'), '15:00');
  assert.equal(L.parseClock('10시 30분'), '10:30');
  assert.equal(L.parseClock('오전 12시'), '00:00');
  assert.equal(L.parseClock(''), '');
  assert.equal(L.parseClock('25:00'), null);
  assert.equal(L.parseClock('abc'), null);
});

test('알람: 시각·글·다가오는 목록', () => {
  const timed = {start: '2026-12-25T14:00', end: '2026-12-25T15:00', all_day: false};
  assert.equal(L.alarmAt(timed, 10), '2026-12-25T13:50');
  assert.equal(L.alarmAt(timed, 1440), '2026-12-24T14:00');
  const allday = {start: '2026-12-25', end: '2026-12-25', all_day: true};
  assert.equal(L.alarmAt(allday, 900), '2026-12-24T09:00');
  assert.equal(L.alarmLabel(0, false), '시작할 때');
  assert.equal(L.alarmLabel(10, false), '10분 전');
  assert.equal(L.alarmLabel(90, false), '1시간 30분 전');
  assert.equal(L.alarmLabel(120, false), '2시간 전');
  assert.equal(L.alarmLabel(1440, false), '1일 전');
  assert.equal(L.alarmLabel(10080, false), '1주 전');
  assert.equal(L.alarmLabel(0, true), '당일 00:00');
  assert.equal(L.alarmLabel(900, true), '전날 09:00');
  assert.equal(L.alarmLabel(360, true), '전날 18:00');
  assert.equal(L.alarmLabel(2340, true), '2일 전 09:00');
  assert.equal(L.alarmLabel(9540, true), '1주 전 09:00');
  const recs = [
    rec('a', {...timed, title: 'a', alarms: [{minutes_before: 10}, {minutes_before: 1440}]}),
    rec('b', {...allday, title: 'b', alarms: [{minutes_before: 900}]}),
    rec('c', {...timed, title: 'c', status: 'cancelled', alarms: [{minutes_before: 5}]}),
    rec('d', {...timed, title: 'd'}),
  ];
  const up = L.upcomingAlarms(recs, '2026-12-24T12:00');
  assert.deepEqual(up.map((x) => `${x.rec.id}@${x.at}`), ['a@2026-12-24T14:00', 'a@2026-12-25T13:50']);
  assert.equal(L.upcomingAlarms(recs, '2026-12-24T08:00').length, 3);
});

test('buildData: 끝 비우면 한 시간·종일·검사·다른 칸 지키기', () => {
  const base = {title: '', allDay: false, startDate: '2026-12-31', startTime: '23:30', endDate: '2026-12-31', endTime: '',
                location: ' 강릉 ', note: '', status: 'scheduled', alarms: [10, 10, 5, -1, 50000]};
  let r = L.buildData({...base, title: ' 회의 '});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.data, {title: '회의', start: '2026-12-31T23:30', end: '2027-01-01T00:30', all_day: false, status: 'scheduled',
                            location: '강릉', alarms: [{minutes_before: 5}, {minutes_before: 10}]});
  r = L.buildData({...base, title: 'x', allDay: true, endDate: '2027-01-02'});
  assert.equal(r.data.start, '2026-12-31'); assert.equal(r.data.end, '2027-01-02'); assert.equal(r.data.all_day, true);
  r = L.buildData({...base, title: 'x', endDate: '2026-12-31', endTime: '10:00'});
  assert.deepEqual(r.errors, ['끝이 시작보다 앞입니다']);
  r = L.buildData({...base, title: '', startTime: '9시반?'});
  assert.ok(r.errors.includes('제목을 적어 주세요'));
  r = L.buildData({...base, title: 'x', location: '', note: ''}, {title: 'old', location: '옛 장소', note: '옛 메모', start: 'a', end: 'b', all_day: false});
  assert.ok(!('location' in r.data)); assert.ok(!('note' in r.data));
  r = L.buildData({...base, title: 'x', alarms: []}, {title: 'old', start: 'a', end: 'b', all_day: false, alarms: [{minutes_before: 3}]});
  assert.ok(!('alarms' in r.data));
});

test('moveStart: 끝이 같은 길이만큼 따라감', () => {
  const d = {allDay: false, startDate: '2026-12-25', startTime: '14:00', endDate: '2026-12-25', endTime: '15:30'};
  let n = L.moveStart(d, '2026-12-31', '23:00');
  assert.equal(n.endDate, '2027-01-01'); assert.equal(n.endTime, '00:30');
  n = L.moveStart({allDay: true, startDate: '2026-12-26', endDate: '2026-12-28'}, '2027-01-05');
  assert.equal(n.endDate, '2027-01-07');
});

test('newDraft·newEventDay', () => {
  const now = new Date(2026, 11, 25, 13, 20);
  const d = L.newDraft('2026-12-25', now);
  assert.equal(d.startTime, '14:00'); assert.equal(d.endTime, '15:00');
  const late = L.newDraft('2026-12-25', new Date(2026, 11, 25, 23, 40));
  assert.equal(late.startTime, '23:00'); assert.equal(late.endDate, '2026-12-26'); assert.equal(late.endTime, '00:00');
  assert.equal(L.newDraft('2026-12-28', now).startTime, '09:00');
  assert.equal(L.newEventDay({year: 2026, month: 11}, '2026-12-10', '2026-12-25'), '2026-12-10');
  assert.equal(L.newEventDay({year: 2026, month: 11}, '2026-11-30', '2026-12-25'), '2026-12-25');
  assert.equal(L.newEventDay({year: 2027, month: 0}, '2026-12-10', '2026-12-25'), '2027-01-01');
});

test('dayTitle', () => {
  assert.equal(L.dayTitle('2026-12-25'), '12월 25일 (금)');
  assert.equal(L.dayTitle('2026-12-25', '2026-12-25'), '오늘 · 12월 25일 (금)');
  assert.equal(L.dayTitle('2026-12-26', '2026-12-25'), '내일 · 12월 26일 (토)');
  assert.equal(L.dayTitle('2027-01-05', '2026-12-25'), '2027년 1월 5일 (화)');
});
