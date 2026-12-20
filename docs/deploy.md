# Deploy

Three parts go to Cloudflare: the scan server (Worker), the web app (Pages) and the landing page (Pages). Deploy the Worker first, because the app needs its address.

You need a free Cloudflare account and a Gemini API key from <https://aistudio.google.com/apikey>. Log in once with `npx wrangler login`.

## 1. Scan server

Run these in `workers/api`:

```sh
npx wrangler d1 create class-e-ja
npx wrangler kv namespace create HOT
```

Paste the two ids into `wrangler.toml`, in place of the zeros. Then create the tables, set the secrets and deploy:

```sh
npx wrangler d1 migrations apply DB --remote
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put TURNSTILE_SECRET
npx wrangler deploy
```

`TURNSTILE_SECRET` comes from the Cloudflare dashboard: **Turnstile → Add widget**, with the domain of the web app. The same page shows the public **site key**, needed in step 2.

Check it: `https://<worker address>/health` answers `{"ok":true}`.

Settings in `wrangler.toml`:

| Name                                    | Meaning                                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | Change these when Google retires a model                                                            |
| `DAILY_PER_DEVICE`, `DAILY_PER_IP`      | Scans per day for one device and one network                                                        |
| `DAILY_GLOBAL`                          | Scans per day for everyone. Keep it below your Gemini limit; a scan can use two requests            |
| `ALLOWED_ORIGINS`                       | Addresses that may use the server. Add the web app; keep `https://localhost`, it is the Android app |
| `TURNSTILE`                             | Must stay `"on"` in production                                                                      |

## 2. Web app

In the dashboard: **Workers & Pages → Create → Pages → Connect to Git**.

| Setting                   | Value                              |
| ------------------------- | ---------------------------------- |
| Build command             | `npm run build -w @class-e-ja/app` |
| Output directory          | `apps/app/dist`                    |
| `NODE_VERSION`            | `24`                               |
| `VITE_API_URL`            | Worker address from step 1         |
| `VITE_TURNSTILE_SITE_KEY` | Turnstile site key                 |

Then add the address of the web app to `ALLOWED_ORIGINS` in `wrangler.toml` and run `npx wrangler deploy` again. Without this, every scan fails.

## 3. Landing page

Create a second Pages project from the same repository.

| Setting                | Value                                                                      |
| ---------------------- | -------------------------------------------------------------------------- |
| Build command          | `npm run build -w @class-e-ja/web`                                         |
| Output directory       | `apps/web/dist`                                                            |
| `NODE_VERSION`         | `24`                                                                       |
| `SITE_URL`             | Address of this site                                                       |
| `PUBLIC_APP_URL`       | Address of the web app from step 2                                         |
| `PUBLIC_CONTACT_EMAIL` | Public support email. Google Play requires a contact in the privacy policy |

## After deploying

- Open the web app on a phone, scan a real routine, and share it to a second phone.
- See how much is used: `npx wrangler d1 execute DB --remote --command "SELECT * FROM stats ORDER BY day DESC LIMIT 30"`.
- When a prompt changes, raise `PROMPT_VERSION` in `workers/api/src/prompt.ts`, or old cached answers keep coming back.
