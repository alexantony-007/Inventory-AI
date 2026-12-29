# Home Inventory

A phone-first inventory app. Photograph an item and its model sticker to fill in the details,
keep items in numbered boxes with printable QR labels, store bills for warranty claims,
track assemblies like a custom PC, and get warranty alerts. Businesses can export their assets to ERPNext.

## What it does

- One photo section: add the item, its sticker and the bill in any order. Claude works out which is which, reads the
  model, serial number and printed specs, and fills in the bill details.
- Online lookup: with the model number, Claude searches the web for the exact product and adds more specs and its
  proper name. If it is not sure what the item is, it asks you ("Is this right?") instead of guessing silently.
- Build an assembly from photos: for a custom PC, upload all the part boxes, serial labels and bills (or Amazon order
  screenshots) at once. Claude works out which part is which, matches each bill line to its part, and fills in the
  serial numbers, prices, purchase dates and warranty ends. You check the list, then save. Each part keeps its own photos
  and the bill that paid for it.
- Amazon screenshots: an order-page screenshot is read like a bill (shop, order date, price, order number) and kept as the
  bill. A product-page screenshot is only used to fill in the name, model and specs.
- Small photos: every photo is shrunk on the phone before it is uploaded, to about 50 KB for item photos, 80 KB for
  stickers and 100 KB for bills (WebP where the phone supports it, otherwise JPEG).
- Books: photograph shelves or stacks and every book is listed (title, author) and saved as its own item, with the shelf
  photo kept once. Check the list before saving.
- Dark theme: Settings has Same as phone, Light and Dark.
- Background cleaning: the item photo's background is removed on the phone itself (nothing is uploaded), and the small
  result is what gets stored
- Boxes with unique QR codes, printed on A4 label sheets at a size you choose
- "Which box is it in?" search
- Assemblies with components, each with its own bill, date and specs. Tap any photo to enlarge.
- Toolboxes: photograph wrench and socket sets laid out, and each tool is listed and saved as its own item
  (for example "13 mm combination wrench"), so a single broken tool is easy to replace.
- Small photo storage: Claude reads a sharp copy, but only a smaller copy (about 100 to 200 KB) is kept
- Warranty alerts by email and phone notification
- Many households. One person can own several houses (a home, a beach house, a workshop) and switch between them from the top bar. Each house has its own owner and sub-accounts. Members add items, only the owner edits or deletes.
- Home or business households. Business households get asset tags, supplier names and an ERPNext 16 Excel export.
- Value report with PDF export
- Currency can be changed per item. The language is chosen once at setup (screens are English for now).

## Install in about 10 minutes

You need free accounts on GitHub, Vercel and Supabase, plus a Claude API key from console.anthropic.com.
Photo reading uses your own key, so you pay only for the photos you read, a few cents each.

1. Create a Supabase project. Open the SQL Editor, paste all of `supabase/schema.sql`, and run it.
2. In Supabase Storage, create a **private** bucket named `photos`.
3. Click the button below. Vercel copies the project into your account and asks for your keys.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/YOUR-USERNAME/home-inventory&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,ANTHROPIC_API_KEY,CRON_SECRET,NEXT_PUBLIC_SITE_URL&envDescription=Keys%20needed%20to%20run%20the%20app&envLink=https://github.com/YOUR-USERNAME/home-inventory%23keys)

4. In Supabase, open Authentication, then URL Configuration. Add your Vercel address as the Site URL and as an allowed redirect.
5. Open your site, create an account and set up your household.

Replace `YOUR-USERNAME` in the button link with your GitHub username.

## Keys

| Name | Where to get it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase, Project Settings, API |
| `ANTHROPIC_API_KEY` | console.anthropic.com |
| `CRON_SECRET` | Any long random text |
| `NEXT_PUBLIC_SITE_URL` | Your Vercel address, for example `https://my-inventory.vercel.app` |
| `RESEND_API_KEY` (optional) | resend.com, for email alerts |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (optional) | Run `npx web-push generate-vapid-keys`, for phone alerts |
| `ANTHROPIC_MODEL` (optional) | Overrides the Claude model used to read photos |

Never commit real keys. `.env.local` is already ignored by git.

## Run it on your computer

```bash
npm install
cp .env.example .env.local   # then fill in the keys
npm run dev
```

## Google sign-in (optional)

Turn on the Google provider in Supabase under Authentication, Providers.

## Install it on your phone (PWA)

Open your site in Chrome on Android or Safari on iPhone, then use Add to Home Screen (Android also shows an Install button
in Settings). It opens full screen like an app, with a bottom bar, and shows an offline page when there is no internet.
Only icons and built files are cached on the phone. Your inventory is never stored offline.

## Photo reading, online lookup and background cleaning

- **Web search must be switched on** for your Anthropic account (Anthropic Console, Privacy settings) for the online
  lookup to work. Without it the app still reads the photos and tells you the lookup was not available.
  To switch the lookup off completely, set `WEB_LOOKUP=off`. Each lookup costs a few cents.
- **Background cleaning** runs in the browser using the small U2-Net model and ONNX Runtime (both in `public/`).
  The first time, the phone downloads about 20 MB, then keeps it. If the item is not clear in the photo, the original
  photo is kept. You can always tap "Use original photo".
- See `THIRD_PARTY_NOTICES.md` for the licences of these two parts.

## Alerts

A separate daily job (`/api/keepalive`) reads from the database once a day so the free Supabase project is never paused,
and it needs no secret. Check it in Vercel under Settings, Cron Jobs.

The warranty alert job (`/api/cron/daily`, needs `CRON_SECRET`) checks for warranties ending in 30, 7 and 1 days and sends an email and a phone notification
to everyone in that household. The same job reads from the database once a day, so the free Supabase project is never
paused for being idle. On iPhone, add the site to the Home Screen before turning on phone alerts.
Without a verified domain, Resend only delivers email to your own address.

## ERPNext export

Tick **This is a business** when setting up. Edit the category lists in `src/lib/constants.ts` to match your ERPNext
asset categories. The owner can then download an Excel file from Settings with four sheets:

1. **1 Items**: fixed-asset items. Import this first (Data Import, doctype Item).
2. **2 Assets**: the assets. Import this second (Data Import, doctype Asset).
3. **Missing categories**: categories not in ERPNext yet. Create these before importing.
4. **Warnings**: items missing a purchase date or price, or priced in another currency.

A toolbox that is priced as a whole is exported as one asset, and its individual tools stay in the app.
A custom PC (parts priced separately) is exported part by part.

Column names, the item group, the unit and the default location are listed at the top of
`src/app/api/export/erpnext/route.ts`. Compare them with the template ERPNext gives you under Data Import, Download Template.

## Licence

MIT
