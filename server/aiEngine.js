/**
 * PlanWerk Custom AI Engine (100% gratis, lokaal, adaptief).
 *
 * Modellen:
 * 1. Taakduur-voorspeller: combineert grootte, moeilijkheid, eigen schatting en vak-specifieke leersnelheid.
 * 2. Adaptief leermodel (EMA): past na elke afgeronde sessie automatisch de snelheidsfactor per vak
 *    en de persoonlijke concentratieduur aan.
 * 3. Pauze-calculator: berekent aantal en lengte van pauzes op basis van concentratieduur & moeilijkheid.
 * 4. Smart Auto-Scheduler: plant schoolwerk in vrije tijdsloten rondom schooltijden en sport/Google Agenda.
 * 5. Dagelijks "Sowieso Doen" overzicht + Einde-van-de-dag tempo-analyse.
 * 6. Nederlandse Studiehulp Chat: koppelt hulpvragen aan geüploade PDF's, websites en studietips.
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

/**
 * 1. Voorspelt benodigde studietijd (in minuten) op basis van ons AI-model.
 */
export function predictTaskDuration(task, subject, profile) {
  const sizeBase = SIZE_BASE_MINUTES[task.size] || 40;
  const difficulty = Number(task.difficulty ?? subject?.defaultDifficulty ?? 3);
  // Moeilijkheidsfactor: 1 -> 0.75, 2 -> 0.88, 3 -> 1.0, 4 -> 1.22, 5 -> 1.48
  const diffFactor = 0.62 + difficulty * 0.13 + (difficulty >= 4 ? (difficulty - 3) * 0.08 : 0);
  const subjectMultiplier = Number(subject?.speedMultiplier || 1.0);

  let predicted = sizeBase * diffFactor * subjectMultiplier;

  // Als de gebruiker zelf een tijdsinschatting gaf, combineren we die (60% gebruiker, 40% AI-model,
  // en naarmate het model meer data heeft voor dit vak weegt het AI-model zwaarder mee).
  if (task.manualMinutes && Number(task.manualMinutes) > 0) {
    const learnedConfidence = Math.min(0.65, (subject?.completedCount || 0) * 0.12);
    const manualAdjusted = Number(task.manualMinutes) * subjectMultiplier;
    predicted = manualAdjusted * (1 - learnedConfidence) + predicted * learnedConfidence;
  }

  // Rond af op veelvouden van 5 minuten, minimaal 10 min
  const studyMinutes = Math.max(10, Math.round(predicted / 5) * 5);

  // Bereken aanbevolen pauzes op basis van geleerde concentratieduur en moeilijkheid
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

/**
 * 2. Berekent hoeveel pauzes nodig zijn voor een taak of blok.
 */
export function estimateBreaks(studyMinutes, difficulty = 3, profile = {}) {
  const baseConc = Number(profile.concentrationMinutes || 30);
  // Moeilijkere taken kosten meer mentale energie -> kortere focusblokken
  const effectiveConc = Math.max(
    15,
    Math.round(baseConc * (difficulty >= 4 ? 0.85 : difficulty <= 2 ? 1.1 : 1.0))
  );

  if (studyMinutes <= effectiveConc + 5) {
    return {
      count: 0,
      totalMinutes: 0,
      effectiveConcentration: effectiveConc,
      plan: [],
    };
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

  return {
    count: breakCount,
    totalMinutes,
    effectiveConcentration: effectiveConc,
    plan,
  };
}

/**
 * 3. Adaptief Leermodel: update vak-snelheid en persoonlijke concentratieduur na een sessie.
 */
export function learnFromCompletedSession(userData, session) {
  const logs = [];
  const subject = userData.subjects.find((s) => s.id === session.subjectId);

  // A. Update vak-specifieke snelheidsfactor (EMA)
  if (subject && session.estimatedMinutes > 0 && session.actualMinutes >= 2) {
    const ratio = Math.max(0.45, Math.min(2.2, session.actualMinutes / session.estimatedMinutes));
    const oldMult = Number(subject.speedMultiplier || 1.0);
    // Learning rate alpha = 0.30 (snel genoeg om te leren, stabiel tegen uitschieters)
    const alpha = 0.3;
    const newMult = Number((oldMult * (1 - alpha) + oldMult * ratio * alpha).toFixed(3));
    const clampedMult = Math.max(0.55, Math.min(2.0, newMult));

    subject.speedMultiplier = clampedMult;
    subject.completedCount = (subject.completedCount || 0) + 1;
    subject.totalActualMinutes = (subject.totalActualMinutes || 0) + session.actualMinutes;
    subject.totalEstimatedMinutes = (subject.totalEstimatedMinutes || 0) + session.estimatedMinutes;

    const pctDiff = Math.round((clampedMult - oldMult) * 100);
    if (Math.abs(pctDiff) >= 2) {
      logs.push(
        `${subject.name}: tijdsinschatting ${pctDiff > 0 ? `+${pctDiff}%` : `${pctDiff}%`} bijgesteld op basis van je echte tempo.`
      );
    } else {
      logs.push(`${subject.name}: je tempo lag precies op de AI-voorspelling.`);
    }
  }

  // B. Update persoonlijke concentratieduur op basis van langste onafgebroken focusblokken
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
        logs.push(
          `Concentratieduur automatisch aangepast van ${oldConc} min naar ${newConc} min.`
        );
      }
    }
  }

  if (logs.length > 0) {
    userData.aiHistory.learningLogs.unshift({
      date: todayYMD(),
      timestamp: new Date().toISOString(),
      messages: logs,
    });
    if (userData.aiHistory.learningLogs.length > 30) {
      userData.aiHistory.learningLogs.pop();
    }
  }

  return logs;
}

