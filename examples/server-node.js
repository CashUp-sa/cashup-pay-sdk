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

// --- Create a checkout session (called by the SDK's data-create-url) ----------
app.post('/api/cashup/create-session', express.json(), async (req, res) => {
  const resp = await fetch(`${API_BASE}/api/v1/gateway/api/checkout-sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${SECRET_KEY}`,
      'Idempotency-Key': req.body.cartId || crypto.randomUUID(),
    },
    body: JSON.stringify({
      amount: req.body.amount ?? 150,
      currency: 'SAR',
      orderRef: req.body.orderRef || `ORDER-${Date.now()}`,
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
    if (!ok) return res.status(401).json({ received: false });

    const event = JSON.parse(rawBody);
    if (event.type === 'checkout.completed') {
      // ✅ Fulfill the order for event.data.orderRef — idempotent on event.id
      console.log('Paid:', event.data.orderRef, event.data.amount, 'SAR');
    }
    res.json({ received: true });
  },
);

app.listen(4242, () => console.log('Demo store server on :4242'));
