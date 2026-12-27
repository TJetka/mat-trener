import { formatPoints } from '../domain.ts';
import { button, content, element } from '../render.ts';
import { activeMs, causes, localDay, median, modes, sessionName, outcomes, paperScore, reviewStats, verdicts,
  type Choice, type Course, type Paper, type Report, type Row, type TrainingState, type Verdict } from './model.ts';

export const sources = { plan: 'plan', extra: 'dodatkowe', retry: 'powtórka', blind: 'ponowna próba', variant: 'wariant po podglądzie' };
export function choiceName(value: Choice | null): string {
  return value === null ? 'puste' : value.length === 1 ? value : verdicts[value as Verdict];
}
export function duration(ms: number | null): string {
  if (ms === null) return '—';
  const seconds = Math.round(ms / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function table(headers: string[], rows: (string | number)[][]): HTMLElement {
  const panel = element('div', 'k-scroll');
  const grid = element('table');
  const head = grid.createTHead().insertRow();
  for (const label of headers) head.append(element('th', '', label));
  const body = grid.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const value of row) tr.insertCell().textContent = String(value);
  }
  panel.append(grid);
  return panel;
}

export function evidence(report: Report): string {
  const s = reviewStats(report);
  const net = s.net > 0 ? '+' + s.net : String(s.net);
  return `Kontrola (${report.rows.length} zadań) · poprawki ${s.fixes} · uzupełnienia ${s.recovered} · straty ${s.losses} · bilans ${net}. Wcześniejsze poprawki: ${s.early}. Puste odwiedzone: ${s.skipped}, nieotwarte: ${s.unseen}.`;
}

export function workedAnswer(report: Report, i: number, course: Course, save: () => void): HTMLElement {
  const row = report.rows[i], item = course.items[row.id];
  const answer = element('div', 'k-answer');
  if (!item || row.version !== item.version) {
    answer.append(element('p', '', 'Treść tego zadania pochodzi ze starszej wersji zestawu.'));
    return answer;
  }
  const show = () => answer.replaceChildren(element('strong', '', 'Rozwiązanie · ' + choiceName(report.keys[i])),
    element('p', '', item.solution), element('p', '', 'Sprawdź jeszcze inaczej. ' + item.check));
  if (row.revealed) show();
  else {
    if (!row.choice) answer.append(element('p', '', 'Zostaw rozwiązanie na później, aby spróbować jeszcze raz. Po podglądzie dostaniesz inny przykład.'));
    answer.append(button('Pokaż rozwiązanie', () => { row.revealed = true; save(); show(); }, 'button secondary'));
  }
  return answer;
}

export function assessment(row: Row, save: () => void): HTMLElement {
  const label = element('label', 'k-field', 'Ponowna próba');
  const select = element('select');
  for (const value of outcomes) select.append(element('option', '', value));
  select.value = row.outcome!;
  select.addEventListener('change', () => { row.outcome = select.value as Row['outcome']; save(); });
  label.append(select);
  return label;
}

function details(report: Report, course: Course, save: () => void): HTMLElement {
  const panel = element('details', 'k-report');
  const stats = reviewStats(report);
  panel.append(element('summary', '', `${localDay(report.finishedAt)} · ${sessionName(report)} · ${stats.correct}/${report.rows.length}`));
  panel.addEventListener('toggle', () => {
    if (!panel.open || panel.childElementCount > 1) return;
    panel.append(element('p', '', evidence(report)),
      element('p', '', 'Kolejność wizyt: ' + report.visits.map(v => v.index + 1).join(' → ')),
      element('p', '', 'Dotarcie do wszystkich zadań: ' + (stats.reachedAll === null ? 'część nieotwarta' : duration(stats.reachedAll)) +
        '. Czas na karcie odpowiedzi: ' + duration(report.sheetMs) + '.'));
    if (stats.stuck) panel.append(element('p', '', `Najdłuższa pierwsza wizyta bez wyboru: zadanie ${stats.stuck.index + 1}, ${duration(stats.stuck.ms)} · ${stats.stuck.result}.`));
    for (const [i,row] of report.rows.entries()) {
      const rowDetails = element('details', 'k-item');
      const status = row.choice === report.keys[i] ? 'poprawne' : row.choice ? 'błędne' : report.visits.some(v => v.index === i) ? 'pominięte' : 'nieotwarte';
      const visits = report.visits.filter(v => v.index === i);
      rowDetails.append(element('summary', '', `${i+1}. ${status} · ${sources[row.source]}${row.repeated ? ' · widziane wcześniej' : ''}`),
        element('p', '', `Pierwsza wizyta: ${duration(visits[0]?.ms ?? null)}. Łącznie: ${duration(activeMs(report, i))}. Do pierwszego wyboru: ${duration(row.firstMs)}.`),
        element('p', '', `Pierwszy wybór: ${choiceName(row.first)}. Przed kontrolą: ${choiceName(row.before)}. Oddane: ${choiceName(row.choice)}.`));
      const item = course.items[row.id];
      if (item?.version === row.version) {
        rowDetails.append(content(item.stem));
        if (item.kind === 'judge') rowDetails.append(element('blockquote', '', item.claim));
      }
      const label = element('label', 'k-field', 'Przyczyna do omówienia');
      const select = element('select');
      for (const c of causes) select.append(element('option', '', c));
      select.value = row.cause;
      select.addEventListener('change', () => { row.cause = select.value; save(); });
      label.append(select);
      rowDetails.append(label);
      if (row.outcome) rowDetails.append(
        element('p', '', 'Po próbie do 4 minut: ' + choiceName(row.diagnosticChoice ?? null)), assessment(row, save));
      rowDetails.append(workedAnswer(report, i, course, save));
      panel.append(rowDetails);
    }
  });
  return panel;
}

