import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/ui.jsx', import.meta.url), 'utf8');
const start = source.indexOf('function GanttView(');
const end = source.indexOf('\nfunction ', start + 10);
assert.notEqual(start, -1, 'GanttView component must exist');
assert.notEqual(end, -1, 'GanttView component must have a bounded function body');
const gantt = source.slice(start, end);
const calendarCall = source.match(/<CalendarView[\\s\\S]*?\\/>/)?.[0] ?? '';
const ganttCall = source.match(/<GanttView[\\s\\S]*?\\/>/)?.[0] ?? '';

test('Gantt receives milestone records and filters them by selected project', () => {
  assert.match(gantt, /milestones/);
  assert.match(gantt, /visibleMilestones=milestones\.filter/);
  assert.match(gantt, /projectFilter==='all'\|\|m\.project_id===projectFilter/);
  assert.match(gantt, /m\.due_date/);
});

test('milestones are represented as dated timeline rows alongside tasks', () => {
  assert.match(gantt, /milestoneItems=visibleMilestones\.map/);
  assert.match(gantt, /const items=\[\.\.\.taskItems,\.\.\.milestoneItems\]/);
  assert.match(gantt, /type:'milestone'/);
  assert.match(gantt, /gantt-milestone-row/);
});

test('milestone status classes include upcoming, in-progress, completed and late states', () => {
  assert.match(gantt, /m\.status\|\|'upcoming'/);
  assert.match(gantt, /!\['completed','missed'\]\.includes\(m\.status\)/);
  assert.match(gantt, /'gantt-milestone-marker '\+\(late\?'late':m\.status\|\|'upcoming'\)/);
});

test('milestone label and marker both route to the edit callback', () => {
  assert.ok((gantt.match(/onClick=\{\(\)=>onEditMilestone\(m\)\}/g) ?? []).length >= 2);
  assert.match(ganttCall, /onEditMilestone=\{m=>\{setEditingMilestone\(m\);setModal\('milestone'\)\}\}/);
  assert.match(calendarCall, /onMilestone=\{m=>\{setEditingMilestone\(m\);setModal\('milestone'\)\}\}/);
});

test('task bars and dependency controls remain available', () => {
  assert.match(gantt, /gantt-bar/);
  assert.match(gantt, /onEditTask\(task\)/);
  assert.match(gantt, /onAddDependency/);
  assert.match(gantt, /onRemoveDependency/);
});

test('timeline keeps week, month and quarter range controls', () => {
  assert.match(gantt, /\['week','Week'\]/);
  assert.match(gantt, /\['month','Month'\]/);
  assert.match(gantt, /\['quarter','Quarter'\]/);
});
