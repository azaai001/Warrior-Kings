/**
 * Later Stripe purchase of manillas.
 *
 * Keep this disabled. When payments are turned on:
 * 1. The browser never credits manillas.
 * 2. Stripe calls a server webhook with the payment id.
 * 3. `credit_manillas_from_payment(payment_id, user_id, manillas)` credits once.
 *    A second call with the same payment id is a no-op.
 *
 * No crypto, tokens, player trading, or cashing out.
 */
export const MANILLA_PAYMENTS = {
  enabled: false as const,
  packs: [
    { id: 'manillas-5', manillas: 5, label: 'Five brass manillas' },
    { id: 'manillas-12', manillas: 12, label: 'Twelve brass manillas' },
  ],
};

export function creditManillasFromPayment(_paymentId: string, _userId: string, _manillas: number): never {
  throw new Error('Manilla purchases are not enabled.');
}
