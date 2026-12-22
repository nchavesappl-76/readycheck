// Shared operations used by the UI resolver, the Rovo actions and the MCP tools.
import { evaluateIssue, splitCriteria } from './readiness.js';
import { appendAcceptanceCriteria, buildReportComment } from './adf.js';
import { getIssue, getStoryPointFieldIds, searchIssues, addComment, updateDescription } from './jira.js';
import { loadConfig } from './config.js';

export async function checkIssue(issueKey, { asApp = false } = {}) {
  const issue = await getIssue(issueKey.trim().toUpperCase(), { asApp });
  const config = await loadConfig(issue.fields?.project?.key);
  return evaluateIssue(issue, config, await getStoryPointFieldIds({ asApp }));
}

export function defaultJql(projectKey) {
  return `project = "${projectKey}" AND statusCategory = "To Do" ORDER BY created DESC`;
}

export async function scanIssues({ projectKey, jql, maxResults }) {
  const query = jql && jql.trim() ? jql.trim() : defaultJql(projectKey.trim().toUpperCase());
  const issues = await searchIssues(query, maxResults);
  const sp = await getStoryPointFieldIds();
  const configs = {};
  const reports = [];
  for (const issue of issues) {
    const pk = issue.fields?.project?.key || 'default';
    configs[pk] = configs[pk] || (await loadConfig(pk));
    reports.push(evaluateIssue(issue, configs[pk], sp));
  }
  const active = reports.filter((r) => !r.ignored);
  return {
    jql: query,
    scanned: active.length,
    readyCount: active.filter((r) => r.ready).length,
    unready: active.filter((r) => !r.ready).sort((a, b) => a.score - b.score),
  };
}

export async function postReport(issueKey) {
  const report = await checkIssue(issueKey);
  await addComment(report.key, buildReportComment(report));
  return report;
}

export async function addAcceptanceCriteria(issueKey, criteriaText) {
  const items = splitCriteria(criteriaText);
  if (!items.length) throw new Error('No acceptance criteria given.');
  const issue = await getIssue(issueKey.trim().toUpperCase());
  await updateDescription(issue.key, appendAcceptanceCriteria(issue.fields?.description, items));
  return { key: issue.key, added: items };
}
