/**
 * PlanWerk V3 Slimme Adaptieve AI Engine (100% gratis, lokaal, zelflerend).
 *
 * V3 Intelligentie:
 * 1. Cijfer-analyse: berekent gewogen gemiddelden per vak, detecteert onvoldoendes (< 5.5) en kantje-boord (5.5-6.4),
 *    verhoogt automatisch taakprioriteiten & urgentie voor zwakke vakken, en verwerkt reflecties ("wat ging fout/beter").
 * 2. Weinig-tijd Triage Modus: als de leerling aangeeft vandaag weinig tijd te hebben (bijv. 45 min),
 *    selecteert de AI de meest kritieke taken op basis van cijfers + deadline en genereert slimme weinig-tijd tips.
 * 3. AI Stress-Detector: meet werkdruk, onvoldoendes, toetsen en afleidingen -> biedt bij stress direct
 *    rustgevende hulp, relevante hulpmiddelen (PDF's/websites) en 1-klik herplanning.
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
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}

/**
 * V3: Berekent gewogen gemiddelde per vak, totaal gemiddelde en AI-prioriteitsboost.
 */
export function computeGradeInsights(userData) {
  const grades = userData.grades || [];
  const bySubject = {};
  let overallWeightedSum = 0;
  let overallWeight = 0;

  for (const sub of userData.subjects || []) {
    const subGrades = grades.filter((g) => g.subjectId === sub.id);
    if (subGrades.length === 0) {
      bySubject[sub.id] = {
        subjectId: sub.id,
        subjectName: sub.name,
        average: null,
        count: 0,
        status: 'none',
        priorityBoost: 0,
        latestMistake: null,
        latestImprovement: null,
      };
      continue;
    }

    let wSum = 0;
    let wTotal = 0;
    for (const g of subGrades) {
      const val = Number(g.grade || 0);
      const w = Math.max(0.5, Number(g.weight || 1));
      wSum += val * w;
      wTotal += w;
    }
    const avg = Number((wSum / wTotal).toFixed(2));
    overallWeightedSum += avg;
    overallWeight += 1;

    const latest = subGrades[0];
    let status = 'strong';
    let priorityBoost = 0;
    if (avg < 5.5) {
      status = 'failing'; // Onvoldoende -> AI verhoogt prioriteit naar Hoog!
      priorityBoost = 2.6;
    } else if (avg < 6.5) {
      status = 'borderline'; // Kantje boord -> AI geeft extra aandacht
      priorityBoost = 1.1;
    }

    bySubject[sub.id] = {
      subjectId: sub.id,
      subjectName: sub.name,
      average: avg,
      count: subGrades.length,
      status,
      priorityBoost,
      latestMistake: subGrades.find((g) => g.whatWentWrong)?.whatWentWrong || null,
      latestGood: subGrades.find((g) => g.whatWentWell)?.whatWentWell || null,
      latestImprovement: subGrades.find((g) => g.whatCanBeBetter)?.whatCanBeBetter || null,
      latestGrade: latest ? Number(latest.grade) : null,
    };
  }

  const failingSubjects = Object.values(bySubject).filter((s) => s.status === 'failing');
  const borderlineSubjects = Object.values(bySubject).filter((s) => s.status === 'borderline');
  const overallAverage = overallWeight > 0 ? Number((overallWeightedSum / overallWeight).toFixed(2)) : null;

  return {
    bySubject,
    failingSubjects,
    borderlineSubjects,
    overallAverage,
  };
}

/**
 * V4: AI "Wat moet ik halen?" Calculator.
 */
export function calculateNeededGrade(userData, subjectId, targetAverage = 5.5, nextWeight = 2) {
  const subGrades = (userData.grades || []).filter((g) => g.subjectId === subjectId);
  let wSum = 0;
  let wTotal = 0;
  for (const g of subGrades) {
    const w = Math.max(0.5, Number(g.weight || 1));
    wSum += Number(g.grade || 0) * w;
    wTotal += w;
  }
  const nw = Math.max(0.5, Number(nextWeight || 1));
  const target = Number(targetAverage || 5.5);
  const needed = (target * (wTotal + nw) - wSum) / nw;
  const rounded = Number(needed.toFixed(1));
  return {
    currentAverage: wTotal > 0 ? Number((wSum / wTotal).toFixed(2)) : null,
    targetAverage: target,
    nextWeight: nw,
    neededGrade: rounded,
    achievable: rounded <= 10.0,
    alreadySafe: rounded <= 1.0,
  };
}

