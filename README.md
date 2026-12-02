# Parity

Parity is a workplace equity tool that calculates the gender pay gap for a given job role, showing the gap in dollars per paycheck, per year, and over a 30-year career. It runs as a React web dashboard and as a Chrome extension that reads LinkedIn job postings, and both use the same Flask backend.

Built solo at **RoseHack 2026 (UC Riverside):** Best Female Hacker, Wolfram Award. See [Devpost](https://devpost.com/software/parity-r0e8bt).

<!-- TODO: screenshots -->
<!--
| Web dashboard | Chrome extension |
|---|---|
| ![Dashboard](docs/images/dashboard.png) | ![Extension](docs/images/extension.png) |
-->

---

## Why

Pay gap statistics usually come as national averages, separate from the decisions they affect. Parity applies them to the specific role a person is considering, while they are evaluating a posting or an offer, and turns the percentage into concrete dollar amounts and a negotiation target.

---

## Features

**Analysis output**

| Category | Metrics |
|---|---|
| Gap | Annual, monthly, and per-paycheck difference; gap %; cents earned per dollar |
| Career impact | 30-year lifetime loss (compounded), lost 401(k) savings, years of extra work to catch up |
| Negotiation | Target salary, required % increase, talking points |
| Benchmarks | Comparison against industry and national average gaps |

**Web dashboard:** Form-based input (job title, years of experience, location), Recharts visualizations, and search over 29 engineering and science roles.

**Chrome extension (Manifest V3):** Parses the job title and location from LinkedIn postings and shows the same analysis in a popup. A `MutationObserver` re-parses when you switch jobs, since LinkedIn updates the page without reloading.

---

## Architecture

```
 ┌──────────────────────┐      ┌──────────────────────┐
 │  React dashboard     │      │  Chrome extension    │
 │  (localhost:3000)    │      │  content script →    │
 │                      │      │  service worker →    │
 │                      │      │  popup               │
 └──────────┬───────────┘      └──────────┬───────────┘
            │        REST (JSON)          │
            └──────────────┬──────────────┘
                           ▼
              ┌─────────────────────────┐
              │  Flask API  (:5001)     │
              │  PayFairAnalyzer        │
              └────────────┬────────────┘
          ┌────────────────┼─────────────────┐
          ▼                ▼                 ▼
  Baseline dataset    Wolfram|Alpha     Wolfram Cloud
  (Census / BLS JSON)   API (optional)   APIFunction (optional)
```

Salary lookups go through three tiers, so a slow or missing external API never blocks a response. The local baseline dataset comes first. Wolfram|Alpha is next, with a 5-second timeout. If neither has the role, the salary is estimated from the most similar roles in the dataset. Every response includes a `data_source` field and a `used_wolfram` flag, so the client can show where the numbers came from.

---

## Data

`backend/data/salary_baseline.json` holds 29 STEM roles. Each entry has male and female median salaries, gap %, industry, sample size, and source. The figures are compiled from public 2024 data:

- **U.S. Census Bureau, American Community Survey (ACS):** median earnings by occupation and sex
- **Bureau of Labor Statistics (BLS), Occupational Employment and Wage Statistics:** wage and career progression data

Roles not in the dataset are looked up through Wolfram|Alpha if an API key is configured.
---

## How the calculations work

**Experience adjustment.** Base salaries are adjusted for years of experience using tiered growth rates. Raises are largest early in a career and get smaller over time:

| Years of experience | Annual growth (technology roles) |
|---|---|
| 0–3 | 10% |
| 4–7 | 5% |
| 8–15 | 3% |
| 15+ | 2% |

Other industry categories use different rates (see `backend/salary_utils.py`). This tapering pattern follows BLS career progression data and matches the Mincer earnings equation, a standard labor economics model in which earnings rise with experience at a decreasing rate. A tiered model fits that pattern better than a flat linear raise.

**Lifetime loss.** The gap stays the same as a percentage, so its dollar size grows as both salaries get raises. The calculation assumes a 3% annual raise (inflation plus merit increases) and sums the gap over 30 years:

```
lifetime_loss = Σ (annual_gap × 1.03^t)   for t = 0 … 29
```

**Retirement impact.** Assumes a 6% 401(k) contribution on each salary with 7% annual returns over 30 years, using the future value of an annuity:

```
retirement_loss = 0.06 × annual_gap × ((1.07^30 − 1) / 0.07)
```

**Years behind.** The number of extra years at the lower salary needed to earn back the lifetime loss: `lifetime_loss / female_salary`.

---

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, Recharts, Axios, CSS Grid |
| Extension | JavaScript, Chrome Manifest V3 (content scripts, service worker, popup) |
| Backend | Python, Flask, Flask-CORS, pandas, NumPy |
| External APIs | Wolfram\|Alpha API, Wolfram Cloud (Wolfram Language `APIFunction`) |
| Data | U.S. Census Bureau ACS, BLS Occupational Employment and Wage Statistics |

---

## Getting started

### Prerequisites

- Python 3.10+
- Node.js 18+
- Google Chrome
- *(Optional)* [Wolfram|Alpha AppID](https://developer.wolframalpha.com/portal/myapps/). Without it, the app uses the baseline dataset only.

### 1. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt

cp ../.env.example ../.env
python app.py                     # → http://localhost:5001
```

Check it's running: `curl http://localhost:5001/api/health`

### 2. Web dashboard

```bash
cd frontend
npm install
npm start                         # → http://localhost:3000
```

### 3. Chrome extension

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder.
3. Open a job posting on LinkedIn, then click the extension icon.


### 4. Wolfram setup (optional)

Set these in `.env`:

| Variable | Purpose |
|---|---|
| `WOLFRAM_API_KEY` | Wolfram\|Alpha AppID, used for roles not in the baseline dataset |
| `WOLFRAM_CLOUD_API_URL` | URL of a deployed Wolfram Language `APIFunction` |
| `WOLFRAM_CLOUD_API_KEY` | Bearer token, only if the Cloud endpoint is secured |

To use Wolfram Cloud, deploy this function from a Wolfram Cloud notebook with `CloudDeploy[...]` and set `WOLFRAM_CLOUD_API_URL` to the URL it returns.

```wolfram
APIFunction[
  {"job" -> "String", "location" -> "String"},
  Module[{salary},
    salary = Quiet[EntityValue[Entity["Occupation", #job], "MedianSalary"]];
    If[MissingQ[salary],
      <|"error" -> "NoData"|>,
      <|"salary" -> salary|>
    ]
  ] &,
  "JSON"
]
```

---

## Limitations

- Gap figures are national medians by role. They are not company-specific and don't account for level, team, or negotiation history.
- The baseline dataset covers 29 roles. Other titles fall back to Wolfram|Alpha or to estimates from similar roles, which are less precise.
- Keyword extraction (`/api/wolfram/extract`) and negotiation tips (`/api/wolfram/tips`) are currently rule-based.

<!-- TODO: Add "Deployment" section once live
  - Live demo link (Vercel dashboard URL)
  - Backend host (Render) + note about free-tier cold start (~30–50s on first request)
  - Required env vars on host: WOLFRAM_API_KEY, CORS origins, REACT_APP_API_URL
  - Also add live link near top under the awards line
-->
