import {useEffect, useMemo, useRef, useState} from 'react';
import {Alert, Button, Checkbox, DatePicker, Input, InputNumber, Modal, Segmented, Select, Space, Tag, TimePicker} from 'antd';
import {DeleteOutlined, PlusOutlined} from '@ant-design/icons';
import dayjs from 'dayjs';
import {Tip} from './ui.jsx';
import {ALLDAY_PRESETS, MAX_ALARMS, MAX_MINUTES, STATUS_LABEL, TIMED_PRESETS, alarmAt, alarmLabel, buildData, dayTitle,
        draftFrom, eventWhenOn, moveStart, newDraft, parseClock} from './lib.js';
import * as store from './store.js';

/* ═══ 편집기·하루 목록 ═══════════════════════════════════════════════════════════════════
 *
 * 편집기는 기존 화면의 칸을 그대로 둔다(제목·종일·시작/끝·장소·상태(있는 일정만)·메모)에 알람을 더했다. 저장은
 * 판을 붙여 통째로 바꾼다(PUT + if_version) — 그사이 다른 칸이 바꿨으면 409 를 받고 「그쪽 것 보기 / 내 것으로
 * 덮어쓰기」를 묻는다. 지워졌으면(404) 「새 일정으로 다시 만들기」. 모양 거절(422)은 본체가 준 위반 목록을 보인다.
 */

/* 낮은 칸(높이 500 아래)에서는 popup 을 위로 뒤집지 않는다 — 대화 상자·서랍 안에 붙어 아래로 그 상자를 늘리므로 굴려 닿는다.
   위로 뒤집으면 상자 내용의 처음보다 위로 나가 닿을 수 없다(반응형 전수 2026-12-25). */
const popAlign = () => ({overflow: {adjustY: window.innerHeight >= 500, adjustX: true, shiftX: true}});

const EDIT_TIP = [
  ['끝 시각을 비우면', '한 시간짜리로 저장'],
  ['시각', '10:00 · 1030 · 오후 3시 처럼 적거나 시계 단추로 고르기'],
  ['시작을 옮기면', '끝도 같은 길이만큼 따라갑니다'],
  ['저장', 'Ctrl+Enter · 닫기 Esc'],
  ['알람', '저장만 됩니다 — 아직 울리지 않습니다'],
];

function TimeField({label, value, onChange, disabled, role}) {
  const [text, setText] = useState(value || '');
  const [bad, setBad] = useState(false);
  useEffect(() => { setText(value || ''); setBad(false); }, [value]);
  const commit = (raw) => {
    const clock = parseClock(raw);
    if (clock === null) { setBad(true); return; }
    setBad(false); setText(clock);
    if (clock !== (value || '')) onChange(clock);
  };
  const picked = parseClock(text);
  return (
    <Space.Compact className="c-time" data-role={role}>
      <Input inputMode="numeric" disabled={disabled} status={bad ? 'error' : undefined} aria-label={`${label} 시각 — 10:00 처럼 적습니다`}
             placeholder={label === '끝' ? '비우면 +1시간' : '10:00'} value={text} title={bad ? '10:00 처럼 적습니다' : undefined}
             onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)}
             onPressEnter={(e) => commit(e.currentTarget.value)} />
      <TimePicker popupAlign={popAlign()} className="c-time-pick" format="HH:mm" minuteStep={5} disabled={disabled} allowClear={false} needConfirm={false}
                  showNow={false} aria-label={`${label} 시각 고르기`} value={picked ? dayjs(`2000-01-01T${picked}`) : null}
                  onChange={(v) => { if (v) commit(v.format('HH:mm')); }} />
    </Space.Compact>
  );
}