/**
 * V4: AI Slimme Taak-Splitsing — breekt een grote taak op in 3 behapbare blokken.
 */
export function splitTaskIntoSubtasks(task, subject, profile) {
  const pred = predictTaskDuration(task, subject, profile);
  const total = Math.max(45, pred.studyMinutes);
  const today = todayYMD();
  const dl = task.deadline || addDaysYMD(today, 2);
  const daysAvail = Math.max(0, daysBetween(today, dl));

  const steps = [
    { label: 'Deel 1: Overzicht & kern lezen', ratio: 0.3, offset: 0 },
    { label: 'Deel 2: Oefenen & uitwerken', ratio: 0.45, offset: daysAvail >= 2 ? 1 : 0 },
    { label: 'Deel 3: Controleren & herhalen', ratio: 0.25, offset: daysAvail >= 3 ? 2 : daysAvail >= 1 ? 1 : 0 },
  ];

  return steps.map((st) => {
    const mins = Math.max(15, Math.round((total * st.ratio) / 5) * 5);
    return {
      subjectId: task.subjectId,
      subjectName: subject?.name || task.subjectName || 'Algemeen',
      title: `${task.title} — ${st.label}`,
      priority: task.priority,
      size: mins >= 50 ? 'large' : mins >= 30 ? 'medium' : 'small',
      difficulty: task.difficulty,
      manualMinutes: mins,
      deadline: dl,
      scheduledDate: addDaysYMD(today, st.offset),
    };
  });
}

export function getVacationForDate(userData, ymd) {
  for (const vac of userData.vacations || []) {
    if (vac.startDate && vac.endDate && ymd >= vac.startDate && ymd <= vac.endDate) return vac;
  }
  return null;
}

export function predictTaskDuration(task, subject, profile, gradeInsight = null) {
  const sizeBase = SIZE_BASE_MINUTES[task.size] || 40;
  const difficulty = Number(task.difficulty ?? subject?.defaultDifficulty ?? 3);
  const diffFactor = 0.62 + difficulty * 0.13 + (difficulty >= 4 ? (difficulty - 3) * 0.08 : 0);
  const subjectMultiplier = Number(subject?.speedMultiplier || 1.0);
  // Als het vak onder een 5.5 staat, geeft de AI 12% extra zorgvuldigheidstijd
  const gradeCareFactor = gradeInsight?.status === 'failing' ? 1.12 : 1.0;

  let predicted = sizeBase * diffFactor * subjectMultiplier * gradeCareFactor;

  if (task.manualMinutes && Number(task.manualMinutes) > 0) {
    const learnedConfidence = Math.min(0.55, (subject?.completedCount || 0) * 0.1);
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
      if (userData.aiHistory.concentrationSamples.length > 40) userData.aiHistory.concentrationSamples.shift();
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
    return { windows: [], maxMinutes: 0, vacation, isLowTime: false };
  }

  const [y, m, d] = ymd.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  const dayWin = userData.profile?.studyWindowsByDay?.[weekday];
  if (dayWin && dayWin.enabled === false) {
    return { windows: [], maxMinutes: 0, vacation, isLowTime: false };
  }

  const isWeekend = weekday === 0 || weekday === 6;
  const timetableClasses = (userData.schoolTimetable || []).filter((c) => Number(c.dayOfWeek) === weekday);
  let dayStart = dayWin?.start
    ? timeToMinutes(dayWin.start)
    : isWeekend
    ? 10 * 60
    : timeToMinutes(userData.profile.schoolEndTime || '15:30') + 15;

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

  if (dayStart >= dayEnd - 15) return { windows: [], maxMinutes: 0, vacation, isLowTime: false };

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

  const lowTimeActive =
    isToday && userData.lowTimeToday?.active && userData.lowTimeToday?.date === ymd;

  let maxMinutes = 9999;
  if (vacation?.mode === 'light_study') maxMinutes = Number(vacation.maxMinutesPerDay || 60);
  if (lowTimeActive) maxMinutes = Math.min(maxMinutes, Number(userData.lowTimeToday.maxMinutes || 45));

  return { windows, maxMinutes, vacation, isLowTime: Boolean(lowTimeActive) };
}

