/**
 * Lightweight, zero-dependency Google Calendar (.ics / iCalendar) parser.
 * Supports VEVENT blocks, DTSTART/DTEND (with or without TZID/Z), SUMMARY,
 * and weekly RRULE recurrence for recurring sports & activities.
 */

const DAY_MAP = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

function unfoldLines(icsText) {
  return icsText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n');
}

function parseIcsDate(raw) {
  if (!raw) return null;
  const val = raw.trim();
  // YYYYMMDD (all-day)
  if (/^\d{8}$/.test(val)) {
    const y = Number(val.slice(0, 4));
    const m = Number(val.slice(4, 6)) - 1;
    const d = Number(val.slice(6, 8));
    return { date: new Date(y, m, d, 0, 0, 0), allDay: true };
  }
  // YYYYMMDDTHHMMSS(Z)
  const match = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!match) return null;
  const [, y, mo, d, h, mi, s, isUtc] = match;
  if (isUtc) {
    return {
      date: new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s))),
      allDay: false,
    };
  }
  return {
    date: new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)),
    allDay: false,
  };
}

function formatDateYMD(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatTimeHM(d) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function isSportLike(summary = '') {
  const lower = summary.toLowerCase();
  return /sport|voetbal|hockey|tennis|zwem|gym|fitness|training|wedstrijd|hardlop|basket|volley|atletiek|judo|kickboks|dans|turnen|padel|fiets|wielren|schaats|roeien|handbal|korfbal/.test(
    lower
  );
}

export function parseIcsEvents(icsText, horizonDays = 14) {
  const lines = unfoldLines(icsText);
  const rawEvents = [];
  let current = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
    } else if (line === 'END:VEVENT') {
      if (current && current.dtstart) rawEvents.push(current);
      current = null;
    } else if (current) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const keyPart = line.slice(0, colonIdx).toUpperCase();
      const value = line.slice(colonIdx + 1).trim();
      const baseKey = keyPart.split(';')[0];

      if (baseKey === 'SUMMARY') current.summary = value.replace(/\\,/g, ',').replace(/\\n/g, ' ');
      else if (baseKey === 'DTSTART') current.dtstart = parseIcsDate(value);
      else if (baseKey === 'DTEND') current.dtend = parseIcsDate(value);
      else if (baseKey === 'RRULE') current.rrule = value;
      else if (baseKey === 'UID') current.uid = value;
    }
  }

  const now = new Date();
  const rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const rangeEnd = new Date(rangeStart.getTime() + horizonDays * 24 * 60 * 60 * 1000);

  const expanded = [];

  for (const ev of rawEvents) {
    if (!ev.dtstart || ev.dtstart.allDay) continue;
    const start = ev.dtstart.date;
    const end = ev.dtend?.date || new Date(start.getTime() + 60 * 60 * 1000);
    const durationMs = Math.max(15 * 60 * 1000, end.getTime() - start.getTime());
    const title = ev.summary || 'Agenda-afspraak';
    const isSport = isSportLike(title);

    if (ev.rrule && /FREQ=WEEKLY/i.test(ev.rrule)) {
      const byDayMatch = ev.rrule.match(/BYDAY=([A-Z,]+)/i);
      const untilMatch = ev.rrule.match(/UNTIL=([0-9TZ]+)/i);
      const untilDate = untilMatch ? parseIcsDate(untilMatch[1])?.date : null;
      const targetDays = byDayMatch
        ? byDayMatch[1]
            .split(',')
            .map((d) => DAY_MAP[d.trim().toUpperCase()])
            .filter((n) => n !== undefined)
        : [start.getDay()];

      for (let dayOffset = 0; dayOffset < horizonDays; dayOffset++) {
        const candidate = new Date(rangeStart.getTime() + dayOffset * 24 * 60 * 60 * 1000);
        if (candidate < new Date(start.getFullYear(), start.getMonth(), start.getDate())) continue;
        if (untilDate && candidate > untilDate) continue;
        if (targetDays.includes(candidate.getDay())) {
          const occStart = new Date(
            candidate.getFullYear(),
            candidate.getMonth(),
            candidate.getDate(),
            start.getHours(),
            start.getMinutes(),
            0
          );
          const occEnd = new Date(occStart.getTime() + durationMs);
          expanded.push({
            id: `ics-${ev.uid || title}-${formatDateYMD(occStart)}-${formatTimeHM(occStart)}`,
            title,
            date: formatDateYMD(occStart),
            startTime: formatTimeHM(occStart),
            endTime: formatTimeHM(occEnd),
            isSport,
            source: 'google_calendar',
          });
        }
      }
    } else if (ev.rrule && /FREQ=DAILY/i.test(ev.rrule)) {
      const untilMatch = ev.rrule.match(/UNTIL=([0-9TZ]+)/i);
      const untilDate = untilMatch ? parseIcsDate(untilMatch[1])?.date : null;
      for (let dayOffset = 0; dayOffset < horizonDays; dayOffset++) {
        const candidate = new Date(rangeStart.getTime() + dayOffset * 24 * 60 * 60 * 1000);
        if (candidate < new Date(start.getFullYear(), start.getMonth(), start.getDate())) continue;
        if (untilDate && candidate > untilDate) continue;
        const occStart = new Date(
          candidate.getFullYear(),
          candidate.getMonth(),
          candidate.getDate(),
          start.getHours(),
          start.getMinutes(),
          0
        );
        const occEnd = new Date(occStart.getTime() + durationMs);
        expanded.push({
          id: `ics-${ev.uid || title}-${formatDateYMD(occStart)}`,
          title,
          date: formatDateYMD(occStart),
          startTime: formatTimeHM(occStart),
          endTime: formatTimeHM(occEnd),
          isSport,
          source: 'google_calendar',
        });
      }
    } else if (start >= rangeStart && start <= rangeEnd) {
      expanded.push({
        id: `ics-${ev.uid || title}-${formatDateYMD(start)}-${formatTimeHM(start)}`,
        title,
        date: formatDateYMD(start),
        startTime: formatTimeHM(start),
        endTime: formatTimeHM(end),
        isSport,
        source: 'google_calendar',
      });
    }
  }

  return expanded.sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
}
