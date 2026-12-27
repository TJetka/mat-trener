import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureCourse } from '../fixtures/k25.ts';
import { schedule, progress, selectSlots, suggestedWeek, topics } from '../../src/k25/plan.ts';
import { compatible, decode } from '../../src/k25/store.ts';
import { localDay, childView, emptyState, paperScore, reviewStats } from '../../src/k25/model.ts';
import { accrue, begin, beginTopic, edit, advance, enterReview, submit, visit } from '../../src/k25/session.ts';

test('child projection carries no answer or difficulty, review is a single snapshot', () => {
  const course = fixtureCourse(), state = emptyState();
  assert.deepEqual(Object.keys(childView(course.items.traps0)).sort(), ['kind', 'options', 'stem']);
  const attempt = begin(course, state, 1, 0, 0);
  edit(attempt, 'A', 100);
  edit(attempt, 'B', 200);
  enterReview(attempt, 900000);
  visit(attempt, 0, 920000);
  edit(attempt, 'A', 950000);
  const resumed = structuredClone(state);
  advance(resumed, course, 1090000);
  assert.equal(resumed.active!.deadline - 1090000, 290000);
  assert.equal(resumed.active!.rows[0].before, 'B');
  advance(resumed, course, 1400000);
  submit(resumed, course, 1410000);
  assert.equal(resumed.reports.length, 1);
  assert.equal(resumed.reports[0].finishedAt, 1380000);
  const stats = reviewStats(resumed.reports[0]);
  assert.equal(stats.early, 1);
  assert.equal(stats.losses, 1);
  assert.equal(stats.unseen, 7);
});

test('paper score uses quarters and rejects impossible counts', () => {
  assert.equal(paperScore([1,0,0], [0,0,0]), 465);
  assert.equal(paperScore([0,0,0], [1,0,0]), 468);
  assert.equal(paperScore([1,0,0], [0,0,1]), 445);
  assert.throws(() => paperScore([4,0,0], [5,0,0]));
  assert.throws(() => paperScore([0,0,-1], [0,0,0]));
});

test('review separates corrections, recovered blanks, losses and unvisited tasks', () => {
  const course = fixtureCourse(), state = emptyState();
  const s = begin(course,state,1,0,0);
  edit(s,'A',1);
  visit(s,1,2);
  accrue(s,2,900);
  visit(s,2,1000); edit(s,'B',1001);
  visit(s,3,2000); edit(s,'B',2001);
  visit(s,4,3000);
  enterReview(s,4000);
  accrue(s,4000,100);
  visit(s,0,4100); edit(s,'B',4101);
  visit(s,1,4200); edit(s,'B',4201);
  visit(s,2,4300); edit(s,'A',4301);
  submit(state,course,5000);
  const report = state.reports[0];
  assert.deepEqual(reviewStats(report), { correct:3,early:0,fixes:1,recovered:1,losses:1,net:1,
    unseen:3,skipped:1,returned:1,reachedAll:null,stuck:{index:1,ms:900,result:'po powrocie poprawnie'} });
  assert.equal(report.sheetMs,100);
  assert.equal(report.rows[1].firstMs,900);
  assert.equal(state.blanks.length,4);
  assert.equal(state.queue.length,6);
});

test('one slot for a prior blank, one spaced retry, compatible reserves, no future mini', () => {
  const course = fixtureCourse(), state = emptyState();
  const now = new Date(2026,1,5,12).getTime();
  const s = begin(course,state,1,0,now);
  visit(s,1,now+1); edit(s,'A',now+2);
  submit(state,course,now+3);
  const [traps,pace,,,mini] = course.weeks[0].days;
  const next = selectSlots(course,state,pace,false,now+86400000);
  assert.deepEqual(next[0],{id:traps.ids[0],repeated:true,source:'blind'});
  assert.equal(next.filter(q => q.source !== 'plan').length,1);
  state.reports[0].rows[0].revealed = true;
  const due = now + 86400000 * 2;
  const replaced = selectSlots(course,state,pace,false,due);
  assert.deepEqual(replaced.slice(0,2).map(q => q.source),['variant','retry']);
  assert.deepEqual(replaced.slice(0,2).map(q => q.id),['traps0-b','traps1-b']);
  assert.equal(replaced.filter(q => q.source === 'plan').length,8);
  assert.deepEqual(selectSlots(course,state,mini,false,due).map(q => q.id),mini.ids);
  const extras = selectSlots(course,state,mini,true,due,() => 5);
  assert.ok(extras.every(q => !mini.ids.includes(q.id)));
  const d = begin(course,state,1,1,due);
  edit(d,'B',due+100);
  advance(state,course,due+240000);
  assert.equal(d.index,1);
  edit(d,'B',due+241000);
  visit(d,0,due+242000); edit(d,'A',due+243000);
  submit(state,course,due+250000);
  assert.equal(state.reports[1].rows[0].outcome,'samodzielnie');
  assert.equal(state.queue.find(q => q.family === 'traps1')?.successes,1);
  assert.equal(state.queue.find(q => q.family === 'traps0')?.successes,0);
});

