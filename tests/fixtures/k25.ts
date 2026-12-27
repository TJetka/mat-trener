import type { Course, Item, Mode } from '../../src/k25/model.ts';

export function sample(id: string, family = id): Extract<Item, {kind: 'solve'}> {
  const text = (value: string) => [{ type: 'text' as const, text: value }];
  return { id, family, version: 'test', kind: 'solve', points: 3, tag: 'Zliczanie', trap: null,
    stem: text('Ile to dwa razy trzy?'), answer: 'B', solution: '3 + 3 = 6.', check: 'Policz parami.',
    options: { A: text('3'), B: text('6'), C: text('7'), D: text('8'), E: text('9') } };
}

export function fixtureCourse(): Course {
  const items: Record<string, Item> = {};
  const days = (['traps', 'pace', 'judge', 'hard', 'mini'] as Mode[]).map((mode, day) => {
    const ids = Array.from({ length: [8, 10, 6, 5, 8][day] }, (_, i) => {
      const id = mode + i;
      const base = sample(id);
      items[id] = mode === 'judge' ? { ...base, kind: 'judge', claim: 'Dwa razy trzy to sześć.', verdict: 'valid' }
        : { ...base, kind: 'solve',
          points: mode === 'hard' ? 5 : 3, trap: mode === 'traps' && i >= 2 ? 'Próba' : null };
      return id;
    });
    return { mode, ids };
  });
  const reserve = Object.keys(items).map(id => {
    const variant = id + '-b';
    items[variant] = { ...items[id], id: variant };
    return variant;
  });
  return { schema: 1, version: 'demo', items, weeks: [{week: 1, days}], reserve };
}
