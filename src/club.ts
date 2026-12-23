import { shuffled } from './domain.ts';
import { button, content, element } from './render.ts';
import type { Club, ClubTask, TopicGuide } from './types.ts';

export const CLUB_NAME = 'Kółko XIII';
export const CLUB_SECTION = 'kolko-xiii';

function bookmarkKey(task: ClubTask): string {
  return `${task.series}.${task.number}`;
}

function matchesBookmark(task: ClubTask, key: string | null): boolean {
  return bookmarkKey(task) === key || task.id === key;
}

function choice(labelText: string, values: [string, string][], action: (value: string) => void, buttonText: string) {
  const form = element('form', 'club-choice');
  const label = element('label', 'year-label', labelText);
  const select = element('select');
  for (const [value, name] of values) {
    const option = element('option', '', name); option.value = value; select.append(option);
  }
  label.append(select);
  const start = element('button', 'button primary', buttonText);
  form.append(label, start); form.addEventListener('submit', event => { event.preventDefault(); action(select.value); });
  return form;
}

function renderGuide(name: string, guide: TopicGuide, open: boolean): HTMLElement {
  const panel = element('details', 'topic-guide'); panel.open = open;
  panel.append(element('summary', '', `Wskazówki do tematu „${name}”`), element('p', '', guide.intro));
  for (const [i, example] of guide.examples.entries()) {
    const worked = element('details', 'worked-example');
    const label = guide.examples.length === 1 ? 'Przykład z rozwiązaniem' : `Przykład ${i + 1} z rozwiązaniem`;
    worked.append(element('summary', '', label), element('p', 'example-question', example.question),
      element('p', '', example.solution));
    if (example.grid) {
      const table = element('table', 'example-grid');
      table.createCaption().textContent = example.grid.caption;
      for (const row of example.grid.rows) {
        const tr = table.insertRow();
        for (const value of row) tr.insertCell().textContent = value;
      }
      worked.append(table);
    }
    panel.append(worked);
  }
  return panel;
}

export function renderClub(main: HTMLElement, club: Club, redraw: () => void): void {
  const params = new URLSearchParams(location.search);
  const series = club.series.find(s => String(s.number) === params.get('seria'));
  const topic = params.get('temat') ?? '';
  const ids = (params.get('miks') ?? '').split(',').filter(Boolean);
  const mix = ids.map(id => club.tasks.find(q => matchesBookmark(q, id))).filter((q): q is ClubTask => !!q);
  function open(values: Record<string, string>, replace = false): void {
    const url = new URL(location.href);
    url.search = new URLSearchParams({ dzial: CLUB_SECTION, ...values }).toString(); url.hash = '';
    if (replace) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
    redraw();
  }
  const isMix = mix.length === 8 && ids.length === 8 && new Set(mix.map(q => q.id)).size === 8;
  const filtered = series ? club.tasks.filter(q => q.series === series.number)
    : Object.hasOwn(club.topics, topic) ? club.tasks.filter(q => q.topic === topic) : isMix ? mix : [];
  if (!filtered.length) {
    main.append(element('h1', '', CLUB_NAME),
      element('p', 'intro', `${club.tasks.length} zadań otwartych dla klasy IV. Przygotuj zeszyt na obliczenia i rysunki.`));
    const cards = element('div', 'mode-grid');
    const card = (title: string, detail: string, accent: string) => {
      const section = element('section', 'mode-card ' + accent);
      section.append(element('h2', '', title), element('p', 'card-description', detail)); cards.append(section);
      return section;
    };
    card('Według serii', 'Przejdź przez zadania w kolejności z kółka.', 'green').append(choice('Wybierz serię',
      club.series.map(s => [String(s.number), 'Seria ' + s.number]), seria => open({ seria }), 'Otwórz serię'));
    card('Według tematu', 'Przećwicz ten sam rodzaj zadania na przykładach z różnych serii.', 'blue').append(choice('Wybierz temat',
      Object.entries(club.topics).sort((a, b) => a[1].localeCompare(b[1], 'pl')).map(([id, name]) =>
        [id, name + ' (' + club.tasks.filter(t => t.topic === id).length + ')']), temat => open({ temat }), 'Otwórz temat'));
    card('Miks', 'Osiem różnych zadań wylosowanych ze wszystkich serii.', 'orange')
      .append(button('Wylosuj miks', () => open({ miks: shuffled(club.tasks).slice(0, 8).map(bookmarkKey).join(',') }), 'button primary'));
    main.append(cards);
    return;
  }
  const index = Math.max(0, filtered.findIndex(q => matchesBookmark(q, params.get('zadanie'))));
  const task = filtered[index];
  const title = series ? 'Seria ' + series.number : isMix ? 'Miks' : club.topics[topic];
  const sectionArgs: Record<string, string> = series ? { seria: String(series.number) } : isMix ? { miks: mix.map(bookmarkKey).join(',') } : { temat: topic };
  const jump = (i: number) => open({ ...sectionArgs, zadanie: bookmarkKey(filtered[i]) }, true);
  main.append(button('← Wybór zestawu', () => open({}), 'text-button'),
    element('h1', '', title), element('p', 'source-label', `Zadanie ${index + 1} z ${filtered.length}`));
  const guide = club.guides?.[task.topic];
  if (guide) main.append(renderGuide(club.topics[task.topic], guide, !series && !isMix && index === 0));
  const card = element('article', 'question-card');
  card.append(element('h2', '', `Seria ${task.series} · zadanie ${task.number}`), element('p', 'club-topic', club.topics[task.topic]));
  const stem = element('div', 'question-stem'); stem.append(content(task.stem)); card.append(stem);
  const source = club.series.find(s => s.number === task.series)!;
  card.append(element('p', 'source-label', `Szkolne Koło Matematyczne w Szczecinie · ${source.source}, str. ${task.page}`));
  main.append(card);
  const nav = element('nav', 'test-actions'); nav.setAttribute('aria-label', 'Nawigacja po zestawie');
  const prev = button('← Poprzednie', () => jump(index - 1), 'button secondary'); prev.disabled = index === 0;
  nav.append(prev, index + 1 < filtered.length
    ? button('Następne →', () => jump(index + 1), 'button primary')
    : button('Zakończ zestaw', () => open({}), 'button primary'));
  main.append(nav, choice('Przejdź do zadania', filtered.map((q, i) =>
    [String(i), `${i + 1}. Seria ${q.series}, zadanie ${q.number}`]), v => jump(Number(v)), 'Przejdź'));
  const select = main.querySelector<HTMLSelectElement>('.club-choice select');
  if (select) select.value = String(index);
}
