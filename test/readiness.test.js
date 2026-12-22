import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateIssue, normalizeConfig, DEFAULT_CONFIG, summarizeReport, isIssueKey, isProjectKey, splitCriteria, openBlockers, gateMessage } from '../src/readiness.js';
import { adfToText, buildReportComment, appendAcceptanceCriteria } from '../src/adf.js';

const adf = (...paras) => ({ type: 'doc', version: 1, content: paras });
const para = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const heading = (t) => ({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: t }] });

const goodIssue = {
  key: 'APP-1',
  fields: {
    summary: 'Let users reset their password by email',
    description: adf(
      para('As a user who forgot my password I want a reset link by email so that I can get back into my account without calling support.'),
      heading('Acceptance criteria'),
      { type: 'bulletList', content: [{ type: 'listItem', content: [para('Given a registered email, when I request a reset, then I get a link valid for 30 minutes')] }] },
    ),
    issuetype: { name: 'Story' },
    assignee: { accountId: 'abc', displayName: 'Ana' },
    parent: { key: 'APP-100' },
    customfield_10016: 3,
    project: { key: 'APP' },
  },
};

test('a complete story is ready', () => {
  const r = evaluateIssue(goodIssue, DEFAULT_CONFIG, ['customfield_10016']);
  assert.equal(r.ready, true);
  assert.equal(r.score, 100);
  assert.equal(r.totalCount, 8);
});

test('a bare issue is not ready and lists the gaps', () => {
  const r = evaluateIssue({ key: 'APP-2', fields: { summary: 'Login TBD', issuetype: { name: 'Task' } } }, DEFAULT_CONFIG, []);
  assert.equal(r.ready, false);
  assert.equal(r.score, 13); // only "No open blockers" passes (1 of 8)
  assert.deepEqual(r.missing.sort(), ['Acceptance criteria', 'Clear summary', 'Description (15+ words)', 'Estimate', 'Linked to epic or parent', 'No placeholders', 'Owner'].sort());
  assert.match(summarizeReport(r), /NOT READY/);
});

test('time estimate counts as an estimate; Given/When/Then counts as acceptance criteria', () => {
  const f = { ...goodIssue.fields, customfield_10016: null, timeoriginalestimate: 7200,
    description: adf(para('Context: the checkout page times out for big carts and customers abandon the purchase often on mobile devices.'), para('Given a cart with 50 items when I pay then it completes in under 3 seconds')) };
  const r = evaluateIssue({ key: 'APP-3', fields: f }, DEFAULT_CONFIG, ['customfield_10016']);
  assert.equal(r.checks.find((c) => c.id === 'estimate').passed, true);
  assert.equal(r.checks.find((c) => c.id === 'acceptance').passed, true);
});

test('epics are skipped by default and config toggles work', () => {
  const epic = { key: 'APP-4', fields: { summary: 'x', issuetype: { name: 'Epic' } } };
  assert.equal(evaluateIssue(epic).ignored, true);
  const cfg = normalizeConfig({ enabled: { assignee: false, parent: false, dueDate: true }, minDescriptionWords: '5' });
  assert.equal(cfg.minDescriptionWords, 5);
  const r = evaluateIssue({ ...goodIssue, fields: { ...goodIssue.fields, assignee: null, parent: null } }, cfg, ['customfield_10016']);
  assert.equal(r.checks.find((c) => c.id === 'dueDate').enabled, true);
  assert.deepEqual(r.missing, ['Due date']);
});

test('normalizeConfig survives junk', () => {
  const c = normalizeConfig({ enabled: { summary: 'yes' }, minDescriptionWords: -4, ignoredIssueTypes: 'Epic' });
  assert.equal(c.enabled.summary, true);
  assert.equal(c.minDescriptionWords, 15);
  assert.deepEqual(c.ignoredIssueTypes, ['Epic']);
});

test('ADF helpers', () => {
  assert.equal(adfToText(adf(para('a'), para('b'))), 'a\nb\n');
  const doc = appendAcceptanceCriteria(adf(para('hello')), ['one', 'two']);
  assert.equal(doc.content.length, 3);
  assert.match(adfToText(doc), /Acceptance criteria\none\ntwo/);
  const fromNull = appendAcceptanceCriteria(null, ['x']);
  assert.equal(fromNull.type, 'doc');
  const r = evaluateIssue({ key: 'APP-5', fields: { summary: 'Do it', issuetype: { name: 'Task' } } });
  const comment = buildReportComment(r);
  assert.equal(comment.type, 'doc');
  assert.match(adfToText(comment), /NOT READY/);
});

test('input validation', () => {
  assert.ok(isIssueKey('APP-12'));
  assert.ok(!isIssueKey('drop table'));
  assert.ok(isProjectKey('APP'));
  assert.ok(!isProjectKey('APP" OR 1=1'));
  assert.deepEqual(splitCriteria('- Given a\n2. When b; Then c\n\n'), ['Given a', 'When b', 'Then c']);
});

const link = (key, cat, inward = 'is blocked by') => ({ type: { name: 'Blocks', inward, outward: 'blocks' }, inwardIssue: { key, fields: { status: { statusCategory: { key: cat } } } } });

test('an open "is blocked by" link makes an issue not ready and names the blocker', () => {
  const issue = { ...goodIssue, fields: { ...goodIssue.fields, issuelinks: [link('APP-7', 'indeterminate'), link('APP-8', 'done')] } };
  const r = evaluateIssue(issue, DEFAULT_CONFIG, ['customfield_10016']);
  assert.equal(r.ready, false);
  assert.deepEqual(r.openBlockers, ['APP-7']);
  assert.deepEqual(r.missing, ['No open blockers']);
  assert.match(r.checks.find((c) => c.id === 'blockers').hint, /APP-7/);
  assert.doesNotMatch(r.checks.find((c) => c.id === 'blockers').hint, /APP-8/);
});

test('finished blockers, outward links and unrelated link types do not block', () => {
  const outward = { type: { inward: 'is blocked by', outward: 'blocks' }, outwardIssue: { key: 'APP-9', fields: { status: { statusCategory: { key: 'new' } } } } };
  const issue = { ...goodIssue, fields: { ...goodIssue.fields, issuelinks: [link('APP-8', 'done'), outward, link('APP-10', 'new', 'relates to')] } };
  const r = evaluateIssue(issue, DEFAULT_CONFIG, ['customfield_10016']);
  assert.equal(r.ready, true);
  assert.deepEqual(openBlockers(issue.fields), []);
});

test('the blocker check can be switched off per project', () => {
  const issue = { ...goodIssue, fields: { ...goodIssue.fields, issuelinks: [link('APP-7', 'new')] } };
  const cfg = { ...DEFAULT_CONFIG, enabled: { ...DEFAULT_CONFIG.enabled, blockers: false } };
  assert.equal(evaluateIssue(issue, cfg, ['customfield_10016']).ready, true);
});

test('gate message lists what is missing', () => {
  const r = evaluateIssue({ key: 'APP-2', fields: { summary: 'Login TBD', issuetype: { name: 'Task' } } }, DEFAULT_CONFIG, []);
  const msg = gateMessage(r);
  assert.match(msg, /APP-2 is not ready to start/);
  assert.match(msg, /Acceptance criteria/);
});
