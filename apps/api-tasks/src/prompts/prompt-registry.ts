import { createHash } from 'node:crypto';
import { v1 as router1 } from './router/v1';
import { v1 as seller1 } from './seller-agent/v1';
import { v2 as seller2 } from './seller-agent/v2';
import { v3 as seller3 } from './seller-agent/v3';
import { v4 as seller4 } from './seller-agent/v4';
import { v5 as seller5 } from './seller-agent/v5';
import { v6 as seller6 } from './seller-agent/v6';
import { v7 as seller7 } from './seller-agent/v7';
import { v1 as store1 } from './store-agent/v1';
import { v2 as store2 } from './store-agent/v2';
import { v3 as store3 } from './store-agent/v3';

/** One released text of a prompt. A released version is never edited: a change is a new version. */
export interface PromptVersion {
  /** The date it was released, `YYYY-MM-DD`. */
  released: string;
  /** What changed from the version before, and why. */
  changelog: string;
  /** The prompt. `{{name}}` marks a place filled in at run time (see `renderPrompt`). */
  text: string;
}

export interface PromptFamily {
  /** The version in use unless an environment variable pins another (a rollback needs no deploy). */
  current: string;
  versions: Record<string, PromptVersion>;
}

export type PromptName = 'store_agent' | 'seller_agent' | 'router';

/**
 * Every prompt the system sends to a model, by name and version (ADR-017). The id of the version that
 * answered goes to every audit entry (`promptVersion`) and every model call record, so a result can be traced
 * to the exact text behind it. `prompts.lock.json` holds the hash of each released text; a test fails when a
 * released text changes without a new version.
 */
export const PROMPTS: Record<PromptName, PromptFamily> = {
  store_agent: {
    current: 'v3',
    versions: { v1: store1, v2: store2, v3: store3 },
  },
  seller_agent: {
    current: 'v7',
    versions: {
      v1: seller1,
      v2: seller2,
      v3: seller3,
      v4: seller4,
      v5: seller5,
      v6: seller6,
      v7: seller7,
    },
  },
  router: { current: 'v1', versions: { v1: router1 } },
};

export interface LoadedPrompt {
  name: PromptName;
  version: string;
  /** What the audit log records, such as `store-agent-v1`. */
  id: string;
  text: string;
  /** The first 16 hex digits of the SHA-256 of the text. */
  hash: string;
}

export function promptHash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

export function promptId(name: string, version: string): string {
  return `${name.replace(/_/g, '-')}-${version}`;
}

/**
 * The prompt to use now. `PROMPT_VERSION_<NAME>` (for example `PROMPT_VERSION_STORE_AGENT=v1`) pins a
 * version, which is how a bad release is rolled back without changing the code; an unknown version stops the
 * start-up instead of silently using another.
 */
export function loadPrompt(
  name: PromptName,
  env: NodeJS.ProcessEnv = process.env,
  registry: Record<PromptName, PromptFamily> = PROMPTS,
): LoadedPrompt {
  const family = registry[name];
  const pinned = env[`PROMPT_VERSION_${name.toUpperCase()}`]?.trim();
  const version = pinned || family.current;
  const released = family.versions[version];
  if (!released) {
    throw new Error(`The prompt ${name} has no version ${version}`);
  }
  return {
    name,
    version,
    id: promptId(name, version),
    text: released.text,
    hash: promptHash(released.text),
  };
}

/** Fills the `{{name}}` places of a prompt. A place with no value stops with an error, never an empty hole. */
export function renderPrompt(
  text: string,
  values: Record<string, string>,
): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (!(key in values))
      throw new Error(`The prompt needs a value for ${key}`);
    return values[key];
  });
}
