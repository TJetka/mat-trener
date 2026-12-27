import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Select only the compiled bank and images reachable from its published records. */
export function publicationAssets(directory) {
  const raw = readFileSync(resolve(directory, 'bank.json'));
  const bank = JSON.parse(raw.toString('utf8'));
  const files = new Set([...bank.tasks, ...(bank.club?.tasks ?? [])].flatMap(t => [t.stem, ...Object.values(t.options ?? {})]
    .flat().filter(n => n.type === 'image').map(n => n.file)));
  const assets = new Map([['bank.json', raw]]);
  if (bank.kangur25) {
    const training = readFileSync(resolve(directory, 'kangur25.json'));
    const course = JSON.parse(training.toString('utf8'));
    if (course.version !== bank.kangur25 || course.schema !== 1 || course.weeks.length !== 12 || course.status) {
      throw new Error('Unpublished training plan');
    }
    for (const item of Object.values(course.items)) {
      if ('params' in item || 'status' in item || 'value' in item) throw new Error('Draft training item');
      for (const node of [item.stem, ...Object.values(item.options ?? {})].flat()) {
        if (node.type !== 'image') continue;
        if (!/^rysunki\/kangur25\/[0-9a-f]{16}\.svg$/.test(node.file)) throw new Error('Invalid training image');
        files.add(node.file);
      }
    }
    assets.set('kangur25.json', training);
  }
  for (const file of files) {
    if (!/^rysunki\/[a-z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(file)) throw new Error(`Invalid image path: ${file}`);
    assets.set(file, readFileSync(resolve(directory, file)));
  }
  return assets;
}
