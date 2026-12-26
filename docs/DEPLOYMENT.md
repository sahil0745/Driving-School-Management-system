# Deployment

Nothing has been deployed yet. These files are ready: [render.yaml](../render.yaml) for the API and database, [client/vercel.json](../client/vercel.json) for the website. The project must first be in a GitHub repository.

## 1. API and database on Render

1. In Render, choose New, Blueprint, and select the repository. It reads `render.yaml`.
2. Fill in the values it asks for:
   - `APP_URL` and `CORS_ORIGINS`: the website address from step 2 (update them after step 2)
   - `OWNER_EMAIL` and `OWNER_PASSWORD`: your first sign-in. Change the password after signing in, then delete `OWNER_PASSWORD` here
   - `GEMINI_API_KEY`, `MAKE_WEBHOOK_URL`, `MAKE_WEBHOOK_TOKEN`: optional
3. Open `https://<your-api>/health`. It should say `ok`.

Each start applies new migrations and adds missing reference data such as courses and skills. Leave `DEMO_PASSWORD` empty unless you want the fictional demo data.

`render.yaml` uses paid plans on purpose. A free web service sleeps when idle, which stops reminders, and has no disk for documents. Check Render's current prices before you confirm.

**Railway or another host:** build with `npm ci && npm run build` and start with `npm run migrate && npm run seed && npm start`, both in the `server` folder, with the same variables. The database must allow the `btree_gist` extension; Render, Railway, Neon and Supabase do.

## 2. Website on Vercel

1. In `client/vercel.json`, replace `YOUR-API-HOST` with the API's host name and commit.
2. In Vercel, import the repository and set Root Directory to `client`.
3. Put the website address in `APP_URL` and `CORS_ORIGINS` on Render.

Vercel passes `/api` on to Render, so the browser talks to one address and the session cookie stays first-party. That adds one proxy, which is why `TRUST_PROXY_HOPS` is 2.

## 3. Documents

Files go to `UPLOAD_DIR`, which `render.yaml` places on a persistent disk. To use Cloudinary instead, set `STORAGE_PROVIDER=cloudinary` and the three Cloudinary keys. Upload and open one document afterwards: the Cloudinary path has not been tested against a real account.

## 4. Check after deploying

- Sign in, reload the page, and confirm you are still signed in.
- Book and cancel a lesson.
- Upload a document and open it.
- Keep `MAKE_DRY_RUN=true`, submit an enquiry, and confirm it shows as a dry run under Automation.
- Follow [Turning on real email](MAKE.md#turning-on-real-email) when you are ready.
- Turn on database backups with your host.

Run one API instance, or set `RUN_SCHEDULER=false` on the extra ones. Events are never sent twice either way, but request limits are counted per instance.
