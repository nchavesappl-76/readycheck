// Helpers for Atlassian Document Format (ADF), the JSON format Jira uses for rich text.

/** Flatten an ADF document (or plain string) into plain text, one block per line. */
export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');
  const { type, text, content } = node;
  if (type === 'text') return text || '';
  if (type === 'hardBreak') return '\n';
  if (type === 'mention') return node.attrs?.text || '';
  if (type === 'emoji') return node.attrs?.text || node.attrs?.shortName || '';
  if (type === 'inlineCard' || type === 'blockCard') return node.attrs?.url || '';
  const inner = Array.isArray(content) ? content.map(adfToText).join('') : '';
  const blockTypes = new Set([
    'paragraph', 'heading', 'listItem', 'taskItem', 'decisionItem',
    'codeBlock', 'blockquote', 'tableRow', 'panel', 'rule',
  ]);
  if (blockTypes.has(type)) return inner.replace(/\n+$/, '') + '\n';
  return inner;
}

/** Collect heading texts from an ADF document. */
export function adfHeadings(doc) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.type === 'heading') out.push(adfToText(n).trim());
    if (Array.isArray(n.content)) n.content.forEach(walk);
  };
  walk(doc);
  return out;
}

const p = (text, marks) => ({
  type: 'paragraph',
  content: [{ type: 'text', text, ...(marks ? { marks } : {}) }],
});

/** Build the ADF body for the "readiness report" comment. */
export function buildReportComment(report) {
  const status = report.ready ? 'READY for sprint' : 'NOT READY for sprint';
  const failing = report.checks.filter((c) => c.enabled && !c.passed);
  const content = [
    p(`ReadyCheck: ${status} (${report.score}% of checks passed)`, [{ type: 'strong' }]),
  ];
  if (failing.length) {
    content.push(p('Missing before this issue can be planned:'));
    content.push({
      type: 'bulletList',
      content: failing.map((c) => ({
        type: 'listItem',
        content: [p(`${c.label}: ${c.hint}`)],
      })),
    });
  } else {
    content.push(p('All Definition of Ready checks pass.'));
  }
  return { type: 'doc', version: 1, content };
}

/** Append an "Acceptance criteria" section (heading + bullet list) to an ADF description. */
export function appendAcceptanceCriteria(description, criteria) {
  const doc = description && description.type === 'doc'
    ? { ...description, content: [...(description.content || [])] }
    : { type: 'doc', version: 1, content: description ? [p(String(description))] : [] };
  const items = criteria.map((c) => c.trim()).filter(Boolean);
  doc.content.push({
    type: 'heading',
    attrs: { level: 3 },
    content: [{ type: 'text', text: 'Acceptance criteria' }],
  });
  doc.content.push({
    type: 'bulletList',
    content: items.map((t) => ({ type: 'listItem', content: [p(t)] })),
  });
  return doc;
}
