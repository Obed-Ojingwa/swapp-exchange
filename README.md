# Swapp: share your number, not your digits

Meet someone, tap **Connect** (or scan their QR), and swap numbers only when both sides accept.
You choose which number is shared: SIM 1 (default), SIM 2, or any custom number.

**Stack:** React + TypeScript PWA (Vite) · FastAPI · Supabase (Postgres + PostGIS + Auth) · Gemini free tier for conversation openers.
**Hosting:** Vercel (frontend) · Render (API) · Supabase (database and sign-in).

## How it works
- Sign in with an email link (or Google). Create your card: name, icon, numbers, WhatsApp or call.
- **Nearby:** turn visibility on to appear to others and see them. Locations snap to a ~110 m grid, expire after 20–30 min, and are never shown as coordinates.
- **Connect:** the other person gets a request. Numbers are revealed to both sides only after acceptance, using the number each person had selected at that moment.
- **Short-lived history:** every request and connection is deleted 24 hours after it is created or accepted. Save a contact to keep it.
- **QR code:** each card has a rotating QR link. Scanning it sends a request without needing location.
- **Safety:** block, remove, rate limits, one-tap delete of all your data.
- **AI:** "Suggest an opener" gives three short first messages (Gemini). Works without a key using built-in openers.

## 1. Supabase (database + sign-in)
1. Create a project at supabase.com.
2. **SQL Editor → New query →** paste `supabase/schema.sql` → **Run**.
3. **Project Settings → API:** copy the **Project URL** and the **anon public key**.
4. **Connect → Transaction pooler:** copy the URI (port 6543) and put your database password in it. This is `DATABASE_URL`.
5. **Authentication → Providers:** Email is on by default. Optional: enable Google.
6. **Authentication → URL Configuration:** set **Site URL** to your Vercel URL (after step 3 below) and add these **Redirect URLs**: `https://YOUR-APP.vercel.app/**` and `http://localhost:5173/**`.
7. Supabase's built-in email sender is rate-limited. For real traffic, add your own SMTP (for example Resend or Brevo) under Authentication → SMTP.

## 2. Render (API)
1. Push this folder to a GitHub repo.
2. Render → **New → Blueprint** → pick the repo (it reads `render.yaml`). Or create a **Web Service** with root directory `backend`, build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
3. Fill in the environment variables (see `backend/.env.example`):
   `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `FRONTEND_ORIGINS` (your Vercel URL), `GEMINI_API_KEY`.
4. Get a free Gemini key at https://aistudio.google.com/apikey. If `gemini-2.5-flash` is retired, set `GEMINI_MODEL` to a current Flash model.
5. Open `https://YOUR-API.onrender.com/health`. It should return `{"ok":true}`. The free tier sleeps after idle time, so the first request can take about 50 seconds.

## 3. Vercel (frontend)
1. Vercel → **Add New → Project** → import the repo. Set **Root Directory** to `frontend` (framework: Vite).
2. Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL` (your Render URL).
3. Deploy, then put the Vercel URL into Supabase (step 1.6) and Render's `FRONTEND_ORIGINS`.

## Run locally (VS Code)
```bash
# API
cd backend && python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt && cp .env.example .env            # fill in values
uvicorn app.main:app --reload --port 8000

# Web (second terminal)
cd frontend && npm install && cp .env.example .env                 # fill in values
npm run dev                                                        # http://localhost:5173
```
Geolocation needs HTTPS except on `localhost`. To test on your phone, deploy to Vercel or use a tunnel.

## Install on a phone
Open the Vercel URL. **Android Chrome:** menu → Install app. **iPhone Safari:** Share → Add to Home Screen.

## Known limits and next steps
- Browsers can't read SIM numbers, so users type them once. A Flutter or Kotlin wrapper could detect them on Android.
- iOS web apps can't run location in the background or send push reliably. Requests refresh every 8 seconds while the app is open. Next: Web Push (Android and installed iOS PWAs), Supabase Realtime instead of polling, event rooms, phone-number verification (OTP) before sharing.
- The rate limiter is in memory per instance. Use Redis if you scale to several API instances.
- Before launch: privacy policy and terms, and an age gate (location + strangers).
