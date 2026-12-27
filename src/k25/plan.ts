import { shuffled, type RandomWord } from '../domain.ts';
import { localDay, type Course, type Day, type Item, type Report, type Slot, type TrainingState } from './model.ts';

export function progress(state: TrainingState, now: number) {
  const planned = state.reports.filter(r => !r.extra);
  const completed = new Set(planned.map(r => (r.week - 1) * 5 + r.day));
  let next = 0;
  while (completed.has(next)) next++;
  return { completed, week: Math.floor(next / 5) + 1, day: next % 5,
    today: planned.some(r => localDay(r.finishedAt) === localDay(now)) };
}

// The suggested week follows the learner's last choice. It never restricts access.
export function suggestedWeek(course: Course, state: TrainingState, now: number): number {
  const { completed, week } = progress(state, now);
  const recent = [...state.reports].reverse().find(r => !r.extra)?.week ?? 1;
  for (let w = recent; w <= course.weeks.length; w++) {
    if (course.weeks[w - 1].days.some((_, d) => !completed.has((w - 1) * 5 + d))) return w;
  }
  return Math.min(week, course.weeks.length);
}

/** Topic practice uses only reserve variants, even with no saved history. */
export function topics(course: Course) {
  const groups = new Map<string, { family: string; tag: string; kind: Item['kind']; ids: string[] }>();
  for (const id of course.reserve) {
    const { family, tag, kind } = course.items[id];
    const group = groups.get(family) ?? { family, tag, kind, ids: [] as string[] };
    group.ids.push(id);
    groups.set(family, group);
  }
  return [...groups.values()].sort((a,b) => a.tag.localeCompare(b.tag, 'pl'));
}

function compatible(slot: Item, candidate: Item): boolean {
  if (slot.kind === 'judge') return candidate.kind === 'judge' && slot.verdict === candidate.verdict;
  return candidate.kind === 'solve' && candidate.points === slot.points && !!candidate.trap === !!slot.trap;
}

/** An extra practice never borrows an ID from an upcoming planned day. */
export function selectSlots(course: Course, state: TrainingState, day: Day, extra: boolean, now: number, random?: RandomWord): Slot[] {
  const { items } = course;
  const pool = new Set(course.reserve);
  const seen = new Map<string, number>();
  for (const report of state.reports) {
    for (const row of report.rows) {
      seen.set(row.id, report.finishedAt);
      pool.add(row.id);
    }
    if (!report.extra) course.weeks[report.week - 1]?.days[report.day]?.ids.forEach(id => pool.add(id));
  }
  const available = [...pool].map(id => items[id]).filter(Boolean);
  if (extra) {
    const slots: Slot[] = [];
    const families = new Set<string>();
    const pending = new Set(state.blanks.map(b => b.id));
    for (const id of day.ids) {
      const alternatives = shuffled(available.filter(q => compatible(items[id], q) && !families.has(q.family)), random);
      alternatives.sort((a,b) => Number(pending.has(a.id)) - Number(pending.has(b.id))
        || (seen.get(a.id) ?? 0) - (seen.get(b.id) ?? 0));
      const q = alternatives[0];
      if (!q) throw new Error('Brakuje wariantów do dodatkowej próby tego dnia.');
      slots.push({ id: q.id, source: 'extra', repeated: seen.has(q.id) });
      families.add(q.family);
    }
    return slots;
  }
  const slots: Slot[] = day.ids.map(id => ({ id, source: 'plan', repeated: false }));
  if (day.mode === 'mini') return slots;
  const today = localDay(now), cutoff = localDay(now, -14);
  const used = new Set<string>();
  function replace(family: string, source: 'retry' | 'blind' | 'variant', previous?: string): boolean {
    if (used.has(family)) return false;
    const candidates = available.filter(q => {
      if (q.family !== family) return false;
      if (source === 'blind') return q.id === previous;
      const last = seen.get(q.id);
      return q.id !== previous && (last === undefined || localDay(last) <= cutoff);
    });
    candidates.sort((a,b) => (seen.get(a.id) ?? 0) - (seen.get(b.id) ?? 0));
    const same = slots.findIndex(slot => items[slot.id].family === family);
    for (const q of candidates) {
      const index = slots.findIndex((slot, i) => slot.source === 'plan' && (same < 0 || same === i) && compatible(items[slot.id], q));
      if (index < 0) continue;
      slots[index] = { id: q.id, source, repeated: seen.has(q.id) };
      used.add(family);
      return true;
    }
    return false;
  }
  const pending = state.blanks.filter(b => b.due <= today).sort((a,b) => a.due.localeCompare(b.due));
  for (const blank of pending) {
    const original = state.reports.find(r => r.id === blank.reportId)?.rows.find(r => r.id === blank.id);
    if (!original) continue;
    const revealed = state.reports.some(r => r.rows.some(row => row.id === blank.id && row.revealed));
    if (revealed ? replace(blank.family, 'variant', blank.id) : replace(blank.family, 'blind', blank.id)) break;
  }
  const due = state.queue.filter(r => r.due <= today).sort((a,b) => a.due.localeCompare(b.due));
  for (const retry of due) {
    if (used.size === 2) break;
    if (!pending.some(b => b.family === retry.family)) replace(retry.family, 'retry');
  }
  return slots;
}

/** Apply at most one queue transition per family, relative to actual completion. */
export function schedule(state: TrainingState, report: Report): void {
  for (const [i, row] of report.rows.entries()) {
    const family = row.family;
    const diagnostic = row.source === 'blind' || row.source === 'variant';
    if (diagnostic) state.blanks = state.blanks.filter(b => b.family !== family);
    const failed = row.choice !== report.keys[i] || (row.first !== null && row.first !== report.keys[i]);
    if (failed) {
      state.queue = state.queue.filter(q => q.family !== family);
      state.queue.push({ family, due: localDay(report.finishedAt, 2), successes: 0 });
      if (!row.choice && !diagnostic) {
        state.blanks = state.blanks.filter(b => b.family !== family);
        state.blanks.push({ family, id: row.id, reportId: report.id, due: localDay(report.finishedAt, 1) });
      }
    } else if (row.source === 'retry') {
      const retry = state.queue.find(q => q.family === family);
      if (!retry) continue;
      retry.successes++;
      if (retry.successes === 3) state.queue = state.queue.filter(q => q !== retry);
      else retry.due = localDay(report.finishedAt, retry.successes === 1 ? 7 : 14);
    }
  }
}