function AlarmField({minutes, allDay, onChange, base}) {
  const [custom, setCustom] = useState(false);
  const [num, setNum] = useState(30);
  const [unit, setUnit] = useState(1);
  const presets = (allDay ? ALLDAY_PRESETS : TIMED_PRESETS).filter((m) => !minutes.includes(m));
  const add = (m) => { if (minutes.length < MAX_ALARMS && !minutes.includes(m)) onChange([...minutes, m].sort((a, b) => a - b)); };
  const full = minutes.length >= MAX_ALARMS;
  return (
    <div className="c-alarm-field" data-role="alarm-field">
      {minutes.map((m) => (
        <Tag key={m} closable variant="filled" className="c-alarm-tag" data-role="alarm-tag"
             title={base ? `${alarmAt(base, m).replace('T', ' ')} 에 울림` : undefined}
             onClose={(e) => { e.preventDefault(); onChange(minutes.filter((x) => x !== m)); }}><span className="c-tx">{alarmLabel(m, allDay)}</span></Tag>))}
      {!custom ? (
        <Select size="small" popupAlign={popAlign()} className="c-alarm-add" placeholder={full ? '10개까지' : '+ 알람'} value={null} disabled={full}
                popupMatchSelectWidth={false} data-role="alarm-add" aria-label="알람 더하기"
                options={[...presets.map((m) => ({value: m, label: alarmLabel(m, allDay)})), {value: 'custom', label: '직접 적기…'}]}
                onChange={(v) => (v === 'custom' ? setCustom(true) : add(v))} />
      ) : (
        <Space.Compact size="small">
          <InputNumber size="small" min={0} max={9999} value={num} onChange={(v) => setNum(v ?? 0)} style={{width: 64}} aria-label="알람 몇" autoFocus />
          <Select size="small" popupAlign={popAlign()} value={unit} onChange={setUnit} popupMatchSelectWidth={false}
                  options={[{value: 1, label: '분 전'}, {value: 60, label: '시간 전'}, {value: 1440, label: '일 전'}]} />
          <Button size="small" onClick={() => { const m = Math.round(num * unit); if (m <= MAX_MINUTES) { add(m); setCustom(false); } }}
                  disabled={!(num * unit <= MAX_MINUTES)}>더하기</Button>
          <Button size="small" type="text" onClick={() => setCustom(false)}>취소</Button>
        </Space.Compact>
      )}
    </div>
  );
}

