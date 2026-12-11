import { POLICY_V6 } from './v6';

/**
 * Governance policy, version 7. Everything of version 6 plus the long-term memory (PBI-34): the seller may
 * list what the assistant remembers and, with their approval, remember or forget a fact. The visitor of a store
 * has no account and so no memory.
 */
const v6 = POLICY_V6 as { roles: Record<string, { tools: object }> };

export const POLICY_V7: unknown = {
  version: 7,
  description:
    'Version 6 plus the memory tools for the seller; remembering and forgetting need approval.',
  roles: {
    ...v6.roles,
    SELLER: {
      tools: {
        ...v6.roles.SELLER.tools,
        'memory.list': { maxCallsPerHour: 60 },
        'memory.remember': { requiresApproval: true, maxCallsPerHour: 30 },
        'memory.forget': { requiresApproval: true, maxCallsPerHour: 30 },
      },
    },
  },
};
