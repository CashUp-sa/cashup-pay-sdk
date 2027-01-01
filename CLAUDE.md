# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

The "Pay with CashUp" button for other stores' websites. **This repository is public and published to npm as `cashup-pay-sdk`**: nothing internal, no keys and no customer or merchant names in code, docs, commits or pull requests.

## Commands

There is no build, no dependencies and no test suite (`npm test` only prints a message). `paywithcashup.js` is the file that ships.

```bash
node --check paywithcashup.js      # Syntax
npx serve .                        # Then open /examples/redirect.html or create-on-click.html
npm pack --dry-run                 # What npm would publish
```

`examples/server-node.js` is a sample store server; it needs `express` and the two keys named at its top.

## How it fits together

`paywithcashup.js` draws a button and sends the shopper to a CashUp checkout page. It never handles money or secrets:

1. The store's server creates a session with its secret key and gets a `checkoutUrl`.
2. The button redirects to it (`data-checkout-url`), or first asks the store's own endpoint for it (`data-create-url`).
3. CashUp tells the store's server the result by signed webhook. The browser redirect proves nothing.

With `data-key`, the script also reads the merchant's theme, label and on/off switch from `GET /api/v1/gateway/config`. That call is best effort: if it fails the button must keep working.

The server side is in CashUp-sa/Backend (the `gateway*` routes and the webhook dispatch service). `README.md` and `docs/WEBHOOKS.md` describe that contract to merchants, so check them against it when either changes.

## Rules for the script

- It runs as written in any store's page: plain ES5-style syntax (`var`, `function`), one IIFE, no dependencies, no transpiling. `window.CashUpPay` is the only global.
- Stores depend on the `data-*` attributes, the `CashUpPay` methods and the `cashup-pay-btn` classes. v1 changes only by addition.
- `redirect()` accepts https only (http for localhost), so a bad `checkoutUrl` cannot run a `javascript:` link. Keep every navigation going through it.
- Put text into the page with `textContent`, never `innerHTML`: labels come from the page and the API.
- Every label exists in Arabic and English.

## Releasing

Stores load the script from two places, and neither follows this repository by itself:

- **`https://app.cashup.io/sdk/v1/paywithcashup.js`**, the recommended one, is a copy in CashUp-sa/Merchant at `public/sdk/v1/paywithcashup.js`. Copy the file there and deploy Merchant, or stores keep running the old script.
- **npm**: raise the version in `package.json` and `VERSION` in the script together, then publish.
