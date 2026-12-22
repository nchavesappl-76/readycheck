// Offline smoke test: bundles src/index.js with @forge/api and @forge/kvs mocked, then calls every Rovo/MCP handler.
// Run: node test/smoke.mjs   (needs esbuild: npm i -D esbuild)
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(os.tmpdir(), 'readycheck-smoke.mjs');
await build({
  entryPoints: [path.join(here, '../src/index.js')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error',
  alias: { '@forge/api': path.join(here, 'mocks/forge-api.js'), '@forge/kvs': path.join(here, 'mocks/forge-kvs.js') },
});
const db = (globalThis.__rcDb ||= { issues: {} });
const calls = (globalThis.__rcCalls ||= []);
const para = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
db.issues['APP-1'] = { key: 'APP-1', fields: { summary: 'Fix login TBD', issuetype: { name: 'Story' }, project: { key: 'APP' }, description: { type: 'doc', version: 1, content: [para('Users cannot log in with SSO on Safari after the last release, and support gets twenty tickets a day about it.')] } } };
db.issues['APP-2'] = { key: 'APP-2', fields: { summary: 'Export invoices as CSV file', issuetype: { name: 'Story' }, project: { key: 'APP' }, assignee: { accountId: 'a' }, parent: { key: 'APP-9' }, customfield_10016: 5, description: { type: 'doc', version: 1, content: [para('Finance needs a CSV export of all invoices for the month so they can import them into the accounting tool without retyping.'), para('Given invoices exist when I click export then a CSV downloads')] } } };

const m = await import(pathToFileURL(out).href);

let r = await m.getIssueReadiness({ issueKey: 'app-1' });
assert.equal(r.ok, true); assert.equal(r.report.ready, false); console.log(r.summaryText, '\n');

r = await m.getIssueReadiness({ context: { jira: { issueKey: 'APP-2' } } });
assert.equal(r.report.ready, true); console.log(r.summaryText, '\n');

r = await m.getIssueReadiness({ issueKey: 'APP-404' });
assert.equal(r.ok, false); console.log(r.message, '\n');

r = await m.getIssueReadiness({ issueKey: 'nonsense' });
assert.equal(r.ok, false);

r = await m.findUnreadyIssues({ projectKey: 'APP' });
assert.equal(r.ok, true); assert.equal(r.unready.length, 1); assert.equal(r.unready[0].key, 'APP-1');
assert.match(decodeURIComponent(calls.at(-1).path), /project = "APP"/);
console.log(r.summaryText, JSON.stringify(r.unready), '\n');

r = await m.findUnreadyIssues({ projectKey: 'APP" OR 1=1' });
assert.equal(r.ok, false);

r = await m.postReadinessComment({ issueKey: 'APP-1' });
assert.equal(r.ok, true); assert.ok(calls.some((c) => c.method === 'POST' && c.path.endsWith('/comment')));
console.log(r.summaryText.split('\n')[0], '\n');

r = await m.addAcceptanceCriteriaAction({ issueKey: 'APP-1', criteria: 'Given SSO user on Safari when they log in then they reach the dashboard\nGiven an expired session when they log in then they see a clear error' });
assert.equal(r.ok, true); assert.equal(r.added.length, 2);
r = await m.getIssueReadiness({ issueKey: 'APP-1' });
assert.equal(r.report.checks.find((c) => c.id === 'acceptance').passed, true);
console.log('After adding criteria:', r.summaryText, '\n');

r = await m.getReadinessRules({ projectKey: 'APP' });
assert.equal(r.ok, true); assert.equal(r.rules.length, 8); console.log(r.rules.join(' | '));



// Workflow validator (Definition of Ready as a gate)
r = await m.readyGate({ issue: { key: 'APP-1' }, transition: { from: { id: '1' }, to: { id: '3' } } });
assert.equal(r.result, false); assert.match(r.errorMessage, /APP-1 is not ready to start/); console.log('gate APP-1:', r.errorMessage, '\n');
r = await m.readyGate({ issue: { key: 'APP-2' } });
assert.equal(r.result, true); console.log('gate APP-2: allowed\n');
r = await m.readyGate({ issue: { key: 'APP-404' } });
assert.equal(r.result, true); console.log('gate APP-404: Jira error -> fails open (allowed)\n');
db.issues['APP-2'].fields.issuelinks = [{ type: { inward: 'is blocked by', outward: 'blocks' }, inwardIssue: { key: 'APP-1', fields: { status: { statusCategory: { key: 'new' } } } } }];
r = await m.readyGate({ issue: { key: 'APP-2' } });
assert.equal(r.result, false); assert.match(r.errorMessage, /No open blockers/); console.log('gate APP-2 with open blocker:', r.errorMessage, '\n');
console.log('Validator checks passed.');
console.log('\nSMOKE TEST PASSED');
