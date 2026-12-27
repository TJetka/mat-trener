import { button, element } from '../render.ts';
import { modes, sessionName, type Course, type TrainingState } from './model.ts';
import { progress, topics } from './plan.ts';

export type View = 'plan' | 'tematy' | 'rodzic' | 'trening';
export type Selection = { week: number; day: number } | { family: string };
export interface Panel {
  view: View; week: number; family: string;
  open: (view: View, week?: number, family?: string) => void;
  start: (choice: Selection) => void;
}

export function address(view: View, week: number, family: string): string {
  const params = new URLSearchParams({ dzial: 'kangur', tryb: '25', widok: view, tydzien: String(week) });
  if (family && (view === 'tematy' || view === 'trening')) params.set('temat', family);
  return '?' + params;
}

function link(panel: Panel, label: string, view: View, week: number, family = '') {
  const a = element('a', '', label);
  a.href = address(view, week, family);
  a.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    panel.open(view, week, family);
  });
  return a;
}

function bookmark(label: string): HTMLElement {
  const box = element('div', 'k-bookmark');
  const status = element('span', 'k-hint', 'Link działa także bez historii.');
  status.setAttribute('role','status');
  const copy = button(label, async () => {
    const url = location.origin + location.pathname + location.search;
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = 'Link skopiowany.';
    } catch {
      const field = element('input');
      field.readOnly = true;
      field.value = url;
      field.setAttribute('aria-label','Adres do skopiowania');
      box.replaceChildren(element('span','','Skopiuj zaznaczony adres.'), field);
      field.focus();
      field.select();
    }
  }, 'text-button');
  box.append(copy, status);
  return box;
}

export function navigation(state: TrainingState, panel: Panel): HTMLElement {
  const group = element('div', 'k-controls');
  const nav = element('nav', 'k-tabs');
  nav.setAttribute('aria-label', 'Trening 25');
  for (const [view,label] of [['plan','Plan tygodnia'],['tematy','Według tematu'],['rodzic','Dla rodzica']] as const) {
    const action = button(label, () => panel.open(view), 'button secondary');
    if (panel.view === view) action.setAttribute('aria-current','page');
    nav.append(action);
  }
  group.append(nav);
  const active = state.active;
  if (panel.view !== 'trening' && (active || state.discussion)) {
    const resume = element('aside', 'k-resume');
    if (active) {
      const clock = element('span');
      clock.id = 'k-left';
      resume.append(element('strong', '', sessionName(active)), clock);
    } else resume.append(element('strong', '', 'Trening zakończony'));
    resume.append(button(active ? 'Wznów trening' : 'Zobacz podsumowanie', () => panel.open('trening'), 'button primary'));
    group.append(resume);
  }
  return group;
}

const goals = {
  traps: 'Przeczytaj jeszcze raz ostatnie zdanie. O co dokładnie pytają?',
  pace: 'Jeśli utkniesz, zaznacz zadanie i wróć do niego później.',
  judge: 'Sprawdź wynik i sposób rozumowania.',
  hard: 'Spróbuj drugiego sposobu lub narysuj przykład.',
  mini: 'Rozwiąż zestaw i samodzielnie sprawdź kartę.',
};