/**
 * Haalt alle geblokkeerde tijdvakken (sport + Google Agenda) op voor een specifieke datum.
 */
export function getBlockedIntervalsForDate(userData, ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay(); // 0=zo .. 6=za
  const buffer = Number(userData.profile.sportBufferMinutes ?? 30);
  const intervals = [];

  // 1. Geïmporteerde Google Calendar events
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

  // 2. Handmatige (terugkerende) sport & activiteiten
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

  return intervals.sort((a, b) => a.start - b.start);
}

/**
 * Berekent vrije studievensters op een specifieke dag, rekening houdend met schooltijd en sport/agenda.
 */
function getFreeWindowsForDate(userData, ymd, isToday = false) {
  const [y, m, d] = ymd.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  const isWeekend = weekday === 0 || weekday === 6;

  // Op schooldagen starten we na schooltijd; in het weekend vanaf 10:00
  let dayStart = isWeekend ? 10 * 60 : timeToMinutes(userData.profile.schoolEndTime || '15:30') + 15;
  const dayEnd = timeToMinutes(userData.profile.studyEndTime || '21:30');

  if (isToday) {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    // Rond naar boven af op 5 min als het al later is dan dayStart
    if (nowMin > dayStart) {
      dayStart = Math.ceil(nowMin / 5) * 5;
    }
  }

  if (dayStart >= dayEnd - 15) return [];

  const blocked = getBlockedIntervalsForDate(userData, ymd);
  // Voeg ook een standaard avondeten-blok toe (18:00-18:45) als er geen sport overheen valt
  const allBlocked = [...blocked].sort((a, b) => a.start - b.start);

  const windows = [];
  let cursor = dayStart;

  for (const b of allBlocked) {
    if (b.end <= cursor) continue;
    if (b.start > cursor) {
      const endWindow = Math.min(b.start, dayEnd);
      if (endWindow - cursor >= 15) {
        windows.push({ start: cursor, end: endWindow });
      }
    }
    cursor = Math.max(cursor, b.end);
    if (cursor >= dayEnd) break;
  }

  if (cursor < dayEnd - 15) {
    windows.push({ start: cursor, end: dayEnd });
  }

  return windows;
}

/**
 * 4. Smart Auto-Scheduler: plant alle openstaande taken in over vandaag en de komende 7 dagen.
 */
