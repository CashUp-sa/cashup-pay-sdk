/**
 * Minimal Node/Express server for Pay with CashUp.
 *
 *   - POST /api/cashup/create-session  → creates a checkout session, returns { checkoutUrl }
 *   - POST /api/cashup/webhook         → receives + verifies gateway webhooks
 *
 * Set CASHUP_SECRET_KEY (sk_…) and CASHUP_WEBHOOK_SECRET (whsec_…) in the env.
 *   npm i express
 *   node server-node.js
 */
import express from 'express';
import crypto from 'crypto';

const app = express();
const API_BASE = process.env.CASHUP_API_BASE || 'https://api.cashup.io';
const SECRET_KEY = process.env.CASHUP_SECRET_KEY; // sk_test_… / sk_live_…
const WEBHOOK_SECRET = process.env.CASHUP_WEBHOOK_SECRET; // whsec_…
const ORIGIN = process.env.PUBLIC_ORIGIN || 'http://localhost:3000';

// Stand-in for your orders table. The price always comes from here: a shopper can
// change anything the browser sends, including an amount.
const orders = new Map([['ORDER-1001', { id: 'ORDER-1001', total: 150, paid: false }]]);
const MAX_WEBHOOK_AGE_SECONDS = 300;

// --- Create a checkout session (called by the SDK's data-create-url) ----------
app.post('/api/cashup/create-session', express.json(), async (req, res) => {
  // Find the shopper's order from your own session or cart, never a price they sent.
  const order = orders.get(req.body?.orderId || 'ORDER-1001');
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const resp = await fetch(`${API_BASE}/api/v1/gateway/api/checkout-sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${SECRET_KEY}`,
      'Idempotency-Key': order.id,
    },
    body: JSON.stringify({
      amount: order.total,
      currency: 'SAR',
      orderRef: order.id,
      successUrl: `${ORIGIN}/success`,
      cancelUrl: `${ORIGIN}/cart`,
    }),
  });
  const json = await resp.json();
  if (!resp.ok || !json?.data?.checkoutUrl) {
    return res.status(400).json({ error: json?.error || 'Failed to create session' });
  }
  res.json({ checkoutUrl: json.data.checkoutUrl });
});

// --- Receive webhooks (use the RAW body to verify the signature) --------------
app.post(
  '/api/cashup/webhook',
  express.raw({ type: '*/*' }),
  (req, res) => {
    const rawBody = req.body.toString('utf8');
    const header = req.get('X-CashUp-Signature') || '';
    const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')));
    const expected = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(`${parts.t}.${rawBody}`)
      .digest('hex');
    const ok =
      parts.v1 &&
      expected.length === parts.v1.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
    const fresh = Math.abs(Date.now() / 1000 - Number(parts.t)) <= MAX_WEBHOOK_AGE_SECONDS;
    if (!ok || !fresh) return res.status(401).json({ received: false });

    const event = JSON.parse(rawBody);
    if (event.type === 'checkout.completed') {
      // Fulfil only when the paid amount is the order's own total, and only once.
      const order = orders.get(event.data.orderRef);
      if (!order || Number(event.data.amount) !== order.total) {
        console.error('Payment does not match an order:', event.data.orderRef);
        return res.json({ received: true });
      }
      if (order.paid) return res.json({ received: true });
      order.paid = true;
      console.log('Paid:', event.data.orderRef, event.data.amount, 'SAR');
    }
    res.json({ received: true });
  },
);

app.listen(4242, () => console.log('Demo store server on :4242'));
