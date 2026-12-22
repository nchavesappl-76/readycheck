// Thin wrappers around the Jira Cloud REST API v3, called as the current user
// so ReadyCheck never shows or changes anything the user can't see or edit.
import api, { route } from '@forge/api';

const BASE_FIELDS = [
  'summary', 'description', 'issuetype', 'assignee', 'parent', 'labels',
  'components', 'duedate', 'timeoriginalestimate', 'status', 'project', 'issuelinks',
];

let storyPointCache = null;

async function jiraJson(res) {
  if (!res.ok) {
    const body = await res.text();
    const err = new Error(`Jira API ${res.status}: ${body.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

/** Ids of the custom fields that store story points on this site (names differ by project type). */
export async function getStoryPointFieldIds({ asApp = false } = {}) {
  if (storyPointCache) return storyPointCache;
  const client = asApp ? api.asApp() : api.asUser();
  const fields = await jiraJson(await client.requestJira(route`/rest/api/3/field`));
  storyPointCache = fields
    .filter((f) => /^story point(s| estimate)$/i.test(f.name || ''))
    .map((f) => f.id);
  return storyPointCache;
}

export async function getIssue(issueKey, { asApp = false } = {}) {
  const sp = await getStoryPointFieldIds({ asApp });
  const fields = [...BASE_FIELDS, ...sp].join(',');
  const client = asApp ? api.asApp() : api.asUser();
  return jiraJson(await client.requestJira(route`/rest/api/3/issue/${issueKey}?fields=${fields}`));
}

/** Enhanced JQL search (the /rest/api/3/search/jql endpoint). */
export async function searchIssues(jql, maxResults = 25) {
  const sp = await getStoryPointFieldIds();
  const fields = [...BASE_FIELDS, ...sp].join(',');
  const max = String(Math.min(Math.max(Number(maxResults) || 25, 1), 50));
  const data = await jiraJson(
    await api.asUser().requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&maxResults=${max}`),
  );
  return data.issues || [];
}

export async function addComment(issueKey, adfBody) {
  return jiraJson(
    await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: adfBody }),
    }),
  );
}

export async function updateDescription(issueKey, adfDoc) {
  return jiraJson(
    await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { description: adfDoc } }),
    }),
  );
}
