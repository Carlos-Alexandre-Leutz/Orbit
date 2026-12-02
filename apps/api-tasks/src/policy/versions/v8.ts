import { POLICY_V7 } from './v7';

/**
 * Governance policy, version 8. Everything of version 7 plus the handoff to the analyst agent (PBI-33). The
 * handoff itself only reads, but each one starts a loop that calls the model several times, so the number an
 * hour is capped well below the plain tools.
 */
const v7 = POLICY_V7 as { roles: Record<string, { tools: object }> };

export const POLICY_V8: unknown = {
  version: 8,
  description:
    'Version 7 plus the handoff to the analyst agent, for the seller.',
  roles: {
    ...v7.roles,
    SELLER: {
      tools: {
        ...v7.roles.SELLER.tools,
        'agent.handoff_analysis': { maxCallsPerHour: 20 },
      },
    },
  },
};