function paperForm(save: (paper: Paper) => void): HTMLElement {
  const details = element('details', 'k-report');
  details.append(element('summary', '', 'Dodaj pełny arkusz'));
  const form = element('form', 'k-paper');
  function number(parent: HTMLElement, text: string, value: number, min: number, max: number) {
    const label = element('label', 'k-field', text);
    const input = element('input');
    input.type = 'number'; input.required = true; input.min = String(min); input.max = String(max); input.value = String(value);
    label.append(input); parent.append(label);
    return input;
  }
  function check(text: string) {
    const label = element('label', 'k-check');
    const input = element('input'); input.type = 'checkbox'; label.append(input, document.createTextNode(text));
    form.append(label);
    return input;
  }
  const yearNow = new Date().getFullYear();
  const year = number(form, 'Rok arkusza', yearNow, 1991, yearNow);
  const minutes = number(form, 'Minuty kontroli', 0, 0, 75);
  const known = check('Dziecko znało już arkusz');
  const assisted = check('Arkusz cyfrowy z widoczną punktacją (wspomagany)');
  const groups = [3,4,5].map(level => {
    const group = element('fieldset');
    group.append(element('legend', '', 'Zadania za ' + level + ' pkt'));
    const wrong = number(group, 'Błędne', 0, 0, 8), blank = number(group, 'Puste', 0, 0, 8);
    form.append(group);
    return { wrong, blank };
  });
  const result = element('output');
  const add = element('button', 'button primary', 'Zapisz arkusz');
  const read = () => ({ date: localDay(Date.now()), year: year.valueAsNumber, known: known.checked, assisted: assisted.checked,
    reviewMinutes: minutes.valueAsNumber, wrong: groups.map(g => g.wrong.valueAsNumber), blank: groups.map(g => g.blank.valueAsNumber) });
  function update() {
    const paper = read();
    try {
      result.textContent = formatPoints(paperScore(paper.wrong, paper.blank)) + ' / 120 pkt';
      add.disabled = !form.checkValidity();
    } catch (error) {
      add.disabled = true;
      result.textContent = (error as Error).message;
    }
  }
  form.append(result, add);
  form.addEventListener('input', update);
  form.addEventListener('submit', event => { event.preventDefault(); update(); if (!add.disabled) save(read()); });
  details.append(form); update();
  return details;
}

function paperTotal(paper: Paper): number {
  return 24 - [...paper.wrong, ...paper.blank].reduce((a,b) => a+b, 0);
}

export function csv(state: TrainingState): string {
  const rows: (string | number | boolean | null)[][] = [
    ['Data','Tydzień','Tryb','Dodatkowy','Numer','ID','Wersja','Poziom','Źródło','Powtórzone','Pierwszy wybór','Przed kontrolą','Na końcu','Poprawne','Flaga','Rozwiązanie odsłonięte','Przyczyna','Powtórka','Pierwsza wizyta ms','Razem ms','Do wyboru ms','Kolejność wizyt','Karta ms','Rok arkusza','Znany','Wspomagany','Kontrola min','Błędy 3/4/5','Puste 3/4/5','Punkty'],
  ];
  for (const report of state.reports) {
    const visits = report.visits.map(v => v.index + 1).join(' ');
    report.rows.forEach((row,i) => rows.push([localDay(report.finishedAt),report.week || '',report.mode === 'topic' ? sessionName(report) : modes[report.mode],report.extra,i+1,row.id,row.version,row.level,
      sources[row.source],row.repeated,choiceName(row.first),choiceName(row.before),choiceName(row.choice),row.choice === report.keys[i],row.flagged,row.revealed,
      row.cause,row.outcome ?? '',report.visits.find(v => v.index === i)?.ms ?? null,activeMs(report,i),row.firstMs,visits,report.sheetMs]));
  }
  for (const paper of state.papers) rows.push([paper.date,'','Pełny arkusz',...Array(20).fill(''),paper.year,paper.known,paper.assisted,paper.reviewMinutes,
    paper.wrong.join(' / '),paper.blank.join(' / '),formatPoints(paperScore(paper.wrong,paper.blank))]);
  return '\uFEFF' + rows.map(row => {
    while (row.length < rows[0].length) row.push('');
    return row.map(value => {
      const field = typeof value === 'boolean' ? (value ? 'tak' : 'nie') : String(value ?? '');
      return '"' + field.replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"','""') + '"';
    }).join(';');
  }).join('\r\n');
}

