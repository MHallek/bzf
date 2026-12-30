/* Browser and Node share this dependency-free scheduler. No framework or network I/O. */
(function (factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else globalThis.BzfTheoryCore = core;
})(function () {
  'use strict';
  const DAY = 86400000;
  const EXAM_SIZE = 100;
  const EXAM_MS = 60 * 60 * 1000;
  const PASS = 75;
  const TARGET = 90;
  const RESERVE = 3;
  const MAX_NEW = 80;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const dateInt = (date = new Date()) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
  const asDay = (s) => {
    if (typeof s !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(s)) return null;
    const d = new Date(s + 'T00:00:00Z');
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s ? +d / DAY : null;
  };
  const iso = (day) => new Date(day * DAY).toISOString().slice(0, 10);
  const defaults = Object.freeze({ examDate: '', newLimit: 30, reviewLimit: 70 });
  function settingsOf(s = {}) {
    const numeric = (val, fallback, min, max) => (Number.isInteger(val) ? clamp(val, min, max) : fallback);
    return { examDate: asDay(s.examDate) === null ? '' : s.examDate,
      newLimit: numeric(s.newLimit, defaults.newLimit, 5, MAX_NEW),
      reviewLimit: numeric(s.reviewLimit, defaults.reviewLimit, 10, 261) };
  }
  function emptyDay(day) {
    return { day, newDone: 0, reviewDone: 0, attempts: 0, pending: [], lastTopic: '', focusSeen: [] };
  }
  function empty(day = dateInt()) {
    return { v: 1, settings: { ...defaults }, cards: {}, notes: {}, marked: {}, practice: emptyDay(day),
      draft: null, exam: null, results: [] };
  }
  function rollDay(s, day) {
    if (s.practice.day === day) return false;
    s.practice = emptyDay(day);
    // A previously revealed learning item may be resumed (but not counted as a same-day retest).
    if (s.draft?.kind === 'retry') s.draft = null;
    return true;
  }
  function shuffle(xs, rng = Math.random) {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  function plan(s, bank, day) {
    const due = bank.filter((q) => s.cards[q.id]?.due <= day);
    const unseen = bank.filter((q) => !s.cards[q.id]);
    const examDay = asDay(s.settings.examDate);
    const daysLeft = examDay === null ? null : examDay - day;
    // Includes today, excludes the exam day and the final three preparation days.
    const learningDays = daysLeft !== null && daysLeft >= 0 ? Math.max(0, daysLeft - RESERVE) : null;
    const minimum = learningDays !== null && learningDays > 0 ? Math.ceil(unseen.length / learningDays) : 0;
    // Keep a stable total-day target as new questions are finished; never treat the
    // countdown target as an obligation when today's review load is already high.
    const baseline = learningDays === 0 ? 0 : Math.min(MAX_NEW, Math.max(s.settings.newLimit,
      learningDays === null || !learningDays ? 0 : Math.ceil((unseen.length + s.practice.newDone) / learningDays)));
    const reviewRoom = Math.max(0, s.settings.reviewLimit - s.practice.reviewDone);
    const newRoom = Math.max(0, reviewRoom - due.length - s.practice.newDone);
    return { due, unseen, daysLeft, learningDays, minimum, baseline, reviewRoom,
      canNew: Math.min(unseen.length, Math.max(0, baseline - s.practice.newDone), newRoom) };
  }
  function score(card, day, contextBoost = 0) {
    // Relative lateness dominates. Recent difficulty and the final-week boost are
    // deliberately small; past successes make old failures irrelevant to priority.
    const relative = Math.max(0, day - card.due) / Math.max(1, card.interval);
    const recentlyFailed = card.lastFailure !== null && day - card.lastFailure <= 14;
    return relative + (recentlyFailed ? Math.min(3, card.failStreak) * .18 : 0)
      + (card.grade === 2 ? .12 : 0) + contextBoost;
  }
  const isWeak = (s, id) => Boolean(s.marked[id] || s.cards[id]?.leech);
  function topicRisks(s, bank) {
    const counts = new Map();
    for (const q of bank) {
      const c = s.cards[q.id];
      if (!c) continue;
      const entry = counts.get(q.topic) || { exposed: 0, shaky: 0 };
      entry.exposed += 1;
      if (c.grade < 3 || isWeak(s, q.id)) entry.shaky += 1;
      counts.set(q.topic, entry);
    }
    // A few poor ratings should not dominate the queue when a topic is barely sampled.
    return new Map([...counts].map(([topic, count]) => [topic, .16 * count.shaky / (count.exposed + 4)]));
  }
  function setSettings(s, proposed, bank, day) {
    const settings = settingsOf(proposed);
    const changed = settings.examDate !== s.settings.examDate;
    s.settings = settings;
    const exam = asDay(settings.examDate);
    if (!changed || exam === null || exam - day < 2) return;
    for (const q of bank) {
      const c = s.cards[q.id];
      if (!c || (!isWeak(s, q.id) && c.grade >= 3)) continue;
      const cap = Math.max(day + 1, exam - 1 - q.id % 3);
      if (c.due <= cap) continue;
      c.due = cap;
      c.interval = Math.max(1, cap - c.last);
    }
  }
  function mixRanked(candidates, lastTopic, rank) {
    const ordered = [...candidates].sort((a, b) => rank(b) - rank(a) || a.id - b.id);
    const top = ordered[0];
    if (!top) return null;
    return ordered.find((q) => q.topic !== lastTopic && rank(top) - rank(q) <= .20 + 1e-9) || top;
  }
  function next(s, bank, day, { mode = 'daily', topic = '', extra = false, early = false } = {}) {
    const p = plan(s, bank, day);
    const pendingAllowed = (r) => mode !== 'focus' || (!topic || bank.find((q) => q.id === r.id)?.topic === topic);
    const dueRetry = s.practice.pending.find((r) => pendingAllowed(r) && (r.after.length >= r.gap || early));
    const qRetry = bank.find((q) => q.id === dueRetry?.id);
    if (qRetry) return { q: qRetry, kind: 'retry' };
    if (mode === 'focus') {
      const picked = bank.filter((q) => !s.practice.focusSeen.includes(q.id)
        && !s.practice.pending.some((r) => r.id === q.id)
        && (topic ? q.topic === topic : isWeak(s, q.id)));
      const q = mixRanked(picked, s.practice.lastTopic, (q) => {
        const c = s.cards[q.id];
        return Number(isWeak(s, q.id)) + (c ? score(c, day) : .25);
      });
      return q ? { q, kind: 'focus' } : null;
    }
    if (p.due.length && (extra || p.reviewRoom > 0)) {
      const risk = topicRisks(s, bank);
      const finalWeek = p.daysLeft !== null && p.daysLeft >= 0 && p.daysLeft <= 7;
      const priority = (q) => score(s.cards[q.id], day, (risk.get(q.topic) || 0)
        + (finalWeek && isWeak(s, q.id) ? .20 : 0));
      const q = mixRanked(p.due, s.practice.lastTopic, priority);
      return { q, kind: 'review' };
    }
    if (!p.due.length && p.unseen.length && (extra || p.canNew > 0)) {
      // Round-robin by topic coverage, then by original question number.
      const total = new Map(), seen = new Map();
      for (const q of bank) {
        total.set(q.topic, (total.get(q.topic) || 0) + 1);
        if (s.cards[q.id]) seen.set(q.topic, (seen.get(q.topic) || 0) + 1);
      }
      const eligible = p.unseen.some((q) => q.topic !== s.practice.lastTopic)
        ? p.unseen.filter((q) => q.topic !== s.practice.lastTopic) : p.unseen;
      const coverage = (q) => (seen.get(q.topic) || 0) / total.get(q.topic);
      const q = [...eligible].sort((a, b) => coverage(a) - coverage(b) || a.id - b.id)[0];
      return { q, kind: 'new' };
    }
    return null;
  }
  function newDraft(pick, options, day, rng = Math.random) {
    return { id: pick.q.id, kind: pick.kind, mode: options.mode || 'daily', topic: options.topic || '',
      extra: Boolean(options.extra), day, stage: 'think', order: shuffle([0, 1, 2, 3], rng),
      selected: null, hint: false, eliminated: null };
  }
  function interval(card, grade, day, examDate) {
    const old = card?.grade >= 2 ? card.interval : 0;
    let gap = grade === 1 ? 1 : grade === 2 ? (old < 3 ? 1 : Math.min(7, Math.floor(old * 1.2)))
      : grade === 3 ? Math.max(3, Math.round(old * 1.8)) : Math.max(5, Math.round(old * 2.6));
    const due = asDay(examDate);
    const left = due === null ? null : due - day;
    // Cap only newly scheduled, not-yet-stable cards. Spread their final review
    // up to three days before the deadline, rather than pulling all cards forward.
    const stable = !card?.leech && (grade === 4 || (grade === 3 && old >= 7));
    if (left !== null && left > 1 && !stable) {
      gap = Math.min(gap, Math.max(1, left - 1 - ((card?.id || 0) % 3)));
    }
    return clamp(gap, 1, 60);
  }
  function record(s, q, d, requested, day, rng = Math.random) {
    const c = s.cards[q.id];
    const grade = d.hint || d.selected !== q.correct || ![1, 2, 3, 4].includes(requested) ? 1 : requested;
    const learning = s.practice;
    learning.attempts += 1;
    learning.lastTopic = q.topic;
    if (!c) learning.newDone += 1;
    else if (d.kind !== 'retry' && c.last !== day) learning.reviewDone += 1;
    if (d.mode === 'focus' && !learning.focusSeen.includes(q.id)) learning.focusSeen.push(q.id);
    for (const r of learning.pending) {
      if (r.id !== q.id && !r.after.includes(q.id) && r.after.length < r.gap) r.after.push(q.id);
    }
    if (d.kind === 'retry') {
      learning.pending = learning.pending.filter((r) => r.id !== q.id);
      // Neither a quick success nor a second failure adds another Leitner step or lapse.
      // Both remain due tomorrow; each card is retried at most once on its failure day.
      return { grade, due: c?.due ?? day + 1, retry: true };
    }
    const independent = c?.last !== day;
    const recent = (c?.failDays || []).filter((f) => f > day - 21);
    if (grade === 1 && !recent.includes(day)) recent.push(day);
    let leech = c?.leech || recent.length >= 3;
    let recovery = grade < 3 ? 0 : (c?.recovery || 0) + (leech && independent ? 1 : 0);
    if (leech && recovery >= 2) { leech = false; recovery = 0; recent.length = 0; }
    const gap = interval({ ...c, id: q.id, leech: leech || Boolean(s.marked[q.id]) }, grade, day, s.settings.examDate);
    // Optional extra practice ahead of schedule can expose a gap, but never advance
    // a due date or count as mastery merely because it was just rehearsed.
    const hold = c && grade > 1 && (!independent || c.due > day);
    const updateSchedule = !hold;
    s.cards[q.id] = { last: day, due: hold ? c.due : day + gap, interval: hold ? c.interval : gap,
      grade: hold ? c.grade : grade, attempts: (c?.attempts || 0) + 1,
      lapses: (c?.lapses || 0) + (grade === 1 && c?.lastFailure !== day ? 1 : 0),
      failStreak: grade === 1 ? (c?.failStreak || 0) + (c?.lastFailure === day ? 0 : 1)
        : updateSchedule && grade >= 3 ? 0 : c?.failStreak || 0,
      failDays: recent, lastFailure: grade === 1 ? day : c?.lastFailure ?? null, leech, recovery };
    if (grade === 1 && c?.lastFailure !== day && !learning.pending.some((r) => r.id === q.id)) {
      learning.pending.push({ id: q.id, gap: 5 + Math.floor(rng() * 4), after: [] });
    }
    return { grade, due: s.cards[q.id].due, retry: false };
  }
  function makeExam(bank, now = Date.now(), rng = Math.random) {
    return { start: now, deadline: now + EXAM_MS, index: 0,
      items: shuffle(bank, rng).slice(0, EXAM_SIZE).map((q) => ({ id: q.id, order: shuffle([0, 1, 2, 3], rng),
        selected: null, guessed: false })) };
  }
  function gradeExam(exam, questionById, now = Date.now()) {
    const items = exam.items.map((item) => ({ ...item, right: item.selected === questionById.get(item.id).correct }));
    const right = items.filter((item) => item.right).length;
    return { start: exam.start, finished: Math.min(exam.deadline, now), timedOut: now >= exam.deadline,
      day: dateInt(new Date(Math.min(exam.deadline, now))), right, items };
  }
  return Object.freeze({ EXAM_SIZE, EXAM_MS, PASS, TARGET, RESERVE, MAX_NEW, dateInt, asDay, iso,
    defaults, settingsOf, setSettings, empty, rollDay, shuffle, plan, score, isWeak, next, newDraft, interval, record,
    makeExam, gradeExam });
});
