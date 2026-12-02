import { loadPrompt } from '../../prompts/prompt-registry';
import { AgentDefinition } from '../agent';

export const STORE_AGENT_NAME = 'store_agent';

const prompt = loadPrompt('store_agent');

/** The assistant a store shows to its visitors: it answers from the store's own data and cannot buy anything. */
export const STORE_AGENT: AgentDefinition = {
  name: STORE_AGENT_NAME,
  promptVersion: prompt.id,
  tools: [
    'store.info',
    'store.search_products',
    'store.delivery_estimate',
    'ml.estimate_delivery',
    'store.search_knowledge',
  ],
  instructions: prompt.text,
};