function download(state: TrainingState): void {
  const link = element('a');
  link.href = URL.createObjectURL(new Blob([csv(state)], { type: 'text/csv;charset=utf-8' }));
  link.download = 'trening-25.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function parentView(main: HTMLElement, state: TrainingState, course: Course, save: () => void, redraw: () => void): void {
  const planned = state.reports.filter(r => !r.extra);
  const minis = planned.filter(r => r.mode === 'mini');
  const recent = minis.slice(-4).reverse();
  const paper = state.papers.filter(p => !p.assisted);
  main.append(element('h1', '', 'Dla rodzica'), element('h2', '', 'Minikonkursy'),
    element('p', '', `Komplety 8/8 w planie: ${minis.filter(r => reviewStats(r).correct === 8).length} z ${minis.length} prób.`));
  if (recent.length) main.append(table(['Tydzień', 'Wynik', 'Bilans kontroli'], recent.map(report => {
    const s = reviewStats(report);
    return [report.week, s.correct + '/8', s.net > 0 ? '+' + s.net : s.net];
  })));
  main.append(element('h2', '', 'Pełne arkusze'),
    element('p', '', `Komplety 24/24 na papierze: ${paper.filter(p => paperTotal(p) === 24).length} z ${paper.length} prób. W tygodniu z arkuszem 75 minut wybierz dwa krótkie treningi. Pozostałe dni planu poczekają.`));
  if (state.papers.length) main.append(table(['Rok', 'Rodzaj', 'Znany', 'Wynik', 'Punkty', 'Kontrola'], [...state.papers].reverse().map(p =>
    [p.year, p.assisted ? 'wspomagany' : 'papier', p.known ? 'tak' : 'nie', paperTotal(p) + '/24', formatPoints(paperScore(p.wrong,p.blank)), p.reviewMinutes + ' min'])));
  main.append(paperForm(p => { state.papers.push(p); save(); redraw(); }));
  const solves = planned.filter(r => r.mode !== 'judge');
  const stats = solves.map(reviewStats);
  const sum = (key: 'fixes'|'early'|'recovered'|'losses'|'net'|'unseen'|'skipped') => stats.reduce((total,s) => total + s[key], 0);
  const count = solves.reduce((total,r) => total + r.rows.length, 0);
  main.append(element('h2', '', 'Kontrola i tempo'),
    element('p', '', `Plan A–E · ${solves.length} sesji, ${count} zadań. Przed kontrolą poprawiono ${sum('early')}. W kontroli: poprawki ${sum('fixes')}, uzupełnienia ${sum('recovered')}, straty ${sum('losses')}. Bilans: ${sum('net')}. Puste odwiedzone: ${sum('skipped')}, nieotwarte: ${sum('unseen')}.`));
  const answers = solves.flatMap(r => r.rows.map((row,i) => ({...row, right: row.choice === r.keys[i]})));
  main.append(table(['Poziom', 'Poprawne / wszystkie', 'Mediana do wyboru przy poprawnym wyniku'], [3,4,5].map(level => {
    const group = answers.filter(x => x.level === level);
    const times = group.filter(x => x.right && x.firstMs !== null).map(x => x.firstMs!);
    return [level, times.length + ' / ' + group.length, duration(median(times)) + ' (n = ' + times.length + ')'];
  })));
  const judges = planned.filter(r => r.mode === 'judge').flatMap(r => r.rows.map((row,i) => ({ actual: r.keys[i], given: row.choice })));
  const labels = Object.keys(verdicts) as Verdict[];
  main.append(element('h2', '', 'Zostań sędzią'),
    element('p', '', `Przyjęte błędne argumenty z dobrym wynikiem: ${judges.filter(x => x.actual === 'lucky' && x.given === 'valid').length} z ${judges.filter(x => x.actual === 'lucky').length}. Wszystkie oceny w planie: ${judges.length}.`),
    table(['Klucz ↓ / wybór →', 'Oba dobre', 'Błędny wynik', 'Błędny argument', 'Puste'], labels.map(v => [verdicts[v], ...[...labels,null].map(g => judges.filter(x => x.actual === v && x.given === g).length)])));
  const retries = answers.filter(r => r.outcome);
  main.append(element('h2', '', 'Powtórki i historia'),
    element('p', '', `W kolejce: ${state.queue.length} rodzin zadań. Powroty do pustych pól A–E w planie (${retries.length}): ` +
      outcomes.map(o => o + ' ' + retries.filter(r => r.outcome === o).length).join(', ') + '.'),
    element('p', '', 'Jeśli drugie podejście pomaga, przećwiczcie odkładanie zadań. Jeśli kontrola odbiera punkty, przed zmianą odpowiedzi nazwijcie przeoczony warunek.'));
  for (const report of [...state.reports].reverse()) main.append(details(report, course, save));
  main.append(button('Pobierz historię CSV', () => download(state), 'button secondary'));
}
