import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SELLER_AGENT } from '../agents/seller/seller-agent';
import { STORE_AGENT } from '../agents/store/store-agent';
import { ROUTER_PROMPT_VERSION } from '../agents/router/intent-router';
import {
  loadPrompt,
  PROMPTS,
  PromptFamily,
  promptHash,
  promptId,
  renderPrompt,
} from './prompt-registry';

const LOCK = join(__dirname, 'prompts.lock.json');

type Lock = Record<string, Record<string, string>>;

/** The hash of every released text, by prompt name and version. */
function current(): Lock {
  return Object.fromEntries(
    Object.entries(PROMPTS).map(([name, family]) => [
      name,
      Object.fromEntries(
        Object.entries(family.versions).map(([version, v]) => [
          version,
          promptHash(v.text),
        ]),
      ),
    ]),
  );
}

describe('the released prompts are frozen', () => {
  // `UPDATE_PROMPT_LOCK=1 pnpm --filter @orbit/api-tasks test prompts` records a NEW version in the lock.
  if (process.env['UPDATE_PROMPT_LOCK']) {
    it('writes the lock', () => {
      const lock = current();
      writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
      expect(existsSync(LOCK)).toBe(true);
    });
    return;
  }

  const lock = JSON.parse(readFileSync(LOCK, 'utf8')) as Lock;

  it('has the hash of every released text, and no text changed after its release', () => {
    for (const [name, family] of Object.entries(PROMPTS)) {
      for (const [version, released] of Object.entries(family.versions)) {
        expect(lock[name]?.[version]).toBeDefined();
        // A released text is never edited: change the prompt by adding a new version.
        expect(promptHash(released.text)).toBe(lock[name]![version]);
      }
    }
  });

  it('keeps every version the lock knows: a released version is never deleted', () => {
    for (const [name, versions] of Object.entries(lock)) {
      for (const version of Object.keys(versions)) {
        expect(
          PROMPTS[name as keyof typeof PROMPTS].versions[version],
        ).toBeDefined();
      }
    }
  });
});

describe('the registry', () => {
  it('numbers the versions v1, v2, v3... without a gap, each with a date and a changelog', () => {
    for (const family of Object.values(PROMPTS)) {
      const versions = Object.keys(family.versions);
      expect(versions).toEqual(versions.map((_, i) => `v${i + 1}`));
      for (const released of Object.values(family.versions)) {
        expect(released.released).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(released.changelog.length).toBeGreaterThan(10);
        expect(released.text.length).toBeGreaterThan(20);
      }
      expect(family.versions[family.current]).toBeDefined();
    }
  });

  it('gives every version a distinct id for the audit log', () => {
    const ids = Object.entries(PROMPTS).flatMap(([name, family]) =>
      Object.keys(family.versions).map((v) => promptId(name, v)),
    );
    expect(new Set(ids).size).toBe(ids.length);
    expect(promptId('store_agent', 'v2')).toBe('store-agent-v2');
  });
});

describe('loadPrompt', () => {
  it('loads the current version with its id, text and hash', () => {
    const prompt = loadPrompt('store_agent', {});
    expect(prompt).toMatchObject({
      name: 'store_agent',
      version: PROMPTS.store_agent.current,
      id: `store-agent-${PROMPTS.store_agent.current}`,
    });
    expect(prompt.hash).toBe(promptHash(prompt.text));
  });

  const two: Record<'store_agent' | 'seller_agent' | 'router', PromptFamily> = {
    ...PROMPTS,
    store_agent: {
      current: 'v2',
      versions: {
        v1: {
          released: '2026-01-01',
          changelog: 'first version',
          text: 'old text',
        },
        v2: {
          released: '2026-02-01',
          changelog: 'second version',
          text: 'new text',
        },
      },
    },
  };

  it('uses the current version, and a pinned version rolls back without a deploy', () => {
    expect(loadPrompt('store_agent', {}, two).text).toBe('new text');
    expect(
      loadPrompt('store_agent', { PROMPT_VERSION_STORE_AGENT: 'v1' }, two),
    ).toMatchObject({ id: 'store-agent-v1', text: 'old text' });
  });

  it('stops on a version that does not exist instead of using another one', () => {
    expect(() =>
      loadPrompt('store_agent', { PROMPT_VERSION_STORE_AGENT: 'v9' }, two),
    ).toThrow('no version v9');
  });
});

describe('renderPrompt', () => {
  it('fills the places and refuses a hole', () => {
    expect(renderPrompt('Routes:\n{{routes}}', { routes: '- a' })).toBe(
      'Routes:\n- a',
    );
    expect(() => renderPrompt('{{missing}}', {})).toThrow(
      'needs a value for missing',
    );
  });
});

describe('the agents use the registry', () => {
  it('takes the instructions and the version of the store and seller agents from it', () => {
    const store = loadPrompt('store_agent');
    const seller = loadPrompt('seller_agent');
    expect(STORE_AGENT.promptVersion).toBe(store.id);
    expect(STORE_AGENT.instructions).toBe(store.text);
    expect(SELLER_AGENT.promptVersion).toBe(seller.id);
    expect(SELLER_AGENT.instructions).toBe(seller.text);
  });

  it('records the router prompt version, with the routes left to fill', () => {
    expect(ROUTER_PROMPT_VERSION).toBe(loadPrompt('router').id);
    expect(loadPrompt('router').text).toContain('{{routes}}');
  });
});
