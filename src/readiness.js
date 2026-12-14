// Pure Definition-of-Ready logic. No Forge imports here, so it can be unit-tested with plain Node.
import { adfToText, adfHeadings } from './adf.js';

export const CHECKS = [
  { id: 'summary', label: 'Clear summary', defaultOn: true,
    hint: 'Write a summary of at least 4 words that says what changes, e.g. "Let users reset password by email".' },
  { id: 'description', label: 'Description', defaultOn: true,
    hint: 'Add a description with enough context (who, what, why).' },
  { id: 'acceptance', label: 'Acceptance criteria', defaultOn: true,
    hint: 'Add an "Acceptance criteria" section or Given/When/Then lines.' },
  { id: 'estimate', label: 'Estimate', defaultOn: true,
    hint: 'Set story points or an original time estimate.' },
  { id: 'assignee', label: 'Owner', defaultOn: true,
    hint: 'Assign someone who owns the work.' },
  { id: 'parent', label: 'Linked to epic or parent', defaultOn: true,
    hint: 'Link the issue to an epic or parent so it has a goal.' },
  { id: 'placeholders', label: 'No placeholders', defaultOn: true,
    hint: 'Remove placeholders such as TBD, TODO, ??? or lorem ipsum.' },
  { id: 'labels', label: 'Labels or components', defaultOn: false,
    hint: 'Add at least one label or component.' },
  { id: 'dueDate', label: 'Due date', defaultOn: false,
    hint: 'Set a due date.' },
];

export const DEFAULT_CONFIG = {
  enabled: Object.fromEntries(CHECKS.map((c) => [c.id, c.defaultOn])),
  minDescriptionWords: 15,
  ignoredIssueTypes: ['Epic'],
};

/** Merge a stored (possibly partial or outdated) config over the defaults. */
export function normalizeConfig(stored) {
  const s = stored && typeof stored === 'object' ? stored : {};
  const enabled = { ...DEFAULT_CONFIG.enabled };
  for (const c of CHECKS) {
    if (typeof s.enabled?.[c.id] === 'boolean') enabled[c.id] = s.enabled[c.id];
  }
  const n = Number(s.minDescriptionWords);
  return {
    enabled,
    minDescriptionWords: Number.isFinite(n) && n >= 0 && n <= 500 ? Math.round(n) : DEFAULT_CONFIG.minDescriptionWords,
    ignoredIssueTypes: Array.isArray(s.ignoredIssueTypes)
      ? s.ignoredIssueTypes.filter((t) => typeof t === 'string')
      : [...DEFAULT_CONFIG.ignoredIssueTypes],
  };
}

const PLACEHOLDER_RE = /\b(TBD|TBC|TODO|FIXME|lorem ipsum)\b|\?\?\?/i;
const AC_HEADING_RE = /acceptance criteria|criterios de aceptaci[oó]n|definition of done/i;
const GWT_RE = /^\s*[-*•]?\s*(given|when|then|dado|cuando|entonces)\b/im;

const words = (s) => (s.trim().match(/\S+/g) || []).length;

/**
 * Evaluate one Jira issue (REST v3 shape: { key, fields }) against the config.
 * `storyPointFieldIds` lists custom field ids that hold story points on this site.
 */
export function evaluateIssue(issue, config = DEFAULT_CONFIG, storyPointFieldIds = []) {
  const cfg = normalizeConfig(config);
  const f = issue?.fields || {};
  const summary = String(f.summary || '');
  const descText = adfToText(f.description).trim();
  const headings = adfHeadings(f.description);
  const issueType = f.issuetype?.name || '';

  const hasPoints = storyPointFieldIds.some((id) => typeof f[id] === 'number' && f[id] > 0);
  const hasTime = typeof f.timeoriginalestimate === 'number' && f.timeoriginalestimate > 0;

  const results = {
    summary: words(summary) >= 4 && !PLACEHOLDER_RE.test(summary),
    description: words(descText) >= cfg.minDescriptionWords,
    acceptance: headings.some((h) => AC_HEADING_RE.test(h)) || AC_HEADING_RE.test(descText) || GWT_RE.test(descText),
    estimate: hasPoints || hasTime,
    assignee: Boolean(f.assignee && (f.assignee.accountId || f.assignee.displayName)),
    parent: Boolean(f.parent && f.parent.key),
    placeholders: !PLACEHOLDER_RE.test(`${summary}\n${descText}`),
    labels: (Array.isArray(f.labels) && f.labels.length > 0) || (Array.isArray(f.components) && f.components.length > 0),
    dueDate: Boolean(f.duedate),
  };

  const checks = CHECKS.map((c) => ({
    id: c.id,
    label: c.id === 'description' ? `Description (${cfg.minDescriptionWords}+ words)` : c.label,
    hint: c.hint,
    enabled: cfg.enabled[c.id],
    passed: results[c.id],
  }));
  const active = checks.filter((c) => c.enabled);
  const passed = active.filter((c) => c.passed).length;
  const ignored = cfg.ignoredIssueTypes.includes(issueType);
  const score = active.length ? Math.round((passed / active.length) * 100) : 100;

  return {
    key: issue?.key,
    summary,
    issueType,
    ignored,
    ready: ignored || passed === active.length,
    score,
    passedCount: passed,
    totalCount: active.length,
    missing: active.filter((c) => !c.passed).map((c) => c.label),
    checks,
  };
}

/** Short plain-text version of a report, for Rovo / MCP answers. */
export function summarizeReport(r) {
  if (r.ignored) return `${r.key} is a ${r.issueType}; ReadyCheck skips this issue type.`;
  if (r.ready) return `${r.key} is READY (${r.score}%): all ${r.totalCount} checks pass.`;
  const gaps = r.checks.filter((c) => c.enabled && !c.passed).map((c) => `- ${c.label}: ${c.hint}`).join('\n');
  return `${r.key} is NOT READY (${r.score}%, ${r.passedCount}/${r.totalCount} checks). Missing:\n${gaps}`;
}

/** Validate a Jira issue key like "PROJ-123". */
export function isIssueKey(s) {
  return typeof s === 'string' && /^[A-Z][A-Z0-9_]+-\d+$/.test(s.trim().toUpperCase());
}

/** Validate a Jira project key like "PROJ". */
export function isProjectKey(s) {
  return typeof s === 'string' && /^[A-Z][A-Z0-9_]{0,9}$/.test(s.trim().toUpperCase());
}

/** Split free-text acceptance criteria (newline / semicolon / bullet separated) into items. */
export function splitCriteria(text) {
  return String(text || '')
    .split(/\n|;/)
    .map((s) => s.replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim())
    .filter((s) => s.length > 0)
    .slice(0, 20);
}
