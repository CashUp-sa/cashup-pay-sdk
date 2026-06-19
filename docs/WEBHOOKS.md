# Webhooks

CashUp notifies your server of payment outcomes by POSTing signed JSON events to
your configured webhook URL. **Treat the webhook — not the browser redirect — as
the source of truth for fulfilling orders.**

## Configure

- Dashboard: **Developers → API Keys → webhook**, set an `https://` URL.
- Or per session: pass `webhookUrl` to `POST /gateway/api/checkout-sessions`.

## Events

| Type | Meaning |
|------|---------|
| `checkout.completed` | Payment succeeded. Fulfill the order. |
| `checkout.cancelled` | Shopper cancelled. |
| `checkout.expired` | Session expired unpaid. |
| `checkout.failed` | Payment failed. |
| `refund.completed` | A refund was processed (when enabled). |
| `refund.failed` | A refund attempt failed (when enabled). |

## Envelope

```json
{
  "id": "evt_abc123",
  "type": "checkout.completed",
  "created": 1750000000,
  "data": {
    "sessionId": "cks_…",
    "sessionToken": "gcs_…",
    "status": "COMPLETED",
    "amount": 150,
    "currency": "SAR",
    "orderRef": "ORDER-1234",
    "transactionId": "…",
    "paidWith": "WALLET",
    "mode": "LIVE",
    "paidAt": "2026-06-19T12:31:00.000Z"
  }
}
```

## Signature

Header: `X-CashUp-Signature: t=<unixSeconds>,v1=<hexHmac>`

`v1 = HMAC_SHA256(webhookSecret, "<t>.<rawRequestBody>")`. Verify against the raw
body **before** parsing, in constant time, and reject stale timestamps.

### Verify — Node

```js
const crypto = require('crypto');
function verify(rawBody, header, secret) {
  const p = Object.fromEntries(header.split(',').map((x) => x.split('=')));
  const expected = crypto.createHmac('sha256', secret).update(`${p.t}.${rawBody}`).digest('hex');
  return p.v1 && expected.length === p.v1.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(p.v1));
}
```

### Verify — PHP

```php
function cashup_verify($rawBody, $header, $secret) {
  parse_str(str_replace(',', '&', $header), $p);
  $expected = hash_hmac('sha256', $p['t'] . '.' . $rawBody, $secret);
  return hash_equals($expected, $p['v1'] ?? '');
}
```

### Verify — Python

```python
import hmac, hashlib
def cashup_verify(raw_body: bytes, header: str, secret: str) -> bool:
    parts = dict(p.split("=") for p in header.split(","))
    expected = hmac.new(secret.encode(), f"{parts['t']}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, parts.get("v1", ""))
```

## Delivery & retries

- Respond `2xx` quickly (do heavy work async).
- Failed deliveries (non-2xx, timeout) retry with exponential backoff
  (1m → 5m → 30m → 2h → 6h → 24h) until delivered or exhausted.
- Each event has a unique `id` — **dedupe on it**; the same event may arrive more
  than once.
- You can re-send a delivery from the dashboard delivery log.
