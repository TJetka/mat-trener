import './style.css';
import { base, button, element } from '../render.ts';
import { childView, modes, type Course, type Session, type TrainingState } from './model.ts';
import { progress } from './plan.ts';
import { discussion, practice, remaining, updateClocks } from './practice.ts';
import { parentView } from './report.ts';
import { accrue, advance, begin, edit, endDiagnostic, enterReview, submit, visit } from './session.ts';
import { compatible, LOCAL, TrainingStore } from './store.ts';

function confirmAction(title: string, message: string, label: string, accept: () => void): void {
  const dialog = element('dialog');
  dialog.setAttribute('aria-label', title);
  const actions = element('div', 'k-actions');
  actions.append(button('Anuluj', () => dialog.close(), 'button secondary'),
    button(label, () => { dialog.close(); accept(); }, 'button primary'));
  dialog.append(element('h2', '', title), element('p', '', message), actions);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

const goals = {
  traps: 'Przeczytaj jeszcze raz ostatnie zdanie. O co dokładnie pytają?',
  pace: 'Jeśli utkniesz, zaznacz zadanie i wróć do niego później.',
  judge: 'Sprawdź wynik i sposób rozumowania.',
  hard: 'Spróbuj drugiego sposobu lub narysuj przykład.',
  mini: 'Rozwiąż zestaw i samodzielnie sprawdź kartę.',
};

function plan(main: HTMLElement, state: TrainingState, course: Course, start: (week: number, day: number) => void): void {
  const current = progress(state, Date.now());
  const done = current.week > course.weeks.length;
  const last = Math.min(current.week, course.weeks.length);
  main.append(element('h1', '', 'Trening 25'),
    element('p', '', '18 minut na zadania, 5 na sprawdzenie karty i 2 na rozmowę. Wynik poznasz po oddaniu karty. Przygotuj kartkę i ołówek.'),
    element('h2', '', done ? 'Plan ukończony!' : 'Tydzień ' + current.week + ' z ' + course.weeks.length));
  const count = current.completed.size + ' z ' + course.weeks.length * 5 + ' treningów';
  main.append(element('p', 'k-reminder', count + (done ? '. Wybierz dodatkowe ćwiczenie. Wyniki znajdziesz w panelu rodzica.'
    : current.today ? '. Plan na dziś gotowy. Kolejny trening będzie dodatkowy.' : '. Wybierz dzień. Po przerwie wrócisz do pierwszego otwartego dnia.')));
  const list = element('div', 'k-days');
  function show(week: number) {
    list.replaceChildren();
    course.weeks[week - 1].days.forEach(({ mode, ids }, day) => {
      const completed = current.completed.has((week - 1) * 5 + day);
      const extra = completed || current.today;
      const next = !extra && current.day === day;
      const row = element('section', 'k-day' + (next ? ' k-next' : ''));
      const info = element('div');
      info.append(element('div', 'eyebrow', 'Dzień ' + (day + 1) + ' · ' + ids.length + ' zadań' + (completed ? ' · ✓ gotowe' : '')),
        element('h3', '', modes[mode]), element('p', '', goals[mode]));
      const action = button(extra ? 'Ćwicz dodatkowo' : 'Zacznij', () => start(week, day), next ? 'button primary' : 'button secondary');
      action.setAttribute('aria-label', action.textContent + ' · ' + modes[mode]);
      row.append(info, action); list.append(row);
    });
  }
  if (last > 1) {
    const label = element('label', 'k-field', 'Wybierz tydzień');
    const select = element('select');
    for (let w = last; w >= 1; w--) select.append(new Option('Tydzień ' + w, String(w)));
    select.addEventListener('change', () => show(Number(select.value)));
    label.append(select); main.append(label);
  }
  show(last);
  main.append(list, element('p', 'source-label', 'Zadania autorskie do treningu przed Kangurem. Dwa dni w tygodniu zostaw na odpoczynek.'));
}

export async function mount(app: HTMLElement, sectionNav: () => HTMLElement): Promise<void> {
  const response = await fetch(base + 'kangur25.json');
  if (!response.ok) throw new Error('Brak zestawu');
  const course: Course = await response.json();
  if (course.schema !== 1 || !course.weeks.length || !course.items || !course.version ||
    !course.weeks.every(w => w.days.length === 5 && w.days.every(d => d.ids.every(id => course.items[id]?.id === id))) ||
    !course.reserve.every(id => course.items[id]?.id === id)) throw new Error('Niepełny zestaw');
  const store = new TrainingStore();
  const view = new URLSearchParams(location.search).get('widok');
  let parent = view === 'rodzic' && !store.data.active;
  const route = '?dzial=kangur&tryb=25';
  const main = element('main', 'workspace k25');
  main.id = 'main';
  const header = element('header', 'site-header');
  const home = element('a', 'text-button', '← Wróć do Kangura');
  home.href = '?dzial=kangur';
  const warning = element('p', 'notice');
  warning.setAttribute('role', 'status');
  app.replaceChildren(header, main);
  let wall = Date.now(), mono = performance.now(), visible = !document.hidden;

  function notify() {
    warning.hidden = !store.warning;
    warning.textContent = store.warning;
  }
  function save() {
    const before = store.data;
    store.save();
    if (before !== store.data) draw();
    else notify();
  }
  function changeView(showParent: boolean) {
    parent = showParent;
    history.replaceState(null, '', route + (parent ? '&widok=rodzic' : ''));
    draw();
  }
  function start(week: number, day: number) {
    try {
      begin(course, store.data, week, day, Date.now());
      wall = Date.now(); mono = performance.now();
      save();
    } catch (error) { store.warning = (error as Error).message; }
    changeView(false);
  }
  function erase() {
    confirmAction('Usunąć historię Treningu 25?', 'Usuniesz plan, odpowiedzi i zapisane wyniki arkuszy tylko w Treningu 25. Tej operacji nie można cofnąć.',
      'Usuń historię', () => { store.clear(); changeView(false); });
  }
  function privacy() {
    const panel = element('aside', 'k-privacy');
    panel.append(element('h2', '', 'Historia treningu'),
      element('p', '', 'Plan, odpowiedzi, czasy pracy, powtórki i wyniki arkuszy mogą zostać w tej przeglądarce po zamknięciu karty. Każdy, kto korzysta z tego profilu, może je zobaczyć. Niczego nie wysyłamy.'));
    if (!store.persistent) panel.append(button('Włącz historię w tej przeglądarce', () => { store.save(true); draw(); }, 'button secondary'));
    else panel.append(element('strong', '', 'Historia jest włączona na tym urządzeniu.'));
    if (parent) panel.append(button('Usuń historię treningu', erase, 'text-button'));
    if (parent) main.querySelector('h1')!.after(panel);
    else main.append(panel);
  }

  function run(s: Session, action: (now: number) => void, focus?: string) {
    if (sync() || store.data.active !== s) return;
    action(wall);
    save(); draw(focus);
  }
  function working(s: Session) {
    const row = s.rows[s.index];
    practice(main, s, childView(course.items[row.id]), {
      choose: value => run(s, now => edit(s, value, now), value ? 'k-' + value : 'k-clear'),
      flag: () => run(s, () => { row.flagged = !row.flagged; }, 'k-flag'),
      move: index => run(s, now => visit(s, index, now)),
      diagnostic: () => run(s, now => endDiagnostic(s, now)),
      review: () => run(s, now => enterReview(s, now)),
      finish: () => {
        if (sync()) return;
        confirmAction('Oddać kartę?', 'Puste pola: ' + s.rows.filter(r => !r.choice).length + '. Po oddaniu nie zmienisz już odpowiedzi.',
          'Tak, oddaj kartę', () => run(s, now => submit(store.data, course, now)));
      },
    });
  }
  function draw(focus?: string) {
    document.querySelectorAll('dialog').forEach(d => d.close());
    const state = store.data;
    header.replaceChildren(home, element('span', 'class-label', 'Trening 25 · klasa IV'));
    main.replaceChildren(warning);
    notify();
    if (!store.persistent) main.append(element('p', 'k-storage', 'Historia między dniami jest wyłączona. Zapis działa tylko w tej karcie.'));
    const report = state.reports.find(r => r.id === state.discussion);
    if (store.damaged) main.append(button('Usuń uszkodzony zapis', erase));
    else if (!compatible(state, course)) {
      main.append(element('h1', '', 'Zestaw się zmienił'),
        element('p', '', 'Nie można wznowić próby z innymi zadaniami. Możesz wrócić później lub odrzucić tylko tę próbę.'),
        button('Odrzuć tę próbę', () => confirmAction('Odrzucić próbę?', 'Wcześniejsze wyniki pozostaną w historii.', 'Odrzuć',
          () => { state.active = null; save(); draw(); })));
    } else if (state.active) working(state.active);
    else if (report && !parent) discussion(main, report, course, save, () => { state.discussion = null; save(); changeView(false); });
    else {
      main.prepend(sectionNav());
      header.append(button(parent ? 'Plan tygodnia' : 'Dla rodzica', () => changeView(!parent), 'text-button mode-home'));
      if (parent) parentView(main, state, course, save, () => draw());
      else plan(main, state, course, start);
      privacy();
    }
    clocks(Date.now());
    const target = focus ? document.getElementById(focus) : main.querySelector('h1');
    if (!focus) { window.scrollTo(0,0); if (target) target.tabIndex = -1; }
    target?.focus({ preventScroll: true });
  }
  function clocks(now: number) {
    const s = store.data.active;
    if (s) {
      updateClocks(s, now);
      const row = s.rows[s.index];
      const reminder = document.getElementById('k-suggest');
      if (reminder && !s.diagnosticUntil && s.snapshotAt === null && s.mode !== 'mini' && !row.first && !row.suggested
        && s.visits[s.visits.length - 1].ms >= 60000) {
        reminder.hidden = false;
        row.suggested = true;
        save();
      }
    }
    const timer = document.getElementById('k-discussion');
    if (timer) {
      const report = store.data.reports.find(r => r.id === store.data.discussion);
      if (!report) return;
      const end = report.finishedAt + 120000;
      timer.textContent = now >= end ? 'Podsumowanie' : 'Rozmowa · ' + remaining(end, now);
    }
  }
  function sync(): boolean {
    const now = Date.now(), next = performance.now();
    const s = store.data.active;
    if (visible && s && !store.damaged) accrue(s, wall, next - mono);
    wall = now; mono = next; visible = !document.hidden;
    if (s && !store.damaged && compatible(store.data, course) && advance(store.data, course, now)) {
      save(); draw(); return true;
    }
    clocks(now);
    return false;
  }
  function suspend() {
    if (!sync() && store.data.active && compatible(store.data, course)) save();
  }
  function reload() {
    store.load();
    wall = Date.now(); mono = performance.now(); visible = !document.hidden;
    if (!sync()) draw();
  }
  window.addEventListener('storage', event => { if (event.key === LOCAL) reload(); });
  document.addEventListener('visibilitychange', suspend);
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', event => { if (event.persisted) reload(); });
  setInterval(() => { if (!document.hidden) sync(); }, 250);
  if (view === 'start') history.replaceState(null, '', route);
  if (sync()) return;
  const current = progress(store.data, wall);
  if (view === 'start' && !store.damaged && !store.data.active && !store.data.discussion && current.week <= course.weeks.length) {
    start(current.week, current.day);
  } else draw();
}
