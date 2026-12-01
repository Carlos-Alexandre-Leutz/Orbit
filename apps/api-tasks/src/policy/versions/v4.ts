import { POLICY_V3 } from './v3';

/**
 * Governance policy, version 4. Everything of version 3 plus the tools that call the ML service (PBI-28).
 * A visitor of a store may ask for a delivery estimate; the seller may also ask for a demand forecast. All of
 * them only read, and the number of calls an hour is capped because each one is a call to another service.
 */
const v3 = POLICY_V3 as { roles: Record<string, { tools: object }> };

export const POLICY_V4: unknown = {
  version: 4,
  description:
    'Version 3 plus the ML tools: delivery estimates for visitors and sellers, demand forecasts for sellers.',
  roles: {
    ...v3.roles,
    CUSTOMER: {
      tools: {
        ...v3.roles.CUSTOMER!.tools,
        'ml.estimate_delivery': { maxCallsPerHour: 30 },
      },
    },
    SELLER: {
      tools: {
        ...v3.roles.SELLER!.tools,
        'ml.forecast_demand': { maxCallsPerHour: 60 },
        'ml.estimate_delivery': { maxCallsPerHour: 60 },
      },
    },
  },
};
