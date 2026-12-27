import { LETTERS, type RandomWord } from '../domain.ts';
import { activeMs, localDay, verdicts, type Choice, type Course, type Report, type Session, type Slot, type TrainingState } from './model.ts';
import { progress, schedule, selectSlots, topics } from './plan.ts';

export function begin(course: Course, state: TrainingState, week: number, day: number, now: number, random?: RandomWord): Session {
  const current = progress(state, now);
  const target = course.weeks[week - 1]?.days[day];
  if (!target) throw new Error('Nie ma takiego dnia w planie.');
  const extra = current.today || current.completed.has((week - 1) * 5 + day);
  const slots = selectSlots(course, state, target, extra, now, random);
  return createSession(course, state, { week, day, extra, mode: target.mode }, slots, now);
}

export function beginTopic(course: Course, state: TrainingState, family: string, now: number): Session {
  const group = topics(course).find(t => t.family === family);
  if (!group) throw new Error('Nie ma takiego tematu.');
  const seen = new Set(state.reports.flatMap(r => r.rows.map(row => row.id)));
  const slots = group.ids.map(id => ({ id, source: 'extra' as const, repeated: seen.has(id) }));
  return createSession(course, state, { week: 0, day: -1, extra: true, mode: 'topic', topic: group.tag }, slots, now);
}

function createSession(course: Course, state: TrainingState, target: Pick<Session,'week'|'day'|'extra'|'mode'|'topic'>,
  slots: Slot[], now: number): Session {
  if (state.active) throw new Error('Dokończ rozpoczęty trening.');
  const diagnostic = slots.findIndex(slot => slot.source === 'blind' || slot.source === 'variant');
  const index = Math.max(0, diagnostic);
  const rows = slots.map(slot => {
    const item = course.items[slot.id];
    return { ...slot, version: item.version, family: item.family, level: item.kind === 'solve' ? item.points : null,
      first: null, firstMs: null, firstOnVisit: false, before: null, choice: null, flagged: false,
      suggested: false, revealed: false, cause: 'nieustalone' };
  });
  const session: Session = {
    id: crypto.getRandomValues(new Uint32Array(4)).join('-'), ...target, date: localDay(now), bankVersion: course.version,
    startedAt: now, reviewAt: now + 1080000, deadline: now + 1380000, snapshotAt: null, index, rows,
    sheet: false, sheetMs: 0, visits: [{ index, at: now, ms: 0 }], diagnosticUntil: diagnostic < 0 ? null : now + 240000,
  };
  state.active = session;
  state.discussion = null;
  return session;
}

export function visit(session: Session, index: number, now: number): void {
  if (now >= session.deadline || session.diagnosticUntil !== null || !session.rows[index]) return;
  if (session.index === index && !session.sheet) return;
  session.index = index;
  session.sheet = false;
  session.visits.push({ index, at: now, ms: 0 });
}

export function endDiagnostic(session: Session, now: number): void {
  if (session.diagnosticUntil === null) return;
  session.diagnosticUntil = null;
  const row = session.rows[session.index];
  row.diagnosticChoice = row.choice;
  if (now >= session.reviewAt) return;
  visit(session, session.index === 0 ? 1 : 0, now);
}

export function edit(session: Session, choice: Choice | null, now: number): void {
  if (now >= session.deadline || session.sheet) return;
  const row = session.rows[session.index];
  if (choice && !(row.level === null ? Object.hasOwn(verdicts, choice) : LETTERS.some(l => l === choice))) return;
  if (choice && !row.first) {
    row.first = choice;
    row.firstMs = activeMs(session, session.index);
    row.firstOnVisit = session.visits.filter(v => v.index === session.index).length === 1;
  }
  row.choice = choice;
}

export function enterReview(session: Session, now: number): void {
  if (session.snapshotAt === null) {
    session.snapshotAt = Math.min(now, session.reviewAt);
    for (const row of session.rows) row.before = row.choice;
  }
  session.sheet = true;
}

export function submit(state: TrainingState, course: Course, now: number): void {
  const session = state.active;
  if (!session) return;
  if (!state.reports.some(r => r.id === session.id)) {
    if (session.snapshotAt === null) enterReview(session, now);
    const finishedAt = Math.min(session.deadline, now);
    const keys = session.rows.map(row => {
      const item = course.items[row.id];
      return item.kind === 'solve' ? item.answer : item.verdict;
    });
    const report: Report = { ...session, finishedAt, keys, reason: now >= session.deadline ? 'time' : 'manual' };
    if (progress(state, finishedAt).today) report.extra = true;
    report.rows.forEach((row, i) => {
      if (row.source === 'blind' || row.source === 'variant') {
        row.outcome = row.diagnosticChoice === keys[i] ? 'samodzielnie' : 'nadal trudne';
      }
    });
    state.reports.push(report);
    state.discussion = report.id;
    if (report.mode !== 'topic') schedule(state, report);
  }
  state.active = null;
}

/** Process elapsed phases in order before dispatching any user action. */
export function advance(state: TrainingState, course: Course, now: number): boolean {
  const session = state.active;
  if (!session) return false;
  let changed = false;
  if (session.diagnosticUntil !== null && now >= session.diagnosticUntil) {
    endDiagnostic(session, now);
    changed = true;
  }
  if (session.snapshotAt === null && now >= session.reviewAt) {
    enterReview(session, session.reviewAt);
    changed = true;
  }
  if (now >= session.deadline) {
    submit(state, course, now);
    changed = true;
  }
  return changed;
}

/** Only visible, monotonic work intervals count. Never bill time beyond a phase boundary. */
export function accrue(session: Session, start: number, elapsed: number): void {
  const end = session.diagnosticUntil ?? (session.snapshotAt === null ? session.reviewAt : session.deadline);
  const ms = Math.max(0, Math.min(elapsed, end - start));
  if (session.sheet) session.sheetMs += ms;
  else session.visits[session.visits.length - 1].ms += ms;
}
