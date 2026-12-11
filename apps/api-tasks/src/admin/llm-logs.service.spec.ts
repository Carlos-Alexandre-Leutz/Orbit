import { LlmLogsService } from './llm-logs.service';

function setup() {
  const llmCall = {
    findMany: jest.fn().mockResolvedValue([{ id: 'a' }]),
    groupBy: jest
      .fn()
      .mockResolvedValue([
        { model: 'm', error: 'fetch failed', _count: { _all: 3 } },
      ]),
    count: jest.fn().mockResolvedValue(5),
  };
  const service = new LlmLogsService({ llmCall } as never);
  return { service, llmCall };
}

describe('LlmLogsService', () => {
  it('lists the latest calls and counts the errors of the last day', async () => {
    const { service } = setup();
    const result = await service.recent({});
    expect(result.items).toEqual([{ id: 'a' }]);
    expect(result.last24h).toEqual({
      calls: 5,
      failuresByError: [{ model: 'm', error: 'fetch failed', count: 3 }],
    });
  });

  it('filters by outcome and caps the page size', async () => {
    const { service, llmCall } = setup();
    await service.recent({ outcome: 'FAILURE', limit: 9999 });
    expect(llmCall.findMany).toHaveBeenCalledWith({
      where: { outcome: 'FAILURE' },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  });
});
