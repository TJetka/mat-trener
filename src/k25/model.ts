import type { ContentNode, Letter, Points } from '../types.ts';

export const modes = {
  traps: 'Łowca pułapek', pace: 'Szybkie tempo', judge: 'Zostań sędzią',
  hard: 'Trudne zadania', mini: 'Minikonkurs',
};
export type Mode = keyof typeof modes;
export const verdicts = {
  valid: 'Wynik i wyjaśnienie są dobre', wrong: 'Wynik jest błędny', lucky: 'Wynik dobry, wyjaśnienie błędne',
};
export type Verdict = keyof typeof verdicts;
export type Choice = Letter | Verdict;
export const causes = ['nieustalone', 'treść', 'logika', 'rachunki', 'rysunek', 'litera', 'czas', 'brak pomysłu', 'zmiana w kontroli'];
export const outcomes = ['samodzielnie', 'ze wskazówką', 'nadal trudne'] as const;
export type Outcome = typeof outcomes[number];

type Question = { kind: 'solve'; options: Record<Letter, ContentNode[]> } | { kind: 'judge'; claim: string };
export type Visible = { stem: ContentNode[] } & Question;
export type Item = Visible & {
  id: string; family: string; version: string; tag: string; solution: string; check: string;
} & ({ kind: 'solve'; answer: Letter; points: Points; trap: string | null } | { kind: 'judge'; verdict: Verdict });
export interface Day { mode: Mode; ids: string[] }
export interface Course {
  schema: 1; version: string; items: Record<string, Item>;
  weeks: {week: number; days: Day[]}[]; reserve: string[];
}

export function childView(item: Item): Visible {
  const { kind, stem } = item;
  return kind === 'judge' ? { kind, stem, claim: item.claim } : { kind, stem, options: item.options };
}

export interface Slot {
  id: string; source: 'plan' | 'extra' | 'retry' | 'blind' | 'variant'; repeated: boolean;
}
export interface Row extends Slot {
  family: string; version: string; level: Points | null;
  first: Choice | null; before: Choice | null; choice: Choice | null;
  firstMs: number | null; firstOnVisit: boolean; flagged: boolean; suggested: boolean;
  revealed: boolean; cause: string; diagnosticChoice?: Choice | null; outcome?: Outcome;
}
export interface Visit { index: number; at: number; ms: number }
export interface Session {
  id: string; bankVersion: string; week: number; day: number; mode: Mode | 'topic'; extra: boolean; topic?: string;
  date: string; startedAt: number; reviewAt: number; deadline: number;
  snapshotAt: number | null; index: number; visits: Visit[]; rows: Row[];
  sheetMs: number; sheet: boolean; diagnosticUntil: number | null;
}
export function sessionName(s: Session): string {
  if (s.mode === 'topic') return (s.rows[0].level === null ? 'Sędzia' : 'Zadania') + ' · ' + s.topic;
  return 'Tydzień ' + s.week + ' · ' + modes[s.mode] + (s.extra ? ' · dodatkowy' : '');
}

export interface Report extends Session {
  finishedAt: number; reason: 'time' | 'manual'; keys: Choice[];
}
export interface Paper {
  date: string; year: number; known: boolean; assisted: boolean; reviewMinutes: number;
  wrong: number[]; blank: number[];
}
export interface Retry { family: string; due: string; successes: number }
export interface Blank { id: string; family: string; due: string; reportId: string }
export interface TrainingState {
  schema: 1; revision: number; reports: Report[]; papers: Paper[]; queue: Retry[]; blanks: Blank[];
  active: Session | null; discussion: string | null;
}
export function emptyState(): TrainingState {
  return { schema: 1, revision: 0, reports: [], papers: [], queue: [], blanks: [], active: null, discussion: null };
}

export function localDay(ms: number, days = 0): string {
  const date = new Date(ms);
  date.setDate(date.getDate() + days);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

export function paperScore(wrong: number[], blank: number[]): number {
  if (wrong.length !== 3 || blank.length !== 3 || [...wrong, ...blank].some(n => !Number.isInteger(n) || n < 0)
    || wrong.some((n, i) => n + blank[i] > 8)) throw new Error('W każdej ósemce suma błędnych i pustych odpowiedzi może wynosić najwyżej 8.');
  return wrong.reduce((score, n, i) => score - (i + 3) * (5 * n + 4 * blank[i]), 480);
}

export function activeMs(session: Session, index: number): number {
  return session.visits.reduce((total, visit) => total + (visit.index === index ? visit.ms : 0), 0);
}

export function reviewStats(report: Report) {
  let correct = 0, early = 0, fixes = 0, recovered = 0, losses = 0, skipped = 0, unseen = 0, returned = 0;
  let stuck: { index: number; ms: number; result: string } | null = null;
  let reachedAll: number | null = 0;
  for (const [i, row] of report.rows.entries()) {
    const key = report.keys[i];
    const visits = report.visits.filter(v => v.index === i);
    const right = row.choice === key;
    if (right) correct++;
    if (row.first && row.first !== key && row.before === key) early++;
    if (right && row.before !== key) {
      if (row.before === null) recovered++;
      else fixes++;
    }
    if (!right && row.before === key) losses++;
    if (!row.choice) {
      if (visits.length) skipped++;
      else unseen++;
    }
    if (!visits.length) reachedAll = null;
    else if (reachedAll !== null) reachedAll = Math.max(reachedAll, visits[0].at - report.startedAt);
    if (visits.length > 1 && right && !row.firstOnVisit) returned++;
    if (visits.length && !row.firstOnVisit && (!stuck || visits[0].ms > stuck.ms)) {
      const result = visits.length < 2 ? 'bez powrotu' : right ? 'po powrocie poprawnie' : row.choice ? 'po powrocie błędnie' : 'po powrocie puste';
      stuck = { index: i, ms: visits[0].ms, result };
    }
  }
  return { correct, early, fixes, recovered, losses, skipped, unseen, returned,
    net: fixes + recovered - losses, stuck, reachedAll };
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a - b);
  return (sorted[Math.floor((values.length - 1) / 2)] + sorted[Math.floor(values.length / 2)]) / 2;
}
