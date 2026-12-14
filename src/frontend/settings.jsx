import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button, Heading, Inline, Label, SectionMessage, Spinner, Stack, Text, Textfield, Toggle,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [data, setData] = useState(null);
  const [config, setConfig] = useState(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    invoke('getSettings')
      .then((d) => { setData(d); setConfig(d.config); })
      .catch((e) => setError(e.message || String(e)));
  }, []);

  if (error) return <SectionMessage appearance="error" title="Could not load settings"><Text>{error}</Text></SectionMessage>;
  if (!config) return <Spinner label="Loading settings" />;

  const toggle = (id) => {
    setSaved(false);
    setConfig({ ...config, enabled: { ...config.enabled, [id]: !config.enabled[id] } });
  };

  const save = async () => {
    try {
      const res = await invoke('saveSettings', { config });
      setConfig(res.config);
      setSaved(true);
    } catch (e) {
      setError(e.message || String(e));
    }
  };

  return (
    <Stack space="space.200">
      <Heading as="h2">ReadyCheck: Definition of Ready for {data.projectKey}</Heading>
      <Text>Choose which checks an issue must pass before it is "Ready for sprint".</Text>
      <Stack space="space.100">
        {data.checks.map((c) => (
          <Inline key={c.id} space="space.100" alignBlock="center">
            <Toggle id={`t-${c.id}`} isChecked={config.enabled[c.id]} onChange={() => toggle(c.id)} />
            <Label labelFor={`t-${c.id}`}>{c.label}</Label>
          </Inline>
        ))}
      </Stack>
      <Stack space="space.050">
        <Label labelFor="minwords">Minimum words in the description</Label>
        <Textfield id="minwords" type="number" value={String(config.minDescriptionWords)}
          onChange={(e) => { setSaved(false); setConfig({ ...config, minDescriptionWords: e.target.value }); }} />
      </Stack>
      <Stack space="space.050">
        <Label labelFor="ignored">Issue types to skip (comma separated)</Label>
        <Textfield id="ignored" value={config.ignoredIssueTypes.join(', ')}
          onChange={(e) => { setSaved(false); setConfig({ ...config, ignoredIssueTypes: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) }); }} />
      </Stack>
      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" onClick={save}>Save</Button>
        {saved && <Text>Saved.</Text>}
      </Inline>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
