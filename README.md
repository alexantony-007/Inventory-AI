# Home Inventory

A phone-first inventory app. Photograph things and the details are filled in for you. Keep them in boxes with QR labels,
store the bills, and get a warning before a warranty ends. Home or business. Free to run.

## What it does

- **One Add button.** Add photos of anything. If it is one item, its sticker and bill are read and filled in. If a photo
  shows several things, you are asked once: *separate items* (books, tools, five Wi-Fi access points) or *parts of one
  assembled item* (a custom PC).
- **Reads stickers and bills.** Brand, model, serial number and specs from the label. Date, price and warranty from the
  bill or an Amazon order screenshot. A product-page screenshot fills in the name and specs.
- **Looks up more online.** With the model number, Claude searches the web for the exact product. If it is not sure what
  the item is, it asks you instead of guessing.
- **Boxes and QR labels.** Print A4 label sheets at the size you choose. Scan a label to see what is inside. The owner
  can rename a box, tick several items to move them to another box or delete them, and delete a box once it is empty.
- **User manuals.** When the online lookup finds the maker's official manual, a checked link to the PDF is saved on the
  item.
- **A family wardrobe.** Photos of clothes are cut out on the phone (hangers removed, with a touch-up editor), sorted into
  closets for each person, and the stylist suggests outfits for any event. Kids only see their own clothes. Clothes found
  among other photos are offered to the wardrobe automatically.
- **Warranty alerts** by email and phone notification.
- **Clean photos, small files.** The item's background is removed on the phone, and every photo is shrunk before upload
  (about 50 KB for items, 80 KB for stickers, 100 KB for bills).
- **Several houses** in one login, each with an owner and sub-accounts. Members add items. Only the owner edits or deletes.
- **Home or business.** Business houses get asset tags, suppliers and an ERPNext 16 Excel export.
- **Installable on a phone** (PWA), with a dark theme.

## Install in about 10 minutes

You need free accounts on GitHub, Vercel and Supabase, plus a Claude API key from console.anthropic.com.

1. Create a Supabase project. In the SQL Editor, paste all of `supabase/schema.sql` and run it.
2. In Supabase Storage, create a **private** bucket named `photos`.
3. Click the button. Vercel copies the project into your account and asks for the values below.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/alexantony-007/Inventory-AI&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,ANTHROPIC_API_KEY,CRON_SECRET,NEXT_PUBLIC_SITE_URL,ADMIN_EMAIL,SHOW_LANDING_PAGE&envDescription=ADMIN_EMAIL%20is%20your%20email%3A%20new%20people%20need%20your%20approval.%20SHOW_LANDING_PAGE%20is%20true%20or%20false.&envLink=https://github.com/alexantony-007/Inventory-AI%23settings)

4. In Supabase, open Authentication, then URL Configuration. Add your Vercel address as the Site URL and a redirect.
5. Open your site, create an account (the admin email is let in automatically) and set up your house.

If you copy this project to your own GitHub account, change the address in the button link. Already installed an older version? Run
`supabase/migrations/002_access_and_keys.sql` once in the Supabase SQL Editor. Nothing else changes.

## Settings

Set these in Vercel under Settings, Environment Variables.

| Name | What it is |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase, Project Settings, API |
| `ANTHROPIC_API_KEY` | Claude key used when a house has not added its own (see below) |
| `CRON_SECRET` | Any long random text. Protects the warranty alert job |
| `NEXT_PUBLIC_SITE_URL` | Your site address, for example `https://my-inventory.vercel.app` |
| `ADMIN_EMAIL` | **Your email.** Turns on approval: new people can only use the site after you approve them |
| `REQUIRE_APPROVAL` | Optional. `false` switches approval off even if `ADMIN_EMAIL` is set |
| `RESEND_API_KEY`, `EMAIL_FROM` | Needed to send approval and alert emails. See below |
| `SHOW_LANDING_PAGE` | `false` hides the public front page. Visitors then go straight to the login |
| `NEXT_PUBLIC_GITHUB_URL` | Optional. Address of the code for the front page. Defaults to https://github.com/alexantony-007/Inventory-AI |
| `LOGIN_NOTICE` | Optional. A message shown on the login page, for example that this is a private test site |
| `REQUIRE_OWN_KEY` | Optional. `true` makes every house add its own Claude key |
| `KEY_ENCRYPTION_SECRET` | Optional. Secret used to encrypt saved Claude keys. Defaults to your service role key |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Optional, for phone alerts: `npx web-push generate-vapid-keys` |
| `WEB_LOOKUP` | `off` switches the online spec lookup off |
| `ANTHROPIC_MODEL` | Optional. Overrides the Claude model |

## Approving people

When `ADMIN_EMAIL` is set, anyone new has to ask for access. You get an email with Approve and Deny links, and the same
requests are listed in Settings, Admin, Access requests.

- A request that is not approved within **24 hours expires**, and the person has to ask again. Nobody gets in by waiting.
- People who already had an account before approval was switched on keep their access.
- The email goes to **your** `ADMIN_EMAIL`. If you install your own copy, requests go to the email you enter, never to anyone else's.
- Approval emails use Resend. Add your domain in Resend, then set `EMAIL_FROM` to an address on it, for example
  `Home Inventory <noreply@yourdomain.com>`. With the test sender `onboarding@resend.dev`, Resend only delivers to your own
  Resend account email.

## Using your own Claude key

In Settings, Claude API key, the owner of a house can add a personal key. It is checked, stored encrypted, and used for
that house's photo reading instead of the site's key, so the usage is billed to that key. Set `REQUIRE_OWN_KEY=true` if
you do not want to pay for other people's usage at all.

## The wardrobe

Switch it on once by running `supabase/migrations/003_wardrobe.sql` in the Supabase SQL Editor (new installs already have
it). The owner adds the people under Wardrobe, People, and can link a person to one of the house's accounts so that
account sees only that person's clothes. The owner sees everything.

## Run the database on your own server

You can keep the app on Vercel and run the database on your own machine (for example Unraid) with Supabase's Docker
setup. See `selfhost/UNRAID.md`.

## Run it on your computer

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

## Google sign-in (optional)

Turn on the Google provider in Supabase under Authentication, Providers.

## Alerts and keeping Supabase awake

A daily job checks for warranties ending in 30, 7 and 1 days and sends an email and a phone notification. A separate daily
job (`/api/keepalive`, no secret needed) reads from the database once a day so the free Supabase project is never paused.
On iPhone, add the site to the Home Screen before turning on phone alerts.

## Photo reading, online lookup and background cleaning

- **Web search must be switched on** for your Anthropic account for the online lookup to work. Without it the app still
  reads the photos and says the lookup was not available. Each lookup costs a few cents.
- **Background cleaning** runs in the browser (U2-Net and ONNX Runtime, both in `public/`). The first time, the phone
  downloads about 20 MB, then keeps it. If the item is not clear, the original photo is kept.
- See `THIRD_PARTY_NOTICES.md` for licences.

## ERPNext export

Tick **This is a business** when setting up. Edit the category lists in `src/lib/constants.ts` to match your ERPNext asset
categories. The owner can then download an Excel file from Settings with four sheets: Items (import first), Assets
(import second), Missing categories (create these in ERPNext first) and Warnings. Column names, item group, unit and
default location are at the top of `src/app/api/export/erpnext/route.ts`. Compare them with ERPNext's own template under
Data Import, Download Template.

## Licence

MIT
