import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { MemoryFactsService } from '../../memory/memory-facts.service';
import { DemoService } from '../../demo/demo.service';
import { StoresService } from '../../stores/stores.service';
import { AgentLoop } from '../agent-loop';
import { SlidingLimiter } from '../store/rate-limit';
import { SELLER_AGENT } from './seller-agent';

const HOUR = 3_600_000;

export interface SellerChatRequest {
  message: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
}

/**
 * The chat of the seller's panel. It works for the signed-in seller and only for their own store: the store
 * comes from the account, never from the request. It is limited per seller because each question spends
 * model quota; the conversation lives in the browser, which sends the last messages with each question.
 */
@Injectable()
export class SellerChatService {
  private readonly perSeller = new SlidingLimiter(
    Number(process.env.SELLER_CHAT_PER_HOUR) || 60,
    HOUR,
  );

  /** A demo account asks fewer questions an hour than a real seller: each one spends the demo's model budget. */
  private readonly perDemo = new SlidingLimiter(
    Number(process.env.DEMO_CHAT_PER_HOUR) || 15,
    HOUR,
  );

  constructor(
    private readonly stores: StoresService,
    private readonly loop: AgentLoop,
    private readonly demo: DemoService,
    private readonly facts: MemoryFactsService,
  ) {}

  async ask(userId: string, request: SellerChatRequest) {
    // A seller with no store gets the 403 the panel pages give.
    const store = await this.stores.ofSeller(userId);
    if (!this.perSeller.allow(userId)) {
      throw new HttpException(
        'Too many questions for now. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (await this.demo.isDemo(userId)) {
      if (!this.perDemo.allow(userId)) {
        throw new HttpException(
          'The demo allows a few questions an hour. Please try again later or create an account.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (await this.demo.budgetSpent()) {
        throw new HttpException(
          "The demo's assistant has used its budget for today. Please try again tomorrow or create an account.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    const remembered = await this.facts.list(userId);
    const result = await this.loop.run({
      agent: SELLER_AGENT,
      actor: { id: userId, role: Role.SELLER },
      store: { id: store.id, slug: store.slug },
      message: request.message,
      history: request.history,
      facts: remembered.map((f) => f.text),
    });
    return {
      message: result.message,
      status: result.status,
      approvalId: result.approvalId ?? null,
    };
  }
}
