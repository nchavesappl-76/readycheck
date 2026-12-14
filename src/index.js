import Resolver from '@forge/resolver';
import { isIssueKey, isProjectKey, summarizeReport, CHECKS } from './readiness.js';
import { checkIssue, scanIssues, postReport, addAcceptanceCriteria } from './service.js';
import { loadConfig, saveConfig } from './config.js';

// ---------- UI resolver (issue panel + project settings page) ----------
const resolver = new Resolver();

resolver.define('getReadiness', async ({ context }) => {
  const key = context.extension?.issue?.key;
  return checkIssue(key);
});

resolver.define('postReport', async ({ context }) => {
  return postReport(context.extension?.issue?.key);
});

resolver.define('getSettings', async ({ context }) => {
  const projectKey = context.extension?.project?.key;
  return { projectKey, checks: CHECKS, config: await loadConfig(projectKey) };
});

resolver.define('saveSettings', async ({ payload, context }) => {
  const projectKey = context.extension?.project?.key;
  return { projectKey, config: await saveConfig(projectKey, payload.config) };
});

export const resolverHandler = resolver.getDefinitions();

// ---------- Rovo actions / MCP tools ----------
// Inputs arrive on the payload. When the agent runs inside a Jira issue, the issue key
// may also arrive in payload.context, so fall back to that.
function issueKeyFrom(payload) {
  const candidates = [
    payload?.issueKey,
    payload?.context?.jira?.issueKey,
    payload?.context?.jira?.issue?.key,
    payload?.context?.issueKey,
  ];
  const key = candidates.find((k) => typeof k === 'string' && k.trim());
  return key ? key.trim().toUpperCase() : null;
}

const fail = (message) => ({ ok: false, message });

async function guarded(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e.status === 404) return fail('Issue or project not found, or you do not have permission to see it.');
    if (e.status === 400) return fail(`Jira rejected the request: ${e.message}`);
    return fail(`ReadyCheck error: ${e.message}`);
  }
}

export async function getIssueReadiness(payload) {
  const key = issueKeyFrom(payload);
  if (!isIssueKey(key || '')) return fail('Give a Jira issue key such as PROJ-123.');
  return guarded(async () => {
    const r = await checkIssue(key);
    return { ok: true, summaryText: summarizeReport(r), report: r };
  });
}

export async function findUnreadyIssues(payload) {
  const projectKey = typeof payload?.projectKey === 'string' ? payload.projectKey.trim().toUpperCase() : '';
  const jql = typeof payload?.jql === 'string' ? payload.jql : '';
  if (!jql.trim() && !isProjectKey(projectKey)) return fail('Give a project key (e.g. PROJ) or a JQL query.');
  return guarded(async () => {
    const res = await scanIssues({ projectKey, jql, maxResults: payload?.maxResults });
    return {
      ok: true,
      jql: res.jql,
      summaryText: `${res.readyCount} of ${res.scanned} issues are ready; ${res.unready.length} still need work.`,
      unready: res.unready.map((r) => ({ key: r.key, summary: r.summary, score: r.score, missing: r.missing })),
    };
  });
}

export async function postReadinessComment(payload) {
  const key = issueKeyFrom(payload);
  if (!isIssueKey(key || '')) return fail('Give a Jira issue key such as PROJ-123.');
  return guarded(async () => {
    const r = await postReport(key);
    return { ok: true, summaryText: `Posted a ReadyCheck comment on ${r.key}. ${summarizeReport(r)}` };
  });
}

export async function addAcceptanceCriteriaAction(payload) {
  const key = issueKeyFrom(payload);
  if (!isIssueKey(key || '')) return fail('Give a Jira issue key such as PROJ-123.');
  if (!payload?.criteria || !String(payload.criteria).trim()) return fail('Give the acceptance criteria text.');
  return guarded(async () => {
    const res = await addAcceptanceCriteria(key, String(payload.criteria));
    return { ok: true, summaryText: `Added ${res.added.length} acceptance criteria to ${res.key}.`, added: res.added };
  });
}

export async function getReadinessRules(payload) {
  const projectKey = typeof payload?.projectKey === 'string' ? payload.projectKey.trim().toUpperCase() : '';
  if (!isProjectKey(projectKey)) return fail('Give a project key such as PROJ.');
  return guarded(async () => {
    const config = await loadConfig(projectKey);
    const rules = CHECKS.filter((c) => config.enabled[c.id]).map((c) =>
      c.id === 'description' ? `Description with at least ${config.minDescriptionWords} words` : `${c.label}: ${c.hint}`);
    return { ok: true, projectKey, rules, skippedIssueTypes: config.ignoredIssueTypes };
  });
}
