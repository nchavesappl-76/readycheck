// Minimal stand-in for @forge/api used by the offline smoke test.
export const calls = (globalThis.__rcCalls ||= []);
export const db = (globalThis.__rcDb ||= { issues: {} });
export function route(strings, ...vals) {
  return strings.reduce((s, str, i) => s + str + (i < vals.length ? encodeURIComponent(vals[i]) : ''), '');
}
const json = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
async function requestJira(path, opts = {}) {
  calls.push({ path, method: opts.method || 'GET', body: opts.body });
  const url = new URL('https://x' + path);
  if (url.pathname === '/rest/api/3/field') return json(200, [{ id: 'customfield_10016', name: 'Story point estimate' }, { id: 'x', name: 'Other' }]);
  const m = url.pathname.match(/^\/rest\/api\/3\/issue\/([^/]+)(\/comment)?$/);
  if (m) {
    const issue = db.issues[decodeURIComponent(m[1])];
    if (!issue) return json(404, { errorMessages: ['Issue does not exist'] });
    if (m[2]) return json(201, { id: '1' });
    if ((opts.method || 'GET') === 'PUT') { issue.fields.description = JSON.parse(opts.body).fields.description; return json(204, null); }
    return json(200, issue);
  }
  if (url.pathname === '/rest/api/3/search/jql') return json(200, { issues: Object.values(db.issues) });
  return json(404, {});
}
const api = { asUser: () => ({ requestJira }), asApp: () => ({ requestJira }) };
export default api;
