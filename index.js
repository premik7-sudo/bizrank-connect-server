// ─────────────────────────────────────────────────────────────────────────────
// BizRank connect server
// Malý backend, který zařídí jednoklikové "Připojit Shopify".
//
// Jak to funguje:
//   1) Desktop appka otevře v prohlížeči  /install?shop=...&port=...
//   2) Tady přesměrujeme uživatele na Shopify "povolit přístup"
//   3) Shopify po souhlasu zavolá  /callback  s kódem
//   4) Kód vyměníme za TRVALÝ access token (drží client secret jen tady na serveru)
//   5) Token pošleme zpátky do desktop appky na http://localhost:<port>/done
//
// Tajný klíč (SHOPIFY_API_SECRET) nikdy neopustí server — proto je to bezpečné.
// ─────────────────────────────────────────────────────────────────────────────

const express = require('express')
const crypto = require('crypto')
const https = require('https')

const app = express()

const API_KEY    = process.env.SHOPIFY_API_KEY
const API_SECRET = process.env.SHOPIFY_API_SECRET
const HOST       = (process.env.HOST || '').replace(/\/$/, '')

// Dočasná mapa: shop → port desktop appky (platí po dobu OAuth flow ~10 min)
const pendingInstalls = new Map()

// Kontrola, že je server správně nastavený
function ensureConfigured(res) {
  if (!API_KEY || !API_SECRET || !HOST) {
    res.status(500).send('Server zatím není nastavený (chybí API klíče nebo HOST).')
    return false
  }
  return true
}

// ── 1) Start instalace: desktop appka sem otevře prohlížeč ────────────────────
// /install?shop=mujobchod.myshopify.com&port=53123
app.get('/install', (req, res) => {
  if (!ensureConfigured(res)) return
  const shop = String(req.query.shop || '').replace(/^https?:\/\//, '').replace(/\/$/, '')
  const port = String(req.query.port || '').replace(/[^0-9]/g, '')

  if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/.test(shop)) {
    return res.status(400).send('Neplatná adresa obchodu (musí být tvar nazev.myshopify.com).')
  }

  // Ulož port pro tento obchod — callback ho použije pro přesměrování zpět
  if (port) {
    pendingInstalls.set(shop, { port, ts: Date.now() })
    setTimeout(() => pendingInstalls.delete(shop), 10 * 60 * 1000)
  }

  // Custom distribution vyžaduje install_custom_app URL (ne standardní oauth/authorize)
  const installUrl = `https://admin.shopify.com/oauth/install_custom_app`
    + `?client_id=${encodeURIComponent(API_KEY)}`
    + `&shop=${encodeURIComponent(shop)}`

  res.redirect(installUrl)
})

// ── 2) Shopify sem přesměruje po souhlasu uživatele ───────────────────────────
app.get('/callback', async (req, res) => {
  if (!ensureConfigured(res)) return
  try {
    const { code, shop, hmac, state } = req.query
    if (!code || !shop || !hmac) return res.status(400).send('Chybí parametry od Shopify.')

    // Ověření podpisu (HMAC) — že to opravdu poslal Shopify
    const params = { ...req.query }
    delete params.hmac
    delete params.signature
    const message = Object.keys(params).sort().map(k => `${k}=${params[k]}`).join('&')
    const digest = crypto.createHmac('sha256', API_SECRET).update(message).digest('hex')
    const ok = digest.length === String(hmac).length &&
      crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(String(hmac)))
    if (!ok) return res.status(403).send('Ověření podpisu selhalo.')

    // Vyměň kód za trvalý access token
    const token = await exchangeToken(String(shop), String(code))

    // Najdi port desktop appky z pendingInstalls (nebo fallback ze state)
    const shopStr = String(shop)
    const pending = pendingInstalls.get(shopStr)
    const port = pending ? pending.port : String(state || '').split('.')[0].replace(/[^0-9]/g, '')
    if (pending) pendingInstalls.delete(shopStr)

    if (port) {
      const back = `http://localhost:${port}/done`
        + `?token=${encodeURIComponent(token)}`
        + `&shop=${encodeURIComponent(shopStr)}`
      return res.redirect(back)
    }
    res.send('Hotovo — token byl získán, ale appka neposlala port. Můžeš okno zavřít.')
  } catch (err) {
    res.status(500).send('Chyba při připojování: ' + err.message)
  }
})

// ── Výměna kódu za access token (authorization_code grant) ────────────────────
function exchangeToken(shop, code) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ client_id: API_KEY, client_secret: API_SECRET, code })
    const opts = {
      hostname: shop.replace(/^https?:\/\//, '').replace(/\/$/, ''),
      path: '/admin/oauth/access_token',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
    }
    const r = https.request(opts, resp => {
      let d = ''
      resp.on('data', c => d += c)
      resp.on('end', () => {
        try {
          const j = JSON.parse(d)
          if (j.access_token) resolve(j.access_token)
          else reject(new Error(j.error_description || j.error || 'Nepodařilo se získat token'))
        } catch (e) { reject(new Error('Neplatná odpověď od Shopify')) }
      })
    })
    r.on('error', reject)
    r.write(body)
    r.end()
  })
}

// Zdravotní kontrola — když otevřeš adresu serveru v prohlížeči
app.get('/', (req, res) => res.send('BizRank connect server běží ✓'))

const PORT = process.env.PORT || 3000
app.listen(PORT, () => console.log('BizRank connect server listening on ' + PORT))
