# Deploy on Render

## 1. Push your code to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git branch -M main
git push -u origin main
```

(If the repo already exists, just push.)

---

## 2. Create a PostgreSQL database on Render

1. Go to [dashboard.render.com](https://dashboard.render.com) and sign in.
2. Click **New +** → **PostgreSQL**.
3. Name it (e.g. `wallet-db`), pick a region, leave plan as Free (or choose paid).
4. Click **Create Database**.
5. Wait until the DB is **Available**.
6. Open the DB → **Info** tab. Copy **Internal Database URL** (use this for the app so it talks to the DB inside Render). Keep the tab open; you’ll need it in the next step.

---

## 3. Create a Web Service (your app)

1. **New +** → **Web Service**.
2. Connect your GitHub account if needed, then select the repo that has this project.
3. Use:
   - **Name:** e.g. `internal-wallet-service`
   - **Region:** same as the DB
   - **Branch:** `main`
   - **Root Directory:** leave blank (repo root)
   - **Runtime:** Node
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
4. Under **Environment**:
   - Add:
     - **Key:** `DATABASE_URL`  
     - **Value:** paste the **Internal Database URL** from step 2 (from the DB’s Info tab).
   - Add (optional):
     - **Key:** `NODE_ENV`  
     - **Value:** `production`
5. Click **Create Web Service**. Render will build and deploy.

---

## 4. Run migrations and seed (one time)

The DB is empty until you run the schema and seed. Two options.

**Option A – Render Shell (recommended)**

1. In the dashboard, open your **Web Service** (the app, not the DB).
2. Open the **Shell** tab (top right).
3. In the shell, run:

   ```bash
   node scripts/migrate.js
   ```

   This uses the same `DATABASE_URL` the app has, so it will create tables and seed data.

**Option B – From your machine**

1. In the Render dashboard, open your **PostgreSQL** service.
2. **Info** tab → copy **External Database URL** (only for “From your machine”; the app must use Internal).
3. On your machine (with Node and this repo):

   ```bash
   cd /path/to/dino-ventures
   DATABASE_URL='paste_external_url_here' node scripts/migrate.js
   ```

After this, your app and DB are set up.

---

## 5. Check the app

- In the Web Service page, use the **URL** Render shows (e.g. `https://internal-wallet-service-xxxx.onrender.com`).
- Try:
  - `https://YOUR_APP_URL/health`
  - `https://YOUR_APP_URL/api/v1/wallets/750e8400-e29b-41d4-a716-446655440001/balance`  
  (Alice’s account from seed.)

---

## 6. (Optional) Use a Render “release” command to run migrations on every deploy

If you want migrations to run automatically on each deploy:

1. Web Service → **Settings**.
2. Find **Release Command** (under Build & Deploy).
3. Set it to: `node scripts/migrate.js`
4. Save.  
Note: Your migration/seed script should be safe to run repeatedly (e.g. use `IF NOT EXISTS` or skip seed after first run). The current seed uses fixed IDs; re-running it will hit unique constraint errors. So either keep “run once” (step 4) or change the seed to be idempotent before using a release command.

---

## Summary

| Step | What you do |
|------|-------------|
| 1 | Push code to GitHub |
| 2 | Create PostgreSQL on Render, copy Internal Database URL |
| 3 | Create Web Service, connect repo, set Build/Start and `DATABASE_URL` |
| 4 | Run `node scripts/migrate.js` once (Shell or locally with External URL) |
| 5 | Open app URL and test `/health` and balance endpoint |
