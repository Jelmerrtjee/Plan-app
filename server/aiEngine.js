/**
 * PlanWerk V2 Custom AI Engine (100% gratis, lokaal, adaptief).
 *
 * V2 Uitbreidingen:
 * - Gebruikt het echte Schoolrooster (laatste lesuur per dag) + eigen studietijden per weekdag + avondeten.
 * - Houdt rekening met Vakanties & vrije dagen (volledig vrij of lichte vakantiemodus).
 * - Ondersteunt vastgepinde taken op een zelf gekozen tijdstip (preferredStartTime).
 * - Spaced-Repetition Toetsweek Generator (verdeelt elke toets over slimme herhaalblokken).
 * - Afleiding- & Focus-Score analyse + Studie-streak & weekstatistieken.
 */

const SIZE_BASE_MINUTES = {
  small: 20,
  medium: 40,
  large: 75,
};

const PRIORITY_WEIGHT = {
  high: 3.0,
  medium: 1.8,
  low: 1.0,
};

export function timeToMinutes(hm) {
  if (!hm || typeof hm !== 'string') return 0;
  const [h, m] = hm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function todayYMD(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysYMD(ymd, days) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return todayYMD(dt);
}

export function daysBetween(ymdA, ymdB) {
  const [y1, m1, d1] = ymdA.split('-').map(Number);
  const [y2, m2, d2] = ymdB.split('-').map(Number);
  const a = new Date(y1, m1 - 1, d1);
  const b = new Date(y2, m2 - 1, d2);
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function getVacationForDate(userData, ymd) {
  for (const vac of userData.vacations || []) {
    if (vac.startDate && vac.endDate && ymd >= vac.startDate && ymd <= vac.endDate) {
      return vac;
    }
  }
  return null;
}

export function getSchoolEndForWeekday(userData, weekday) {
  const classes = (userData.schoolTimetable || []).filter((c) => Number(c.dayOfWeek) === weekday);
  if (classes.length > 0) {
    const latestEnd = Math.max(...classes.map((c) => timeToMinutes(c.endTime)));
    return latestEnd;
  }
  const dayWin = userData.profile?.studyWindowsByDay?.[weekday];
  if (dayWin?.start) return timeToMinutes(dayWin.start);
  return timeToMinutes(userData.profile?.schoolEndTime || '15:30');
}

export function predictTaskDuration(task, subject, profile) {
  const sizeBase = SIZE_BASE_MINUTES[task.size] || 40;
  const difficulty = Number(task.difficulty ?? subject?.defaultDifficulty ?? 3);
  const diffFactor = 0.62 + difficulty * 0.13 + (difficulty >= 4 ? (difficulty - 3) * 0.08 : 0);
  const subjectMultiplier = Number(subject?.speedMultiplier || 1.0);

  let predicted = sizeBase * diffFactor * subjectMultiplier;

  if (task.manualMinutes && Number(task.manualMinutes) > 0) {
    const learnedConfidence = Math.min(0.6, (subject?.completedCount || 0) * 0.1);
    const manualAdjusted = Number(task.manualMinutes) * subjectMultiplier;
    predicted = manualAdjusted * (1 - learnedConfidence) + predicted * learnedConfidence;
  }

  const studyMinutes = Math.max(10, Math.round(predicted / 5) * 5);
  const breaks = estimateBreaks(studyMinutes, difficulty, profile);

  return {
    studyMinutes,
    breakCount: breaks.count,
    breakMinutesTotal: breaks.totalMinutes,
    breakPlan: breaks.plan,
    totalWithBreaks: studyMinutes + breaks.totalMinutes,
    subjectMultiplier: Number(subjectMultiplier.toFixed(2)),
  };
}

export function estimateBreaks(studyMinutes, difficulty = 3, profile = {}) {
  const baseConc = Number(profile.concentrationMinutes || 30);
  const effectiveConc = Math.max(
    15,
    Math.round(baseConc * (difficulty >= 4 ? 0.85 : difficulty <= 2 ? 1.1 : 1.0))
  );

  if (studyMinutes <= effectiveConc + 5) {
    return { count: 0, totalMinutes: 0, effectiveConcentration: effectiveConc, plan: [] };
  }

  const shortBreak = Number(profile.breakShortMinutes || 5);
  const longBreak = Number(profile.breakLongMinutes || 15);
  const blocks = Math.ceil(studyMinutes / effectiveConc);
  const breakCount = blocks - 1;
  const plan = [];
  let totalMinutes = 0;

  for (let i = 1; i <= breakCount; i++) {
    const isLong = i % 3 === 0 || (difficulty >= 5 && i % 2 === 0);
    const dur = isLong ? longBreak : shortBreak;
    plan.push({
      afterMinute: i * effectiveConc,
      duration: dur,
      type: isLong ? 'lange pauze' : 'korte pauze',
    });
    totalMinutes += dur;
  }

  return { count: breakCount, totalMinutes, effectiveConcentration: effectiveConc, plan };
}

export function learnFromCompletedSession(userData, session) {
  const logs = [];
  const subject = userData.subjects.find((s) => s.id === session.subjectId);

  if (subject && session.estimatedMinutes > 0 && session.actualMinutes >= 2) {
    const ratio = Math.max(0.45, Math.min(2.2, session.actualMinutes / session.estimatedMinutes));
    const oldMult = Number(subject.speedMultiplier || 1.0);
    const alpha = 0.3;
    const clampedMult = Math.max(0.55, Math.min(2.0, Number((oldMult * (1 - alpha) + oldMult * ratio * alpha).toFixed(3))));

    subject.speedMultiplier = clampedMult;
    subject.completedCount = (subject.completedCount || 0) + 1;
    subject.totalActualMinutes = (subject.totalActualMinutes || 0) + session.actualMinutes;
    subject.totalEstimatedMinutes = (subject.totalEstimatedMinutes || 0) + session.estimatedMinutes;

    const pctDiff = Math.round((clampedMult - oldMult) * 100);
    if (Math.abs(pctDiff) >= 2) {
      logs.push(`${subject.name}: tijdsinschatting ${pctDiff > 0 ? `+${pctDiff}%` : `${pctDiff}%`} bijgesteld.`);
    } else {
      logs.push(`${subject.name}: je tempo lag exact op de AI-voorspelling.`);
    }
  }

  if (Array.isArray(session.focusSegmentsMinutes) && session.focusSegmentsMinutes.length > 0) {
    const validSegments = session.focusSegmentsMinutes.filter((m) => m >= 8);
    if (validSegments.length > 0) {
      const avgFocus = validSegments.reduce((a, b) => a + b, 0) / validSegments.length;
      const oldConc = Number(userData.profile.concentrationMinutes || 30);
      const newConc = Math.max(15, Math.min(60, Math.round(oldConc * 0.75 + avgFocus * 0.25)));
      userData.profile.concentrationMinutes = newConc;
      userData.aiHistory.concentrationSamples.push({
        date: todayYMD(),
        avgFocusMinutes: Math.round(avgFocus),
        newConcentrationMinutes: newConc,
      });
      if (userData.aiHistory.concentrationSamples.length > 40) {
        userData.aiHistory.concentrationSamples.shift();
      }
      if (newConc !== oldConc) {
        logs.push(`Concentratieduur automatisch aangepast van ${oldConc} min naar ${newConc} min.`);
      }
    }
  }

  if (logs.length > 0) {
    userData.aiHistory.learningLogs.unshift({
      date: todayYMD(),
      timestamp: new Date().toISOString(),
      messages: logs,
    });
    if (userData.aiHistory.learningLogs.length > 40) userData.aiHistory.learningLogs.pop();
  }

  return logs;
}

export function getBlockedIntervalsForDate(userData, ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  const buffer = Number(userData.profile.sportBufferMinutes ?? 30);
  const intervals = [];

  // 1. Google Calendar events
  for (const ev of userData.calendar?.importedEvents || []) {
    if (ev.date === ymd) {
      const start = timeToMinutes(ev.startTime);
      const end = timeToMinutes(ev.endTime);
      const pad = ev.isSport ? buffer : 10;
      intervals.push({
        start: Math.max(0, start - pad),
        end: Math.min(24 * 60, end + pad),
        rawStart: start,
        rawEnd: end,
        title: ev.title,
        isSport: Boolean(ev.isSport),
        source: 'google_calendar',
      });
    }
  }

  // 2. Handmatige sport/activiteiten
  for (const ev of userData.calendar?.manualEvents || []) {
    const matchesDate = ev.date === ymd;
    const matchesRecurring = Array.isArray(ev.daysOfWeek) && ev.daysOfWeek.includes(weekday);
    if (matchesDate || matchesRecurring) {
      const start = timeToMinutes(ev.startTime);
      const end = timeToMinutes(ev.endTime);
      const pad = ev.isSport !== false ? buffer : 10;
      intervals.push({
        start: Math.max(0, start - pad),
        end: Math.min(24 * 60, end + pad),
        rawStart: start,
        rawEnd: end,
        title: ev.title,
        isSport: ev.isSport !== false,
        source: 'manual',
      });
    }
  }

  // 3. Avondeten-blok (instelbaar door gebruiker)
  if (userData.profile.dinnerEnabled && userData.profile.dinnerStart && userData.profile.dinnerEnd) {
    const ds = timeToMinutes(userData.profile.dinnerStart);
    const de = timeToMinutes(userData.profile.dinnerEnd);
    if (de > ds) {
      intervals.push({
        start: ds,
        end: de,
        rawStart: ds,
        rawEnd: de,
        title: 'Avondeten',
        isSport: false,
        isDinner: true,
        source: 'dinner',
      });
    }
  }

  return intervals.sort((a, b) => a.start - b.start);
}

function getFreeWindowsForDate(userData, ymd, isToday = false) {
  const vacation = getVacationForDate(userData, ymd);
  if (vacation && vacation.mode === 'full_rest') {
    return { windows: [], maxMinutes: 0, vacation };
  }

  const [y, m, d] = ymd.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  const dayWin = userData.profile?.studyWindowsByDay?.[weekday];
  if (dayWin && dayWin.enabled === false) {
    return { windows: [], maxMinutes: 0, vacation };
  }

  const isWeekend = weekday === 0 || weekday === 6;
  const timetableClasses = (userData.schoolTimetable || []).filter((c) => Number(c.dayOfWeek) === weekday);
  let dayStart = dayWin?.start
    ? timeToMinutes(dayWin.start)
    : isWeekend
    ? 10 * 60
    : timeToMinutes(userData.profile.schoolEndTime || '15:30') + 15;

  // Als er een schoolrooster is voor deze dag en geen vakantie, start minstens 15 min na laatste lesuur
  if (!vacation && timetableClasses.length > 0) {
    const latestClassEnd = Math.max(...timetableClasses.map((c) => timeToMinutes(c.endTime)));
    dayStart = Math.max(dayStart, latestClassEnd + 15);
  }

  const dayEnd = dayWin?.end
    ? timeToMinutes(dayWin.end)
    : timeToMinutes(userData.profile.studyEndTime || '21:30');

  if (isToday) {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (nowMin > dayStart) dayStart = Math.ceil(nowMin / 5) * 5;
  }

  if (dayStart >= dayEnd - 15) return { windows: [], maxMinutes: 0, vacation };

  const blocked = getBlockedIntervalsForDate(userData, ymd);
  const windows = [];
  let cursor = dayStart;

  for (const b of blocked) {
    if (b.end <= cursor) continue;
    if (b.start > cursor) {
      const endWindow = Math.min(b.start, dayEnd);
      if (endWindow - cursor >= 15) windows.push({ start: cursor, end: endWindow });
    }
    cursor = Math.max(cursor, b.end);
    if (cursor >= dayEnd) break;
  }

  if (cursor < dayEnd - 15) windows.push({ start: cursor, end: dayEnd });

  const maxMinutes = vacation?.mode === 'light_study' ? Number(vacation.maxMinutesPerDay || 60) : 9999;
  return { windows, maxMinutes, vacation };
}

export function buildSchedule(userData, referenceDate = todayYMD()) {
  const subjectsById = Object.fromEntries((userData.subjects || []).map((s) => [s.id, s]));
  const openTasks = (userData.tasks || []).filter((t) => t.status !== 'completed');

  const enriched = openTasks.map((task) => {
    const subject = subjectsById[task.subjectId];
    const pred = predictTaskDuration(task, subject, userData.profile);
    const daysLeft = task.deadline ? daysBetween(referenceDate, task.deadline) : 3;
    const urgencyScore = daysLeft <= 0 ? 10 : daysLeft === 1 ? 6 : daysLeft === 2 ? 3.5 : Math.max(0.5, 4 / daysLeft);
    const prioWeight = PRIORITY_WEIGHT[task.priority] || 1.8;
    const examBoost = task.examWeekId ? 2.5 : 0;
    const score = urgencyScore * prioWeight + (Number(task.difficulty || 3) - 2) * 0.25 + examBoost;

    return {
      ...task,
      subjectName: subject?.name || task.subjectName || 'Algemeen',
      prediction: pred,
      daysLeft,
      aiScore: Number(score.toFixed(2)),
    };
  });

  // Vastgepinde taken eerst, daarna hoogste AI-score
  enriched.sort((a, b) => {
    if (Boolean(b.preferredStartTime) !== Boolean(a.preferredStartTime)) {
      return b.preferredStartTime ? 1 : -1;
    }
    return b.aiScore - a.aiScore || (b.difficulty || 3) - (a.difficulty || 3);
  });

  const horizon = 10;
  const days = [];
  const dayMeta = {};
  const blockedByDay = {};

  for (let i = 0; i < horizon; i++) {
    const ymd = addDaysYMD(referenceDate, i);
    days.push(ymd);
    dayMeta[ymd] = { ...getFreeWindowsForDate(userData, ymd, i === 0), usedMinutes: 0 };
    blockedByDay[ymd] = getBlockedIntervalsForDate(userData, ymd);
  }

  const scheduleByDay = Object.fromEntries(days.map((d) => [d, []]));
  const unscheduled = [];

  for (const task of enriched) {
    const needed = task.prediction.totalWithBreaks;
    let placed = false;

    // Bepaal startdag (bijv. spaced-repetition taak heeft scheduledDate)
    const candidateDays = task.scheduledDate && days.includes(task.scheduledDate)
      ? [task.scheduledDate, ...days.filter((d) => d > task.scheduledDate)]
      : days;

    // 1. Als de gebruiker een exact eigen tijdstip (preferredStartTime) koos:
    if (task.preferredStartTime) {
      const targetDay = task.scheduledDate && days.includes(task.scheduledDate) ? task.scheduledDate : referenceDate;
      const startMin = timeToMinutes(task.preferredStartTime);
      const endMin = startMin + needed;
      scheduleByDay[targetDay].push({
        taskId: task.id,
        title: task.title,
        subjectId: task.subjectId,
        subjectName: task.subjectName,
        priority: task.priority,
        difficulty: task.difficulty,
        size: task.size,
        deadline: task.deadline,
        daysLeft: task.daysLeft,
        startTime: minutesToTime(startMin),
        endTime: minutesToTime(endMin),
        studyMinutes: task.prediction.studyMinutes,
        breakCount: task.prediction.breakCount,
        breakMinutesTotal: task.prediction.breakMinutesTotal,
        breakPlan: task.prediction.breakPlan,
        aiScore: task.aiScore,
        pinned: true,
        examWeekId: task.examWeekId || null,
        mustDoToday: targetDay === referenceDate,
      });
      dayMeta[targetDay].usedMinutes += task.prediction.studyMinutes;
      placed = true;
    }

    // 2. Anders automatisch in beste vrije venster plaatsen
    if (!placed) {
      for (const ymd of candidateDays) {
        const meta = dayMeta[ymd];
        if (meta.usedMinutes + task.prediction.studyMinutes > meta.maxMinutes) continue;
        for (let wIdx = 0; wIdx < meta.windows.length; wIdx++) {
          const w = meta.windows[wIdx];
          if (w.end - w.start >= needed) {
            const startMin = w.start;
            const endMin = startMin + needed;
            scheduleByDay[ymd].push({
              taskId: task.id,
              title: task.title,
              subjectId: task.subjectId,
              subjectName: task.subjectName,
              priority: task.priority,
              difficulty: task.difficulty,
              size: task.size,
              deadline: task.deadline,
              daysLeft: task.daysLeft,
              startTime: minutesToTime(startMin),
              endTime: minutesToTime(endMin),
              studyMinutes: task.prediction.studyMinutes,
              breakCount: task.prediction.breakCount,
              breakMinutesTotal: task.prediction.breakMinutesTotal,
              breakPlan: task.prediction.breakPlan,
              aiScore: task.aiScore,
              pinned: false,
              examWeekId: task.examWeekId || null,
              mustDoToday: ymd === referenceDate && (task.daysLeft <= 1 || task.priority === 'high'),
            });
            w.start = endMin + 10;
            meta.usedMinutes += task.prediction.studyMinutes;
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
    }

    if (!placed) {
      unscheduled.push({
        taskId: task.id,
        title: task.title,
        subjectName: task.subjectName,
        priority: task.priority,
        neededMinutes: needed,
        deadline: task.deadline,
      });
    }
  }

  for (const d of days) {
    scheduleByDay[d].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  }

  const todayTasks = scheduleByDay[referenceDate] || [];
  const todayVacation = getVacationForDate(userData, referenceDate);
  const [ty, tm, td] = referenceDate.split('-').map(Number);
  const todayWeekday = new Date(ty, tm - 1, td).getDay();
  const todayClasses = !todayVacation
    ? (userData.schoolTimetable || [])
        .filter((c) => Number(c.dayOfWeek) === todayWeekday)
        .map((c) => ({
          type: 'class',
          title: `${c.subjectName}${c.room ? ` (${c.room})` : ''}`,
          teacher: c.teacher || '',
          startTime: c.startTime,
          endTime: c.endTime,
          startMin: timeToMinutes(c.startTime),
        }))
    : [];

  const todayEvents = (blockedByDay[referenceDate] || []).map((b) => ({
    type: 'event',
    title: b.title,
    isSport: b.isSport,
    isDinner: Boolean(b.isDinner),
    source: b.source,
    startTime: minutesToTime(b.rawStart),
    endTime: minutesToTime(b.rawEnd),
    startMin: b.rawStart,
  }));

  const todayTimeline = [
    ...todayClasses,
    ...todayTasks.map((t) => ({ ...t, type: 'task', startMin: timeToMinutes(t.startTime) })),
    ...todayEvents,
  ].sort((a, b) => a.startMin - b.startMin);

  const dailyBriefing = generateDailyBriefing(userData, todayTasks, todayEvents, enriched, referenceDate, todayVacation);

  return {
    referenceDate,
    todayVacation,
    scheduleByDay,
    todayTimeline,
    todayEvents,
    todayClasses,
    unscheduled,
    dailyBriefing,
  };
}

function generateDailyBriefing(userData, todayTasks, todayEvents, allOpenTasks, referenceDate, todayVacation) {
  const totalStudyMin = todayTasks.reduce((sum, t) => sum + t.studyMinutes, 0);
  const totalBreakMin = todayTasks.reduce((sum, t) => sum + t.breakMinutesTotal, 0);
  const totalBreaks = todayTasks.reduce((sum, t) => sum + t.breakCount, 0);
  const highPrioToday = todayTasks.filter((t) => t.priority === 'high' || t.daysLeft <= 1);
  const sportEvents = todayEvents.filter((e) => e.isSport);

  let headline = '';
  let advice = '';

  if (todayVacation && todayVacation.mode === 'full_rest') {
    headline = `Vakantie: ${todayVacation.name} — vandaag helemaal vrij!`;
    advice = 'Je vakantiemodus staat op volledig vrij. De AI heeft al je schoolwerk automatisch om deze dagen heen gepland.';
  } else if (todayTasks.length === 0) {
    headline = allOpenTasks.length === 0
      ? 'Je planning voor vandaag is helemaal leeg — goed bezig!'
      : 'Geen vrije studieblokken meer over vandaag.';
    advice = allOpenTasks.length === 0
      ? 'Geen openstaand huiswerk. Gebruik de Na-school check-in of Toetsweek Planner wanneer er iets nieuws komt.'
      : 'Je openstaande taken zijn automatisch doorgeschoven naar het eerstvolgende vrije moment.';
  } else {
    const mustCount = highPrioToday.length;
    headline = mustCount > 0
      ? `Focus op ${mustCount} ${mustCount === 1 ? 'belangrijke taak' : 'belangrijke taken'} vandaag (${totalStudyMin} min studeren + ${totalBreakMin} min pauze).`
      : `Rustige studiedag: ${todayTasks.length} ${todayTasks.length === 1 ? 'taak' : 'taken'} ingepland (${totalStudyMin} min totaal).`;

    const parts = [];
    if (todayVacation) parts.push(`Lichte vakantiemodus actief (${todayVacation.name}, max ${todayVacation.maxMinutesPerDay} min/dag).`);
    if (sportEvents.length > 0) {
      parts.push(`Rekening gehouden met je sport: ${sportEvents.map((s) => `${s.title} (${s.startTime}–${s.endTime})`).join(', ')}.`);
    }
    parts.push(`Op basis van jouw concentratie (${userData.profile.concentrationMinutes} min) plant de AI ${totalBreaks} ${totalBreaks === 1 ? 'pauze' : 'pauzes'}.`);
    if (todayTasks[0]) {
      parts.push(`Start het beste met "${todayTasks[0].title}" om ${todayTasks[0].startTime}.`);
    }
    advice = parts.join(' ');
  }

  return {
    date: referenceDate,
    headline,
    advice,
    mustDoTasks: highPrioToday.length > 0 ? highPrioToday : todayTasks.slice(0, 3),
    totalStudyMinutes: totalStudyMin,
    totalBreakMinutes: totalBreakMin,
    totalBreaks,
    sportCount: sportEvents.length,
    concentrationMinutes: userData.profile.concentrationMinutes,
  };
}

/**
 * V2 Spaced-Repetition Toetsweek Generator:
 * Maakt automatisch slimme gespreide voorbereidingsblokken aan voor elke toets in een toetsweek.
 */
export function generateExamWeekTasks(examWeek, subjects) {
  const created = [];
  const today = todayYMD();

  for (const exam of examWeek.exams || []) {
    const subject = subjects.find((s) => s.id === exam.subjectId);
    const totalTarget = Math.max(45, Number(exam.targetStudyMinutes || 120));
    const examDate = exam.examDate || examWeek.startDate || addDaysYMD(today, 7);
    const diff = Number(exam.difficulty || subject?.defaultDifficulty || 4);

    // Spaced repetition fasen: -5d, -3d, -2d, -1d voor de toetsdatum
    const phases = [
      { offset: -5, label: 'Overzicht & samenvatten', ratio: 0.25, prio: 'medium' },
      { offset: -3, label: 'Oefenopgaven maken', ratio: 0.30, prio: 'medium' },
      { offset: -2, label: 'Zwakke punten verdiepen', ratio: 0.25, prio: 'high' },
      { offset: -1, label: 'Proeftoets & eindherhaling', ratio: 0.20, prio: 'high' },
    ];

    for (const ph of phases) {
      let targetDay = addDaysYMD(examDate, ph.offset);
      if (targetDay < today) targetDay = today;
      const mins = Math.max(20, Math.round((totalTarget * ph.ratio) / 5) * 5);

      created.push({
        subjectId: exam.subjectId,
        subjectName: subject?.name || exam.subjectName || 'Vak',
        title: `[Toets] ${exam.topic || subject?.name || 'Toets'} — ${ph.label}`,
        priority: ph.prio,
        size: mins >= 60 ? 'large' : mins >= 35 ? 'medium' : 'small',
        difficulty: diff,
        manualMinutes: mins,
        deadline: examDate,
        scheduledDate: targetDay,
        examWeekId: examWeek.id,
        examId: exam.id,
      });
    }
  }

  return created;
}

/**
 * V2 Analytics: streak, weekoverzicht, focus-score & top-afleidingen.
 */
export function computeAnalytics(userData) {
  const sessions = userData.sessions || [];
  const today = todayYMD();

  // Streak berekenen (opeenvolgende dagen met >= 1 sessie)
  const sessionDates = new Set(sessions.map((s) => s.date));
  let streak = 0;
  let cursor = today;
  if (!sessionDates.has(cursor)) cursor = addDaysYMD(today, -1);
  while (sessionDates.has(cursor)) {
    streak++;
    cursor = addDaysYMD(cursor, -1);
  }

  // Laatste 7 dagen studietijd
  const last7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDaysYMD(today, -i);
    const mins = sessions.filter((s) => s.date === d).reduce((sum, s) => sum + (s.actualMinutes || 0), 0);
    last7Days.push({ date: d, label: d.slice(5), minutes: mins });
  }

  // Focus score op basis van afleidingen per uur
  const totalStudyMin = sessions.reduce((s, x) => s + (x.actualMinutes || 0), 0);
  const totalDistractions = (userData.distractionLogs || []).length;
  const focusScore =
    totalStudyMin === 0
      ? 100
      : Math.max(40, Math.min(100, Math.round(100 - (totalDistractions / Math.max(1, totalStudyMin / 30)) * 12)));

  // Top afleidingen
  const topDistractions = [...(userData.distractions || [])]
    .sort((a, b) => (b.hits || 0) - (a.hits || 0))
    .slice(0, 5);

  return {
    streak,
    totalStudyMinutesAllTime: totalStudyMin,
    totalSessions: sessions.length,
    focusScore,
    totalDistractions,
    last7Days,
    topDistractions,
  };
}

export function generateEndOfDaySummary(userData, dateYMD = todayYMD()) {
  const todaySessions = (userData.sessions || []).filter((s) => s.date === dateYMD);
  const completedToday = (userData.tasks || []).filter(
    (t) => t.status === 'completed' && t.completedAt && t.completedAt.startsWith(dateYMD)
  );
  const remainingToday = (userData.tasks || []).filter(
    (t) => t.status !== 'completed' && t.deadline && daysBetween(dateYMD, t.deadline) <= 1
  );
  const todayDistractions = (userData.distractionLogs || []).filter((l) => l.date === dateYMD);

  const totalActual = todaySessions.reduce((s, x) => s + (x.actualMinutes || 0), 0);
  const totalEstimated = todaySessions.reduce((s, x) => s + (x.estimatedMinutes || 0), 0);

  let paceStatus = 'neutral';
  let paceLabel = 'Nog geen sessies afgerond';
  let paceFeedback = 'Start een taak met de Focus Timer zodat het AI-model jouw tempo en concentratie kan meten.';

  if (totalEstimated > 0 && totalActual > 0) {
    const ratio = totalActual / totalEstimated;
    if (ratio <= 0.88) {
      paceStatus = 'fast';
      paceLabel = 'Super tempo — sneller dan verwacht';
      paceFeedback = `Je werkte ${Math.round((1 - ratio) * 100)}% sneller dan gepland (${totalActual} min vs. ${totalEstimated} min).`;
    } else if (ratio <= 1.15) {
      paceStatus = 'good';
      paceLabel = 'Strak op tempo';
      paceFeedback = `Je zat precies op schema (${totalActual} min gewerkt tegenover ${totalEstimated} min gepland).`;
    } else {
      paceStatus = 'slow';
      paceLabel = 'Iets rustiger dan gepland';
      paceFeedback = `Je had ${Math.round((ratio - 1) * 100)}% meer tijd nodig (${totalActual} min vs. ${totalEstimated} min). De AI heeft je schattingen automatisch ruimer gemaakt.`;
    }
  }

  const recentLearnings = (userData.aiHistory?.learningLogs || [])
    .filter((l) => l.date === dateYMD)
    .flatMap((l) => l.messages);

  return {
    date: dateYMD,
    completedCount: completedToday.length,
    completedTasks: completedToday.map((t) => ({
      id: t.id,
      title: t.title,
      subjectName: userData.subjects.find((s) => s.id === t.subjectId)?.name || t.subjectName || 'Algemeen',
      actualMinutes: t.actualMinutes || 0,
      estimatedMinutes: t.estimatedMinutes || 0,
      priority: t.priority,
    })),
    remainingUrgentCount: remainingToday.length,
    totalActualMinutes: totalActual,
    totalEstimatedMinutes: totalEstimated,
    distractionsTodayCount: todayDistractions.length,
    paceStatus,
    paceLabel,
    paceFeedback,
    concentrationMinutes: userData.profile.concentrationMinutes,
    aiLearningUpdates: recentLearnings,
  };
}

export function answerStudyChat(userData, message) {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();

  const matchedSubjects = (userData.subjects || []).filter((sub) => {
    const subLower = sub.name.toLowerCase();
    if (lower.includes(subLower)) return true;
    const prefix = subLower.slice(0, Math.min(4, subLower.length));
    return prefix.length >= 3 && new RegExp(`\\b${prefix}`, 'i').test(lower);
  });

  const tokens = lower
    .replace(/[^a-z0-9àáéèêëíïóöúü\s-]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['niet', 'snap', 'voor', 'mijn', 'hoe', 'kan', 'heb', 'hulp', 'nodig', 'bij', 'met', 'het', 'een', 'van', 'wat', 'deze', 'moet', 'doen', 'vandaag', 'ik'].includes(w));

  const scoredResources = (userData.resources || []).map((res) => {
    let score = 0;
    if (matchedSubjects.some((s) => s.id === res.subjectId)) score += 10;
    const haystack = `${res.title || ''} ${res.description || ''} ${res.tags || ''} ${res.url || ''} ${res.fileName || ''}`.toLowerCase();
    for (const tok of tokens) if (haystack.includes(tok)) score += 4;
    return { resource: res, score };
  });

  const matchingResources = scoredResources.filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.resource);

  if (/afleid|concentrat|focus/.test(lower) && matchedSubjects.length === 0) {
    const top = [...(userData.distractions || [])].sort((a, b) => (b.hits || 0) - (a.hits || 0))[0];
    return {
      reply: `Jouw concentratieduur staat op **${userData.profile.concentrationMinutes} min**.${
        top ? `\n\nGrootste afleiding: **${top.name}** (${top.hits || 0}× gelogd).\n**Tegenmaatregel:** ${top.fix}.` : ''
      }\n\nTip: zet tijdens je volgende Focus Timer het ingebouwde **Bruine Ruis** geluid aan.`,
      resources: [],
    };
  }

  if (/vandaag|planning|sowieso|wat moet ik doen|schema/.test(lower) && matchedSubjects.length === 0) {
    const sched = buildSchedule(userData);
    const must = sched.dailyBriefing.mustDoTasks;
    const listText = must.length > 0
      ? must.map((t) => `• **${t.title}** (${t.subjectName}) — ${t.startTime}–${t.endTime} (${t.studyMinutes} min)`).join('\n')
      : 'Je hebt vandaag geen openstaande taken ingepland.';
    return { reply: `${sched.dailyBriefing.headline}\n\n${listText}\n\n${sched.dailyBriefing.advice}`, resources: [] };
  }

  if (/toetsweek|toets/.test(lower) && matchedSubjects.length === 0) {
    const ew = userData.examWeeks?.[0];
    if (ew) {
      return {
        reply: `Je hebt **${ew.name}** ingesteld (${ew.startDate} t/m ${ew.endDate}) met **${ew.exams?.length || 0}** toetsen. Ga naar **Toetsweek** om met 1 klik een gespreid leerplan te genereren!`,
        resources: [],
      };
    }
  }

  if (matchedSubjects.length > 0 || matchingResources.length > 0) {
    const subjectNames = matchedSubjects.map((s) => s.name).join(', ');
    const primarySub = matchedSubjects[0];
    const openSubTasks = primarySub
      ? (userData.tasks || []).filter((t) => t.subjectId === primarySub.id && t.status !== 'completed')
      : [];

    if (matchingResources.length > 0) {
      const pdfs = matchingResources.filter((r) => r.type === 'pdf');
      const webs = matchingResources.filter((r) => r.type === 'website' || r.type === 'video');
      const notes = matchingResources.filter((r) => r.type === 'note' || r.type === 'book');
      const bullets = [];
      if (pdfs.length) bullets.push(`**PDF's:** ${pdfs.map((p) => p.title).join(', ')}`);
      if (webs.length) bullets.push(`**Websites & video's:** ${webs.map((w) => w.title).join(', ')}`);
      if (notes.length) bullets.push(`**Boeken & aantekeningen:** ${notes.map((n) => n.title).join(', ')}`);

      const tip = `\n\n**Studietip:** Werk in een focusblok van ${Math.max(15, Math.round(userData.profile.concentrationMinutes * (primarySub?.defaultDifficulty >= 4 ? 0.85 : 1)))} min, bekijk eerst de uitleg hieronder en maak direct 2 oefenvragen.`;
      const taskHint = openSubTasks.length > 0 ? `\n\nJe hebt nog **${openSubTasks.length}** openstaande taken voor ${primarySub.name} (o.a. "${openSubTasks[0].title}").` : '';

      return {
        reply: `${subjectNames ? `Geen stress met **${subjectNames}**! Hier zijn jouw opgeslagen hulpmiddelen:` : 'Ik vond deze hulpmiddelen:'}\n\n${bullets.join('\n')}${tip}${taskHint}`,
        resources: matchingResources.slice(0, 6),
      };
    }

    return {
      reply: `Je vraagt hulp bij **${subjectNames}**, maar je hebt voor dit vak nog geen PDF's of websites opgeslagen.\n\nVoeg ze toe bij **Hulpmiddelen** zodat ik ze hier direct kan aanbevelen!`,
      resources: [],
    };
  }

  return {
    reply: `Hoi ${userData.profile.name || ''}! Vraag mij bijvoorbeeld:\n• *"Ik snap Natuurkunde niet"*\n• *"Wat moet ik vandaag sowieso doen?"*\n• *"Hoe voorkom ik mijn grootste afleiding?"*\n• *"Hoe staat mijn toetsweek ervoor?"*`,
    resources: [],
  };
}
