<<<<<<< HEAD
# Harbor: AI Family Document Manager

One person signs in (Google or email) and keeps the whole family's documents in one safe place. Find a document by asking for it in plain words, and get reminded before anything expires.

```
harbor-family-docs/
  frontend/   HTML, CSS, JavaScript (no build step)
  backend/    Python FastAPI
  database/   schema.sql for Supabase (PostgreSQL + private file storage)
```

| Part | Does |
|---|---|
| Supabase Auth | Google and email sign-in, email verification, login token |
| Supabase PostgreSQL | usernames, Family Space, members, documents, reminders |
| Supabase Storage | the PDFs and images, in a **private** bucket |
| FastAPI backend | checks the token, checks the caller owns the data, uploads, signed links, AI search, daily reminders |
| Frontend | screens, themes, calls the backend with the login token |

## Quick start

### 1. Supabase
1. Create a project at supabase.com.
2. **SQL Editor** > paste all of `database/schema.sql` > Run. This creates the tables, the username check, and the private `documents` bucket.
3. **Authentication > Providers**: turn on **Email** (keep "Confirm email" on) and **Google** (create an OAuth Client ID in Google Cloud Console and add the callback URL Supabase shows you).
4. **Authentication > URL Configuration**: set Site URL to `http://localhost:8000` and add `http://localhost:8000/` to Redirect URLs.
5. **Project Settings > API**: copy the Project URL, the `anon` key and the `service_role` key.

### 2. Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows      (Mac/Linux: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env          # Mac/Linux: cp .env.example .env
# open .env and fill SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
uvicorn app.main:app --reload
```
Python 3.10 or newer. The API docs open at http://localhost:8000/docs.

### 3. Frontend
Open `frontend/js/config.js` and fill in `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the **anon** key, never the service_role key).
Then open **http://localhost:8000**. The backend serves the website too, so there is nothing else to start.

(To serve the website separately, run `python -m http.server 5500` inside `frontend` and make sure `http://localhost:5500` is in `FRONTEND_ORIGINS` and in Supabase Redirect URLs.)

## How it stays safe
- Files go in a private bucket. The browser never gets a permanent link, only a 60-second signed link made after the backend checks the owner.
- The `service_role` key lives only in `backend/.env`. The database tables are locked, so only the backend can read them.
- Every route finds the caller's Family Space from their login token and filters by it. Another account's ids return "not found".
- Uploads are checked by their first bytes (PDF, PNG or JPG only) and by size (10 MB default). Stored names are random.
- Deleting a member or document also deletes the files in storage.
- Use dummy documents while testing. Never upload real Aadhaar or PAN files to a demo project.

## Daily reminders
The server checks every day at 09:00 (`REMINDER_HOUR`, `TIMEZONE`) for documents expiring within 90 days and makes one reminder per stage: 90, 30, 7 days and expired. A unique key in the database means a reminder is never made twice, even if the job runs twice. Changing a document's expiry date clears its old reminders so they can fire again.
To run it from outside instead (cron, GitHub Actions), set `CRON_SECRET` and call `POST /api/internal/run-reminders` with the header `X-Cron-Secret`.

## Optional AI
Search ("Find Papa's PAN card") and reminder messages work with built-in rules out of the box. If you set `ANTHROPIC_API_KEY` in `.env`, Claude also reads looser wording and writes the reminder sentences. Only the typed request, the member names and relations, and the document name and type are sent, never the files. If the AI is unreachable the rules take over.

## API
All routes need `Authorization: Bearer <Supabase access token>`.

