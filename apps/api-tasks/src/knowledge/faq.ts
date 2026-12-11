/** An entry of the FAQ every store shares. Text the system shows to people is in English. */
export interface FaqEntry {
  slug: string;
  title: string;
  content: string;
}

/**
 * What a shopper often asks about buying in an Orbit store, in general. It says nothing about one store's
 * own prices or rules: those come from the store's products and policies. The platform is a portfolio
 * project, so the payments are in test mode and the data is simulated.
 */
export const FAQ: FaqEntry[] = [
  {
    slug: 'how-to-buy',
    title: 'How do I buy something?',
    content:
      'Open a product, add it to the cart and go to the checkout. You need an account of the platform to place an order; one account works in every store. The assistant cannot place orders for you: buying is done in the cart and the checkout.',
  },
  {
    slug: 'payment-test-mode',
    title: 'Are payments real?',
    content:
      'Orbit is a portfolio project. Payments run in test mode and the products are simulated, so no real money moves. Use the test cards shown on the payment screen.',
  },
  {
    slug: 'track-order',
    title: 'How do I follow my order?',
    content:
      'Your orders are listed in your account, with their state: waiting for payment, paid, shipped, delivered or cancelled. When the store ships, the order shows the tracking code and the estimated arrival window.',
  },
  {
    slug: 'cancel-order',
    title: 'Can I cancel an order?',
    content:
      'You can cancel an order while it waits for payment. After it is paid, only the store can cancel it, and a paid order that the store cancels is refunded. A shipped or delivered order cannot be cancelled.',
  },
  {
    slug: 'delivery-estimate',
    title: 'How is the delivery time calculated?',
    content:
      'The estimate counts business days from the payment: the days the store takes to prepare the order, plus the days of the trip to your state. Holidays are not counted, and the estimate is not a promise.',
  },
  {
    slug: 'delivery-address',
    title: 'Where do I give my address?',
    content:
      'You give the delivery address at the checkout. The addresses you used are kept in your account, up to five, and you can pick one next time. Stores that offer pickup let you collect the order instead.',
  },
  {
    slug: 'invoice',
    title: 'Where is my invoice?',
    content:
      'The tax invoice is issued by the store, not by the platform. When the store adds the link of the invoice to a paid order, it appears on the order page.',
  },
  {
    slug: 'account-and-privacy',
    title: 'How is my data handled?',
    content:
      'One account works in every store, but your cart, orders and data stay separate for each store. You can delete your account at any time. The Terms of Use and the Privacy Policy are linked at the bottom of every page.',
  },
];
