// Safe to import from client components (no server-only code here).

export interface Highlight {
  id: string;
  text?: string;
}

/** What a seller can show in the strip under the banner. The seller may rewrite the text of each one. */
export const HIGHLIGHT_PRESETS = [
  {
    id: 'free_shipping',
    icon: '🚚',
    titleKey: 'highlight.free_shipping.title',
    textKey: 'highlight.free_shipping.text',
  },
  {
    id: 'fast_delivery',
    icon: '⚡',
    titleKey: 'highlight.fast_delivery.title',
    textKey: 'highlight.fast_delivery.text',
  },
  {
    id: 'pickup',
    icon: '🏬',
    titleKey: 'highlight.pickup.title',
    textKey: 'highlight.pickup.text',
  },
  {
    id: 'secure_checkout',
    icon: '💳',
    titleKey: 'highlight.secure_checkout.title',
    textKey: 'highlight.secure_checkout.text',
  },
  {
    id: 'installments',
    icon: '🧾',
    titleKey: 'highlight.installments.title',
    textKey: 'highlight.installments.text',
  },
  {
    id: 'easy_returns',
    icon: '↩️',
    titleKey: 'highlight.easy_returns.title',
    textKey: 'highlight.easy_returns.text',
  },
  { id: 'warranty', icon: '🛡️', titleKey: 'highlight.warranty.title', textKey: 'highlight.warranty.text' },
  {
    id: 'support',
    icon: '💬',
    titleKey: 'highlight.support.title',
    textKey: 'highlight.support.text',
  },
] as const;

export const MAX_HIGHLIGHTS = 4;

export function presetOf(id: string) {
  return HIGHLIGHT_PRESETS.find((preset) => preset.id === id);
}
