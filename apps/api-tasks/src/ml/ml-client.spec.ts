import { MlClient, MlUnavailableError } from './ml-client';

const ok = (body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

describe('MlClient', () => {
  it('is not configured without ML_URL, and says so instead of calling anything', async () => {
    const fetcher = jest.fn();
    const client = new MlClient({}, fetcher as never);
    expect(client.configured).toBe(false);
    await expect(
      client.forecast({ history: [1], lastDate: '2026-12-01', horizon: 1 }),
    ).rejects.toThrow('not configured');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('posts the forecast request to the service with the field names it expects', async () => {
    const fetcher = jest.fn(() => ok({ forecast: [] }));
    const client = new MlClient(
      { ML_URL: 'http://ml:8000/' },
      fetcher as never,
    );
    await client.forecast({
      history: [1, 2],
      lastDate: '2026-12-01',
      horizon: 3,
    });
    const [url, init] = fetcher.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('http://ml:8000/forecast');
    expect(JSON.parse(init.body as string)).toEqual({
      history: [1, 2],
      last_date: '2026-12-01',
      horizon: 3,
    });
  });

  it('posts the delivery request', async () => {
    const fetcher = jest.fn(() => ok({}));
    const client = new MlClient({ ML_URL: 'http://ml:8000' }, fetcher as never);
    await client.estimateDelivery({
      state: 'SC',
      weekday: 2,
      month: 5,
      handlingDays: 1,
    });
    const [url, init] = fetcher.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('http://ml:8000/delivery/estimate');
    expect(JSON.parse(init.body as string)).toMatchObject({
      state: 'SC',
      weekday: 2,
      month: 5,
      handling_days: 1,
      express: false,
    });
  });

  it('turns a refusal or a network failure into one plain error', async () => {
    const down = new MlClient({ ML_URL: 'http://ml:8000' }, (() =>
      Promise.reject(new Error('ECONNREFUSED 10.0.0.5'))) as never);
    const failing = down.forecast({
      history: [1],
      lastDate: '2026-12-01',
      horizon: 1,
    });
    await expect(failing).rejects.toBeInstanceOf(MlUnavailableError);
    await expect(failing).rejects.toThrow('could not be reached');
    const refused = new MlClient({ ML_URL: 'http://ml:8000' }, (() =>
      Promise.resolve(new Response('{}', { status: 422 }))) as never);
    await expect(
      refused.forecast({ history: [1], lastDate: '2026-12-01', horizon: 1 }),
    ).rejects.toThrow('answered 422');
  });
});