test('retry intervals start on actual completion and restart after self-correction', () => {
  const course = fixtureCourse(), state = emptyState();
  const s = begin(course,state,1,0,0);
  edit(s,'A',1); edit(s,'B',2);
  submit(state,course,3);
  const report = structuredClone(state.reports[0]);
  const row = report.rows[0];
  report.rows = [row];
  row.source = 'retry'; row.first = 'B';
  const scheduled = () => state.queue.filter(q => q.family === row.family);
  assert.equal(scheduled()[0].due,localDay(3,2));
  for (const [i,days] of [7,14,0].entries()) {
    report.finishedAt = new Date(2026,3+i,12,12).getTime();
    schedule(state,report);
    if (days) assert.deepEqual(scheduled(),[{family:row.family,due:localDay(report.finishedAt,days),successes:i+1}]);
    else assert.deepEqual(scheduled(),[]);
  }
  row.first = 'A';
  schedule(state,report);
  assert.deepEqual(scheduled(),[{family:row.family,due:localDay(report.finishedAt,2),successes:0}]);
});

test('one planned day per date, no reset on completion, stale active version is detected', () => {
  const course = fixtureCourse(), state = emptyState();
  let time = new Date(2026,5,1,12).getTime();
  for (const day of [3,0,2,4,1]) {
    const s = begin(course,state,1,day,time);
    assert.equal(s.extra,false);
    assert.ok(compatible(decode(JSON.stringify(state)), course));
    assert.ok(!compatible(state, {...course,version:'changed'}));
    submit(state,course,time+100);
    const extra = begin(course,state,1,4,time+200,() => 10);
    assert.equal(extra.extra,true);
    if (day === 3) assert.ok(extra.rows.every(q => course.reserve.includes(q.id)));
    submit(state,course,time+300);
    time += 86400000;
  }
  assert.equal(progress(state,time).week,2);
  assert.equal(progress(state,time).completed.size,5);
  assert.equal(begin(course,state,1,0,time,() => 1).extra,true);
  assert.throws(() => decode('{"schema":1,"active":{}}'));
});

test('waking past both deadlines does not invent a visit after the diagnostic', () => {
  const course = fixtureCourse(), state = emptyState();
  const s = begin(course,state,1,0,0);
  s.diagnosticUntil = 240000;
  accrue(s,0,350000);
  advance(state,course,1500000);
  assert.equal(s.visits.length,1);
  assert.equal(s.visits[0].ms,240000);
  assert.equal(reviewStats(state.reports[0]).unseen,7);
});

test('any week is selectable on a fresh device and does not credit skipped days', () => {
  const course = fixtureCourse(), state = emptyState();
  course.weeks = Array.from({length:12}, (_,index) => ({...course.weeks[0], week:index+1}));
  assert.equal(suggestedWeek(course,state,0),1);
  assert.throws(() => begin(course,state,13,1,0));
  const s = begin(course,state,10,3,0);
  assert.equal(s.week,10);
  assert.equal(s.extra,false);
  assert.equal(s.mode,'hard');
  submit(state,course,100);
  assert.equal(suggestedWeek(course,state,100),10);
  assert.deepEqual([...progress(state,100).completed],[48]);
  assert.equal(begin(course,state,2,4,86400000).week,2);
});

test('direct topics are isolated reserve sets with typed answers and no plan progress', () => {
  const course = fixtureCourse(), state = emptyState();
  assert.throws(() => beginTopic(course,state,'unknown',0));
  for (const {family, kind} of topics(course)) {
    const s = beginTopic(course,state,family,0);
    assert.ok(s.rows.every(r => r.family === family && course.reserve.includes(r.id)));
    assert.throws(() => beginTopic(course,state,family,1));
    edit(s,kind === 'judge' ? 'A' : 'wrong',5);
    assert.equal(s.rows[0].choice,null);
    edit(s,kind === 'judge' ? 'wrong' : 'A',10);
    assert.equal(decode(JSON.stringify(state)).active?.rows[0].choice,kind === 'judge' ? 'wrong' : 'A');
    submit(state,course,20);
  }
  assert.equal(progress(state,30).completed.size,0);
  assert.equal(progress(state,30).today,false);
  assert.equal(state.queue.length,0);
  assert.ok(decode(JSON.stringify(state)).reports.every(r => r.extra));
});
