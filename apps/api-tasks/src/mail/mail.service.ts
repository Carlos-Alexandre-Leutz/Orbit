import { Inject, Injectable } from '@nestjs/common';
import { DEFAULT_LANGUAGE, type Language } from '../i18n/language';
import { MAIL_TRANSPORT } from './mail-transport';
import type { MailTransport } from './mail-transport';

/** What the confirmation e-mail shows of an order. */
export interface OrderMailData {
  id: string;
  currency: string;
  totalCents: number;
  items: { name: string; quantity: number; priceCents: number }[];
}

/** Product names are data, never markup: they are escaped before they go into the e-mail. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatMoney(cents: number, currency: string): string {
  return `${(cents / 100).toFixed(2)} ${currency}`;
}

/** The fixed text of each e-mail, in each language. */
const MAIL_TEXTS = {
  en: {
    reset: {
      subject: 'Password reset',
      intro: 'You asked to change your password.',
      textAction: 'Open the link below to choose a new password:',
      htmlAction: 'Click the link below to choose a new password:',
      link: 'Reset my password',
      ignore: 'If you did not ask for this, ignore this e-mail.',
      expires: 'The link expires in 1 hour.',
    },
    order: {
      subject: (id: string) => `Order ${id} received`,
      title: 'We received your order',
      received: (id: string) =>
        `We received your order ${id}. It ships after the payment is confirmed.`,
      receivedHtml: (id: string) =>
        `Order <strong>${id}</strong>. It ships after the payment is confirmed.`,
      product: 'Product',
      qty: 'Qty.',
      subtotal: 'Subtotal',
      total: 'Total',
      link: 'View the order and pay',
    },
  },
  'pt-BR': {
    reset: {
      subject: 'Recuperação de senha',
      intro: 'Você pediu para trocar a sua senha.',
      textAction: 'Abra o link abaixo para cadastrar uma nova senha:',
      htmlAction: 'Clique no link abaixo para cadastrar uma nova senha:',
      link: 'Redefinir minha senha',
      ignore: 'Se não foi você, ignore este e-mail.',
      expires: 'O link expira em 1 hora.',
    },
    order: {
      subject: (id: string) => `Pedido ${id} recebido`,
      title: 'Recebemos o seu pedido',
      received: (id: string) =>
        `Recebemos o seu pedido ${id}. Ele será enviado depois que o pagamento for confirmado.`,
      receivedHtml: (id: string) =>
        `Pedido <strong>${id}</strong>. Ele será enviado depois que o pagamento for confirmado.`,
      product: 'Produto',
      qty: 'Qtd.',
      subtotal: 'Subtotal',
      total: 'Total',
      link: 'Ver o pedido e pagar',
    },
  },
} as const;

@Injectable()
export class MailService {
  constructor(
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
  ) {}

  async sendPasswordReset(
    email: string,
    token: string,
    language: Language = DEFAULT_LANGUAGE,
  ) {
    const baseUrl = process.env.APP_URL || 'http://localhost:3000';
    const resetUrl = `${baseUrl}/reset-password?token=${token}`;
    const m = MAIL_TEXTS[language].reset;

    await this.transport.send({
      to: email,
      subject: m.subject,
      text: `${m.intro} ${m.textAction}\n\n${resetUrl}\n\n${m.ignore} ${m.expires}`,
      html: `
        <h1>${m.subject}</h1>
        <p>${m.intro} ${m.htmlAction}</p>
        <p><a href="${resetUrl}" target="_blank">${m.link}</a></p>
        <br />
        <p>${m.ignore}</p>
        <p>${m.expires}</p>
      `,
    });
  }

  async sendOrderConfirmation(
    email: string,
    order: OrderMailData,
    language: Language = DEFAULT_LANGUAGE,
  ) {
    const baseUrl = process.env.APP_URL || 'http://localhost:3000';
    const m = MAIL_TEXTS[language].order;
    const rows = order.items
      .map(
        (item) =>
          `<tr><td>${escapeHtml(item.name)}</td><td>${item.quantity}</td><td>${formatMoney(item.priceCents * item.quantity, order.currency)}</td></tr>`,
      )
      .join('');

    const lines = order.items
      .map(
        (item) =>
          `- ${item.name} x${item.quantity}: ${formatMoney(item.priceCents * item.quantity, order.currency)}`,
      )
      .join('\n');

    await this.transport.send({
      to: email,
      subject: m.subject(order.id.slice(0, 8)),
      text: `${m.received(order.id)}\n\n${lines}\n\n${m.total}: ${formatMoney(order.totalCents, order.currency)}\n\n${m.link}: ${baseUrl}/orders/${order.id}`,
      html: `
        <h1>${m.title}</h1>
        <p>${m.receivedHtml(order.id)}</p>
        <table>
          <thead><tr><th>${m.product}</th><th>${m.qty}</th><th>${m.subtotal}</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <p><strong>${m.total}: ${formatMoney(order.totalCents, order.currency)}</strong></p>
        <p><a href="${baseUrl}/orders/${order.id}" target="_blank">${m.link}</a></p>
      `,
    });
  }

  /** A plain message to a person, such as a report the seller approved. The HTML is the text, escaped. */
  async sendText(to: string, subject: string, text: string) {
    const escaped = text.replace(
      /[&<>]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!,
    );
    await this.transport.send({
      to,
      subject,
      text,
      html: `<pre style="font-family:inherit">${escaped}</pre>`,
    });
  }
}
