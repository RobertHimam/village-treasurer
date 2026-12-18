# Setting up a Google service account for spreadsheet access

A one-time guide to creating the credentials the app uses to write to the RT cash spreadsheet. The end result: one JSON key file, and one service account email address granted Editor access to the spreadsheet.

Estimated time: 10–15 minutes.

**What you need:** a Google account that owns the RT cash spreadsheet (the one with the Share button), and access to [Google Cloud Console](https://console.cloud.google.com).

---

## 1. Create a project in Google Cloud

1. Open [console.cloud.google.com](https://console.cloud.google.com).
2. Click the project picker in the top bar → **New project**.
3. Name: `kas-rt-31`. Location: leave the default.
4. Click **Create**, wait a few seconds, then make sure that project is the one selected in the top bar.

No credit card is required. The Sheets API is free at this usage level.

---

## 2. Enable the APIs

1. Left menu → **APIs & Services** → **Library**.
2. Search for **Google Sheets API** → **Enable**.
3. (Optional) Search for **Google Drive API** → **Enable**.

| API | Required? | What for |
| --- | --- | --- |
| Google Sheets API | Yes | Reading and writing cells |
| Google Drive API | No | Only if the app needs to find files itself or manage permissions in code |

We already know the spreadsheet ID, so the Drive API is not used for day-to-day operations.

---

## 3. Create a service account

1. Left menu → **APIs & Services** → **Credentials**.
2. Click **Create credentials** → **Service account**.
3. Name: `kas-rt-writer`. Description: `Penulis spreadsheet kas RT` (RT cash spreadsheet writer).
4. **Skip** the "Grant this service account access to project" step — do not give it any role. Its permission comes from the Share button in the spreadsheet, not from IAM.
5. Click **Done**.

Note: the "OAuth consent screen" step is **not needed**. That is for user login, not for service accounts.

---

## 4. Create the JSON key

1. On the **Credentials** page, click the `kas-rt-writer` service account.
2. **Keys** tab → **Add key** → **Create new key** → choose **JSON** → **Create**.
3. The `.json` file downloads automatically. Rename it to `google-service-account.json` and save it **outside the repo**, for example in `~/.config/kas-rt/`.

The file looks roughly like this:

```json
{
  "type": "service_account",
  "project_id": "kas-rt-31",
  "private_key_id": "…",
  "private_key": "-----BEGIN PRIVATE KEY-----\n…\n-----END PRIVATE KEY-----\n",
  "client_email": "kas-rt-writer@kas-rt-31.iam.gserviceaccount.com",
  "client_id": "…",
  "token_uri": "https://oauth2.googleapis.com/token"
}
```

The app uses only two of these: `client_email` and `private_key`. The rest is informational.

> **Do not commit this file.** Add it to `.gitignore`: `*.json` in the credentials folder, or the exact filename.

---

## 5. Grant access to the spreadsheet

1. Open the RT cash spreadsheet.
2. Click **Share**.
3. Paste the `client_email` from the JSON file — it looks like `kas-rt-writer@kas-rt-31.iam.gserviceaccount.com`.
4. Choose **Editor**.
5. **Untick** "Notify people" (a service account has no inbox).
6. Click **Share**.

While you are there, before the `KK` tab is filled:

- Click **Share** → **General access** → change from "Anyone with the link" to **Restricted**.
- Make sure only the people who actually need it are on the list.

If the spreadsheet lives in a **Shared Drive**, add the service account as a Shared Drive member (not just a per-file share), otherwise its access can disappear when the file is moved.

---

## 6. Store the credentials as environment variables

Three variables:

| Name | Value |
| --- | --- |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | the `client_email` value |
| `GOOGLE_PRIVATE_KEY` | the `private_key` value, including the `BEGIN`/`END` lines |
| `GOOGLE_SPREADSHEET_ID` | the ID from the spreadsheet URL: `docs.google.com/spreadsheets/d/**<ID>**/edit` |

**Locally** — `.env.local` (never commit it):

```bash
GOOGLE_SERVICE_ACCOUNT_EMAIL=kas-rt-writer@kas-rt-31.iam.gserviceaccount.com
GOOGLE_SPREADSHEET_ID=<RT cash spreadsheet ID>
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEv…\n-----END PRIVATE KEY-----\n"
```

The private key must be a single line with literal `\n`. Take it from the JSON, then turn the real newlines into `\n`:
```bash
python3 -c "import json;print(json.load(open('google-service-account.json'))['private_key'].replace(chr(10),'\\\\n'))"
```

In code, convert it back:

```ts
const key = process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n");
```

**Vercel** — Project → Settings → Environment Variables, add all three for Production and Preview. For `GOOGLE_PRIVATE_KEY`, paste the single-line version with `\n`; do not use quotes.

If the key is later stored in Supabase Vault, these three names stay the same; only the source of the values changes.

---

## 7. Verify

The script is already in the repo: `scripts/check-sheets.mjs`. It reads the title and the list of tabs, then gives a specific message if it fails.

```bash
npm i googleapis dotenv
node scripts/check-sheets.mjs
```

It works if the title and the tab list appear. That proves three things at once: the key is valid, the API is enabled, and the file has been shared with the service account.

**Write test (optional).** Create a tab named `_UJI` in the spreadsheet, then save this as `scripts/check-sheets-write.mjs`. The command actually writes one row:

```js
import { google } from "googleapis";
import "dotenv/config";

const auth = new google.auth.JWT({
  email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
  key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});

const sheets = google.sheets({ version: "v4", auth });

await sheets.spreadsheets.values.append({
  spreadsheetId: process.env.GOOGLE_SPREADSHEET_ID,
  range: "_UJI!A1",
  valueInputOption: "USER_ENTERED",
  requestBody: { values: [["tes", new Date().toISOString()]] },
});

console.log("Write succeeded");
```

Delete the `_UJI` tab when you are done.

---

## If it fails

| Symptom | Cause | Fix |
| --- | --- | --- |
| `403 PERMISSION_DENIED` / "The caller does not have permission" | The file has not been shared with `client_email` | Repeat step 5; make sure the role is **Editor**, not Viewer |
| `403` but the file is already shared | The spreadsheet is on a Shared Drive and the service account is not a drive member | Add it as a Shared Drive member |
| `404 Requested entity was not found` | Wrong `GOOGLE_SPREADSHEET_ID`, or the account has no access | Copy the ID from the URL again |
| `400 API has not been used in project … or it is disabled` | The Sheets API is not enabled, or the wrong project is selected | Repeat step 2; check the project in the top bar |
| `error:0909006C:PEM routines` / `DECODER routines` | The `\n` in the private key was not converted | Make sure `.replace(/\\n/g, "\n")` is in the code |
| `invalid_grant: Invalid JWT Signature` | The key was deleted or rotated in Cloud Console | Create a new key (step 4) and replace the env var |
| Reads work, writes fail | Viewer access only, or the tab is protected (protected range) | Give Editor access, or remove the protection for the service account |
| `429` / `RATE_LIMIT_EXCEEDED` | Too many requests | Batch the writes; see ADR 0015 |

---

## Security

- This key is equivalent to the spreadsheet's password. Anyone holding it can read and write every tab.
- Store it only on the server (Vercel env var) and in a local file outside the repo. Never send it to the browser.
- **Rotate** it if the JSON file was ever committed, sent to someone else, or the laptop is lost: create a new key, set it in the env var, deploy, then delete the old key in the **Keys** tab.
- One service account per application. Do not share it with other projects.
- Audit access periodically: **Credentials** → service account → **Keys**, delete keys you do not recognise.

---

## What you do not need

- **OAuth consent screen** and Google app verification — that is for user login.
- **Domain-wide delegation** — that is for Google Workspace accessing an entire organisation's data.
- **IAM role** at the project level — file permission through the Share button is enough.
- **Credit card / billing** — the Sheets API is free at this volume.
