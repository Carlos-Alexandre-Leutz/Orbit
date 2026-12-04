import { AsyncLocalStorage } from 'node:async_hooks';

const storage = new AsyncLocalStorage<string>();

/** The `Accept-Language` of the browser's request, kept for the calls it makes to the store API. */
export function currentAcceptLanguage(): string | undefined {
  return storage.getStore();
}

export function registerLanguage(fastify: {
  addHook(
    name: 'onRequest',
    hook: (
      request: { headers: Record<string, unknown> },
      reply: unknown,
      done: () => void,
    ) => void,
  ): unknown;
}) {
  fastify.addHook('onRequest', (request, _reply, done) => {
    const raw = request.headers['accept-language'];
    const value = Array.isArray(raw) ? raw[0] : raw;
    // Only a short plain value goes on: it is a header of a stranger.
    if (
      typeof value === 'string' &&
      /^[A-Za-z0-9,;=.\-\s*]{1,100}$/.test(value)
    ) {
      storage.run(value, done);
    } else {
      done();
    }
  });
}
