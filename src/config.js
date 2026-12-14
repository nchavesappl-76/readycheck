// Per-project Definition of Ready settings, stored in Forge key-value storage.
import { kvs } from '@forge/kvs';
import { normalizeConfig } from './readiness.js';

const keyFor = (projectKey) => `dor-config:${String(projectKey || 'default').toUpperCase()}`;

export async function loadConfig(projectKey) {
  return normalizeConfig(await kvs.get(keyFor(projectKey)));
}

export async function saveConfig(projectKey, config) {
  const clean = normalizeConfig(config);
  await kvs.set(keyFor(projectKey), clean);
  return clean;
}
