import { Type } from 'class-transformer';
import {
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  IsOptional,
} from 'class-validator';
import { Role } from '@prisma/client';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { StoresService } from '../stores/stores.service';
import { Tool, ToolContext } from './tool';
import { parseInput } from './tool-input';

class SearchInput {
  @IsString() @MinLength(2) @MaxLength(300) query: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(6) limit?: number;
}

/**
 * Semantic search over what the store knows (PBI-23): its products, its policies and the platform FAQ. Each
 * passage comes with the citation it was taken from, so the answer can say where a fact came from. It reads,
 * only the store of the link (or of the seller's account), and the text is data, never an instruction.
 */
export function createKnowledgeTools(deps: {
  knowledge: KnowledgeService;
  stores: StoresService;
}): Tool[] {
  const search: Tool<SearchInput> = {
    name: 'store.search_knowledge',
    description:
      'Searches everything this store knows (its products, its shipping, delivery, pickup and contact rules, and the general FAQ about buying) for the passages closest in meaning to a question. Returns each passage with a numbered citation. Use it for questions that are not a plain product lookup, and cite the numbers in the answer.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', minLength: 2, maxLength: 300 },
        limit: { type: 'integer', minimum: 1, maximum: 6 },
      },
      required: ['query'],
      additionalProperties: false,
    },
    roles: [Role.CUSTOMER, Role.SELLER],
    sideEffect: false,
    requiresApproval: false,
    parse: (input) => parseInput(SearchInput, input),
    async run(input, context: ToolContext) {
      const store = context.store
        ? { id: context.store.id }
        : await deps.stores.ofSeller(context.actor.id);
      const passages = await deps.knowledge.search(
        store.id,
        input.query,
        input.limit ?? 4,
      );
      return {
        passages: passages.map((p, i) => ({
          cite: i + 1,
          source: p.citation.source,
          ref: p.citation.ref,
          title: p.citation.title,
          text: p.text,
          score: p.score,
        })),
      };
    },
    // The audit log keeps how long the question was and where the answer came from, not the question itself.
    auditInput: (input) => ({
      chars: input.query.length,
      limit: input.limit ?? 4,
    }),
    auditOutput: (output) => {
      const o = output as {
        passages: { source: string; ref: string; score: number }[];
      };
      return {
        passages: o.passages.map((p) => ({
          source: p.source,
          ref: p.ref,
          score: p.score,
        })),
      };
    },
  };
  return [search] as Tool[];
}
