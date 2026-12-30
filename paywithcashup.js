/*!
 * Pay with CashUp — JavaScript SDK (v1)
 * Drop-in "Pay with CashUp" button for any website.
 *
 * Usage (redirect model — recommended):
 *   1. Your server creates a checkout session with your SECRET key and gets back
 *      a `checkoutUrl` (POST /api/v1/gateway/api/checkout-sessions).
 *   2. Render a button and send the shopper to that URL:
 *        <script src="https://app.cashup.io/sdk/v1/paywithcashup.js"></script>
 *        <div data-cashup-button data-checkout-url="CHECKOUT_URL"></div>
 *
 * Or have the SDK call your own create-session endpoint on click:
 *        <div data-cashup-button data-create-url="/api/cashup/session"></div>
 *
 * Programmatic:
 *   CashUpPay.renderButton({ selector: '#pay', checkoutUrl: '...' });
 *   CashUpPay.redirect(checkoutUrl);
 *
 * Docs: https://github.com/CashUp-sa/cashup-pay-sdk
 * No dependencies. MIT licensed.
 */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';
  var DEFAULT_API_BASE = 'https://api.cashup.io';
  var STYLE_ID = 'cashup-pay-style';
  var LABELS = { en: 'Pay with CashUp', ar: 'ادفع بكاش أب' };
  var RTL_LANGS = { ar: true };

  var config = { apiBase: DEFAULT_API_BASE };

  // Inline brand mark (wallet glyph) so the button needs no external assets.
  var LOGO_SVG =
    '<svg class="cashup-pay-btn__logo" width="20" height="20" viewBox="0 0 24 24" ' +
    'fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<rect x="2.5" y="5" width="19" height="14" rx="3.5" fill="currentColor" opacity="0.25"/>' +
    '<rect x="2.5" y="5" width="19" height="14" rx="3.5" stroke="currentColor" stroke-width="1.6"/>' +
    '<circle cx="17" cy="12" r="2" fill="currentColor"/></svg>';

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var css =
      '.cashup-pay-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;' +
      'font-family:inherit;font-size:16px;font-weight:600;line-height:1;border-radius:12px;' +
      'padding:0 20px;height:48px;min-height:48px;cursor:pointer;border:1px solid transparent;' +
      'transition:opacity .2s ease,background-color .2s ease;text-decoration:none;}' +
      '.cashup-pay-btn:hover{opacity:.92;}' +
      '.cashup-pay-btn:focus-visible{outline:2px solid #3D6EFF;outline-offset:2px;}' +
      '.cashup-pay-btn:disabled{opacity:.6;cursor:default;}' +
      '.cashup-pay-btn--light{background:#3D6EFF;color:#fff;}' +
      '.cashup-pay-btn--dark{background:#fff;color:#0F1A2E;border-color:#E2E6EE;}' +
      '.cashup-pay-btn__logo{flex:0 0 auto;}';
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.appendChild(document.createTextNode(css));
    (document.head || document.documentElement).appendChild(style);
  }

  function resolveLang(lang) {
    if (lang && LABELS[lang]) return lang;
    var docLang = (document.documentElement.getAttribute('lang') || '').slice(0, 2);
    return LABELS[docLang] ? docLang : 'en';
  }

  function applyTheme(btn, theme) {
    btn.classList.remove('cashup-pay-btn--light', 'cashup-pay-btn--dark');
    btn.classList.add(theme === 'dark' ? 'cashup-pay-btn--dark' : 'cashup-pay-btn--light');
  }

  function setLabel(btn, label) {
    var span = btn.querySelector('.cashup-pay-btn__label');
    if (span) span.textContent = label;
  }

  function createButton(opts) {
    var lang = resolveLang(opts.lang);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cashup-pay-btn';
    if (RTL_LANGS[lang]) btn.setAttribute('dir', 'rtl');
    applyTheme(btn, opts.theme === 'dark' ? 'dark' : 'light');
    btn.innerHTML = LOGO_SVG + '<span class="cashup-pay-btn__label"></span>';
    setLabel(btn, opts.label || LABELS[lang]);
    btn.setAttribute('aria-label', opts.label || LABELS[lang]);
    return btn;
  }

  function redirect(url) {
    if (!url) return;
    // Checkout is always https (http only for local development), so a bad
    // checkoutUrl can never run a javascript: link in the store's page.
    var target;
    try {
      target = new URL(url, global.location.href);
    } catch (e) {
      return;
    }
    var local = target.hostname === 'localhost' || target.hostname === '127.0.0.1';
    if (target.protocol !== 'https:' && !(target.protocol === 'http:' && local)) return;
    global.location.href = target.href;
  }

  function extractCheckoutUrl(data) {
    if (!data) return null;
    if (data.checkoutUrl) return data.checkoutUrl;
    if (data.data && data.data.checkoutUrl) return data.data.checkoutUrl;
    return null;
  }

  function attachHandler(btn, opts) {
    btn.addEventListener('click', function () {
      if (typeof opts.onClick === 'function') {
        opts.onClick();
        return;
      }
      if (opts.checkoutUrl) {
        redirect(opts.checkoutUrl);
        return;
      }
      if (opts.createUrl) {
        btn.disabled = true;
        fetch(opts.createUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(opts.createBody || {}),
        })
          .then(function (r) {
            return r.json();
          })
          .then(function (data) {
            var url = extractCheckoutUrl(data);
            if (url) {
              redirect(url);
            } else {
              btn.disabled = false;
              if (typeof opts.onError === 'function') opts.onError(new Error('No checkoutUrl returned'));
            }
          })
          .catch(function (err) {
            btn.disabled = false;
            if (typeof opts.onError === 'function') opts.onError(err);
          });
      }
    });
  }

  // Best-effort: validate the publishable key and pull button theme/label +
  // enabled flag. The button still works if this request fails (CORS, offline).
  function applyRemoteConfig(key, btn, opts) {
    if (!key) return;
    fetch(config.apiBase + '/api/v1/gateway/config?key=' + encodeURIComponent(key))
      .then(function (r) {
        return r.json();
      })
      .then(function (json) {
        var d = (json && json.data) || json;
        if (!d) return;
        if (d.valid === false || d.enabled === false) {
          btn.style.display = 'none';
          return;
        }
        if (d.button) {
          if (!opts.theme && d.button.theme) applyTheme(btn, d.button.theme);
          if (!opts.label && d.button.label) setLabel(btn, d.button.label);
        }
      })
      .catch(function () {
        /* ignore — keep the button usable */
      });
  }

  function renderButton(opts) {
    opts = opts || {};
    injectStyles();
    var el =
      typeof opts.selector === 'string'
        ? document.querySelector(opts.selector)
        : opts.element || opts.selector || null;
    if (!el) return null;
    var btn = createButton(opts);
    attachHandler(btn, opts);
    el.appendChild(btn);
    if (opts.key) applyRemoteConfig(opts.key, btn, opts);
    return btn;
  }

  function autoInit() {
    var nodes = document.querySelectorAll('[data-cashup-button]');
    Array.prototype.forEach.call(nodes, function (node) {
      if (node.getAttribute('data-cashup-rendered')) return;
      node.setAttribute('data-cashup-rendered', '1');
      renderButton({
        element: node,
        checkoutUrl: node.getAttribute('data-checkout-url') || undefined,
        createUrl: node.getAttribute('data-create-url') || undefined,
        key: node.getAttribute('data-key') || undefined,
        theme: node.getAttribute('data-theme') || undefined,
        label: node.getAttribute('data-label') || undefined,
        lang: node.getAttribute('data-lang') || undefined,
      });
    });
  }

  // Pick up an API base override from the loading <script data-api-base="…">.
  try {
    var cur = document.currentScript;
    if (cur && cur.getAttribute('data-api-base')) {
      config.apiBase = cur.getAttribute('data-api-base');
    }
  } catch (e) {
    /* no-op */
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
  } else {
    autoInit();
  }

  global.CashUpPay = {
    version: VERSION,
    renderButton: renderButton,
    redirect: redirect,
    configure: function (opts) {
      if (opts && opts.apiBase) config.apiBase = opts.apiBase;
    },
  };
})(typeof window !== 'undefined' ? window : this);
