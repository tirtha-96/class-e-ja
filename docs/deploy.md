# Deploy

Everything runs on Cloudflare Workers: the scan server, and the two websites as static files.

| Part         | Address                                             |
| ------------ | --------------------------------------------------- |
| Landing page | <https://class-e-ja.class-e-ja-api.workers.dev>     |
| Web app      | <https://class-e-ja-app.class-e-ja-api.workers.dev> |
| Scan server  | <https://class-e-ja-api.class-e-ja-api.workers.dev> |

## Update a part

Log in once with `npx wrangler login`, then run one of these:

```sh
npm run deploy -w @class-e-ja/api
npm run deploy -w @class-e-ja/app
npm run deploy -w @class-e-ja/web
```

The websites read their public settings from `.env.deploy`, which is git-ignored. On another computer, create it from the `.env.example` next to it:

- `apps/app/.env.deploy`: `VITE_API_URL` and `VITE_TURNSTILE_SITE_KEY`
- `apps/web/.env.deploy`: `SITE_URL`, `PUBLIC_APP_URL` and `PUBLIC_CONTACT_EMAIL`. Google Play requires a contact in the privacy policy

## Set up again in another account

Run these in `workers/api`, and paste the two ids into `wrangler.toml`:

```sh
npx wrangler d1 create class-e-ja
npx wrangler kv namespace create HOT
npx wrangler turnstile widget create "Class-e Ja! app" --domain <web app domain> --mode managed
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put TURNSTILE_SECRET
```

Settings in `wrangler.toml`:

| Name                                    | Meaning                                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | Change these when Google retires a model                                                            |
| `DAILY_PER_DEVICE`, `DAILY_PER_IP`      | Scans per day for one device and one network                                                        |
| `DAILY_GLOBAL`                          | Scans per day for everyone. Keep it below your Gemini limit; a scan can use two requests            |
| `ALLOWED_ORIGINS`                       | Addresses that may use the server. Add the web app; keep `https://localhost`, it is the Android app |
| `TURNSTILE`                             | Must stay `"on"` in production                                                                      |

## After deploying

- Open the web app on a phone, scan a real routine, and share it to a second phone.
- See how much is used: `npx wrangler d1 execute DB --remote --command "SELECT * FROM stats ORDER BY day DESC LIMIT 30"`.
- When a prompt changes, raise `PROMPT_VERSION` in `workers/api/src/prompt.ts`, or old cached answers keep coming back.
