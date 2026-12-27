import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fixtureBank } from '../fixtures/bank.ts';
import type { Bank } from '../../src/types.ts';

const origin = 'http://mat-trener.test';
const base = '/mat-trener/';
const storageKey = 'mat-trener:attempt:v1';
const image = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><rect x="40" y="20" width="120" height="120" fill="#dce7c9" stroke="#176854" stroke-width="3"/><path d="M40 20L160 140M160 20L40 140" stroke="#176854" stroke-width="3"/></svg>';

/** Fulfil every request locally: no HTTP server and no external services. */
async function serve(page: Page, bank: Bank = fixtureBank()): Promise<void> {
  const mime: Record<string, string> = { '.json': 'application/json', '.svg': 'image/svg+xml', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png' };
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) throw new Error(`Unexpected external request: ${url.origin}`);
    if (url.pathname.endsWith('/favicon.ico')) return route.fulfill({ status: 204 });
    if (url.pathname === base + 'bank.json') return route.fulfill({ json: bank });
    if (url.pathname.endsWith('figure.svg')) return route.fulfill({ contentType: 'image/svg+xml', body: image });
    const relative = url.pathname === base ? 'index.html' : url.pathname.slice(base.length);
    const file = resolve('dist', relative);
    if (!file.startsWith(resolve('dist') + '/')) throw new Error('Unsafe asset request');
    await route.fulfill({ body: await readFile(file), contentType: mime[extname(file)] ?? 'application/octet-stream' });
  });
}

