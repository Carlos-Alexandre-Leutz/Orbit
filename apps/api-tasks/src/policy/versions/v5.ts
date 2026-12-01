import { POLICY_V4 } from './v4';

/**
 * Governance policy, version 5. Everything of version 4 plus the restock tools (PBI-29): the seller may ask
 * for a restock recommendation, list the open purchase orders and, with their approval, record a new one.
 */
const v4 = POLICY_V4 as { roles: Record<string, { tools: object }> };

export const POLICY_V5: unknown = {
  version: 5,
  description:
    'Version 4 plus the restock recommendation and the purchase orders (the order needs the seller approval).',
  roles: {
    ...v4.roles,
    SELLER: {
      tools: {
        ...v4.roles.SELLER!.tools,
        'ml.recommend_restock': { maxCallsPerHour: 60 },
        'seller.list_purchase_orders': { maxCallsPerHour: 120 },
        'seller.create_purchase_order': {
          requiresApproval: true,
          maxCallsPerHour: 30,
        },
      },
    },
  },
};
