# WAREHOUSE // INV

Mobile-friendly warehouse inventory tracker. Workers scan a QR code on a bin with their phone camera and update qty/status. A visual map shows the whole warehouse at a glance.

- **Stack:** React (Vite) + Firebase Realtime Database + html5-qrcode
- **Hosting:** GitHub Pages — `https://1234zahradnik.github.io/warehouseM-/`
- **Firebase project:** `warehouse-c0bdc` ([console](https://console.firebase.google.com/project/warehouse-c0bdc))

---

## Step 1 — Firebase setup (walkthrough)

You already created the Firebase project at `warehouse-c0bdc`. To finish setup:

### 1a. Confirm the Realtime Database exists

1. Open <https://console.firebase.google.com/project/warehouse-c0bdc/database>.
2. If it says "Create Database," click it. Pick your region (US is fine — note it, you'll need it). Start in **test mode**. This sets `.read/.write: true` which is what we want during the build.
3. You should land on the empty database view. Note the URL in the address bar — the host part is your `databaseURL` (e.g. `https://warehouse-c0bdc-default-rtdb.firebaseio.com`). If your region is Europe/Asia, the host will be different — **update `src/firebaseConfig.js` to match**.

### 1b. Register a Web App and grab the config

1. Click the gear icon → **Project settings**.
2. Scroll down to **Your apps**. Click the `</>` icon to add a Web app (if you haven't already).
3. App nickname: `warehouse-web`. Skip Firebase Hosting setup.
4. Firebase will display a `firebaseConfig = { ... }` block. Copy these three values into `src/firebaseConfig.js`, replacing the `TODO_PASTE_…` placeholders:
   - `apiKey`
   - `messagingSenderId`
   - `appId`

### 1c. Set the database rules (development)

1. In the console → **Realtime Database** → **Rules** tab.
2. Paste:

   ```json
   {
     "rules": {
       ".read": true,
       ".write": true
     }
   }
   ```

3. Click **Publish**.

**These rules are wide open and only safe during development.** Lock them down before printing labels and rolling this out to workers. The production rules are at the bottom of this README.

### 1d. Seed a few test bins

1. In the console → **Realtime Database** → **Data** tab.
2. Click the `⋮` menu in the top-right of the data tree → **Import JSON**.
3. Choose `seed/seed.json` from this repo. This loads 10 sample bins, 3 sample items, and a couple of inventory rows so you can test the bin page immediately.

---

## Step 2 — Run the app locally

```sh
cd C:\Users\miles\warehouse
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173/warehouseM-/`). Try:

- **Home page** — entry points to the rest of the app
- **/bin?id=A-01-03-B** — the core bin page; should show "Pneumatic Cylinder 63mm" with qty 12 if the seed loaded correctly
- **/bin?id=PNEUM-01-01-A** — visual-tracked bin (Hydraulic Oil drum); shows FULL/PARTIAL/EMPTY buttons
- **/scan** — opens the camera; needs HTTPS on phones (works fine on localhost during dev)

> **Test on your phone:** while `npm run dev` is running, the terminal shows a "Network" URL like `http://192.168.x.x:5173/warehouse/`. Open that on your phone connected to the same Wi-Fi. The camera scan won't work over plain HTTP on a phone — use the deployed HTTPS URL for camera testing.

---

## Step 3 — Deploy to GitHub Pages

1. Create an empty GitHub repo named `warehouse` under your account (`1234zahradnik`).
2. Initialize, commit, and push from this folder:

   ```sh
   cd C:\Users\miles\warehouse
   git init
   git add .
   git commit -m "initial scaffold"
   git branch -M main
   git remote add origin https://github.com/1234zahradnik/warehouseM-.git
   git push -u origin main
   ```

3. Deploy:

   ```sh
   npm run deploy
   ```

   This builds into `dist/` and force-pushes to the `gh-pages` branch.

4. In your repo on GitHub → **Settings** → **Pages** → set Source = `Deploy from a branch`, Branch = `gh-pages`, Folder = `/ (root)`. Save.
5. Wait ~30s, then visit `https://1234zahradnik.github.io/warehouseM-/`.

---

## Step 4 — Print QR labels

```sh
cd C:\Users\miles\warehouse
pip install qrcode pillow
python scripts/generate_qr.py
```

Labels go into `./labels/`. Print 5–10, stick them on real bins, scan with your phone to verify the flow end-to-end **before** generating hundreds.

Edit the `BINS` list in `scripts/generate_qr.py` once you have the full list of bin addresses.

---

## Project layout

```
warehouse/
├─ index.html
├─ package.json
├─ vite.config.js
├─ public/
│  └─ 404.html              # GitHub Pages SPA fallback
├─ seed/
│  └─ seed.json             # Import this into Firebase to bootstrap test data
├─ scripts/
│  └─ generate_qr.py        # Bin QR label generator
└─ src/
   ├─ main.jsx
   ├─ App.jsx               # Routes + ?bin= → /bin redirect
   ├─ firebaseConfig.js     # ← Fill in TODO values from the console
   ├─ styles.css            # Dark industrial HMI theme
   ├─ components/
   │  └─ Header.jsx
   ├─ lib/
   │  ├─ status.js          # deriveStatus() — single source of truth
   │  └─ session.js         # "who am I" until Firebase Auth is wired
   └─ pages/
      ├─ Home.jsx           # Placeholder until SVG map is built
      ├─ BinPage.jsx        # ★ Core feature — read/write a bin
      ├─ ScanPage.jsx       # ★ Camera scan + manual fallback
      ├─ ItemsPage.jsx      # TODO step 7
      ├─ AlertsPage.jsx     # TODO step 7
      └─ AdminPage.jsx      # TODO step 9
```

---

## Production Firebase rules (apply before go-live)

```json
{
  "rules": {
    ".read": "auth != null",
    ".write": "auth != null"
  }
}
```

When you flip to these, you'll need to wire up Firebase Auth (anonymous, email, or Google sign-in) in the app. Don't forget to do this before printing all the labels.

---

## What's next

Per the plan:

5. ✅ Bin page (done — this scaffold)
6. ✅ Scan page (done — this scaffold)
7. Items list + Alerts page
8. SVG/CSS map view with live status colors
9. Admin page (items / locations / users)
10. Deploy
11. Print QR labels
