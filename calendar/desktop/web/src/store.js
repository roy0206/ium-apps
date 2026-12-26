import {useSyncExternalStore} from 'react';
import {overlaps} from './lib.js';

/* ═══ 일정 자료 — 본체의 collection `events` 를 이 칸의 기억에 비춘 것 ═══════════════════════
 *
 * 화면은 이 store 만 본다. 읽기는 「기간과 겹치는 일정」 query(달 하나·알람 기간)로 채우고, 쓰기는 응답과
 * `ium.onChange`(다른 칸·다른 기기 포함 — 자기 쓰기도 온다) 둘 다로 들어온다. 같은 record 는 version 이 큰 쪽이 이긴다.
 * 알림이 끊겼다 붙으면(`ium.onResync`) 본체가 놓친 것을 다시 보내 주지 않으므로 보고 있는 기간을 전부 다시 읽는다.
 *
 * 경합: query 가 도는 사이에 알림으로 바뀐·지워진 record 가 query 결과(옛 것)로 되살아나지 않게, 지운 것은 판과 함께
 * 묘비(tombstone)로 남기고, query 결과가 묘비 판 이하이면 버린다.
 */
export const COLL = 'events';

const recs = new Map();            // id → {id, version, created_at, updated_at, data}
const tomb = new Map();            // id → 지운 판
const ranges = new Map();          // 이름 → {from, to}
let version = 0, me = null;
const subs = new Set();
const emit = () => { version += 1; subs.forEach((f) => f()); };
const changeFns = new Set();

export const getMe = () => me;
export const allRecords = () => [...recs.values()];
export const getRecord = (id) => recs.get(id) || null;
export function useStoreVersion() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version);
}
/* 편집기가 「다른 곳에서 바뀌었다」를 알려고 붙는다 — fn(change) */
export const onRecordChange = (fn) => { changeFns.add(fn); return () => changeFns.delete(fn); };

function put(rec) {
  const cur = recs.get(rec.id);
  if (cur && cur.version > rec.version) return false;
  const t = tomb.get(rec.id);
  if (t !== undefined && t >= rec.version) return false;
  recs.set(rec.id, rec); return true;
}

/* 쓰기 응답·알림 하나(본체의 change 모양)를 받아들인다. */
export function applyChange(c) {
  if (!c || c.collection !== COLL || !c.id) return;
  if (c.op === 'delete') {
    const cur = recs.get(c.id);
    if (cur && cur.version > c.version) return;
    recs.delete(c.id); tomb.set(c.id, c.version);
  } else {
    const cur = recs.get(c.id);
    if (cur && cur.version >= c.version) { changeFns.forEach((f) => f(c)); return; }
    tomb.delete(c.id);
    recs.set(c.id, {id: c.id, version: c.version, data: c.data, created_at: cur ? cur.created_at : null, updated_at: null});
  }
  changeFns.forEach((f) => f(c));
  emit();
}

async function queryAll(from, to) {
  const out = [];
  let offset = 0;
  for (let guard = 0; guard < 50; guard++) {
    // 취소 거르기는 화면이 한다 — status 를 비운 일정은 `ne` 조건에 걸리지 않으므로(usage.md).
    const r = await window.ium.data.query(COLL, {
      where: [{field: 'start', op: 'lt', value: to}, {field: 'end', op: 'gte', value: from}],
      order_by: 'start', limit: 1000, offset,
    });
    out.push(...(r.records || []));
    if (r.next_offset == null) break;
    offset = r.next_offset;
  }
  return out;
}

