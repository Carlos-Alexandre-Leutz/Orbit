import { ForbiddenException, HttpException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { SellerChatService } from './seller-chat.service';

function build(
  ofSeller: jest.Mock = jest.fn().mockResolvedValue({ id: 's1', slug: 'loja' }),
) {
  const stores = { ofSeller };
  const loop = {
    run: jest.fn().mockResolvedValue({
      status: 'awaiting_approval',
      message: 'Review the card.',
      approvalId: 'a1',
    }),
  };
  return {
    stores,
    loop,
    service: new SellerChatService(
      stores as never,
      loop as never,
      {
        list: jest
          .fn()
          .mockResolvedValue([{ id: 'f', text: 'My supplier takes 10 days' }]),
      } as never,
    ),
  };
}

describe('SellerChatService', () => {
  it('runs the seller agent as the seller, for the store of the account', async () => {
    const { service, loop, stores } = build();
    const out = await service.ask('u1', { message: 'Add a mug' });
    expect(out).toEqual({
      status: 'awaiting_approval',
      message: 'Review the card.',
      approvalId: 'a1',
    });
    expect(stores.ofSeller).toHaveBeenCalledWith('u1');
    expect(loop.run).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: { id: 'u1', role: Role.SELLER },
        store: { id: 's1', slug: 'loja' },
        agent: expect.objectContaining({ name: 'seller_agent' }),
        facts: ['My supplier takes 10 days'],
      }),
    );
  });

  it('answers nothing to an account with no store', async () => {
    const { service, loop } = build(
      jest.fn().mockRejectedValue(new ForbiddenException()),
    );
    await expect(service.ask('u1', { message: 'hi' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(loop.run).not.toHaveBeenCalled();
  });

  it('limits one seller per hour', async () => {
    process.env.SELLER_CHAT_PER_HOUR = '2';
    const { service } = build();
    delete process.env.SELLER_CHAT_PER_HOUR;
    await service.ask('u1', { message: 'a' });
    await service.ask('u1', { message: 'b' });
    await expect(service.ask('u1', { message: 'c' })).rejects.toBeInstanceOf(
      HttpException,
    );
    await expect(service.ask('u2', { message: 'a' })).resolves.toBeDefined();
  });
});
