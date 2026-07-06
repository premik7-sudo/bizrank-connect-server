# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A minimal Node.js/Express backend that acts as the OAuth middleman for the BizRank desktop application's "Connect Shopify" feature. It exists solely to keep `SHOPIFY_API_SECRET` off the client. The entire server is a single file: `index.js`.

## Commands

```bash
# Install dependencies
npm install

# Run the server
npm start           # node index.js, listens on PORT (default 3000)
```

There is no test runner, no linter, and no build step configured.

## Required environment variables

Copy `.env.example` to `.env` and fill in:

| Variable | Description |
|---|---|
| `SHOPIFY_API_KEY` | Shopify app Client ID |
| `SHOPIFY_API_SECRET` | Shopify app Client secret (never expose) |
| `SHOPIFY_SCOPES` | e.g. `read_orders,read_customers,read_products` |
| `HOST` | Public URL of this server (set after deploy, e.g. `https://bizrank-connect.onrender.com`) |

`PORT` is also read at runtime (defaults to `3000`); hosting platforms set it automatically.

## OAuth flow architecture

The server bridges the desktop app and Shopify using a custom distribution OAuth flow:

1. **Desktop app** opens the browser at `/install?shop=<store>.myshopify.com&port=<localPort>`.
2. Server saves `{ port, ts }` in the in-memory `pendingInstalls` Map (keyed by `shop`), then redirects to `https://admin.shopify.com/oauth/install_custom_app`.
3. **Shopify** redirects back to `/callback?code=...&shop=...&hmac=...` after the merchant approves.
4. Server verifies the HMAC signature using `SHOPIFY_API_SECRET`, then calls `exchangeToken()` which POSTs to `https://<shop>/admin/oauth/access_token`.
5. Server retrieves the saved port from `pendingInstalls`, then redirects the browser to `http://localhost:<port>/done?token=...&shop=...` — handing the permanent access token back to the desktop app.

`pendingInstalls` entries expire after 10 minutes via `setTimeout`. If no port is found, the server falls back to parsing it from the `state` query parameter.

## Deployment

Targets Render / Railway / Vercel. Start command: `npm start`. After deploying, set `HOST` to the public URL and add `https://<HOST>/callback` as an allowed redirect URL in the Shopify app settings.