| Method and path | Body | Returns |
|---|---|---|
| `GET /api/family` | | `{id, name}` or 404 if none yet |
| `POST /api/family` | `{name}` | `{id, name}` |
| `GET /api/members` | | `[{id, name, relation}]` |
| `POST /api/members` | `{name, relation}` | the member |
| `DELETE /api/members/{id}` | | 204. Removes their documents and files |
| `GET /api/documents?member_id=` | | `[{id, member_id, doc_type, category, name, issue_date, expiry_date, notes, file_name, mime_type, created_at}]` |
| `POST /api/documents` | multipart: `file, member_id, doc_type, category, name, notes, issue_date, expiry_date` | the document |
| `PATCH /api/documents/{id}` | `{doc_type, category, name, issue_date, expiry_date, notes}` | the document |
| `DELETE /api/documents/{id}` | | 204. Removes the file |
| `GET /api/documents/{id}/url?download=true` | | `{url, expires_in}` |
| `POST /api/search` | `{query}` | `{person, doc_type, action, results}` |
| `GET /api/notifications` | | `[{id, message, stage, document_id, created_at}]` |
| `POST /api/internal/run-reminders` | header `X-Cron-Secret` | `{created}` |

`category` is one of `gov, edu, cert, fin, med, other`.

## Tests
```bash
cd backend
pytest
```
Covers the search rules, file-type checks, date handling and reminder stages.

## Not included yet
- Email or WhatsApp delivery of reminders (reminders show inside the app).
- Reading text inside PDFs and images (OCR), so search uses names, types and notes.
- Separate logins for each family member (members are profiles of one account).
=======
 <div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:070B16,35:151D35,70:39305E,100:7664BC&height=220&section=header&text=⚓%20HARBOR&fontSize=86&fontColor=FFFFFF&fontAlignY=42&animation=fadeIn" width="100%" />

<img src="https://readme-typing-svg.demolab.com?font=Space+Mono&size=18&duration=1900&pause=600&color=C4B5FD&center=true&vCenter=true&width=750&lines=A+HOME+FOR+WHAT+MATTERS.;Your+family.+Your+memories.+Your+documents.;One+intelligent+family+vault.;Find+what+matters.+Before+you+need+it." />

<br/>

### THE FAMILY VAULT, REIMAGINED.

**Not just document storage. A smarter home for your family's most important documents.**

<br/>

<img src="https://img.shields.io/badge/ORIGINAL%20IDEA-7664BC?style=for-the-badge&labelColor=111827" />
<img src="https://img.shields.io/badge/STATUS-IN%20DEVELOPMENT-C49B55?style=for-the-badge&labelColor=111827" />

<br/><br/>

`YOUR FAMILY` &nbsp; ✦ &nbsp; `YOUR DOCUMENTS` &nbsp; ✦ &nbsp; `YOUR HARBOR`

</div>

---

<div align="center">

## ◈ 01 — THE VISION

### IMPORTANT THINGS DESERVE A BETTER HOME.

</div>

**What if finding an important family document took seconds instead of minutes?**

Meet Harbor. ⚓

A project imagined and designed by me to bring family documents, people, and important dates into one intelligent digital space.

A centralized family vault where organization meets intelligence.

**One space. Every important detail. Less chaos.**

---

<div align="center">

## ◈ 02 — THE EXPERIENCE

### THREE PILLARS. ONE CONNECTED SPACE.

</div>

<table>
<tr>
<td width="33%" align="center">

<br/>

<img src="https://img.shields.io/badge/01-7664BC?style=flat-square" />

<br/><br/>

# 📂

**THE VAULT**

Your family's documents, organized by person and category.

<br/>

</td>
<td width="33%" align="center">

<br/>

<img src="https://img.shields.io/badge/02-7664BC?style=flat-square" />

<br/><br/>

# 🧠

**THE INTELLIGENCE**

Find documents using natural-language search.

<br/>

</td>
<td width="33%" align="center">

<br/>

<img src="https://img.shields.io/badge/03-7664BC?style=flat-square" />

<br/><br/>

# ⏳

**THE WATCHTOWER**

Expiry reminders at 90, 30, and 7 days.

<br/>

</td>
</tr>
</table>

---

<div align="center">

## ◈ 03 — SEE IT IN ACTION

### YOU ASK. HARBOR FINDS.

**A simple search. An organized answer.**

</div>

<table>
<tr>
<td>

**⚓ HARBOR — DOCUMENT SEARCH**

<sub>YOUR SEARCH REQUEST</sub>

### "Find Papa's PAN card."

---

<sub>SEARCHING FAMILY DOCUMENTS...</sub>

<badge>RESULT FOUND</badge>

