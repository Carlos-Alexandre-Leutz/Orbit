/**
 * Headers every page of the site answers with. They stop the browser from guessing a file type, from
 * showing our pages inside someone else's frame and from sending the full address to other sites, and they
 * switch off the sensors a shop never uses. HSTS is only for production, where the site is on https.
 * A Content-Security-Policy is not here yet: the payment forms load scripts from Stripe and Mercado Pago,
 * and a policy needs to be tried against both before it is turned on.
 */
export function securityHeaders(
  env: Record<string, string | undefined> = process.env,
): { key: string; value: string }[] {
  const headers = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), usb=()',
    },
  ];
  if (env.NODE_ENV === 'production') {
    headers.push({
      key: 'Strict-Transport-Security',
      value: 'max-age=31536000; includeSubDomains',
    });
  }
  return headers;
}
