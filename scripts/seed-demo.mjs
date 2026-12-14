// Creates demo issues in YOUR Jira project so the demo video has realistic data.
// Usage (Node 20+):
//   JIRA_SITE=yoursite.atlassian.net JIRA_EMAIL=you@example.com JIRA_API_TOKEN=xxxx PROJECT_KEY=APP node scripts/seed-demo.mjs
// The API token comes from https://id.atlassian.com/manage-profile/security/api-tokens (the same one you use for forge login).
const { JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN, PROJECT_KEY = 'APP' } = process.env;
if (!JIRA_SITE || !JIRA_EMAIL || !JIRA_API_TOKEN) {
  console.error('Set JIRA_SITE, JIRA_EMAIL and JIRA_API_TOKEN (and optionally PROJECT_KEY).');
  process.exit(1);
}
const base = `https://${JIRA_SITE.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
const auth = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');

async function jira(path, opts = {}) {
  const res = await fetch(base + path, {
    ...opts,
    headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${path} -> ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

const para = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const doc = (...c) => ({ type: 'doc', version: 1, content: c });
const h3 = (t) => ({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: t }] });
const bullets = (...items) => ({ type: 'bulletList', content: items.map((t) => ({ type: 'listItem', content: [para(t)] })) });

const me = await jira('/rest/api/3/myself');
const project = await jira(`/rest/api/3/project/${PROJECT_KEY}`);
const types = (project.issueTypes || []).map((t) => t.name);
const pick = (...names) => names.find((n) => types.includes(n));
const storyType = pick('Story', 'Task');
const epicType = pick('Epic');
const fields = await jira('/rest/api/3/field');
const spField = fields.find((f) => /^story point(s| estimate)$/i.test(f.name || ''))?.id;
console.log(`Project ${PROJECT_KEY}: types=${types.join(', ')}; story points field=${spField || 'none'}`);

async function create(f, optional = {}) {
  const body = { fields: { project: { key: PROJECT_KEY }, ...f, ...optional } };
  try {
    return await jira('/rest/api/3/issue', { method: 'POST', body: JSON.stringify(body) });
  } catch (e) {
    if (!Object.keys(optional).length) throw e;
    console.warn(`  (retrying "${f.summary}" without optional fields: ${e.message.slice(0, 120)})`);
    return jira('/rest/api/3/issue', { method: 'POST', body: JSON.stringify({ fields: { project: { key: PROJECT_KEY }, ...f } }) });
  }
}

let epicKey = null;
if (epicType) {
  const epic = await create({ summary: 'Self-service account recovery', issuetype: { name: epicType } });
  epicKey = epic.key;
  console.log('Epic', epicKey);
}
const sp = (n) => (spField ? { [spField]: n } : { timetracking: { originalEstimate: `${n}h` } });
const owner = { assignee: { accountId: me.accountId } };
const parent = epicKey ? { parent: { key: epicKey } } : {};

const demo = [
  // 1. Fully ready
  [{ summary: 'Let users reset their password by email', issuetype: { name: storyType },
     description: doc(para('As a user who forgot my password, I want a reset link by email so I can get back into my account without contacting support.'),
       h3('Acceptance criteria'),
       bullets('Given a registered email, when I request a reset, then I receive a link within 1 minute',
               'Given a reset link older than 30 minutes, when I open it, then I see an "expired" message',
               'Given a new valid password, when I submit it, then I am logged in')) },
   { ...owner, ...parent, ...sp(3) }],
  // 2. Missing acceptance criteria + estimate
  [{ summary: 'Add two-factor authentication with an authenticator app', issuetype: { name: storyType },
     description: doc(para('Security review asked for 2FA on all admin accounts. Admins should be able to enroll with Google Authenticator or similar apps and use backup codes.')) },
   { ...owner, ...parent }],
  // 3. Vague, placeholders everywhere
  [{ summary: 'Login stuff TBD', issuetype: { name: storyType }, description: doc(para('TODO')) }, {}],
  // 4. Good text but no owner / parent
  [{ summary: 'Show last login time on the profile page', issuetype: { name: storyType },
     description: doc(para('Users want to spot suspicious access. Show the date, time and approximate city of the last three logins on the profile page.'),
       para('Given I open my profile, when the page loads, then I see my last three logins')) },
   { ...sp(2) }],
  // 5. Almost ready: only missing estimate
  [{ summary: 'Lock the account after five failed login attempts', issuetype: { name: storyType },
     description: doc(para('To stop brute-force attacks, lock an account for 15 minutes after five failed password attempts in a row and email the owner.'),
       h3('Acceptance criteria'), bullets('Given 5 failed attempts, when I try again, then I see a lock message for 15 minutes', 'Given a lock, then the owner gets an email')) },
   { ...owner, ...parent }],
];

for (const [f, optional] of demo) {
  const r = await create(f, optional);
  console.log('Created', r.key, '-', f.summary);
}
console.log('\nDone. Open any of these issues: the ReadyCheck panel shows its readiness.');
