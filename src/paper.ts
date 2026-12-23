import type { ArchiveYear, Bank, Edition, Letter, Points, Task } from './types.ts';

/** Use the contest engine for a paper read at the organizer's site or on paper.
 * Pages in the 2010 and 2011 papers are separate source documents. */
function archivedPaper(year: ArchiveYear, version: string): { edition: Edition; tasks: Task[] } {
  const id = `kangur-${year.year}-arkusz`;
  const documents = year.documents.map(d => ({
    id: d.part, rodzaj: d.part === 'key' ? 'klucz' : 'arkusz', organizator: 'KSF / TUWiNM',
    wersja: d.sha256.slice(0, 12), plik: d.file, url: d.url, sha256: d.sha256,
  }));
  const expected = Array.from({ length: 24 }, (_, i) => ({ number: i + 1, points: (3 + Math.floor(i / 8)) as Points }));
  const edition: Edition = { id, profileId: 'kangur/maluch', year: year.year, grades: [3, 4], complete: true, paperOnly: true,
    expected, durationSeconds: 4500, rulesVersion: 'kangur-maluch-v1', startQuarters: 96, penaltyQuartersPerPoint: 1, documents };
  const split = documents.some(d => d.id === 'M1');
  const tasks: Task[] = expected.map(({ number, points }) => {
    const page = year.ends.findIndex(last => number <= last) + 1;
    const letter = year.answers[number - 1] as Letter;
    return {
      id: id + '-' + number, editionId: id, number, points, group: '', tag: '',
      stem: [{ type: 'text', text: `Rozwiąż zadanie ${number} z arkusza Maluch ${year.year} (strona ${page}).` }],
      options: Object.fromEntries([...('ABCDE')].map(l => [l, [{ type: 'text', text: 'Wariant ' + l }]])) as Task['options'],
      answer: letter, version,
      source: { paper: { dokument: split ? 'M' + page : 'M', strony: [split ? 1 : page] },
        key: { dokument: 'key', strona: 1, pozycja: 'Maluch, wiersz ' + number, litera: letter } },
    };
  });
  return { edition, tasks };
}

/** Keep the transcribed edition whenever the same paper is available in both forms. */
export function includeArchive(bank: Bank): Bank {
  if (!bank.kangurArchive) return bank;
  const { editions, version } = bank.kangurArchive;
  const nativeYears = new Set(bank.editions.filter(e => e.profileId === 'kangur/maluch' && e.complete).map(e => e.year));
  const papers = editions.filter(y => !nativeYears.has(y.year)).map(y => archivedPaper(y, version));
  return { ...bank, tasks: [...bank.tasks, ...papers.flatMap(p => p.tasks)],
    editions: [...bank.editions, ...papers.map(p => p.edition)] };
}