/**
 * V3: Berekent stress-niveau en geeft direct passende hulpmiddelen & hersteladvies.
 */
function assessStress(userData, todayTasks, allOpenTasks, gradeInsights, isLowTime, referenceDate) {
  let score = 10;
  const reasons = [];

  const totalStudyToday = todayTasks.reduce((s, t) => s + t.studyMinutes, 0);
  const urgentTasks = allOpenTasks.filter((t) => t.daysLeft <= 1 || t.effectivePriority === 'high');

  if (totalStudyToday >= 135) {
    score += 32;
    reasons.push(`Drukke planning vandaag (${totalStudyToday} min studeren)`);
  } else if (totalStudyToday >= 90) {
    score += 18;
  }

  if (urgentTasks.length >= 3) {
    score += 22;
    reasons.push(`${urgentTasks.length} urgente of hoge-prioriteit taken tegelijk`);
  }

  if (gradeInsights.failingSubjects.length > 0) {
    score += Math.min(25, gradeInsights.failingSubjects.length * 14);
    reasons.push(
      `Druk rond onvoldoende(s): ${gradeInsights.failingSubjects.map((s) => `${s.subjectName} (${s.average})`).join(', ')}`
    );
  }

  if (isLowTime && allOpenTasks.length >= 2) {
    score += 18;
    reasons.push('Weinig tijd beschikbaar vandaag met meerdere openstaande taken');
  }

  // Toets binnen 3 dagen
  const upcomingExams = (userData.examWeeks || [])
    .flatMap((w) => w.exams || [])
    .filter((ex) => ex.examDate && daysBetween(referenceDate, ex.examDate) >= 0 && daysBetween(referenceDate, ex.examDate) <= 3);
  if (upcomingExams.length > 0) {
    score += 16;
    reasons.push(`Toets op komst binnen 3 dagen (${upcomingExams[0].subjectName})`);
  }

  const clamped = Math.min(100, score);
  const level = clamped >= 60 ? 'high' : clamped >= 38 ? 'elevated' : 'calm';

  // Verzamel direct de nuttigste hulpmiddelen voor de meest stressvolle/zwakke vakken
  const stressSubjectIds = new Set([
    ...gradeInsights.failingSubjects.map((s) => s.subjectId),
    ...urgentTasks.slice(0, 3).map((t) => t.subjectId),
  ]);
  const helpfulResources = (userData.resources || [])
    .filter((r) => stressSubjectIds.has(r.subjectId))
    .slice(0, 4);

  const reliefMessage =
    level === 'high'
      ? 'De AI merkt dat de druk vandaag flink hoog is. Adem even 1 minuut rustig in met de 4-7-8 oefening, pak alleen de belangrijkste taak of klik op "Verlicht mijn dag" om ruimte te maken.'
      : level === 'elevated'
      ? 'Je hebt een volle dag. Houd het overzichtelijk: begin met één klein blok van 20 min en gebruik direct je samenvattingen hieronder.'
      : 'Je planning is mooi in balans — rustig tempo, geen overbelasting.';

  return {
    score: clamped,
    level,
    reasons,
    reliefMessage,
    helpfulResources,
  };
}

/**
 * V3: Genereert gerichte tips wanneer de leerling aangeeft weinig tijd te hebben.
 */
function buildLowTimeTips(todayTasks, deferredCount, gradeInsights, maxMinutes) {
  const tips = [
    `80/20-regel (${maxMinutes} min beschikbaar): lees eerst de samenvatting of leerdoelen en maak alleen de 2 moeilijkste voorbeeldopgaven — sla letterlijk overschrijven over.`,
    'Gebruik Actief Ophalen: sluit je boek na 10 minuten en schrijf in 3 steekwoorden op wat je nog weet. Dat levert 2× zoveel op in korte tijd.',
  ];
  if (gradeInsights.failingSubjects.length > 0) {
    const lowest = gradeInsights.failingSubjects[0];
    tips.unshift(
      `Cijfer-focus: ${lowest.subjectName} staat op een ${lowest.average}. De AI heeft dit vak voorrang gegeven.${
        lowest.latestMistake ? ` Let extra op je vorige leerpunt: "${lowest.latestMistake}".` : ''
      }`
    );
  }
  if (deferredCount > 0) {
    tips.push(
      `${deferredCount} minder urgente ${deferredCount === 1 ? 'taak is' : 'taken zijn'} automatisch doorgeschoven naar morgen — focus dus zonder schuldgevoel alleen op wat nu op je lijst staat.`
    );
  }
  return tips;
}

