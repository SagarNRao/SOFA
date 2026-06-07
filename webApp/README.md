# EyeFormer — Scanpath Prediction Web App

A polished Next.js web app that predicts human visual scanpaths using the [DSON model](https://huggingface.co/spaces/sagarNRao/DSON) hosted on Hugging Face Spaces.

## Stack

- **Next.js 14** (App Router)
- **Tailwind CSS** — utility-first styling
- **react-dropzone** — drag-and-drop image upload
- **react-plotly.js** — renders the scanpath visualization
- **Hugging Face Spaces** — inference backend (no GPU needed on your end)

## How it works

```
User uploads image
    └─► /api/predict (Next.js route, runs on Vercel Edge)
            ├─► POST /upload       → HF Gradio Space (sagarNRao/DSON)
            └─► POST /run/predict  → HF Gradio Space
                    └─► returns Plotly JSON + stats markdown
```

## Local Development

```bash
npm install
npm run dev
# Open http://localhost:3000
```

## Deploy to Vercel

```bash
# Option A — Vercel CLI (recommended)
npm i -g vercel
vercel

# Option B — Push to GitHub, import repo at vercel.com
# No environment variables needed — the HF Space is public.
```

> **Note:** The HF Space may take ~30 s to wake from cold start on first prediction.
> Vercel's hobby plan has a 10 s timeout for Serverless Functions — upgrade the
> `/api/predict` route to Edge Runtime or use Vercel Pro if you need longer timeouts.
> Alternatively, add a "wake-up" ping on page load (see below).

## Edge Runtime Option (avoids 10 s timeout)

Add this to `app/api/predict/route.js` if you're on Vercel's free plan:

```js
export const runtime = 'edge';
```

Edge functions have no hard timeout, but they can't use Node.js-only APIs.
The current route only uses `fetch` and `FormData`, so it's Edge-compatible.

## Project Structure

```
app/
  layout.jsx          — root layout + metadata
  page.jsx            — main UI (upload, controls, results)
  globals.css         — Tailwind + custom animations
  api/
    predict/
      route.js        — proxies upload + predict to HF Spaces
next.config.js
tailwind.config.js
```

## Credits

- Model: [EyeFormer by Salesforce Research](https://github.com/salesforce/EyeFormer)
- HF Space: [sagarNRao/DSON](https://huggingface.co/spaces/sagarNRao/DSON)
