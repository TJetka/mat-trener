import test from 'node:test';
import assert from 'node:assert/strict';
import { completeEditions, eligible, startAttempt } from '../../src/domain.ts';
import { includeArchive } from '../../src/paper.ts';
import { fixtureBank } from '../fixtures/bank.ts';
import type { ArchiveYear } from '../../src/types.ts';

function paper(year: number): ArchiveYear {
  return { year, ends: [5, 11, 18, 24], answers: 'ABC'.repeat(8),
    documents: ['M1', 'M2', 'M3', 'M4', 'key'].map(part => ({
      part, year, file: part + '.pdf', sha256: '0'.repeat(64), url: 'https://example.org/' + part + '.pdf',
    })) };
}

test('older Kangur papers join the pool once and retain their page and official answer', () => {
  const local = fixtureBank();
  local.kangurArchive = { version: 'v1', source: '', rules: '', attribution: '', editions: [paper(2011), paper(2024)] };
  const full = includeArchive(local);
  assert.deepEqual(completeEditions(full, 'kangur/maluch').map(e => e.year), [2025, 2024, 2011]);
  assert.equal(eligible(full, 'kangur/maluch').length, 72);
  assert.equal(eligible(local, 'kangur/maluch').length, 48);
  const attempt = startAttempt(full, 'kangur/maluch', { kind: 'year', editionId: 'kangur-2011-arkusz' }, 100);
  assert.equal(attempt.tasks.length, 24);
  assert.equal(attempt.tasks[5].answer, 'C');
  assert.deepEqual(attempt.tasks[5].source.paper, { dokument: 'M2', strony: [1] });
  assert.equal(attempt.tasks[23].source.paper.dokument, 'M4');
  assert.equal(attempt.deadline - attempt.startedAt, 75 * 60 * 1000);
});
