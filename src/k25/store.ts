import { causes, emptyState, modes, paperScore, verdicts, type Course, type Session, type TrainingState } from './model.ts';
import { LETTERS } from '../domain.ts';

export const TAB = 'mat-trener:k25:active:v1';
export const LOCAL = 'mat-trener:k25:history:v1';

function validSession(s: Session): boolean {
  if (!s || !Array.isArray(s.rows) || !s.rows.length || !s.rows[0]) return false;
  if (s.mode === 'topic') {
    if (s.week !== 0 || s.day !== -1 || !s.extra || typeof s.topic !== 'string' || !s.topic
      || !s.rows.every(row => row.source === 'extra' && row.family === s.rows[0].family && row.level === s.rows[0].level)) return false;
  } else if (!Number.isInteger(s.week) || s.week < 1 || s.week > 12 || !Number.isInteger(s.day) || s.day < 0 || s.day > 4
    || Object.keys(modes)[s.day] !== s.mode || s.rows.length !== [8,10,6,5,8][s.day]
    || !s.rows.every(row => (row.level === null) === (s.mode === 'judge'))) return false;
  if (typeof s.id !== 'string' || typeof s.bankVersion !== 'string'
    || !Number.isFinite(s.startedAt) || s.deadline !== s.startedAt + 1380000 || s.reviewAt !== s.startedAt + 1080000
    || !Number.isInteger(s.index) || typeof s.extra !== 'boolean'
    || typeof s.sheet !== 'boolean' || !Number.isFinite(s.sheetMs) || s.sheetMs < 0
    || (s.diagnosticUntil !== null && s.diagnosticUntil !== s.startedAt + 240000)
    || (s.snapshotAt !== null && (!Number.isFinite(s.snapshotAt) || s.snapshotAt < s.startedAt || s.snapshotAt > s.reviewAt))
    || !s.rows[s.index]
    || !Array.isArray(s.visits) || !s.visits.length || !s.visits.every(v => Number.isInteger(v.index) && s.rows[v.index] && Number.isFinite(v.at) && Number.isFinite(v.ms) && v.ms >= 0)) return false;
  return s.rows.every(row => typeof row.id === 'string' && typeof row.family === 'string' && typeof row.version === 'string'
    && causes.includes(row.cause) && ['plan','extra','retry','blind','variant'].includes(row.source)
    && typeof row.flagged === 'boolean' && typeof row.revealed === 'boolean' && [row.first, row.before, row.choice].every(choice => choice === null ||
      (row.level === null ? Object.hasOwn(verdicts, choice) : LETTERS.some(key => key === choice))));
}

export function decode(raw: string): TrainingState {
  const data = JSON.parse(raw) as TrainingState;
  if (data.schema !== 1 || !Number.isInteger(data.revision) || (data.active !== null && !validSession(data.active))
    || !Array.isArray(data.reports) || !data.reports.every(r => validSession(r) && Array.isArray(r.keys)
      && r.keys.length === r.rows.length && r.keys.every((key,i) => r.rows[i].level === null ? Object.hasOwn(verdicts,key) : LETTERS.some(k => k === key))
      && Number.isFinite(r.finishedAt))
    || !Array.isArray(data.papers) || !data.papers.every(p => Number.isInteger(p.year) && p.year >= 1991
      && Number.isInteger(p.reviewMinutes) && p.reviewMinutes >= 0 && p.reviewMinutes <= 75 && paperScore(p.wrong, p.blank) >= 0)
    || !Array.isArray(data.blanks) || !Array.isArray(data.queue)
    || !data.queue.every(q => [0,1,2].includes(q.successes))
    || ![...data.queue, ...data.blanks].every(q => typeof q.family === 'string' && typeof q.due === 'string')) {
    throw new Error('Nie można odczytać zapisu treningu.');
  }
  return data;
}

export function compatible(state: TrainingState, course: Course): boolean {
  const s = state.active;
  return !s || (s.bankVersion === course.version && s.rows.every(row => course.items[row.id]?.version === row.version));
}

export function hasActive(): boolean {
  try {
    const raw = localStorage.getItem(LOCAL) ?? sessionStorage.getItem(TAB);
    return !!raw && !!decode(raw).active;
  } catch { return false; }
}

/** A single versioned document keeps reports, retries and the active attempt together. */
export class TrainingStore {
  data = emptyState();
  persistent = false;
  warning = '';
  damaged = false;
  private saved: string | null = null;

  constructor() { this.load(); }

  load(): void {
    this.damaged = false;
    this.warning = '';
    try {
      this.saved = localStorage.getItem(LOCAL);
      this.persistent = this.saved !== null;
    } catch { this.persistent = false; }
    if (!this.persistent) {
      try { this.saved = sessionStorage.getItem(TAB); }
      catch { this.warning = 'Brak dostępu do pamięci. Odświeżenie przerwie trening.'; this.saved = null; }
    }
    try { this.data = this.saved === null ? emptyState() : decode(this.saved); }
    catch {
      this.data = emptyState();
      this.damaged = true;
      this.warning = 'Nie udało się odczytać historii Treningu 25. Możesz usunąć uszkodzony zapis.';
    }
  }

  save(enable = false): boolean {
    if (this.damaged) return false;
    const persistent = this.persistent || enable;
    try {
      const storage = persistent ? localStorage : sessionStorage;
      const key = persistent ? LOCAL : TAB;
      const previous = enable && !this.persistent ? null : this.saved;
      if (storage.getItem(key) !== previous) {
        this.load();
        this.warning = 'Trening zmienił się w innej karcie. Wczytano ostatni zapis.';
        return false;
      }
      this.data.revision++;
      const raw = JSON.stringify(this.data);
      storage.setItem(key, raw);
      this.saved = raw;
      this.persistent = persistent;
      this.warning = '';
      if (enable) sessionStorage.removeItem(TAB);
      return true;
    } catch {
      this.warning = 'Nie udało się zapisać zmian. Pozostań w tej karcie i spróbuj ponownie.';
      return false;
    }
  }

  clear(): void {
    try {
      if (this.persistent) localStorage.removeItem(LOCAL);
      sessionStorage.removeItem(TAB);
      this.load();
    } catch { this.warning = 'Przeglądarka zablokowała usunięcie historii.'; }
  }
}