export function EventEditor({id, day, now, onClose, onDelete}) {
  const original = id ? store.getRecord(id) : null;
  const [draft, setDraft] = useState(() => (original ? draftFrom(original) : newDraft(day, now)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);           // {text, details?}
  const [conflict, setConflict] = useState(null);     // {kind: 'changed', latest} | {kind: 'deleted'}
  const [outside, setOutside] = useState(null);       // 편집 중 다른 곳에서 바뀐 것 {op}
  const [tried, setTried] = useState(false);
  const titleRef = useRef(null);
  const verRef = useRef(null);
  verRef.current = draft.version;
  const set = (patch) => setDraft((d) => ({...d, ...patch}));

  useEffect(() => {
    if (!id) return undefined;
    return store.onRecordChange((c) => {
      if (c.id !== id) return;
      const me = store.getMe();
      if (me && c.actor && c.actor.key_id === me.key_id) return;
      if (c.version > (verRef.current || 0)) setOutside({op: c.op});
    });
  }, [id]);

  const built = useMemo(() => buildData(draft, original ? original.data : null), [draft, original]);
  const shownErrors = built.errors.filter((e) => tried || !e.startsWith('제목을'));

  const save = async (override) => {
    setTried(true);
    const d = override || draft;
    const b = override ? buildData(d, original ? original.data : null) : built;
    if (b.errors.length) return;
    setBusy(true); setError(null);
    try {
      if (d.id) await store.replaceEvent(d.id, b.data, d.version);
      else await store.insertEvent(b.data);
      onClose();
    } catch (e) {
      setBusy(false);
      if (e.status === 409 && e.code === 'version_mismatch') {
        const latest = await store.fetchEvent(d.id).catch(() => null);
        setConflict(latest ? {kind: 'changed', latest} : {kind: 'deleted'});
      } else if (e.status === 404 && d.id) setConflict({kind: 'deleted'});
      else setError({text: store.errorText(e), details: e.status === 422 ? e.details : null});
    }
  };
  const remove = async () => {
    const rec = store.getRecord(draft.id) || original;
    if (!rec) { onClose(); return; }
    setBusy(true);
    await onDelete({...rec, version: draft.version || rec.version});
    setBusy(false);
  };

  const day0 = (v) => (v ? dayjs(v) : null);
  const onKeyDown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } };

  return (
    <Modal open width={460} className="c-modal" title={draft.id ? '일정 고치기' : '새 일정'} onCancel={onClose} destroyOnHidden
           maskClosable={false} afterOpenChange={(o) => { if (o && titleRef.current) titleRef.current.focus(); }}
           footer={(
             <div className="p-modal-acts c-acts">
               {draft.id ? <Button size="small" danger icon={<DeleteOutlined />} disabled={busy} onClick={remove} data-role="delete">지우기</Button> : null}
               <Tip items={EDIT_TIP} />
               <span className="p-grow" />
               <Button size="small" onClick={onClose}>취소</Button>
               <Button size="small" type="primary" disabled={busy || !draft.title.trim()} onClick={() => save()} data-role="save">
                 {busy ? '저장 중…' : '저장'}</Button>
             </div>)}>
      <div className="c-form" onKeyDown={onKeyDown} data-role="editor">
        {conflict && conflict.kind === 'changed' ? (
          <Alert type="warning" showIcon className="c-alert" data-role="conflict" title="다른 곳에서 먼저 바뀌었습니다"
                 description={`지금 본체의 것: 「${conflict.latest.data.title}」 ${eventWhenOn(conflict.latest.data, conflict.latest.data.start.slice(0, 10))}`}
                 action={<Space orientation="vertical" size={2}>
                   <Button size="small" onClick={() => { setDraft(draftFrom(conflict.latest)); setConflict(null); setOutside(null); }}>그쪽 것 보기</Button>
                   <Button size="small" danger onClick={() => { const d = {...draft, version: conflict.latest.version}; setDraft(d); setConflict(null); setOutside(null); save(d); }}
                           data-role="overwrite">내 것으로 덮어쓰기</Button>
                 </Space>} />) : null}
        {conflict && conflict.kind === 'deleted' ? (
          <Alert type="warning" showIcon className="c-alert" data-role="conflict" title="다른 곳에서 지워졌습니다"
                 action={<Button size="small" onClick={() => { const d = {...draft, id: null, version: null}; setDraft(d); setConflict(null); save(d); }}>
                   새 일정으로 다시 만들기</Button>} />) : null}
        {!conflict && outside ? (
          <Alert type="info" showIcon className="c-alert" data-role="outside-change"
                 title={outside.op === 'delete' ? '다른 곳에서 이 일정을 지웠습니다' : '다른 곳에서 이 일정이 바뀌었습니다'}
                 action={outside.op === 'delete' ? null : (
                   <Button size="small" onClick={() => { const r = store.getRecord(id); if (r) setDraft(draftFrom(r)); setOutside(null); }}>불러오기</Button>)} />) : null}

        <Input ref={titleRef} size="middle" value={draft.title} placeholder="제목" aria-label="일정 제목" maxLength={200} data-role="title"
               onChange={(e) => set({title: e.target.value})} onPressEnter={(e) => { if (!e.nativeEvent.isComposing) save(); }} />
        <div className="c-row">
          <span className="c-lab">시작</span>
          <DatePicker size="small" popupAlign={popAlign()} value={day0(draft.startDate)} allowClear={false} format="YYYY-MM-DD (dd)" aria-label="시작 날짜"
                      data-role="start-date" onChange={(v) => v && setDraft((d) => moveStart(d, v.format('YYYY-MM-DD')))} />
          {!draft.allDay ? <TimeField label="시작" role="start-time" value={draft.startTime}
                                      onChange={(t) => setDraft((d) => moveStart(d, d.startDate, t))} /> : null}
          <Checkbox checked={draft.allDay} data-role="all-day" onChange={(e) => set({allDay: e.target.checked})}>종일</Checkbox>
        </div>
        <div className="c-row">
          <span className="c-lab">끝</span>
          <DatePicker size="small" popupAlign={popAlign()} value={day0(draft.endDate || draft.startDate)} allowClear={false} format="YYYY-MM-DD (dd)" aria-label="끝 날짜"
                      data-role="end-date" onChange={(v) => v && set({endDate: v.format('YYYY-MM-DD')})} />
          {!draft.allDay ? <TimeField label="끝" role="end-time" value={draft.endTime} onChange={(t) => set({endTime: t})} /> : null}
        </div>
        <div className="c-row top">
          <span className="c-lab">알람</span>
          <AlarmField minutes={draft.alarms} allDay={draft.allDay} base={built.errors.length ? null : built.data}
                      onChange={(alarms) => set({alarms})} />
        </div>
        <div className="c-row">
          <span className="c-lab">장소</span>
          <Input size="small" value={draft.location} placeholder="선택" aria-label="장소" maxLength={200} data-role="location"
                 onChange={(e) => set({location: e.target.value})} />
        </div>
        <div className="c-row top">
          <span className="c-lab">메모</span>
          <Input.TextArea size="small" value={draft.note} placeholder="선택" aria-label="메모" maxLength={5000} autoSize={{minRows: 2, maxRows: 6}}
                          data-role="note" onChange={(e) => set({note: e.target.value})} />
        </div>
        {draft.id ? (
          <div className="c-row">
            <span className="c-lab">상태</span>
            <Segmented size="small" value={draft.status} onChange={(v) => set({status: v})} data-role="status"
                       options={Object.entries(STATUS_LABEL).map(([value, label]) => ({value, label: <span className="c-tx">{label}</span>}))} />
          </div>) : null}
        {shownErrors.length ? <ul className="c-errs" data-role="errors">{shownErrors.map((e) => <li key={e}>{e}</li>)}</ul> : null}
        {error ? (
          <div className="c-errs" data-role="save-error">
            <div>저장하지 못했습니다 — {error.text}</div>
            {Array.isArray(error.details) ? <ul>{error.details.slice(0, 5).map((x, i) => <li key={i}><code>{x.at || '/'}</code> {x.error}</li>)}</ul> : null}
          </div>) : null}
      </div>
    </Modal>
  );
}

