import { loadPrompt } from '../../prompts/prompt-registry';
import { AgentDefinition } from '../agent';

export const SELLER_AGENT_NAME = 'seller_agent';

const prompt = loadPrompt('seller_agent');

/** The assistant of a seller in the panel: it reads the whole store and changes it with the seller's approval. */
export const SELLER_AGENT: AgentDefinition = {
  name: SELLER_AGENT_NAME,
  promptVersion: prompt.id,
  tools: [
    'seller.overview',
    'seller.list_categories',
    'seller.list_products',
    'seller.list_orders',
    'seller.sales',
    'seller.stock',
    'seller.create_category',
    'seller.create_product',
    'seller.update_product',
    'seller.hide_product',
    'seller.update_store',
    'seller.ship_order',
    'seller.deliver_order',
    'seller.cancel_order',
    'ml.forecast_demand',
    'ml.estimate_delivery',
    'ml.recommend_restock',
    'seller.create_purchase_order',
    'seller.list_purchase_orders',
    'store.search_knowledge',
    'memory.list',
    'memory.remember',
    'memory.forget',
    'agent.handoff_analysis',
    'workflow.run_now',
    'automation.list',
    'automation.schedule',
    'automation.cancel',
  ],
  instructions: prompt.text,
};
