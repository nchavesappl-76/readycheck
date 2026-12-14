import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Inline, Lozenge, ProgressBar, SectionMessage, Spinner, Stack, Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const load = async () => {
    setBusy(true);
    setError(null);
    try {
      setReport(await invoke('getReadiness'));
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const post = async () => {
    setBusy(true);
    try {
      const r = await invoke('postReport');
      setReport(r);
      setNotice('Checklist posted as a comment.');
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { load(); }, []);

  if (error) {
    return <SectionMessage appearance="error" title="ReadyCheck could not run"><Text>{error}</Text></SectionMessage>;
  }
  if (!report) return <Spinner label="Checking readiness" />;

  if (report.ignored) {
    return <Text>ReadyCheck skips {report.issueType} issues (change this in the project's ReadyCheck settings).</Text>;
  }

  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={report.ready ? 'success' : 'removed'} isBold>
          {report.ready ? 'Ready for sprint' : 'Not ready'}
        </Lozenge>
        <Text>{report.passedCount}/{report.totalCount} checks · {report.score}%</Text>
      </Inline>
      <ProgressBar value={report.score / 100} appearance={report.ready ? 'success' : 'default'} ariaLabel="Readiness score" />
      <Stack space="space.075">
        {report.checks.filter((c) => c.enabled).map((c) => (
          <Box key={c.id}>
            <Text>{c.passed ? '✅' : '❌'} {c.label}</Text>
            {!c.passed && <Text size="small" color="color.text.subtlest">{c.hint}</Text>}
          </Box>
        ))}
      </Stack>
      {notice && <SectionMessage appearance="success"><Text>{notice}</Text></SectionMessage>}
      <Inline space="space.100">
        <Button onClick={load} isDisabled={busy}>Re-check</Button>
        {!report.ready && <Button appearance="primary" onClick={post} isDisabled={busy}>Post checklist as comment</Button>}
      </Inline>
      <Text size="small">Tip: ask the ReadyCheck Coach agent in Rovo to draft the missing acceptance criteria.</Text>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
