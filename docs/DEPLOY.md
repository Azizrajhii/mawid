# Deploy Mawid for free: Vercel + Neon

One Vercel project serves the React page and runs FastAPI as a Python function. Neon hosts the Postgres database. Both have a free plan. Count about 15 minutes.

## 1. Database (Neon)
1. Sign up at [neon.com](https://neon.com) and create a project named `mawid`. Choose the region **Europe (Frankfurt)**, close to the function.
2. Click **Connect**, turn on **Connection pooling**, and copy the connection string. Its host name contains `-pooler`.

The tables and the demo agenda are created at the first visit.

## 2. Website (Vercel)
1. Sign up at [vercel.com](https://vercel.com) with GitHub.
2. **Add New → Project**, then import `Azizrajhii/mawid`. Leave the build settings alone: `vercel.json` has them.
3. Open **Environment Variables** and add:

| Name | Value |
|---|---|
| `GEMINI_API_KEY` | Your key from [Google AI Studio](https://aistudio.google.com/apikey) |
| `DATABASE_URL` | The Neon connection string |
| `CRON_SECRET` | A long random text. Create one with `python -c "import secrets; print(secrets.token_urlsafe(32))"` |
| `DEMO_MODE` | `1` |

4. **Deploy**.

## 3. Check it
1. `https://YOUR-SITE/api/health` answers `"status":"ok"`.
2. Book an appointment in the chat. It must appear in the dashboard within 5 seconds.
3. In **Settings → Cron Jobs**, `/api/cron/reset` is listed. Press **Run**: your booking disappears.
4. Optional: run the browser tests against the live site.
   ```powershell
   cd frontend; $env:BASE_URL="https://YOUR-SITE"; npx playwright test
   ```
5. Put the live link in `README.md`, `portfolio-assets/upwork-portfolio.md` and `portfolio-assets/portfolio-card.md`.

## Or deploy from this computer
Create a token at [vercel.com/account/tokens](https://vercel.com/account/tokens), then:

```powershell
$env:VERCEL_TOKEN="..."
npx vercel link --yes --project mawid
npx vercel env add GEMINI_API_KEY --environment production   # asks for the value; repeat for each variable above
npx vercel deploy --prod
```

## Good to know
- **Live updates.** On Vercel the dashboard checks for changes every 5 seconds while the tab is visible, instead of keeping a stream open. The chat itself still streams.
- **Sleep.** Neon pauses the database after 5 minutes without visitors, and Vercel stops idle functions. The first visit after a pause takes a little longer.
- **Nightly reset.** Vercel calls `/api/cron/reset` at 02:00 UTC, which is 03:00 in Tunis. If it fails, the first visit of the day resets the demo.
- **Free limits.** The Gemini free tier allows 15 requests a minute for this model. Beyond that, the offline rules answer, so visitors can still book. Watch the Neon compute hours if traffic grows.
- **Requirements.** Vercel installs the root `requirements.txt`. It must be identical to `backend/requirements.txt`, and a test checks it.
- **WhatsApp.** Add its four variables ([WHATSAPP.md](WHATSAPP.md)) and redeploy.