test('three modes, keyboard answers, back/change/clear, reload and final review', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await serve(page); await page.goto(origin + base);
  await expect(page.getByRole('heading', { name: 'Krótki trening' })).toBeVisible();
  await page.getByRole('radio', { name: '4 pkt', exact: true }).check();
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await expect(page.getByRole('heading', { name: 'Zadanie 1 z 8' })).toBeVisible();
  await expect(page.getByText('Poprawna odpowiedź z klucza', { exact: true })).toHaveCount(0);
  await page.locator('#answer-A').focus(); await page.keyboard.press('ArrowRight');
  await expect(page.locator('#answer-B')).toBeChecked();
  await page.getByRole('button', { name: 'Następne' }).click();
  await page.getByRole('button', { name: 'Poprzednie' }).click();
  await page.locator('label[for="answer-D"]').click();
  const original = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!), storageKey);
  await page.reload();
  await expect(page.locator('#answer-D')).toBeChecked();
  const restored = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!), storageKey);
  expect(restored.tasks).toEqual(original.tasks); expect(restored.deadline).toBe(original.deadline);
  await page.getByRole('button', { name: 'Wyczyść odpowiedź' }).click();
  await expect(page.locator('input[name="answer"]:checked')).toHaveCount(0);
  await page.locator('label[for="answer-D"]').click();
  await page.getByRole('button', { name: 'Zakończ test', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Liczba pustych odpowiedzi: 7');
  await page.getByRole('button', { name: 'Tak, zakończ test' }).click();
  await expect(page.getByText('1 / 8 poprawnych', { exact: true })).toBeVisible();
  await expect(page.getByText('4 / 32 pkt', { exact: true })).toBeVisible();
  await expect(page.getByText('Poprawna odpowiedź z klucza', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Spróbuj jeszcze raz' }).click();
  await expect(page.getByRole('heading', { name: 'Zadanie 1 z 8' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('360px image answers, zoom, math and result have no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const bank = fixtureBank();
  for (const task of bank.tasks) {
    task.stem = [{ type: 'text', text: 'Która figura ma cztery równe boki? ' }, { type: 'math', text: '\\frac{8}{2}=4', display: false }];
    task.options.C = [{ type: 'image', file: 'rysunki/authored/figure.svg', alt: 'Figura z czterema bokami i dwiema przekątnymi.' }];
  }
  await serve(page, bank); await page.goto(origin + base);
  await page.screenshot({ path: 'test-results/mobile-home.png', fullPage: true });
  await page.getByRole('button', { name: 'Zacznij miks' }).click();
  await expect(page.locator('.katex')).toBeVisible();
  await page.getByRole('button', { name: 'Powiększ rysunek C' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Zamknij rysunek' }).click();
  await page.locator('label[for="answer-C"]').click();
  await page.getByRole('button', { name: 'Następne' }).click();
  await page.getByRole('button', { name: 'Poprzednie' }).click();
  await page.locator('label[for="answer-D"]').click();
  await page.screenshot({ path: 'test-results/mobile-question.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const sizes = await page.locator('.option label').evaluateAll(labels => labels.map(l => l.getBoundingClientRect().height));
  expect(sizes.every(size => size >= 44)).toBe(true);
  await page.getByRole('button', { name: 'Zakończ test', exact: true }).click();
  await page.getByRole('button', { name: 'Tak, zakończ test' }).click();
  await expect(page.getByText('1 / 8 poprawnych', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('expiry during confirmation finalizes once and reload after deadline stays on result', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await serve(page); await page.goto(origin + base);
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await page.clock.fastForward(180_000);
  await expect(page.getByRole('timer')).toHaveText('9:00');
  await page.getByRole('button', { name: 'Zakończ test', exact: true }).click();
  await page.clock.fastForward(541_000);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Czas minął. Sprawdź swoje odpowiedzi.')).toBeVisible();
  const before = await page.evaluate(key => sessionStorage.getItem(key), storageKey);
  await page.reload();
  await expect(page.getByText('Czas minął. Sprawdź swoje odpowiedzi.')).toBeVisible();
  expect(await page.evaluate(key => sessionStorage.getItem(key), storageKey)).toBe(before);
  await expect(page.locator('input[name="answer"]')).toHaveCount(0);
});

test('full-year official ordering, source attribution and blank score', async ({ page }) => {
  await serve(page); await page.goto(origin + base);
  await page.getByLabel('Wybierz rocznik').selectOption('alfik-2024-4-sp-pl');
  await page.getByRole('button', { name: 'Zacznij arkusz' }).click();
  await expect(page.getByRole('heading', { name: 'Zadanie 1 z 30' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText(/7[45]:\d{2}/);
  await page.getByRole('button', { name: 'Zakończ test', exact: true }).click();
  await page.getByRole('button', { name: 'Tak, zakończ test' }).click();
  await expect(page.getByText('30 / 150 pkt', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Oficjalny klucz' })).toHaveAttribute('href', /#page=1$/);
});

test('all historical tasks render exact questions, options and wrong-answer explanations', async ({ page }) => {
  test.setTimeout(180_000);
  const bank = JSON.parse(await readFile('public/bank.json', 'utf8')) as Bank;
  await serve(page, bank); await page.goto(origin + base);
  await page.screenshot({ path: 'test-results/desktop-home.png', fullPage: true });
  for (const edition of bank.editions) {
    if (edition.profileId === 'kangur/maluch') await page.getByRole('link', { name: 'Kangur', exact: true }).click();
    await page.getByLabel('Wybierz rocznik').selectOption(edition.id);
    await page.getByRole('button', { name: 'Zacznij arkusz' }).click();
    const tasks = bank.tasks.filter(t => t.editionId === edition.id).sort((a, b) => a.number - b.number);
    for (const task of tasks) {
      await expect(page.locator('#question-stem .prose')).toHaveText(task.stem.filter(n => n.type === 'text').map(n => n.text));
      for (const letter of ['A', 'B', 'C', 'D', 'E'] as const) {
        await expect(page.locator(`label[for="answer-${letter}"] .prose`)).toHaveText(task.options[letter].filter(n => n.type === 'text').map(n => n.text));
      }
      const images = [task.stem, ...Object.values(task.options)].flat().filter(n => n.type === 'image');
      await expect(page.locator('.task-image')).toHaveCount(images.length);
      if (images.length) await expect.poll(() => page.locator('.task-image').evaluateAll(elements =>
        elements.every(element => (element as HTMLImageElement).naturalWidth > 0))).toBe(true);
      if (!task.awardAll) {
        const wrong = (['A', 'B', 'C', 'D', 'E'] as const).find(letter => !(task.acceptedAnswers ?? [task.answer]).includes(letter))!;
        await page.locator(`#answer-${wrong}`).check();
      }
      await expect(page.locator('.explanation')).toHaveCount(0);
      if (task.number < tasks.length) await page.getByRole('button', { name: 'Następne' }).click();
    }
    await page.getByRole('button', { name: 'Zakończ test', exact: true }).click();
    await page.getByRole('button', { name: 'Tak, zakończ test' }).click();
    for (const task of tasks) {
      await page.getByRole('button', { name: `Zadanie ${task.number}, ${task.awardAll ? 'poprawna' : 'błędna'} odpowiedź`, exact: true }).click();
      if (task.awardAll) await expect(page.locator('.explanation')).toHaveCount(0);
      else await expect(page.locator('.explanation > p').first()).toHaveText(task.explanation!.text);
    }
    await page.getByRole('button', { name: 'Wybierz inny tryb' }).click();
  }
});

test('official key exceptions are reflected in live scores, recovery and review', async ({ page }) => {
  const bank = fixtureBank();
  const tasks = bank.tasks.filter(t => t.editionId === 'alfik-2024-4-sp-pl');
  tasks[0].acceptedAnswers = ['D', 'E'];
  Object.assign(tasks[1], { answer: null, awardAll: true });
  await serve(page, bank); await page.goto(origin + base);
  await page.getByLabel('Wybierz rocznik').selectOption('alfik-2024-4-sp-pl');
  await page.getByRole('button', { name: 'Zacznij arkusz' }).click();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 33 / 150 pkt');
  await page.locator('#answer-E').check();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 36 / 150 pkt');
  await page.reload();
  await expect(page.locator('#answer-E')).toBeChecked();
  await page.getByRole('button', { name: 'Następne' }).click();
  await expect(page.getByText('Zadanie anulowane przez organizatora.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Zakończ test', exact: true }).click();
  await page.getByRole('button', { name: 'Tak, zakończ test' }).click();
  await expect(page.getByRole('heading', { name: 'Zadanie 2 · Anulowane — pełne punkty' })).toBeVisible();
  await expect(page.getByText('36 / 150 pkt', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Zadanie 1, poprawna odpowiedź', exact: true }).click();
  await expect(page.locator('.review-option.correct')).toHaveCount(2);
});

test('archive years, source context and historical diagram options work on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const bank = JSON.parse(await readFile('public/bank.json', 'utf8')) as Bank;
  await serve(page, bank); await page.goto(origin + base);
  await expect(page.getByLabel('Wybierz rocznik').locator('option')).toHaveCount(21);
  await page.getByLabel('Wybierz rocznik').selectOption('alfik-2006-4-sp-pl');
  await page.getByRole('button', { name: 'Zacznij arkusz' }).click();
  await page.getByRole('button', { name: 'Zadanie 7, bez odpowiedzi', exact: true }).click();
  await expect(page.getByText('Alfik 2006 · zadanie 7.', { exact: false })).toBeVisible();
  await expect(page.locator('.task-image')).toHaveCount(6);
  await page.getByRole('button', { name: 'Powiększ rysunek B' }).click();
  await expect(page.getByRole('dialog').locator('img')).toHaveAttribute('alt', 'Kształt B');
  await page.getByRole('button', { name: 'Zamknij rysunek' }).click();
  await page.locator('#answer-B').check();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 33 / 150 pkt');
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/archive-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('running scores, named tags and distinct review outcomes', async ({ page }) => {
  const bank = fixtureBank();
  bank.dictionary.grupy.liczby = { nazwa: 'Liczby i działania', opis: 'Liczby' };
  bank.dictionary.tagi.mnozenie = { nazwa: 'Mnożenie', opis: 'Iloczyny' };
  await serve(page, bank); await page.goto(origin + base);
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await expect(page.getByRole('list', { name: 'Tematy zadania' })).toHaveText('Liczby i działaniaMnożenie');
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 0 / 24 pkt');
  await page.locator('#answer-D').check();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 3 / 24 pkt');
  await page.reload();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 3 / 24 pkt');
  await page.locator('#answer-A').check();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 0 / 24 pkt');
  await page.getByRole('button', { name: 'Wyczyść odpowiedź' }).click();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 0 / 24 pkt');
  await page.locator('#answer-D').check();
  await page.getByRole('button', { name: 'Następne' }).click();
  await page.locator('#answer-A').check();
  await page.getByRole('button', { name: 'Zakończ test', exact: true }).click();
  await page.getByRole('button', { name: 'Tak, zakończ test' }).click();
  const nav = page.getByRole('navigation', { name: 'Przejdź do zadania' });
  await expect(nav.getByRole('button', { name: 'Zadanie 1, poprawna odpowiedź', exact: true })).toHaveClass('correct');
  await expect(nav.getByRole('button', { name: 'Zadanie 2, błędna odpowiedź', exact: true })).toHaveClass('wrong');
  await expect(nav.getByRole('button', { name: 'Zadanie 3, bez odpowiedzi', exact: true })).toHaveClass('blank');
  const colors = await nav.locator('button').evaluateAll(buttons => buttons.slice(0, 3).map(b => getComputedStyle(b).backgroundColor));
  expect(new Set(colors).size).toBe(3);
  await expect(page.locator('.review')).toHaveClass(/review-wrong/);
  await expect(page.getByRole('list', { name: 'Tematy zadania' })).toContainText('Mnożenie');
  await page.screenshot({ path: 'test-results/review-feedback.png', fullPage: true });
});

test('full-year running score includes starting points and penalties', async ({ page }) => {
  await serve(page); await page.goto(origin + base);
  await page.getByLabel('Wybierz rocznik').selectOption('alfik-2024-4-sp-pl');
  await page.getByRole('button', { name: 'Zacznij arkusz' }).click();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 30 / 150 pkt');
  await page.locator('#answer-A').check();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 29,25 / 150 pkt');
  await page.locator('#answer-D').check();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 33 / 150 pkt');
  await page.getByRole('button', { name: 'Wyczyść odpowiedź' }).click();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 30 / 150 pkt');
});

test('mode choice is accessible during a session and confirms abandoning it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await serve(page); await page.goto(origin + base);
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await page.locator('#answer-D').check();
  await page.getByRole('button', { name: '← Wybierz tryb', exact: true }).click();
  await page.getByRole('button', { name: 'Zostań przy zadaniu' }).click();
  await expect(page.locator('#answer-D')).toBeChecked();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 3 / 24 pkt');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: '← Wybierz tryb', exact: true }).click();
  await page.getByRole('button', { name: 'Tak, wybierz tryb' }).click();
  await expect(page.getByRole('heading', { name: 'Krótki trening' })).toBeVisible();
  expect(await page.evaluate(key => sessionStorage.getItem(key), storageKey)).toBeNull();
  await page.getByRole('button', { name: 'Zacznij miks' }).click();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 0 / 31 pkt');
});

test('wrong-answer explanations appear only in review and survive reload on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const bank = fixtureBank();
  for (const task of bank.tasks) task.explanation = { text: 'Dwie pary to 2 + 2 = 4. <b>To zwykły tekst.</b>', author: 'Mat-Trener · opracowanie własne', version: 'fixture-guide' };
  await serve(page, bank); await page.goto(origin + base);
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  await page.locator('#answer-A').check();
  await expect(page.locator('.explanation')).toHaveCount(0);
  await page.getByRole('button', { name: 'Następne' }).click();
  await page.locator('#answer-D').check();
  await page.getByRole('button', { name: 'Zakończ test', exact: true }).click();
  await page.getByRole('button', { name: 'Tak, zakończ test' }).click();
  await expect(page.locator('.explanation')).toHaveCount(0);
  await page.getByRole('button', { name: 'Zadanie 1, błędna odpowiedź', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Jak to rozwiązać?' })).toContainText('2 + 2 = 4');
  await expect(page.locator('.explanation b')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.explanation')).toContainText('<b>To zwykły tekst.</b>');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/mobile-explanation.png', fullPage: true });
  await page.getByRole('button', { name: 'Zadanie 3, bez odpowiedzi', exact: true }).click();
  await expect(page.locator('.explanation')).toHaveCount(0);
});

test('Kółko XIII series, topic and bookmarkable mix on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const bank = JSON.parse(await readFile('public/bank.json', 'utf8')) as Bank;
  await serve(page, bank);
  await page.goto(origin + base + '?dzial=szuman&seria=1&zadanie=szuman-01-02');
  await expect(page.getByRole('heading', { name: 'Seria 1 · zadanie 2' })).toBeVisible();
  const tab = page.getByRole('link', { name: 'Kółko XIII', exact: true });
  await expect(tab).toHaveAttribute('href', '?dzial=kolko-xiii');
  await tab.click();
  await expect(page.getByRole('heading', { name: 'Kółko XIII', exact: true })).toBeVisible();
  await page.getByLabel('Wybierz serię').selectOption('31');
  await page.getByRole('button', { name: 'Otwórz serię' }).click();
  await expect(page.getByRole('heading', { name: 'Seria 31 · zadanie 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Powiększ rysunek' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Zamknij rysunek' }).click();
  await page.getByRole('button', { name: 'Następne' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Seria 31 · zadanie 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Wybór zestawu' }).click();
  await page.getByLabel('Wybierz temat').selectOption('kakuro');
  await page.getByRole('button', { name: 'Otwórz temat' }).click();
  await expect(page.locator('.club-topic')).toHaveText('Kakuro');
  const guide = page.locator('.topic-guide');
  await expect(guide).toHaveAttribute('open', '');
  await expect(guide).toContainText('Wpisuj cyfry od 1 do 9');
  await guide.getByText('Przykład z rozwiązaniem', { exact: true }).click();
  await expect(guide.getByRole('table', { name: 'Wypełnione białe pola' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Następne' }).click();
  await expect(guide).not.toHaveAttribute('open', '');
  await page.getByRole('button', { name: 'Wybór zestawu' }).click();
  await page.getByRole('button', { name: 'Wylosuj miks' }).click();
  const ids = new URL(page.url()).searchParams.get('miks')!.split(',');
  expect(new Set(ids).size).toBe(8);
  expect(ids.every(id => /^\d+\.\d+$/.test(id))).toBe(true);
  const oldIds = ids.map(id => {
    const [series, number] = id.split('.');
    return 'szuman-' + series.padStart(2, '0') + '-' + number.padStart(2, '0');
  });
  await page.goto(origin + base + '?dzial=szuman&miks=' + oldIds.join(',') + '&zadanie=' + oldIds[4]);
  await expect(page.getByText('Zadanie 5 z 8', { exact: true })).toBeVisible();
  const currentTopic = await page.locator('.club-topic').innerText();
  await guide.getByText(`Wskazówki do tematu „${currentTopic}”`, { exact: true }).click();
  await expect(guide.locator('.worked-example').first()).toBeVisible();
  await page.getByLabel('Przejdź do zadania').selectOption('7');
  await page.getByRole('button', { name: 'Przejdź', exact: true }).click();
  await page.reload();
  await expect(page.getByText('Zadanie 8 z 8', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Zakończ zestaw' }).click();
  await expect(page.getByLabel('Wybierz serię')).toBeVisible();
});

test('Kangur tablet practice and split-page archive scoring survive interruption', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  const bank = JSON.parse(await readFile('public/bank.json', 'utf8')) as Bank;
  await serve(page, bank); await page.goto(origin + base + '?dzial=kangur');
  await page.getByRole('button', { name: 'Zacznij miks' }).click();
  await expect(page.getByRole('heading', { name: 'Zadanie 1 z 8' })).toBeVisible();
  let active = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!), storageKey + ':kangur');
  expect(active.tasks.every((t: { id: string }) => t.id.startsWith('kangur-'))).toBe(true);
  await page.getByRole('button', { name: 'Wybierz tryb' }).click();
  await page.getByRole('button', { name: 'Tak, wybierz tryb' }).click();
  await page.getByLabel('Dołącz starsze arkusze').check();
  await page.getByRole('button', { name: 'Zacznij trening' }).click();
  const extended = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!), storageKey + ':kangur');
  expect(extended.mode.includeArchive).toBe(true);
  await page.getByRole('button', { name: 'Wybierz tryb' }).click();
  await page.getByRole('button', { name: 'Tak, wybierz tryb' }).click();
  await page.getByLabel('Wybierz rocznik').selectOption('kangur-2011-arkusz');
  await expect(page.getByRole('link', { name: 'Strona 4' })).toHaveAttribute('href', /m4.jpg$/);
  await page.getByRole('button', { name: 'Zacznij arkusz' }).click();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 24 / 120 pkt');
  await page.locator('#answer-B').check();
  await page.reload();
  await expect(page.locator('#live-score')).toHaveText('Twój wynik: 23,25 / 120 pkt');
  await expect(page.locator('#answer-B')).toBeChecked();
  await page.getByRole('button', { name: 'Zadanie 24, bez odpowiedzi', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Otwórz stronę z zadaniem' })).toHaveAttribute('href', /m4.jpg/);
  await page.route('https://kangur-krakow.pl/**/*m4.jpg', route => route.fulfill({ contentType: 'image/svg+xml', body: image }));
  await page.getByText('Pokaż arkusz tutaj', { exact: true }).click();
  await expect(page.getByRole('img', { name: 'Maluch 2011 · strona z zadaniem 24' })).toBeVisible();
  active = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!), storageKey + ':kangur');
  expect(active.tasks).toHaveLength(24);
  await page.getByRole('button', { name: 'Zakończ test', exact: true }).click();
  await page.getByRole('button', { name: 'Tak, zakończ test' }).click();
  await expect(page.getByText('23,25 / 120 pkt', { exact: true })).toBeVisible();
});

const k25 = origin + base + '?dzial=kangur&tryb=25';
const kTab = 'mat-trener:k25:active:v1';
const kLocal = 'mat-trener:k25:history:v1';
async function training(page: Page) {
  await serve(page, JSON.parse(await readFile('dist/bank.json','utf8')));
  await page.clock.install({ time: new Date('2026-12-17T10:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-17T10:00:01Z'));
}

test('Trening 25 · phone, separate bank, keyboard, zoom, blind review and timed finish exactly once', async ({page}) => {
  await page.setViewportSize({width:360,height:800});
  await training(page);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin + base + '?dzial=kangur');
  await expect(page.getByText('Trening 25', {exact:true})).toBeVisible();
  await page.evaluate(keys => keys.forEach(k => sessionStorage.setItem(k, 'preserve')), [storageKey,storageKey + ':kangur']);
  await page.getByRole('link', {name:'Zacznij', exact:true}).click();
  await expect(page.locator('h1')).toHaveText('Zadanie 1 z 8');
  await expect(page.getByRole('radio')).toHaveCount(5);
  await page.getByRole('button',{name:/Powiększ rysunek/}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#k-A').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#k-B')).toBeChecked();
  await page.locator('#k-flag').click();
  await page.getByRole('button',{name:'Następne →'}).click();
  await page.getByRole('button',{name:'← Poprzednie'}).click();
  await expect(page.locator('#k-flag')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.correct,.wrong,.live-score,.k-answer')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({path:'test-results/trening-phone.png',fullPage:true});
  await page.clock.fastForward(1079000);
  await page.reload();
  await expect(page.locator('#k-B')).toBeChecked();
  await expect(page.locator('#k-timer')).toContainText('Rozwiązywanie · 0:01');
  await page.clock.fastForward(2000);
  await page.reload();
  await expect(page.locator('#k-timer')).toContainText('Do oddania 4:59');
  await expect(page.locator('h1')).toHaveText('Sprawdź kartę');
  await page.getByRole('button',{name:'Oddaj kartę'}).click();
  await expect(page.getByRole('dialog')).toContainText('Puste pola: 7');
  await page.clock.fastForward(300000);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveText('Porozmawiajmy');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Porozmawiajmy');
  await page.locator('.k-report summary').nth(1).click();
  await expect(page.locator('.k-report').nth(1)).toContainText('Pokaż rozwiązanie');
  await expect(page.locator('.k-answer strong')).toHaveCount(0);
  await page.locator('.k-report').nth(1).getByRole('button',{name:'Pokaż rozwiązanie'}).click();
  const saved = await page.evaluate(([key,local,legacy]) => ({
    data: JSON.parse(sessionStorage.getItem(key)!), local:localStorage.getItem(local),
    a:sessionStorage.getItem(legacy), k:sessionStorage.getItem(legacy+':kangur'),
  }),[kTab,kLocal,storageKey]);
  expect(saved.data.reports).toHaveLength(1);
  expect(saved.data.reports[0].rows[1].revealed).toBe(true);
  expect([saved.a,saved.k,saved.local]).toEqual(['preserve','preserve',null]);
  expect(errors).toEqual([]);
});

test('Trening 25 · tablet plan, opt-in, judge, manual submission, paper, export and isolated reset', async ({page}) => {
  await page.setViewportSize({width:768,height:960});
  await training(page);
  await page.goto(k25);
  await expect(page.locator('.k-day')).toHaveCount(5);
  await page.getByRole('button',{name:/Włącz historię/}).click();
  await page.reload();
  await expect(page.getByText(/Historia jest włączona/)).toBeVisible();
  await page.screenshot({path:'test-results/trening-plan.png',fullPage:true});
  await page.getByRole('button',{name:/Zacznij · Zostań sędzią/}).click();
  await expect(page.getByRole('radio')).toHaveCount(3);
  await page.locator('label[for=k-lucky]').click();
  await page.getByRole('link',{name:/Wróć do Kangura/}).click();
  await page.getByRole('link',{name:'Wznów trening'}).click();
  await expect(page.locator('#k-lucky')).toBeChecked();
  await page.getByRole('button',{name:/Przejdź do sprawdzania/}).click();
  await page.getByRole('button',{name:/Zadanie 1,/}).click();
  await page.locator('label[for=k-wrong]').click();
  await page.getByRole('button',{name:'Wróć do karty'}).click();
  await page.getByRole('button',{name:'Oddaj kartę'}).click();
  await page.getByRole('button',{name:'Tak, oddaj kartę'}).click();
  await page.getByRole('button',{name:'Zakończ podsumowanie'}).click();
  await expect(page.getByRole('button',{name:/Ćwicz dodatkowo/})).toHaveCount(5);
  await page.getByRole('button',{name:'Dla rodzica'}).click();
  await expect(page.getByText(/Wszystkie oceny w planie: 6/)).toBeVisible();
  await page.getByText('Dodaj pełny arkusz').click();
  await page.getByLabel('Błędne').first().fill('1');
  await expect(page.locator('output')).toHaveText('116,25 / 120 pkt');
  await page.getByLabel('Puste').first().fill('8');
  await expect(page.getByRole('button',{name:'Zapisz arkusz'})).toBeDisabled();
  await page.getByLabel('Błędne').first().fill('0');
  await page.getByLabel('Puste').first().fill('1');
  await expect(page.locator('output')).toHaveText('117 / 120 pkt');
  await page.getByRole('button',{name:'Zapisz arkusz'}).click();
  await expect(page.getByText('23/24')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
  const download = page.waitForEvent('download');
  await page.getByRole('button',{name:/Pobierz historię/}).click();
  expect((await download).suggestedFilename()).toBe('trening-25.csv');
  await page.getByRole('button',{name:'Usuń historię treningu'}).click();
  await page.getByRole('button',{name:'Anuluj'}).click();
  const record = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!),kLocal);
  expect(record.reports[0].rows[0]).toMatchObject({first:'lucky',before:'lucky',choice:'wrong'});
  expect(record.papers).toHaveLength(1);
  await page.getByRole('button',{name:'Usuń historię treningu'}).click();
  await page.getByRole('button',{name:'Usuń historię',exact:true}).click();
  expect(await page.evaluate(key => localStorage.getItem(key),kLocal)).toBeNull();
});

test('Trening 25 · concurrent tabs share one report, incompatible and damaged saves need a decision', async ({page,context}) => {
  await training(page);
  await page.goto(k25);
  await page.getByRole('button',{name:/Włącz historię/}).click();
  await page.getByRole('button',{name:'Zacznij · Minikonkurs'}).click();
  const second = await context.newPage();
  await training(second);
  await second.goto(k25);
  await expect(second.locator('.k-day')).toHaveCount(5);
  await second.getByRole('button',{name:'Wznów trening'}).click();
  await expect(second.getByRole('radio')).toHaveCount(5);
  await page.locator('label[for=k-B]').click();
  await expect(second.locator('#k-B')).toBeChecked();
  await second.clock.fastForward(1400000);
  await expect(second.locator('h1')).toHaveText('Porozmawiajmy');
  await expect(page.locator('h1')).toHaveText('Porozmawiajmy');
  await second.close();
  await page.getByRole('button',{name:'Zakończ podsumowanie'}).click();
  await page.getByRole('button',{name:/Ćwicz dodatkowo · Minikonkurs/}).click();
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.active.bankVersion = 'old';
    localStorage.setItem(key,JSON.stringify(data));
  },kLocal);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Zestaw się zmienił');
  await page.getByRole('button',{name:'Odrzuć tę próbę'}).click();
  await page.getByRole('button',{name:'Odrzuć',exact:true}).click();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).reports.length,kLocal)).toBe(1);
  await page.evaluate(key => localStorage.setItem(key,'broken'),kLocal);
  await page.reload();
  await expect(page.getByRole('button',{name:'Usuń uszkodzony zapis'})).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key),kLocal)).toBe('broken');
});

test('Trening 25 · panel is accessible mid-attempt, week links work without history and switching is explicit', async ({page}) => {
  await page.setViewportSize({width:360,height:800});
  await training(page);
  await page.goto(origin + base + '?dzial=kangur');
  await page.screenshot({path:'test-results/kangur-entry.png'});
  await page.getByRole('link',{name:/Trening 25 · wybierz tydzień/}).click();
  await expect(page.locator('.k-weeks a')).toHaveCount(12);
  await page.getByRole('link',{name:/Tydzień 9,/}).click();
  const url = page.url();
  expect(url).toContain('tydzien=9');
  await page.getByRole('button',{name:'Kopiuj link do tygodnia'}).click();
  await expect(page.getByLabel('Adres do skopiowania')).toHaveValue(url);
  await page.screenshot({path:'test-results/kangur-week.png',fullPage:true});
  await page.getByRole('button',{name:'Zacznij · Trudne zadania'}).click();
  await page.locator('label[for=k-B]').click();
  const active = () => page.evaluate(k => JSON.parse(sessionStorage.getItem(k)!).active,kTab);
  const started = await active();
  expect(started).toMatchObject({week:9,mode:'hard',extra:false});
  await page.getByRole('link',{name:/Wróć do Kangura/}).click();
  await page.getByRole('link',{name:'Plan tygodnia'}).click();
  await expect(page.locator('h2').first()).toHaveText('Tydzień 9 z 12');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.clock.fastForward(60000);
  await page.getByRole('button',{name:'Dla rodzica'}).click();
  await expect(page.locator('h1')).toHaveText('Dla rodzica');
  await page.getByRole('button',{name:'Wznów trening'}).click();
  await expect(page.locator('#k-B')).toBeChecked();
  await expect(page.locator('#k-timer')).toContainText('Do oddania 22:00');
  expect((await active()).visits).toEqual(started.visits);
  await page.getByRole('button',{name:'Plan tygodnia'}).click();
  await page.getByRole('link',{name:/Tydzień 12,/}).click();
  await page.getByRole('button',{name:'Zacznij · Minikonkurs'}).click();
  await page.getByRole('button',{name:'Anuluj'}).click();
  expect((await active()).id).toBe(started.id);
  await page.getByRole('button',{name:'Zacznij · Minikonkurs'}).click();
  await page.getByRole('button',{name:'Porzuć próbę i zacznij'}).click();
  expect(await active()).toMatchObject({week:12,mode:'mini',extra:false});
  await page.getByRole('button',{name:'Plan tygodnia'}).click();
  await page.evaluate(k=>sessionStorage.removeItem(k),kTab);
  await page.goto(url);
  await expect(page.getByRole('heading',{name:'Tydzień 9 z 12'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('Trening 25 · topic bookmarks, keyboard, back navigation and separate result', async ({page}) => {
  await training(page);
  await page.setViewportSize({width:768,height:960});
  await page.goto(k25);
  await page.getByRole('button',{name:'Według tematu'}).click();
  await expect(page.locator('.k-topics a')).toHaveCount(52);
  await page.getByRole('link',{name:'Zegar',exact:true}).press('Enter');
  await expect(page.locator('.k-day h2')).toHaveText('Zegar');
  await page.screenshot({path:'test-results/kangur-topics.png'});
  await page.reload();
  await page.getByRole('button',{name:'Zacznij ćwiczenie'}).click();
  await expect(page.getByRole('radio')).toHaveCount(5);
  await page.goBack();
  await expect(page.locator('.k-day h2')).toHaveText('Zegar');
  await page.getByRole('link',{name:'Przerwy',exact:true}).click();
  await page.getByRole('button',{name:'Zacznij ćwiczenie'}).click();
  await page.getByRole('button',{name:'Porzuć próbę i zacznij'}).click();
  await expect(page.getByRole('radio')).toHaveCount(3);
  await page.locator('label[for=k-lucky]').click();
  await page.reload();
  await expect(page.locator('#k-lucky')).toBeChecked();
  await page.getByRole('button',{name:'Plan tygodnia'}).click();
  await page.clock.fastForward(1400000);
  await expect(page.locator('.k-days')).toBeVisible();
  await page.getByRole('button',{name:'Zobacz podsumowanie'}).click();
  await page.getByRole('button',{name:'Zakończ podsumowanie'}).click();
  await expect(page.locator('.k-day h2')).toHaveText('Przerwy');
  await page.getByRole('button',{name:'Dla rodzica'}).click();
  await expect(page.locator('summary').filter({hasText:'Sędzia · Przerwy'})).toHaveCount(1);
});