export function buildSchedule(userData, referenceDate = todayYMD()) {
  const subjectsById = Object.fromEntries((userData.subjects || []).map((s) => [s.id, s]));
  const gradeInsights = computeGradeInsights(userData);
  // Sluit zowel 'completed' als 'skipped' ("Niet maken") taken uit van de actieve planning
  const openTasks = (userData.tasks || []).filter((t) => t.status !== 'completed' && t.status !== 'skipped');

  const enriched = openTasks.map((task) => {
    const subject = subjectsById[task.subjectId];
    const gInfo = gradeInsights.bySubject[task.subjectId];
    const pred = predictTaskDuration(task, subject, userData.profile, gInfo);
    // V5: Huiswerk moet ALTIJD 1 dag van tevoren af zijn -> effectieve doeldatum = deadline - 1 dag!
    const targetFinishDate = task.deadline ? addDaysYMD(task.deadline, -1) : referenceDate;
    const daysLeft = daysBetween(referenceDate, targetFinishDate);

    // V3: AI verhoogt effectieve prioriteit automatisch als vak < 5.5 staat!
    let effectivePriority = task.priority;
    let gradeBoostReason = null;
    if (gInfo?.status === 'failing' && task.priority !== 'high') {
      effectivePriority = 'high';
      gradeBoostReason = `AI-prioriteit verhoogd (${gInfo.subjectName} gemiddeld ${gInfo.average})`;
    } else if (gInfo?.status === 'failing') {
      gradeBoostReason = `Extra focus (${gInfo.subjectName} gemiddeld ${gInfo.average})`;
    } else if (gInfo?.status === 'borderline' && task.priority === 'low') {
      effectivePriority = 'medium';
      gradeBoostReason = `AI-prioriteit naar Midden (${gInfo.subjectName} gemiddeld ${gInfo.average})`;
    }

    const urgencyScore = daysLeft <= 0 ? 12 : daysLeft === 1 ? 7 : daysLeft === 2 ? 4 : Math.max(0.5, 4 / daysLeft);
    const prioWeight = PRIORITY_WEIGHT[effectivePriority] || 1.8;
    const examBoost = task.examWeekId || task.testId ? 2.8 : 0;
    const gradeBoost = (gInfo?.priorityBoost || 0) * 2.2;
    const score = urgencyScore * prioWeight + gradeBoost + examBoost + (Number(task.difficulty || 3) - 2) * 0.25;

    return {
      ...task,
      subjectName: subject?.name || task.subjectName || 'Algemeen',
      effectivePriority,
      gradeBoostReason,
      subjectAverage: gInfo?.average ?? null,
      targetFinishDate,
      prediction: pred,
      daysLeft,
      aiScore: Number(score.toFixed(2)),
    };
  });

  enriched.sort((a, b) => {
    if (Boolean(b.preferredStartTime) !== Boolean(a.preferredStartTime)) return b.preferredStartTime ? 1 : -1;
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
  let deferredByLowTime = 0;

  for (const task of enriched) {
    const needed = task.prediction.totalWithBreaks;
    let placed = false;

    const candidateDays = task.scheduledDate && days.includes(task.scheduledDate)
      ? [task.scheduledDate, ...days.filter((d) => d > task.scheduledDate)]
      : days;

    if (task.preferredStartTime) {
      const targetDay = task.scheduledDate && days.includes(task.scheduledDate) ? task.scheduledDate : referenceDate;
      const startMin = timeToMinutes(task.preferredStartTime);
      scheduleByDay[targetDay].push({
        taskId: task.id,
        title: task.title,
        subjectId: task.subjectId,
        subjectName: task.subjectName,
        priority: task.effectivePriority,
        originalPriority: task.priority,
        gradeBoostReason: task.gradeBoostReason,
        subjectAverage: task.subjectAverage,
        difficulty: task.difficulty,
        size: task.size,
        deadline: task.deadline,
        daysLeft: task.daysLeft,
        startTime: minutesToTime(startMin),
        endTime: minutesToTime(startMin + needed),
        studyMinutes: task.prediction.studyMinutes,
        breakCount: task.prediction.breakCount,
        breakMinutesTotal: task.prediction.breakMinutesTotal,
        breakPlan: task.prediction.breakPlan,
        aiScore: task.aiScore,
        pinned: true,
        mustDoToday: targetDay === referenceDate,
      });
      dayMeta[targetDay].usedMinutes += task.prediction.studyMinutes;
      placed = true;
    }

    if (!placed) {
      for (const ymd of candidateDays) {
        const meta = dayMeta[ymd];
        if (meta.usedMinutes + task.prediction.studyMinutes > meta.maxMinutes) {
          if (ymd === referenceDate && meta.isLowTime) deferredByLowTime++;
          continue;
        }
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
              priority: task.effectivePriority,
              originalPriority: task.priority,
              gradeBoostReason: task.gradeBoostReason,
              subjectAverage: task.subjectAverage,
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
              mustDoToday: ymd === referenceDate && (task.daysLeft <= 1 || task.effectivePriority === 'high'),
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
        priority: task.effectivePriority,
        neededMinutes: needed,
        deadline: task.deadline,
      });
    }
  }

  for (const d of days) {
    scheduleByDay[d].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  }

  const todayTasks = scheduleByDay[referenceDate] || [];
  const todayMeta = dayMeta[referenceDate];
  const todayVacation = todayMeta?.vacation || null;
  const isLowTime = Boolean(todayMeta?.isLowTime);

  const [ty, tm, td] = referenceDate.split('-').map(Number);
  const todayWeekday = new Date(ty, tm - 1, td).getDay();
  const todayClasses = !todayVacation
    ? (userData.schoolTimetable || [])
        .filter((c) => Number(c.dayOfWeek) === todayWeekday)
        .map((c) => ({
          type: 'class',
          title: `${c.subjectName}${c.room ? ` (${c.room})` : ''}`,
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

  const dailyBriefing = generateDailyBriefing(
    userData,
    todayTasks,
    todayEvents,
    enriched,
    referenceDate,
    todayVacation,
    gradeInsights,
    isLowTime,
    deferredByLowTime
  );
  const stress = assessStress(userData, todayTasks, enriched, gradeInsights, isLowTime, referenceDate);

  return {
    referenceDate,
    todayVacation,
    isLowTime,
    lowTimeMaxMinutes: isLowTime ? userData.lowTimeToday.maxMinutes : null,
    lowTimeTips: isLowTime
      ? buildLowTimeTips(todayTasks, deferredByLowTime, gradeInsights, userData.lowTimeToday.maxMinutes)
      : [],
    scheduleByDay,
    todayTimeline,
    todayEvents,
    todayClasses,
    unscheduled,
    dailyBriefing,
    gradeInsights,
    stress,
  };
}

function generateDailyBriefing(
  userData,
  todayTasks,
  todayEvents,
  allOpenTasks,
  referenceDate,
  todayVacation,
  gradeInsights,
  isLowTime,
  deferredByLowTime
) {
  const totalStudyMin = todayTasks.reduce((sum, t) => sum + t.studyMinutes, 0);
  const totalBreakMin = todayTasks.reduce((sum, t) => sum + t.breakMinutesTotal, 0);
  const totalBreaks = todayTasks.reduce((sum, t) => sum + t.breakCount, 0);
  const highPrioToday = todayTasks.filter((t) => t.priority === 'high' || t.daysLeft <= 1);
  const sportEvents = todayEvents.filter((e) => e.isSport);

  let headline = '';
  let advice = '';

  if (todayVacation && todayVacation.mode === 'full_rest') {
    headline = `Vakantie: ${todayVacation.name} — vandaag helemaal vrij!`;
    advice = 'Je vakantiemodus staat op volledig vrij. De AI heeft al je schoolwerk om deze dagen heen gepland.';
  } else if (isLowTime) {
    headline = `Weinig-tijd modus (${userData.lowTimeToday.maxMinutes} min): alleen de kern vandaag (${todayTasks.length} ${todayTasks.length === 1 ? 'taak' : 'taken'}).`;
    const parts = [];
    if (gradeInsights.failingSubjects.length > 0) {
      parts.push(`De AI heeft voorrang gegeven aan vakken onder een 5,5 (${gradeInsights.failingSubjects.map((s) => s.subjectName).join(', ')}).`);
    }
    if (deferredByLowTime > 0) {
      parts.push(`${deferredByLowTime} minder urgente taken zijn slim naar morgen verplaatst.`);
    }
    advice = parts.join(' ') || 'Je planning is strak ingekort zodat je het meeste rendement haalt uit je korte tijd.';
  } else if (todayTasks.length === 0) {
    headline = allOpenTasks.length === 0 ? 'Je planning voor vandaag is helemaal leeg — goed bezig!' : 'Geen vrije studieblokken meer over vandaag.';
    advice = allOpenTasks.length === 0 ? 'Geen openstaand huiswerk.' : 'Openstaande taken zijn doorgeschoven naar het eerstvolgende vrije moment.';
  } else {
    const mustCount = highPrioToday.length;
    headline = mustCount > 0
      ? `Focus op ${mustCount} ${mustCount === 1 ? 'belangrijke taak' : 'belangrijke taken'} vandaag (${totalStudyMin} min studeren + ${totalBreakMin} min pauze).`
      : `Rustige studiedag: ${todayTasks.length} ${todayTasks.length === 1 ? 'taak' : 'taken'} ingepland (${totalStudyMin} min totaal).`;

    const parts = [];
    if (gradeInsights.failingSubjects.length > 0) {
      const f = gradeInsights.failingSubjects[0];
      parts.push(`Cijfer-alert: ${f.subjectName} staat op een ${f.average} — AI heeft dit vak automatisch op prioriteit Hoog gezet.`);
    }
    if (sportEvents.length > 0) {
      parts.push(`Rekening gehouden met je sport: ${sportEvents.map((s) => `${s.title} (${s.startTime}–${s.endTime})`).join(', ')}.`);
    }
    parts.push(`Op basis van jouw concentratie (${userData.profile.concentrationMinutes} min) plant de AI ${totalBreaks} ${totalBreaks === 1 ? 'pauze' : 'pauzes'}.`);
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

export function generateExamWeekTasks(examWeek, subjects) {
  const created = [];
  const today = todayYMD();

  for (const exam of examWeek.exams || []) {
    const subject = subjects.find((s) => s.id === exam.subjectId);
    const totalTarget = Math.max(45, Number(exam.targetStudyMinutes || 120));
    const examDate = exam.examDate || examWeek.startDate || addDaysYMD(today, 7);
    const diff = Number(exam.difficulty || subject?.defaultDifficulty || 4);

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

export function computeAnalytics(userData) {
  const sessions = userData.sessions || [];
  const today = todayYMD();
  const sessionDates = new Set(sessions.map((s) => s.date));
  let streak = 0;
  let cursor = sessionDates.has(today) ? today : addDaysYMD(today, -1);
  while (sessionDates.has(cursor)) {
    streak++;
    cursor = addDaysYMD(cursor, -1);
  }

  const last7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDaysYMD(today, -i);
    const mins = sessions.filter((s) => s.date === d).reduce((sum, s) => sum + (s.actualMinutes || 0), 0);
    last7Days.push({ date: d, label: d.slice(5), minutes: mins });
  }

  const totalStudyMin = sessions.reduce((s, x) => s + (x.actualMinutes || 0), 0);
  const totalDistractions = (userData.distractionLogs || []).length;
  const focusScore =
    totalStudyMin === 0
      ? 100
      : Math.max(40, Math.min(100, Math.round(100 - (totalDistractions / Math.max(1, totalStudyMin / 30)) * 12)));

  return {
    streak,
    totalStudyMinutesAllTime: totalStudyMin,
    totalSessions: sessions.length,
    focusScore,
    totalDistractions,
    last7Days,
    topDistractions: [...(userData.distractions || [])].sort((a, b) => (b.hits || 0) - (a.hits || 0)).slice(0, 5),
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
    aiLearningUpdates: (userData.aiHistory?.learningLogs || []).filter((l) => l.date === dateYMD).flatMap((l) => l.messages),
  };
}

export function answerStudyChat(userData, message) {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();
  const gradeInsights = computeGradeInsights(userData);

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

  // Stress / overweldigd intent
  if (/stress|druk|overweldig|te veel|paniek|weinig tijd/.test(lower) && matchedSubjects.length === 0) {
    const sched = buildSchedule(userData);
    return {
      reply: `Rustig aan ${userData.profile.name || ''} — haal eerst even 3 keer diep adem (4 sec in, 7 sec vast, 8 sec uit).\n\n${sched.stress.reliefMessage}\n\n**Snelle tip bij weinig tijd:** zet op het tabblad **Vandaag** de knop **"Weinig tijd vandaag"** aan. Dan kiest de AI automatisch alleen de allerbelangrijkste taken (op basis van je cijfers) en schuift de rest zonder stress door naar morgen.`,
      resources: sched.stress.helpfulResources,
    };
  }

  // Cijfers intent
  if (/cijfer|gemiddeld|onvoldoende|sta ik ervoor/.test(lower) && matchedSubjects.length === 0) {
    if (gradeInsights.overallAverage === null) {
      return { reply: 'Je hebt nog geen cijfers ingevuld. Ga naar het tabblad **Cijfers** om je cijfers met weging en reflecties in te voeren — dan past de AI je prioriteiten automatisch aan!', resources: [] };
    }
    const failingTxt = gradeInsights.failingSubjects.length > 0
      ? `\n\n**Aandachtspunten (< 5,5):** ${gradeInsights.failingSubjects.map((s) => `${s.subjectName} (${s.average}${s.latestMistake ? ` — eerder fout: "${s.latestMistake}"` : ''})`).join('; ')}. De AI geeft deze vakken automatisch voorrang!`
      : '\n\nJe staat voor alle vakken voldoende — super bezig!';
    return { reply: `Je gewogen gemiddelde over al je vakken is momenteel een **${gradeInsights.overallAverage}**.${failingTxt}`, resources: [] };
  }

  if (/afleid|concentrat|focus/.test(lower) && matchedSubjects.length === 0) {
    const top = [...(userData.distractions || [])].sort((a, b) => (b.hits || 0) - (a.hits || 0))[0];
    return {
      reply: `Jouw concentratieduur staat op **${userData.profile.concentrationMinutes} min**.${
        top ? `\n\nGrootste afleiding: **${top.name}** (${top.hits || 0}× gelogd).\n**Tegenmaatregel:** ${top.fix}.` : ''
      }\n\nNa elke pauze in de Focus Timer herinnert PlanWerk je automatisch aan je afleidingen.`,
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

  if (matchedSubjects.length > 0 || matchingResources.length > 0) {
    const primarySub = matchedSubjects[0];
    const gInfo = primarySub ? gradeInsights.bySubject[primarySub.id] : null;
    const gradeNote = gInfo?.average
      ? `\n\n**Cijfer-context (${primarySub.name}):** je staat gemiddeld een **${gInfo.average}**.${
          gInfo.latestMistake ? ` Eerder ging fout: *"${gInfo.latestMistake}"* — let daar vandaag extra op.` : gInfo.latestImprovement ? ` Je verbeterpunt: *"${gInfo.latestImprovement}"*.` : ''
        }`
      : '';

    if (matchingResources.length > 0) {
      const pdfs = matchingResources.filter((r) => r.type === 'pdf');
      const webs = matchingResources.filter((r) => r.type === 'website' || r.type === 'video');
      const bullets = [];
      if (pdfs.length) bullets.push(`**PDF's:** ${pdfs.map((p) => p.title).join(', ')}`);
      if (webs.length) bullets.push(`**Websites & video's:** ${webs.map((w) => w.title).join(', ')}`);

      return {
        reply: `${primarySub ? `Geen stress met **${primarySub.name}**! Hier zijn jouw opgeslagen hulpmiddelen:` : 'Ik vond deze hulpmiddelen:'}\n\n${bullets.join('\n')}${gradeNote}\n\n**Slimme aanpak:** Werk 1 blok van ${userData.profile.concentrationMinutes} min, bekijk eerst de uitleg en maak direct 2 oefenvragen.`,
        resources: matchingResources.slice(0, 6),
      };
    }

    return {
      reply: `Je vraagt hulp bij **${primarySub?.name}**, maar je hebt hier nog geen PDF's of websites voor opgeslagen.${gradeNote}\n\nVoeg ze toe bij **Hulpmiddelen** zodat ik ze hier direct kan aanbevelen!`,
      resources: [],
    };
  }

  return {
    reply: `Hoi ${userData.profile.name || ''}! Vraag mij bijvoorbeeld:\n• *"Ik snap Natuurkunde niet"*\n• *"Hoe sta ik ervoor met mijn cijfers?"*\n• *"Ik heb stress / weinig tijd vandaag"*\n• *"Hoe voorkom ik mijn grootste afleiding?"*`,
    resources: [],
  };
}