export function plan(main: HTMLElement, state: TrainingState, course: Course, panel: Panel): void {
  const current = progress(state, Date.now());
  const week = panel.week;
  const total = course.weeks.length * 5;
  const done = current.completed.size === total;
  main.append(element('h1', '', 'Trening 25'),
    element('p', '', 'Wybierz dowolny tydzień i rodzaj treningu. Możesz też ćwiczyć jeden temat.'),
    element('h2', '', 'Tydzień ' + week + ' z ' + course.weeks.length));
  const weeks = element('nav', 'k-weeks');
  weeks.setAttribute('aria-label', 'Wybierz tydzień');
  for (const w of course.weeks) {
    const a = link(panel, String(w.week), 'plan', w.week);
    const count = w.days.filter((_,d) => current.completed.has((w.week - 1) * 5 + d)).length;
    a.setAttribute('aria-label', 'Tydzień ' + w.week + ', ukończone ' + count + ' z 5');
    if (count === 5) a.append(' ✓');
    if (w.week === week) a.setAttribute('aria-current','page');
    weeks.append(a);
  }
  main.append(weeks, bookmark('Kopiuj link do tygodnia'),
    element('p','k-reminder', (done ? 'Plan ukończony! ' : '') + 'Ukończone treningi: ' + current.completed.size + ' z ' + total + '. ' +
      (current.today || done ? 'Dodatkowe ćwiczenia korzystają z innych zadań i nie zaliczają kolejnego dnia.' :
      '18 minut na zadania, 5 na sprawdzenie i 2 na rozmowę.')));
  const list = element('div', 'k-days');
  const days = course.weeks[week - 1].days;
  const next = days.findIndex((_,day) => !current.completed.has((week - 1) * 5 + day));
  days.forEach(({ mode, ids }, day) => {
    const completed = current.completed.has((week - 1) * 5 + day);
    const extra = completed || current.today;
    const active = state.active?.week === week && state.active.day === day;
    const highlighted = active || (!state.active && !extra && next === day);
    const row = element('section', 'k-day' + (highlighted ? ' k-next' : ''));
    const info = element('div');
    info.append(element('div', 'eyebrow', 'Dzień ' + (day + 1) + ' · ' + ids.length + ' zadań' + (active ? ' · w trakcie' : completed ? ' · ✓ gotowe' : '')),
      element('h3', '', modes[mode]), element('p', '', goals[mode]));
    const action = button(active ? 'Wznów' : extra ? 'Ćwicz dodatkowo' : 'Zacznij',
      () => active ? panel.open('trening') : panel.start({week, day}), highlighted ? 'button primary' : 'button secondary');
    action.setAttribute('aria-label', action.textContent + ' · ' + modes[mode]);
    row.append(info, action); list.append(row);
  });
  main.append(list, element('p', 'source-label', 'Zadania autorskie do treningu przed Kangurem. Dwa dni w tygodniu zostaw na odpoczynek.'));
}

export function byTopic(main: HTMLElement, course: Course, panel: Panel): void {
  const groups = topics(course);
  const selected = groups.find(g => g.family === panel.family);
  main.append(element('h1', '', 'Trening według tematu'),
    element('p', '', 'Wybierz temat, a potem zacznij ćwiczyć. Te zadania nie zaliczają dni planu. Na rozwiązanie i sprawdzenie masz do 23 minut.'));
  if (selected) {
    const card = element('section', 'k-day k-next');
    const info = element('div');
    info.append(element('div', 'eyebrow', (selected.kind === 'judge' ? 'Zostań sędzią' : 'Zadania A–E') + ' · ' + selected.ids.length + (selected.ids.length > 4 ? ' zadań' : ' zadania')),
      element('h2','',selected.tag), bookmark('Kopiuj link do tematu'));
    card.append(info,button('Zacznij ćwiczenie', () => panel.start({ family: selected.family }), 'button primary'));
    main.append(card);
  }
  const shortcuts = element('div','k-topic-links');
  for (const [id,label] of [['solve','Zadania A–E'],['judge','Zostań sędzią']]) {
    const a = element('a','text-button',label + ' ↓');
    a.href = '#' + id;
    shortcuts.append(a);
  }
  main.append(shortcuts);
  for (const kind of ['solve','judge'] as const) {
    const list = element('div','k-topics');
    const heading = element('h2','', kind === 'solve' ? 'Zadania A–E' : 'Zostań sędzią');
    heading.id = kind;
    main.append(heading, list);
    for (const group of groups.filter(g => g.kind === kind)) {
      const a = link(panel, group.tag, 'tematy', panel.week, group.family);
      if (group === selected) a.setAttribute('aria-current','page');
      list.append(a);
    }
  }
}