export function buildSchedule(userData, referenceDate = todayYMD()) {
  const subjectsById = Object.fromEntries((userData.subjects || []).map((s) => [s.id, s]));
  const openTasks = (userData.tasks || []).filter((t) => t.status !== 'completed');

  // Bereken urgentie- & prioriteitsscore voor elke taak
  const enriched = openTasks.map((task) => {
    const subject = subjectsById[task.subjectId];
    const pred = predictTaskDuration(task, subject, userData.profile);
    const daysLeft = task.deadline ? daysBetween(referenceDate, task.deadline) : 3;
    const urgencyScore = daysLeft <= 0 ? 10 : daysLeft === 1 ? 6 : daysLeft === 2 ? 3.5 : Math.max(0.5, 4 / daysLeft);
    const prioWeight = PRIORITY_WEIGHT[task.priority] || 1.8;
    const diffBoost = (Number(task.difficulty || 3) - 2) * 0.25;
    const score = urgencyScore * prioWeight + diffBoost;

    return {
      ...task,
      subjectName: subject?.name || task.subjectName || 'Algemeen',
      prediction: pred,
      daysLeft,
      aiScore: Number(score.toFixed(2)),
    };
  });

  // Sorteer op hoogste AI-score (urgentie x prioriteit), daarna moeilijkste eerst
  enriched.sort((a, b) => b.aiScore - a.aiScore || (b.difficulty || 3) - (a.difficulty || 3));

  const horizon = 7;
  const days = [];
  const freeWindowsByDay = {};
  const blockedByDay = {};

  for (let i = 0; i < horizon; i++) {
    const ymd = addDaysYMD(referenceDate, i);
    days.push(ymd);
    freeWindowsByDay[ymd] = getFreeWindowsForDate(userData, ymd, i === 0);
    blockedByDay[ymd] = getBlockedIntervalsForDate(userData, ymd);
  }

  const scheduleByDay = Object.fromEntries(days.map((d) => [d, []]));
  const unscheduled = [];

  for (const task of enriched) {
    const needed = task.prediction.totalWithBreaks;
    let placed = false;

    // Probeer taak te plannen op een dag vóór of op de deadline (beginnend bij vandaag)
    for (const ymd of days) {
      const windows = freeWindowsByDay[ymd];
      for (let wIdx = 0; wIdx < windows.length; wIdx++) {
        const w = windows[wIdx];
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
            mustDoToday: ymd === referenceDate && (task.daysLeft <= 1 || task.priority === 'high'),
          });
          // Voeg 10 min overgangstijd toe tussen verschillende taken
          w.start = endMin + 10;
          placed = true;
          break;
        }
      }
      if (placed) break;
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

  // Combineer tijdlijn voor vandaag (taken + sport/agenda)
  const todayTasks = scheduleByDay[referenceDate] || [];
  const todayEvents = (blockedByDay[referenceDate] || []).map((b) => ({
    type: 'event',
    title: b.title,
    isSport: b.isSport,
    source: b.source,
    startTime: minutesToTime(b.rawStart),
    endTime: minutesToTime(b.rawEnd),
    startMin: b.rawStart,
  }));

  const todayTimeline = [
    ...todayTasks.map((t) => ({ ...t, type: 'task', startMin: timeToMinutes(t.startTime) })),
    ...todayEvents,
  ].sort((a, b) => a.startMin - b.startMin);

  // 5. Genereer het snelle dagelijkse AI-overzicht ("Vandaag sowieso doen")
  const dailyBriefing = generateDailyBriefing(userData, todayTasks, todayEvents, enriched, referenceDate);

  return {
    referenceDate,
    scheduleByDay,
    todayTimeline,
    todayEvents,
    unscheduled,
    dailyBriefing,
  };
}

