import { LETTERS } from '../domain.ts';
import { button, element, content, zoom } from '../render.ts';
import { choiceName, assessment, evidence, workedAnswer } from './report.ts';
import { modes, reviewStats, verdicts, type Choice, type Course, type Report, type Session, type Visible } from './model.ts';

interface Actions {
  choose: (value: Choice | null) => void; flag: () => void; move: (index: number) => void;
  review: () => void; finish: () => void; diagnostic: () => void;
}

export function remaining(end: number, now: number): string {
  const seconds = Math.max(0, Math.ceil((end - now) / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function updateClocks(s: Session, now: number): void {
  const timer = document.getElementById('k-timer');
  if (!timer) return;
  const phase = s.diagnosticUntil ? 'Powtórka' : s.snapshotAt === null ? 'Rozwiązywanie' : 'Sprawdzanie';
  const end = s.diagnosticUntil ?? (s.snapshotAt === null ? s.reviewAt : s.deadline);
  timer.textContent = phase + ' · ' + remaining(end, now) + '   |   Do oddania ' + remaining(s.deadline, now);
}

function question(item: Visible, selection: Choice | null, choose?: Actions['choose'], prefix = 'k-'): HTMLElement {
  const card = element('article', 'question-card');
  const prompt = element('div', 'question-stem'); prompt.append(content(item.stem)); card.append(prompt);
  if (item.kind === 'judge') {
    card.append(element('blockquote', '', item.claim));
    if (choose) card.append(element('p', '', 'Zaznacz na kartce krok, który warto sprawdzić. Potem oceń rozwiązanie.'));
  }
  const options = element('fieldset', 'options');
  options.append(element('legend', 'sr-only', item.kind === 'judge' ? 'Oceń rozwiązanie' : 'Wybierz odpowiedź'));
  const keys = item.kind === 'judge' ? Object.keys(verdicts) as Choice[] : LETTERS;
  for (const key of keys) {
    const row = element('div', 'option');
    const radio = element('input');
    radio.type = 'radio'; radio.id = prefix + key; radio.value = key; radio.name = prefix + 'answer';
    radio.checked = key === selection; radio.disabled = !choose;
    radio.addEventListener('change', () => choose?.(key));
    const label = element('label');
    label.htmlFor = radio.id;
    row.append(radio, label);
    if (item.kind === 'solve') {
      const nodes = item.options[key as keyof typeof item.options];
      const body = element('span', 'option-content');
      body.append(content(nodes, false));
      label.append(element('span', 'option-letter', key), body);
      for (const node of nodes) {
        if (node.type === 'image') row.append(button('Powiększ rysunek ' + key, () => zoom(node.file, node.alt), 'text-button'));
      }
    } else label.append(element('span', 'option-content', choiceName(key)));
    options.append(row);
  }
  card.append(options);
  return card;
}

function numbers(session: Session, action: Actions['move']): HTMLElement {
  const nav = element('nav', 'question-nav k-numbers'); nav.setAttribute('aria-label', 'Przejdź do zadania');
  session.rows.forEach((row,i) => {
    const visited = session.visits.some(v => v.index === i);
    const status = row.choice ? choiceName(row.choice) : visited ? 'puste' : 'nieotwarte';
    const mark = row.choice ? (row.level ? row.choice : '●') : visited ? '–' : '○';
    const label = session.sheet ? status : mark;
    const b = button(`${i+1}  ${label}${row.flagged ? ' ⚑' : ''}`, () => action(i), row.choice ? 'answered' : '');
    b.setAttribute('aria-label', `Zadanie ${i+1}, ${status}${row.flagged ? ', wrócę tu' : ''}`);
    if (!session.sheet && session.index === i) b.setAttribute('aria-current', 'step');
    nav.append(b);
  });
  return nav;
}

export function practice(main: HTMLElement, session: Session, item: Visible, actions: Actions): void {
  const { rows, index, mode, snapshotAt, diagnosticUntil } = session;
  const current = rows[index];
  const top = element('div', 'k-top');
  top.append(element('span', 'eyebrow', `Tydzień ${session.week} · ${modes[mode]}${session.extra ? ' · dodatkowy' : ''}`));
  const timer = element('div', 'timer'); timer.id = 'k-timer'; timer.setAttribute('role','timer'); top.append(timer);
  main.append(top);
  if (session.sheet) {
    const list = (flag: boolean) => rows.flatMap((r,i) => (flag ? r.flagged : !r.choice) ? [i+1] : []).join(', ') || 'brak';
    main.append(element('h1', '', 'Sprawdź kartę'),
      element('p', 'k-reminder', `Puste: ${list(false)}. Do powrotu: ${list(true)}.`),
      element('p', '', 'Porównaj każdy numer i wybraną odpowiedź z brudnopisem. Sprawdź jeden pewny wynik innym sposobem.'),
      numbers(session, actions.move), button('Oddaj kartę', actions.finish, 'button primary'));
    return;
  }
  main.append(element('h1', '', `Zadanie ${index+1} z ${rows.length}`));
  if (diagnosticUntil) {
    const message = current.source === 'blind' ? 'Spróbuj jeszcze raz samodzielnie. Masz do 4 minut.' : 'Nowy wariant po podglądzie rozwiązania. Masz do 4 minut.';
    main.append(element('p', 'k-reminder', message));
  } else if (mode === 'hard') main.append(element('p', '', 'Możesz zrobić rysunek, sprawdzić mniejszy przykład albo poszukać drugiego sposobu.'));
  const card = question(item, current.choice, actions.choose);
  const controls = element('div', 'k-actions');
  const flag = button(current.flagged ? '⚑ Wrócę tu · usuń flagę' : '⚐ Wrócę tu', actions.flag, 'button secondary');
  flag.id = 'k-flag'; flag.setAttribute('aria-pressed', String(current.flagged));
  const clear = button('Wyczyść wybór', () => actions.choose(null), 'text-button'); clear.id = 'k-clear';
  controls.append(flag, clear);
  card.append(controls); main.append(card);
  const reminder = element('p', 'k-reminder', 'Możesz zaznaczyć „Wrócę tu” i spróbować następnego zadania.');
  reminder.id = 'k-suggest'; reminder.hidden = true; main.append(reminder);
  if (diagnosticUntil) {
    main.append(button('Zakończ powtórkę', actions.diagnostic, 'button primary'));
    return;
  }
  const nav = element('div', 'test-actions');
  const back = button('← Poprzednie', () => actions.move(index - 1), 'button secondary');
  back.disabled = index === 0;
  nav.append(back);
  if (index + 1 < rows.length) nav.append(button('Następne →', () => actions.move(index + 1), 'button primary'));
  main.append(nav, numbers(session, actions.move),
    element('p', 'source-label', '○ nieotwarte · – puste · litera lub ● wybrane · ⚑ wrócę tu'),
    button(snapshotAt === null ? 'Przejdź do sprawdzania' : 'Wróć do karty', actions.review, 'button primary'));
}

function observation(report: Report): [string, string] {
  const stats = reviewStats(report);
  const returned = report.rows.findIndex((r,i) => !r.firstOnVisit && r.choice === report.keys[i] && report.visits.filter(v => v.index === i).length > 1);
  if (returned >= 0) return [`Po powrocie do zadania ${returned+1} udało Ci się znaleźć rozwiązanie.`, 'Co zauważyłeś za drugim razem?'];
  if (stats.losses) return ['Podczas kontroli zmieniła się dobra odpowiedź.', 'Jaki warunek skłonił Cię do zmiany?'];
  if (stats.recovered || stats.fixes) return ['Podczas kontroli udało Ci się poprawić wynik.', 'Który sposób sprawdzenia pomógł?'];
  if (stats.unseen) return [`Nieotwarte zadania: ${stats.unseen}.`, 'Które zadanie następnym razem odłożysz na później?'];
  if (stats.skipped) return ['Udało Ci się zajrzeć do każdego zadania. Część pól została pusta.', 'Od którego zadania chcesz zacząć kolejną próbę?'];
  return ['W każdym zadaniu jest odpowiedź.', 'Jak można sprawdzić jedno z rozwiązań innym sposobem?'];
}

export function discussion(main: HTMLElement, report: Report, course: Course, save: () => void, close: () => void): void {
  const [detail, prompt] = observation(report);
  const clock = element('p', 'eyebrow'); clock.id = 'k-discussion';
  main.append(clock, element('h1', '', 'Porozmawiajmy'), element('p', 'k-total', `Poprawne odpowiedzi: ${reviewStats(report).correct} z ${report.rows.length}`),
    element('p', '', detail), element('p', 'k-reminder', 'Pytanie od rodzica. ' + prompt),
    button('Zakończ podsumowanie', close, 'button primary'), element('h2', '', 'Twoja karta'), element('p', '', evidence(report)));
  report.rows.forEach((row,i) => {
    const panel = element('details', 'k-report');
    const result = row.choice === report.keys[i] ? '✓ dobrze' : row.choice ? '× błędnie' : '– puste';
    panel.append(element('summary', '', `${i+1}. ${result} · ${choiceName(row.choice)}`));
    const item = course.items[row.id];
    if (item?.version === row.version) panel.append(question(item,row.choice,undefined,'row-' + i + '-'));
    if (row.outcome) panel.append(assessment(row, save));
    panel.append(workedAnswer(report,i,course,save));
    main.append(panel);
  });
}
