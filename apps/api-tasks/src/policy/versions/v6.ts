import { POLICY_V5 } from './v5';

/**
 * Governance policy, version 6. Everything of version 5 plus the knowledge search (PBI-23): a visitor of a
 * store and the seller may search what the store and the platform FAQ say. It only reads, and each call
 * spends a little of the embedding service, so the number of calls an hour is capped.
 */
const v5 = POLICY_V5 as { roles: Record<string, { tools: object }> };

export const POLICY_V6: unknown = {
  version: 6,
  description:
    'Version 5 plus the knowledge search, with citations, for visitors and sellers.',
  roles: {
    ...v5.roles,
    CUSTOMER: {
      tools: {
        ...v5.roles.CUSTOMER!.tools,
        'store.search_knowledge': { maxCallsPerHour: 60 },
      },
    },
    SELLER: {
      tools: {
        ...v5.roles.SELLER!.tools,
        'store.search_knowledge': { maxCallsPerHour: 120 },
      },
    },
  },
};
