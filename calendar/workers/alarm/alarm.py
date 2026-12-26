"""알람 울리기 — 맡은 구간(window_from, window_to]에 울릴 알람을 알리고 다음 알람 시각을 낸다.

일정의 start 는 시간대 없는 벽시계 시각이다. 본체가 주는 구간 시각은 본체 컴퓨터의 지역 시각(offset 포함)이므로
offset 을 떼면 같은 벽시계가 된다. 종일 일정의 시작은 그날 0시로 센다(docs/usage.md 「알람」).
다음 알람 시각은 그 날짜의 지역 시간대(trigger.timezone 의 zoneinfo)로 offset 을 정한다 — 여름 시간 바뀜을 지나도 맞게.
zoneinfo 를 쓸 수 없으면 지금 시각의 offset 으로 푼다.
"""
from datetime import datetime, timedelta

import ium

MAX_BEFORE = timedelta(minutes=40320)  # 28일
LATE = timedelta(minutes=2)


def wall(s):
    return datetime.fromisoformat(s).replace(tzinfo=None)


def start_of(ev):
    s = ev["start"]
    if len(s) == 10:
        return datetime.fromisoformat(s + "T00:00")
    return datetime.fromisoformat(s)


def events_between(lo, hi):
    """start 가 [lo, hi) 인 일정(글자 비교 — 종일 YYYY-MM-DD 도 같은 순서에 든다)."""
    out, offset = [], 0
    while True:
        page = ium.query("events", {"where": [{"field": "start", "op": "gte", "value": lo},
                                              {"field": "start", "op": "lt", "value": hi}],
                                    "order_by": "start", "limit": 500, "offset": offset})
        out.extend(page.get("records", []))
        offset = page.get("next_offset")
        if offset is None:
            return out


def main():
    data = ium.input()
    trig = data.get("trigger") or {}
    to_s = trig.get("window_to")
    if not to_s:
        ium.output({"notified": 0, "next_run_at": None, "summary": "구간이 없다"})
        return
    tz = datetime.fromisoformat(to_s).tzinfo
    zone = None
    if trig.get("timezone"):
        try:
            from zoneinfo import ZoneInfo
            zone = ZoneInfo(trig["timezone"])
        except Exception:
            zone = None
    to = wall(to_s)
    frm = wall(trig.get("window_from") or to_s)
    lo = frm.strftime("%Y-%m-%d")
    hi = (to + MAX_BEFORE + timedelta(days=2)).strftime("%Y-%m-%d")
    notified, nxt = 0, None
    for rec in events_between(lo, hi):
        ev = rec.get("data") or {}
        if ev.get("status", "scheduled") != "scheduled":
            continue
        st = start_of(ev)
        for al in ev.get("alarms") or []:
            mb = int(al.get("minutes_before", 0))
            ring = st - timedelta(minutes=mb)
            if frm < ring <= to:
                when = ev["start"].replace("T", " ")
                late = to - ring > LATE
                title = ("놓친 알람: " if late else "알람: ") + ev.get("title", "")
                body = when + " 시작" + (f" · {mb}분 전 알람" if mb else "")
                if ev.get("location"):
                    body += " · " + ev["location"]
                ium.notify(title[:100], body[:500])
                notified += 1
            elif ring > to and (nxt is None or ring < nxt):
                nxt = ring
    out = {"notified": notified, "next_run_at": nxt.replace(tzinfo=zone or tz).isoformat() if nxt else None,
           "summary": f"알람 {notified}개"}
    ium.output(out)


main()
