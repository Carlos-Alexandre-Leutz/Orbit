import { POLICY_V2 } from './v2';

/**
 * Governance policy, version 3. Everything of version 2 (visitors read the store through `store.*`) plus the
 * seller's assistant in the panel. The seller reads the whole store and may change it, but every change waits
 * for the seller's approval, and the number of changes an hour is capped so a loop cannot flood the store.
 */
const sellerReads = {
  'seller.overview': { maxCallsPerHour: 120 },
  'seller.list_categories': { maxCallsPerHour: 120 },
  'seller.list_products': { maxCallsPerHour: 240 },
  'seller.list_orders': { maxCallsPerHour: 120 },
  'seller.sales': { maxCallsPerHour: 120 },
  'seller.stock': { maxCallsPerHour: 120 },
};

const sellerWrites = {
  'seller.create_category': { requiresApproval: true, maxCallsPerHour: 30 },
  'seller.create_product': { requiresApproval: true, maxCallsPerHour: 60 },
  'seller.update_product': { requiresApproval: true, maxCallsPerHour: 100 },
  'seller.hide_product': { requiresApproval: true, maxCallsPerHour: 30 },
  'seller.update_store': { requiresApproval: true, maxCallsPerHour: 30 },
  'seller.ship_order': { requiresApproval: true, maxCallsPerHour: 60 },
  'seller.deliver_order': { requiresApproval: true, maxCallsPerHour: 60 },
  'seller.cancel_order': { requiresApproval: true, maxCallsPerHour: 20 },
};

export const POLICY_V3: unknown = {
  version: 3,
  description:
    'Visitors read a store through the store tools; the seller reads the whole store and changes it through the seller tools, each change with the seller approval.',
  roles: {
    ...(POLICY_V2 as { roles: object }).roles,
    SELLER: { tools: { ...sellerReads, ...sellerWrites } },
  },
};
