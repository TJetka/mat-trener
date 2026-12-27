export type Letter = 'A' | 'B' | 'C' | 'D' | 'E';
export type Points = 3 | 4 | 5;
export type ContentNode =
  | { type: 'text'; text: string }
  | { type: 'math'; text: string; display: boolean }
  | { type: 'image'; file: string; alt: string };
export interface Task {
  id: string; editionId: string; number: number; points: Points;
  group: string; tag: string; stem: ContentNode[];
  options: Record<Letter, ContentNode[]>; answer: Letter | null; acceptedAnswers?: Letter[];
  awardAll?: boolean; version: string;
  explanation?: { text: string; author: string; version: string };
  source: {
    paper: { dokument: string; strony: number[] };
    key: { dokument: string; strona: number; pozycja: string; litera: Letter | null };
  };
}
export interface SourceDocument {
  id: string; rodzaj: string; organizator: string; url: string;
  sha256: string; wersja: string; plik: string;
}
export interface Edition {
  paperOnly?: boolean;
  id: string; profileId: string; year: number; grades: number[]; complete: boolean;
  expected: { number: number; points: Points }[]; durationSeconds: number;
  rulesVersion: string; startQuarters: number; penaltyQuartersPerPoint: number;
  documents: SourceDocument[];
}
export interface Profile {
  id: string; contest: string; category: string; grades: number[];
  trainingSeconds: Record<Points, number>;
}
export interface Bank {
  kangur25?: string;
  club?: Club; kangurArchive?: KangurArchive;
  schema: 1; version: string; tasks: Task[]; editions: Edition[]; profiles: Profile[];
  dictionary: { grupy: Record<string, { nazwa: string; opis: string }>;
    tagi: Record<string, { nazwa: string; opis: string }> };
}
export type Mode = { kind: 'training'; points: Points; includeArchive?: boolean } | { kind: 'mix'; includeArchive?: boolean }
  | { kind: 'year'; editionId: string | 'random' };
export interface Attempt {
  schema: 1; bankVersion: string; profile: Profile; mode: Mode;
  tasks: Task[]; editions: Edition[]; answers: Record<string, Letter | null>;
  index: number; startedAt: number; deadline: number;
  status: 'active' | 'finished'; finishedAt: number | null;
  finishReason: 'manual' | 'time' | null;
}

export interface ClubTask {
  id: string; series: number; number: number; topic: string; page: number; stem: ContentNode[];
}
export interface TopicGuide {
  intro: string;
  examples: { question: string; solution: string; grid?: { caption: string; rows: string[][] } }[];
}
export interface Club {
  guides?: Record<string, TopicGuide>;
  topics: Record<string, string>;
  series: { number: number; source: string; answerPages: number[] }[];
  tasks: ClubTask[];
}
export interface ArchiveYear {
  year: number; ends: number[]; answers: string;
  documents: { part: string; year: number; file: string; sha256: string; url: string }[];
}
export interface KangurArchive {
  source: string; rules: string; attribution: string; version: string; editions: ArchiveYear[];
}
