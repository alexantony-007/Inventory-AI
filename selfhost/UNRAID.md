# Run the database on your Unraid server

The app stays on Vercel. Only the database, logins and photo storage move to your own server, using Supabase's
official Docker setup. Photos then live on your own disks: no storage limit, and no free-plan pause.

What you need: Unraid with Docker, a few GB of free RAM (check Supabase's self-hosting page for the current minimum),
a domain on Cloudflare (free), and your Vercel project.

## 1. Get Supabase's Docker files

Open the Unraid terminal. If `git` is missing, do this step on another computer and copy the `docker` folder over.

```bash
cd /mnt/user/appdata
git clone --depth 1 https://github.com/supabase/supabase supabase-src
mkdir supabase-inventory
cp -r supabase-src/docker/. supabase-inventory/
cd supabase-inventory
cp .env.example .env
sh utils/generate-keys.sh --update-env
```

The last line creates the secrets and the two API keys for you and writes them into `.env`. Keep that file private.
Open `.env` and note these values, you need them for Vercel: `ANON_KEY` and `SERVICE_ROLE_KEY`.

## 2. Tell it your web addresses

Edit `.env`. Use your own domain names in place of the examples.

```
SUPABASE_PUBLIC_URL=https://db.kachappilly.one
API_EXTERNAL_URL=https://db.kachappilly.one/auth/v1
SITE_URL=https://inventoryai.kachappilly.one
ADDITIONAL_REDIRECT_URLS=https://inventoryai.kachappilly.one/auth/callback
DASHBOARD_USERNAME=supabase
DASHBOARD_PASSWORD=choose-a-long-password
```

**Email for sign-up confirmations.** The default setting has no mail server, so choose one:

- Easiest for private use: `ENABLE_EMAIL_AUTOCONFIRM=true` (people can sign in without confirming their email; your
  approval step still controls who gets in).
- Better: your Resend account as the mail server:
  `SMTP_HOST=smtp.resend.com`, `SMTP_PORT=465`, `SMTP_USER=resend`, `SMTP_PASS=<your Resend API key>`,
  `SMTP_ADMIN_EMAIL=noreply@kachappilly.one`, `SMTP_SENDER_NAME=Home Inventory`.

## 3. Start it

```bash
sh run.sh start
docker ps        # the supabase-* containers should say healthy
```

Open `http://YOUR-UNRAID-IP:8000` on your home network. That is the Supabase dashboard (Studio). Sign in with
`DASHBOARD_USERNAME` and `DASHBOARD_PASSWORD`.

## 4. Create the tables

In the dashboard, open SQL Editor. Paste all of `supabase/schema.sql` from the app and run it. Then run
`selfhost/create-photos-bucket.sql`. (The app also creates the photos folder by itself the first time it is missing.)

## 5. Reach it from the internet, safely

Vercel has to reach your server, so give it an HTTPS address. A Cloudflare Tunnel does this without opening a port on
your router.

1. In Cloudflare Zero Trust, create a tunnel and install `cloudflared` on Unraid (Community Apps has a container for it).
2. Add a public hostname `db.kachappilly.one` pointing to `http://YOUR-UNRAID-IP:8000`.
3. **Only expose the three paths the app needs.** If you manage the tunnel from a file, use
   `selfhost/cloudflared-config.example.yml`. In the web dashboard, add a path rule for each of `auth/v1`, `rest/v1` and
   `storage/v1`. This keeps the dashboard (Studio) and the database private on your home network.
4. Never forward port 5432 (Postgres) or 8000 on your router.

The gateway already allows browsers on other websites (your Vercel site) to call it.

## 6. Point the app at it

In Vercel:

1. Open Integrations (or Storage) and **remove the Supabase integration**. It keeps writing its own values and would
   overwrite yours.
2. In Settings, Environment Variables, set:
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://db.kachappilly.one`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = `ANON_KEY` from your `.env`
   - `SUPABASE_SERVICE_ROLE_KEY` = `SERVICE_ROLE_KEY` from your `.env`
   - `KEY_ENCRYPTION_SECRET` = any long random text (keeps saved Claude keys readable if you ever change keys)
3. Delete the leftover `POSTGRES_*`, `SUPABASE_JWT_SECRET` and `SUPABASE_URL` style variables. The app does not use them.
4. Redeploy.

Your old Supabase cloud data does not move by itself. If you only have test data, start fresh. Ask for a migration
script if you need to keep it.

## 7. Back it up

Use `selfhost/backup.sh` from Unraid's User Scripts plugin, nightly. It saves a database dump and a copy of the photos
folder, and keeps 14 days. Try a restore once before you rely on it.

## Good to know

- Updates are yours to do: pull the newer Docker files from Supabase and compare your `.env` with the new `.env.example`.
- If the server or your internet is down, the site shows errors until it is back.
- Google sign-in is not set up by Supabase's default compose file. Skip it at first.
- The warranty alerts and keep-alive jobs still run on Vercel. The keep-alive is not needed on your own server, but it
  does no harm.
