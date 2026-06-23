# BizRank connect server

Malý backend, který zajišťuje **jednoklikové „Připojit Shopify"** v aplikaci BizRank.

Drží v sobě `client secret` (proto musí běžet na serveru, ne v desktop appce) a po
souhlasu uživatele vymění kód za **trvalý** Shopify access token, který pošle zpátky
do desktop aplikace.

## Endpoints
- `GET /` — kontrola, že server běží
- `GET /install?shop=...&port=...` — start připojení (otevírá desktop appka)
- `GET /callback` — sem volá Shopify po souhlasu; vymění kód za token

## Potřebné proměnné prostředí
Viz `.env.example`:
- `SHOPIFY_API_KEY` — Client ID Shopify aplikace
- `SHOPIFY_API_SECRET` — Client secret (tajné)
- `SHOPIFY_SCOPES` — `read_orders,read_customers,read_products`
- `HOST` — veřejná adresa tohoto serveru (doplní se po nasazení)

## Spuštění lokálně
```
npm install
npm start
```

## Nasazení
Nasazuje se na hosting (Render / Railway / Vercel). Kořenová složka = `server`.
Spouštěcí příkaz: `npm start`. Proměnné prostředí se zadají v nastavení hostingu.
Po nasazení se veřejná adresa serveru vloží do `HOST` a do Shopify aplikace jako
povolená **redirect URL**: `https://<adresa-serveru>/callback`.