| DOCUMENT DETAILS | MATCH |
|:---|:---|
| Family member | Papa |
| Document | PAN Card |
| Search status | Relevant match |

---

**✓ Your document, right where it belongs.**

</td>
</tr>
</table>

<div align="center">

<sub>Illustrative search experience · HARBOR AI</sub>

</div>

---

<div align="center">

## ◈ 04 — THE TECHNOLOGY

### BUILT WITH A MODERN TECH STACK.

<br/>

<img src="https://skillicons.dev/icons?i=html,css,js,python,fastapi,supabase&theme=dark" />

<br/><br/>

`HTML` &nbsp; · &nbsp; `CSS` &nbsp; · &nbsp; `JAVASCRIPT` &nbsp; · &nbsp; `PYTHON` &nbsp; · &nbsp; `FASTAPI` &nbsp; · &nbsp; `SUPABASE`

</div>

---

## ◈ 05 — INSIDE THE VAULT

**A look at the project structure.**

```text
Harbor/
│
├── index.html
│
├── css/
│   └── styles.css
│
├── js/
│   ├── config.js
│   ├── app.js
│   ├── fx.js
│   └── theme.js
│
├── demo/
│   └── family-docs-prototype.html
│
└── README.md
```

---

<div align="center">

## ◈ 06 — GETTING STARTED

### YOUR HARBOR. FOUR STEPS AWAY.

</div>

**01 — CLONE THE REPOSITORY**

```bash
git clone YOUR_REPOSITORY_URL
cd Harbor-AI-Family-Document-Manager
```

**02 — CONFIGURE SUPABASE**

Add your Supabase URL and publishable key in:

```text
js/config.js
```

**03 — START THE LOCAL SERVER**

```bash
python -m http.server 5500
```

**04 — OPEN HARBOR**

Visit:

```text
http://localhost:5500
```

<sub>Requires a configured Supabase project and compatible FastAPI backend for connected application features. The backend is maintained separately from this frontend repository.</sub>

---

<div align="center">

## ◈ 07 — THE NEXT HORIZON

### THE JOURNEY DOESN'T END HERE.

*The vision continues to evolve.*

</div>

<table>
<tr>
<td width="50%">

### 🧠 AI DOCUMENT INTELLIGENCE

Smarter document understanding.

</td>
<td width="50%">

### 📸 AUTOMATIC OCR

Intelligent document scanning.

</td>
</tr>
<tr>
<td width="50%">

### 📝 SMART SUMMARIES

Understand documents faster.

</td>
<td width="50%">

### 🔔 EXPIRY AUTOMATION

More advanced document reminders.

</td>
</tr>
<tr>
<td width="50%">

### 📱 MOBILE EXPERIENCE

A better experience on every screen.

</td>
<td width="50%">

### ⚓ CONTINUOUS EVOLUTION

More possibilities ahead.

</td>
</tr>
</table>

---

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:7664BC,50:39305E,100:7664BC&height=2&section=footer" width="70%" />

<br/>

<img src="https://capsule-render.vercel.app/api?type=blur&color=0:090E19,50:282044,100:090E19&height=190&section=footer&text=BUILT%20FROM%20AN%20IDEA.&fontSize=32&fontColor=FFFFFF&animation=fadeIn" width="100%" />

<br/>

### THE CREATOR

# JOHARA SHAIKH

**Original Idea · Personal Design · Individual Project**

B.Tech — Artificial Intelligence & Machine Learning

*Designed and conceptualized by me.*

<br/>

<img src="https://readme-typing-svg.demolab.com?font=Space+Mono&size=16&duration=2200&pause=650&color=B9A7FF&center=true&vCenter=true&width=700&lines=ONE+FAMILY.+ONE+VAULT.;SOME+THINGS+ARE+TOO+IMPORTANT+TO+LOSE.;GIVE+THEM+A+HOME." />

<br/>

# ⚓ HARBOR

**Some things are too important to lose. Give them a home.**

<br/>

`END OF FILE.`

</div>
>>>>>>> 5020fc1231762247f9df0d14689c8e129d4d13d4
