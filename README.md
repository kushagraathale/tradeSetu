# TradeSetu

A prototype platform for Indian exporters. Exporters get their licences verified and listed, plan a shipment on one screen (best markets, the most profitable route and what they keep), then find buyers, write to them and get paid. Each buyer has one deal page that holds the messages, payment requests and route.

Planning and buyer previews are open to everyone. Before verification a buyer shows as a type, city and import volume; the name, contact and terms open once the exporter is listed.

Built with the [Sutra design system](https://kushagraathale.github.io/designsystem/). Market, route, buyer and payment data are sample figures, and payments run in sandbox mode.

## How it runs

- **Frontend:** static HTML, CSS and JavaScript with no build step, served by GitHub Pages.
- **Backend:** [Supabase](https://supabase.com). It provides Postgres with row-level security, email sign-in, private file storage and one database function, `verify_exporter()`.
- **Guest mode:** if `js/config.js` is empty, the app runs entirely in the browser and saves to `localStorage`.

With the backend switched on:

| What | Where it lives |
| --- | --- |
| Exporter profile and licence details | `exporters` table |
| Licence documents (PDF or image, up to 10 MB) | Private `licence-docs` storage bucket, in a folder named after the user's id |
| Verification result and exporter id | Written only by `verify_exporter()`, which re-runs every check on the server: PAN and GSTIN rules, the GSTIN check digit, IEC and PAN match, RCMC validity, AD code, and the uploaded files themselves |
| Conversations | `threads` and `messages` |
| Payment requests (sandbox) | `payment_requests` |
| Shortlists, saved plans, theme, language, money view | `preferences` |

Each signed-in exporter can read and change only their own rows and files. The browser can't set its own verification status. Changing a licence detail after verification puts the account back to "unverified".

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste in [`supabase/migrations/20261216000000_init.sql`](supabase/migrations/20261216000000_init.sql), and run it. If you use the Supabase CLI, `supabase db push` does the same.
3. Under **Authentication → URL Configuration**:
   - Set **Site URL** to your GitHub Pages address, for example `https://<user>.github.io/tradesetu/`.
   - Add these to **Redirect URLs**: the same Pages address, and `http://127.0.0.1:5173/` for local testing.
4. Under **Project Settings → API**, copy the **Project URL** and the **anon public** key into [`js/config.js`](js/config.js).

The anon key is meant to be public, and row-level security decides what it can do. Never put the `service_role` key in this repo.

Supabase's built-in email sender is rate-limited and meant for testing. For real users, add your own SMTP server under **Authentication → Emails**.

### 2. Run locally

```bash
python3 -m http.server 5173 --bind 127.0.0.1
```

Then open http://127.0.0.1:5173/.

### 3. GitHub Pages

Push to `main`, then open **Settings → Pages** and set **Source** to *Deploy from a branch*, choosing `main` and `/ (root)`.

## Project layout

```
index.html            App shell
css/app.css           App styles on top of Sutra
js/data.js            Sample markets, ports, importers
js/engine.js          Route costing, market ranking, licence format rules
js/map.js             Route map: sea lanes, flights and stops (approximate)
js/land.js            World land outlines from Natural Earth (public domain)
js/glossary.js        Trade-term explanations
js/i18n.js            Hindi and Marathi for verification (draft, needs native review)
js/config.js          Supabase URL and anon key
js/backend.js         Sign-in, sync, uploads, server verification
js/app.js             Router, views, state
supabase/migrations/  Database schema, security rules, verify_exporter()
vendor/               Sutra design system, supabase-js 2.120.1 (MIT)
```

## Limits of the prototype

- **Verification checks format and consistency, not live records.** A production build would call the DGFT IEC, GSTN and ICEGATE services, and a real denied-party screening provider, from `verify_exporter()` or an Edge Function.
- **Payments are simulated.** The "paid" status is set by the app, not by a payment provider's webhook.
- **The data is sample data.** Buyers, market figures and messages are illustrative, and buyer replies are auto-generated.
- **Hidden buyer names are hidden on screen only.** The sample directory ships with the page in `js/data.js`, so anyone reading the source can find them. A real directory must keep names and contacts on the server and send them only to listed exporters.
- **Deals have four stages: message sent, buyer replied, payment requested, paid.** They are worked out from stored messages and payment requests. Shipment tracking is not built.