export function DaySheet({day, today, records, onClose, onOpen, onNew, onDelete}) {
  return (
    <Modal open width={420} className="c-modal" title={dayTitle(day, today)} onCancel={onClose}
           footer={(
             <div className="p-modal-acts c-acts">
               <span className="p-grow" />
               <Button size="small" onClick={onClose}>닫기</Button>
               <Button size="small" type="primary" icon={<PlusOutlined />} onClick={onNew} data-role="sheet-new" autoFocus>새 일정</Button>
             </div>)}>
      <div className="c-sheet" data-role="day-sheet">
        {records.length === 0 ? <p className="p-empty-line">일정 없음</p> : null}
        {records.map((rec) => {
          const d = rec.data;
          return (
            <div key={rec.id} className={'c-sheet-row' + (d.status === 'cancelled' ? ' cancelled' : '') + (d.status === 'done' ? ' done' : '')}
                 role="button" tabIndex={0} data-event-id={rec.id} data-role="sheet-row"
                 onClick={() => onOpen(rec)}
                 onKeyDown={(e) => {
                   if (e.key === 'Enter') { e.preventDefault(); onOpen(rec); }
                   if (e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); onDelete(rec); }
                 }}>
              <span className="c-ag-when c-tx">{eventWhenOn(d, day)}</span>
              <span className="c-ag-title c-tx c-ell">{d.title}</span>
              <span className="c-ag-loc c-tx c-ell">
                {d.status && d.status !== 'scheduled' ? STATUS_LABEL[d.status] : ''}
                {d.location ? (d.status && d.status !== 'scheduled' ? ' · ' : '') + d.location : ''}
                {d.alarms && d.alarms.length ? ` · 알람 ${d.alarms.length}` : ''}
              </span>
              <Button size="small" type="text" className="c-row-del" icon={<DeleteOutlined />} aria-label="지우기"
                      onClick={(e) => { e.stopPropagation(); onDelete(rec); }} />
            </div>);
        })}
      </div>
    </Modal>
  );
}