function generateDailyBriefing(userData, todayTasks, todayEvents, allOpenTasks, referenceDate) {
  const totalStudyMin = todayTasks.reduce((sum, t) => sum + t.studyMinutes, 0);
  const totalBreakMin = todayTasks.reduce((sum, t) => sum + t.breakMinutesTotal, 0);
  const totalBreaks = todayTasks.reduce((sum, t) => sum + t.breakCount, 0);
  const highPrioToday = todayTasks.filter((t) => t.priority === 'high' || t.daysLeft <= 1);
  const sportEvents = todayEvents.filter((e) => e.isSport);

  let headline = '';
  let advice = '';

  if (todayTasks.length === 0) {
    if (allOpenTasks.length === 0) {
      headline = 'Je planning voor vandaag is helemaal leeg — goed bezig!';
      advice = 'Geen openstaand huiswerk. Gebruik het check-in formulier na school als je nieuw werk hebt.';
    } else {
      headline = 'Geen vrije studieblokken meer over vandaag.';
      advice = `Je openstaande taken zijn automatisch doorgeschoven naar morgen. Je concentratieduur staat op ${userData.profile.concentrationMinutes} min.`;
    }
  } else {
    const mustCount = highPrioToday.length;
    headline =
      mustCount > 0
        ? `Focus op ${mustCount} ${mustCount === 1 ? 'belangrijke taak' : 'belangrijke taken'} vandaag (${totalStudyMin} min studeren + ${totalBreakMin} min pauze).`
        : `Rustige studiedag: ${todayTasks.length} ${todayTasks.length === 1 ? 'taak' : 'taken'} ingepland (${totalStudyMin} min totaal).`;

    const parts = [];
    if (sportEvents.length > 0) {
      const sportNames = sportEvents.map((s) => `${s.title} (${s.startTime}–${s.endTime})`).join(', ');
      parts.push(`Rekening gehouden met je sport: ${sportNames}.`);
    }
    parts.push(
      `Op basis van jouw concentratieduur (${userData.profile.concentrationMinutes} min) adviseert de AI ${totalBreaks} ${totalBreaks === 1 ? 'pauze' : 'pauzes'} (${totalBreakMin} min totaal).`
    );
    if (todayTasks[0]) {
      parts.push(`Start het beste met "${todayTasks[0].title}" (${todayTasks[0].subjectName}) om ${todayTasks[0].startTime}.`);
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
 * 6. Einde-van-de-dag overzicht & tempo-analyse.
 */
export function generateEndOfDaySummary(userData, dateYMD = todayYMD()) {
  const todaySessions = (userData.sessions || []).filter((s) => s.date === dateYMD);
  const completedToday = (userData.tasks || []).filter(
    (t) => t.status === 'completed' && t.completedAt && t.completedAt.startsWith(dateYMD)
  );
  const remainingToday = (userData.tasks || []).filter(
    (t) => t.status !== 'completed' && t.deadline && daysBetween(dateYMD, t.deadline) <= 1
  );

  const totalActual = todaySessions.reduce((s, x) => s + (x.actualMinutes || 0), 0);
  const totalEstimated = todaySessions.reduce((s, x) => s + (x.estimatedMinutes || 0), 0);

  let paceStatus = 'neutral';
  let paceLabel = 'Nog geen sessies afgerond';
  let paceFeedback = 'Start morgen een taak met de timer zodat het AI-model jouw tempo kan meten en optimaliseren.';

  if (totalEstimated > 0 && totalActual > 0) {
    const ratio = totalActual / totalEstimated;
    if (ratio <= 0.88) {
      paceStatus = 'fast';
      paceLabel = 'Super tempo — sneller dan verwacht';
      paceFeedback = `Je werkte ${Math.round((1 - ratio) * 100)}% sneller dan gepland (${totalActual} min vs. ${totalEstimated} min). Het AI-model verwerkt dit automatisch voor volgende keer.`;
    } else if (ratio <= 1.15) {
      paceStatus = 'good';
      paceLabel = 'Strak op tempo';
      paceFeedback = `Je zat precies op schema (${totalActual} min gewerkt tegenover ${totalEstimated} min gepland). Je planning en concentratieduur (${userData.profile.concentrationMinutes} min) sluiten goed aan.`;
    } else {
      paceStatus = 'slow';
      paceLabel = 'Iets rustiger dan gepland';
      paceFeedback = `Je had ${Math.round((ratio - 1) * 100)}% meer tijd nodig dan vooraf gedacht (${totalActual} min vs. ${totalEstimated} min). Geen probleem — de AI heeft je vak-schattingen automatisch ruimer gemaakt.`;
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
      subjectName:
        userData.subjects.find((s) => s.id === t.subjectId)?.name || t.subjectName || 'Algemeen',
      actualMinutes: t.actualMinutes || 0,
      estimatedMinutes: t.estimatedMinutes || 0,
      priority: t.priority,
    })),
    remainingUrgentCount: remainingToday.length,
    totalActualMinutes: totalActual,
    totalEstimatedMinutes: totalEstimated,
    paceStatus,
    paceLabel,
    paceFeedback,
    concentrationMinutes: userData.profile.concentrationMinutes,
    aiLearningUpdates: recentLearnings,
  };
}

/**
 * 7. Nederlandse Studiehulp Chat AI: herkent vakken, onderwerpen en intenties en
 *    beveelt direct de eigen PDF's, websites en hulpmiddelen van de gebruiker aan.
 */
export function answerStudyChat(userData, message) {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();

  // Zoek of een vak uit het account wordt genoemd (ook via gedeeltelijke match zoals "wisk", "nat", "bio")
  const matchedSubjects = (userData.subjects || []).filter((sub) => {
    const subLower = sub.name.toLowerCase();
    if (lower.includes(subLower)) return true;
    const prefix = subLower.slice(0, Math.min(4, subLower.length));
    return prefix.length >= 3 && new RegExp(`\\b${prefix}`, 'i').test(lower);
  });

  // Zoek woorden in het bericht voor topic-matching op hulpmiddelen
  const tokens = lower
    .replace(/[^a-z0-9àáéèêëíïóöúü\s-]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['niet', 'snap', 'voor', 'mijn', 'hoe', 'kan', 'heb', 'hulp', 'nodig', 'bij', 'met', 'het', 'een', 'van', 'wat', 'deze', 'moet', 'doen', 'vandaag', 'ik'].includes(w));

  // Score alle hulpmiddelen van de gebruiker
  const scoredResources = (userData.resources || []).map((res) => {
    let score = 0;
    const subMatch = matchedSubjects.some((s) => s.id === res.subjectId);
    if (subMatch) score += 10;

    const haystack = `${res.title || ''} ${res.description || ''} ${res.tags || ''} ${res.url || ''} ${res.fileName || ''}`.toLowerCase();
    for (const tok of tokens) {
      if (haystack.includes(tok)) score += 4;
    }
    return { resource: res, score };
  });

  const matchingResources = scoredResources
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.resource);

  // Intent: vraagt naar planning / vandaag
  if (/vandaag|planning|sowieso|wat moet ik doen|schema/.test(lower) && matchedSubjects.length === 0) {
    const sched = buildSchedule(userData);
    const must = sched.dailyBriefing.mustDoTasks;
    const listText =
      must.length > 0
        ? must.map((t) => `• **${t.title}** (${t.subjectName}) — ${t.startTime}–${t.endTime} (${t.studyMinutes} min)`).join('\n')
        : 'Je hebt vandaag geen openstaande taken ingepland.';
    return {
      reply: `${sched.dailyBriefing.headline}\n\n${listText}\n\n${sched.dailyBriefing.advice}`,
      resources: [],
    };
  }

  // Intent: vraagt naar tempo / concentratie / pauzes
  if (/tempo|concentratie|pauze|snelheid/.test(lower) && matchedSubjects.length === 0) {
    const eod = generateEndOfDaySummary(userData);
    return {
      reply: `Jouw geleerde concentratieduur staat momenteel op **${userData.profile.concentrationMinutes} minuten**. ${eod.paceFeedback}`,
      resources: [],
    };
  }

  // Intent: snapt een vak/onderwerp niet of vraagt om hulpmiddelen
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

      const introParts = [];
      if (subjectNames) {
        introParts.push(`Geen stress met **${subjectNames}**! Hier zijn de hulpmiddelen die jij hiervoor hebt opgeslagen:`);
      } else {
        introParts.push('Ik vond deze opgeslagen hulpmiddelen die bij je vraag passen:');
      }

      const bullets = [];
      if (pdfs.length > 0) {
        bullets.push(`**PDF's:** ${pdfs.map((p) => p.title).join(', ')}`);
      }
      if (webs.length > 0) {
        bullets.push(`**Websites & video's:** ${webs.map((w) => w.title).join(', ')}`);
      }
      if (notes.length > 0) {
        bullets.push(`**Boeken & aantekeningen:** ${notes.map((n) => n.title).join(', ')}`);
      }

      const tip =
        primarySub && primarySub.defaultDifficulty >= 4
          ? `\n\n**Studietip:** ${primarySub.name} staat als uitdagend vak ingesteld. Werk in blokken van ${Math.max(15, Math.round(userData.profile.concentrationMinutes * 0.85))} min, begin met één voorbeeldopgave uit je hulpmiddel en leg de kern daarna in eigen woorden uit.`
          : `\n\n**Studietip:** Pak eerst het kortste overzicht uit de links hieronder en maak daarna direct 2 oefenvragen.`;

      const taskHint =
        openSubTasks.length > 0
          ? `\n\nJe hebt nog **${openSubTasks.length}** openstaande ${openSubTasks.length === 1 ? 'taak' : 'taken'} voor ${primarySub.name} (o.a. "${openSubTasks[0].title}").`
          : '';

      return {
        reply: `${introParts.join(' ')}\n\n${bullets.join('\n')}${tip}${taskHint}`,
        resources: matchingResources.slice(0, 6),
      };
    }

    // Vak herkend, maar nog geen hulpmiddelen opgeslagen voor dit vak
    return {
      reply: `Je vraagt hulp bij **${subjectNames}**, maar je hebt voor dit vak nog geen PDF's of websites opgeslagen.\n\nGa naar het tabblad **Hulpmiddelen** om je samenvatting (PDF) of favoriete uitlegsite toe te voegen — dan kan ik die hier direct voor je aanbevelen!\n\n**Snelle tip voor nu:** Breek de stof op in kleine deelvragen en plan een focusblok van ${userData.profile.concentrationMinutes} min in.`,
      resources: [],
    };
  }

  // Algemene begroeting of onbekende vraag
  const availableSubs = (userData.subjects || []).map((s) => s.name).join(', ');
  return {
    reply: `Hoi ${userData.profile.name || ''}! Zeg bijvoorbeeld:\n• *"Ik snap Natuurkunde niet"*\n• *"Welke PDF heb ik voor Wiskunde?"*\n• *"Wat moet ik vandaag sowieso doen?"*\n• *"Hoe gaat mijn tempo?"*\n\nJouw vakken zijn: **${availableSubs || 'nog geen vakken ingesteld'}**.`,
    resources: [],
  };
}
