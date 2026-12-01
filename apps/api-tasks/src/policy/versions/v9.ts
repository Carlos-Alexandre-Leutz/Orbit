import { POLICY_V8 } from './v8';

/**
 * Governance policy, version 9. Everything of version 8 plus the workflows and automations (PBI-35). A report
 * is only sent after the seller approves the message (`workflow.send_report`), and scheduling or cancelling an
 * automation needs approval too; the number of runs and changes an hour is capped.
 */
const v8 = POLICY_V8 as { roles: Record<string, { tools: object }> };

export const POLICY_V9: unknown = {
  version: 9,
  description:
    'Version 8 plus the workflow and automation tools for the seller; sending, scheduling and cancelling need approval.',
  roles: {
    ...v8.roles,
    SELLER: {
      tools: {
        ...v8.roles.SELLER.tools,
        'workflow.run_now': { maxCallsPerHour: 10 },
        'workflow.send_report': { requiresApproval: true, maxCallsPerHour: 10 },
        'automation.list': { maxCallsPerHour: 60 },
        'automation.schedule': { requiresApproval: true, maxCallsPerHour: 10 },
        'automation.cancel': { requiresApproval: true, maxCallsPerHour: 10 },
      },
    },
  },
};