/* 이름 붙인 기간(‘month’·‘alarms’)을 읽어 맞춘다. 그 기간과 겹치는데 결과에 없는 record 는 지워진 것이다. */
export async function loadRange(name, from, to) {
  ranges.set(name, {from, to});
  const before = new Map([...recs].map(([id, r]) => [id, r.version]));
  const got = await queryAll(from, to);
  const cur = ranges.get(name);
  const seen = new Set();
  for (const r of got) { seen.add(r.id); put(r); }
  for (const [id, r] of recs) {
    // query 전부터 있던 것만 지운다(그사이 알림으로 새로 들어왔거나 판이 오른 것은 그대로)
    if (!seen.has(id) && overlaps(r.data, from, to) && before.get(id) === r.version) recs.delete(id);
  }
  emit();
  return cur && cur.from === from && cur.to === to;
}

export async function reloadAll() {
  await Promise.all([...ranges].map(([name, r]) => loadRange(name, r.from, r.to)));
}

let started = false;
export function start(onResync) {
  if (started) return; started = true;
  window.ium.onChange((c) => applyChange(c));
  window.ium.onResync(() => { reloadAll().catch(() => {}); if (onResync) onResync(); });
  window.ium.request('GET', '/v1/me').then((r) => { if (r.status === 200) me = r.body; }).catch(() => {});
}

/* ── 쓰기 — 실패는 Error(status, code, details) 그대로 던진다(화면이 409·422·507 을 가른다) ── */
const base = () => `/v1/apps/${window.ium.app}/c/${COLL}`;
function fail(res) {
  const e = (res.body && res.body.error) || {};
  const err = new Error(e.message || `HTTP ${res.status}`);
  err.status = res.status; err.code = e.code; err.details = e.details;
  return err;
}
export async function insertEvent(data) {
  const c = await window.ium.data.insert(COLL, data); applyChange(c); return c;
}
export async function replaceEvent(id, data, ifVersion) {
  const c = await window.ium.data.put(COLL, id, data, ifVersion); applyChange(c); return c;
}
export async function patchEvent(id, patch, ifVersion) {
  const c = await window.ium.data.patch(COLL, id, patch, ifVersion); applyChange(c); return c;
}
/* SDK 의 remove 는 if_version 을 싣지 못한다 — 같은 길(ium.request)로 query 에 싣는다(본체 §4 지우기). */
export async function deleteEvent(id, ifVersion) {
  const q = ifVersion ? `?if_version=${ifVersion}` : '';
  const res = await window.ium.request('DELETE', `${base()}/${encodeURIComponent(id)}${q}`);
  if (res.status < 200 || res.status >= 300) throw fail(res);
  applyChange(res.body); return res.body;
}
/* 되돌리기 — tx 하나를 통째로(본체 §5). 그사이 같은 record 가 또 바뀌었으면 409. */
export async function revertTx(tx) {
  const res = await window.ium.request('POST', `/v1/apps/${window.ium.app}/history/${Number(tx)}/revert`);
  if (res.status < 200 || res.status >= 300) throw fail(res);
  for (const c of (res.body && res.body.changes) || []) applyChange(c);
  return res.body;
}
export async function fetchEvent(id) {
  try {
    const r = await window.ium.data.get(COLL, id);
    put(r); emit(); return r;
  } catch (e) { if (e.status === 404) return null; throw e; }
}

/* 사람이 읽는 오류 한 줄 — 본체의 code 별로. */
export function errorText(e) {
  if (!e) return '';
  switch (e.status) {
    case 409: return e.code === 'version_mismatch' ? '다른 곳에서 먼저 바뀌었습니다' : '다른 쓰기와 부딪쳤습니다 — 다시 해 주세요';
    case 404: return '이미 지워진 일정입니다';
    case 422: return '자료 모양이 맞지 않아 본체가 거절했습니다';
    case 507: return '이 앱의 저장 공간(할당량)이 가득 찼습니다 — 필요 없는 일정을 지운 뒤 다시 해 주세요';
    case 413: return '내용이 너무 큽니다';
    case 429: return '요청이 몰렸습니다 — 잠시 뒤 다시 해 주세요';
    case 502: return '본체에 닿지 못했습니다';
    default: return e.message || String(e);
  }
}
