import './style.css';
import { base, button, element } from '../render.ts';
import { childView, sessionName, type Course, type Session } from './model.ts';
import { address, byTopic, navigation, plan, type Panel, type Selection, type View } from './panel.ts';
import { progress, suggestedWeek } from './plan.ts';
import { discussion, practice, remaining, updateClocks } from './practice.ts';
import { parentView } from './report.ts';
import { accrue, advance, begin, beginTopic, edit, endDiagnostic, enterReview, submit, visit } from './session.ts';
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

export async function mount(app: HTMLElement, sectionNav: () => HTMLElement): Promise<void> {
  const response = await fetch(base + 'kangur25.json');
  if (!response.ok) throw new Error('Brak zestawu');
  const course: Course = await response.json();
  if (course.schema !== 1 || !course.weeks.length || !course.items || !course.version ||
    !course.weeks.every(w => w.days.length === 5 && w.days.every(d => d.ids.every(id => course.items[id]?.id === id))) ||
    !course.reserve.every(id => course.items[id]?.id === id)) throw new Error('Niepełny zestaw');
  const store = new TrainingStore();
  const panel: Panel = { view: 'plan', week: 1, family: '', open, start };
  const entry = new URLSearchParams(location.search).get('widok');
  function readAddress() {
    const params = new URLSearchParams(location.search);
    const week = Number(params.get('tydzien'));
    const view = params.get('widok');
    panel.view = view === 'rodzic' || view === 'tematy' || view === 'trening' ? view : 'plan';
    panel.week = course.weeks[week - 1] ? week : store.data.active?.week || suggestedWeek(course, store.data, Date.now());
    panel.family = params.get('temat') ?? '';
    if (view === 'start' && (store.data.active || store.data.discussion)) panel.view = 'trening';
  }
  readAddress();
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
  function navigate(view: View, week = panel.week, family = panel.family) {
    panel.view = view;
    panel.week = week;
    panel.family = family;
    const url = address(view, week, family);
    if (url !== location.search) history.pushState(null, '', url);
    draw();
  }
  function open(view: View, week?: number, family?: string) {
    sync();
    if (store.data.active && panel.view === 'trening') save();
    if (view === 'trening') {
      const session = store.data.active ?? store.data.reports.find(r => r.id === store.data.discussion);
      if (!session) return;
      week = session.week || panel.week;
      family = session.mode === 'topic' ? session.rows[0].family : '';
    }
    navigate(view, week, family);
    if (view === 'trening') sync();
    if (week && view === 'plan') main.querySelector<HTMLAnchorElement>('.k-weeks [aria-current]')?.focus();
  }
  function start(choice: Selection) {
    if (sync()) return;
    const state = store.data;
    const previous = state.active;
    function launch() {
      if (sync() || store.data !== state || state.active !== previous) return;
      // Build the replacement first so a failed selection leaves the original attempt intact.
      const next = { ...state, active: null };
      try {
        const now = Date.now();
        const s = 'family' in choice ? beginTopic(course, next, choice.family, now)
          : begin(course, next, choice.week, choice.day, now);
        state.active = s;
        state.discussion = null;
        wall = now; mono = performance.now();
        save();
        if (state === store.data) navigate('trening', s.week || panel.week, 'family' in choice ? choice.family : '');
      } catch (error) { store.warning = (error as Error).message; notify(); }
    }
    if (!previous) launch();
    else confirmAction('Zacząć inny trening?', sessionName(previous) +
      '. Stracisz odpowiedzi z rozpoczętej próby. Nie zaliczymy jej do planu. Wcześniejsze wyniki pozostaną.',
      'Porzuć próbę i zacznij', launch);
  }
  function erase() {
    confirmAction('Usunąć historię Treningu 25?', 'Usuniesz plan, odpowiedzi i zapisane wyniki arkuszy tylko w Treningu 25. Tej operacji nie można cofnąć.',
      'Usuń historię', () => { store.clear(); navigate('plan'); });
  }
  function privacy(isParent: boolean) {
    const panel = element('aside', 'k-privacy');
    panel.append(element('h2', '', 'Historia treningu'),
      element('p', '', 'Plan, odpowiedzi, czasy pracy, powtórki i wyniki arkuszy mogą zostać w tej przeglądarce po zamknięciu karty. Każdy, kto korzysta z tego profilu, może je zobaczyć. Niczego nie wysyłamy.'));
    if (!store.persistent) panel.append(button('Włącz historię w tej przeglądarce', () => { store.save(true); draw(); }, 'button secondary'));
    else panel.append(element('strong', '', 'Historia jest włączona na tym urządzeniu.'));
    if (isParent) panel.append(button('Usuń historię treningu', erase, 'text-button'));
    if (isParent) main.querySelector('h1')!.after(panel);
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
    } else {
      if (panel.view === 'trening' && !state.active && !report) panel.view = panel.family ? 'tematy' : 'plan';
      const url = address(panel.view, panel.week, panel.family);
      if (location.search !== url) history.replaceState(null, '', url);
      main.prepend(navigation(state, panel));
      if (panel.view === 'trening' && state.active) working(state.active);
      else if (panel.view === 'trening' && report) discussion(main, report, course, save, () => {
        state.discussion = null; save();
        navigate(report.mode === 'topic' ? 'tematy' : 'plan');
      });
      else {
        main.prepend(sectionNav());
        if (panel.view === 'rodzic') parentView(main, state, course, save, () => draw());
        else if (panel.view === 'tematy') byTopic(main, course, panel);
        else plan(main, state, course, panel);
        privacy(panel.view === 'rodzic');
      }
    }
    clocks(Date.now());
    const target = focus ? document.getElementById(focus) : main.querySelector('h1');
    if (!focus) { window.scrollTo(0,0); if (target) target.tabIndex = -1; }
    target?.focus({ preventScroll: true });
  }
  function clocks(now: number) {
    const s = store.data.active;
    if (s) {
      const left = document.getElementById('k-left');
      if (left) left.textContent = 'Czas biegnie · do oddania ' + remaining(s.deadline, now);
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
    if (visible && panel.view === 'trening' && s && !store.damaged) accrue(s, wall, next - mono);
    wall = now; mono = next; visible = !document.hidden;
    if (s && !store.damaged && compatible(store.data, course)
      && (panel.view === 'trening' || now >= s.reviewAt) && advance(store.data, course, now)) {
      save(); draw(); return true;
    }
    clocks(now);
    return false;
  }
  function suspend() {
    if (!sync() && panel.view === 'trening' && store.data.active && compatible(store.data, course)) save();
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
  window.addEventListener('popstate', () => {
    if (location.search === address(panel.view,panel.week,panel.family)) return;
    suspend();
    readAddress();
    if (!sync()) draw();
  });
  if (sync()) return;
  if (entry === 'start' && !store.damaged && !store.data.active && !store.data.discussion) {
    const { completed } = progress(store.data, wall);
    const day = course.weeks[panel.week - 1].days.findIndex((_,d) => !completed.has((panel.week - 1) * 5 + d));
    history.replaceState(null, '', address('plan', panel.week, ''));
    if (day >= 0) { start({ week: panel.week, day }); return; }
  }
  draw();
}
