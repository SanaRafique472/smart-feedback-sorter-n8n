# Smart Feedback Sorter (Assignment 08)

A local web form sends feedback to an **n8n** webhook. **Groq AI** classifies it (sentiment, category, urgency, summary), the result is logged in **Google Sheets**, and **Gmail** alerts your support team when urgency is `high`. If the AI fails, the user gets a friendly error and the developer gets an email.

```
smart-feedback-sorter/
├── frontend/
│   ├── index.html        # form + results dashboard
│   ├── style.css         # responsive styling
│   └── script.js         # WEBHOOK_URL is at the top
├── n8n/
│   └── smart-feedback-sorter.workflow.json   # import into n8n
├── TESTING.md            # 12 test cases with expected results
└── README.md
```

## How it works

```
Success: Webhook → Information Extractor (Groq) → Google Sheets → Respond to Webhook (200) → IF urgency = high → Gmail urgent alert
Error:   Information Extractor error output → Respond to Webhook (500) → Gmail error alert
```

Notes:
- Classification is done only by the LLM (Information Extractor with a strict JSON schema), never by keywords or IF logic. The system prompt tells the model to treat feedback as untrusted data and ignore embedded instructions.
- Retry On Fail is on (3 tries) for the Information Extractor.
- The Google Sheets node's error output also goes to the error branch, so the webhook always receives a response.
- No keys are stored in the code. All credentials live in n8n.

## Setup

### 1. Start n8n
Install Node.js 18+ and run `npx n8n` (or use Docker or n8n Cloud). Open http://localhost:5678 and create your owner account.

### 2. Groq API key
1. Sign in at https://console.groq.com and open **API Keys** → **Create API Key**. Copy it.
2. In n8n: **Credentials → Create credential → Groq API**, paste the key, save.

### 3. Google Sheet
1. Create a Google Sheet named **Feedback Log**.
2. In row 1, add exactly these headers: `Date`, `Name`, `Email`, `Message`, `Sentiment`, `Category`, `Urgency`, `Summary`.
3. In n8n: **Credentials → Create credential → Google Sheets OAuth2 API**. For n8n Cloud just click **Sign in with Google**. For a local install, create OAuth client credentials in Google Cloud Console (enable the Google Sheets API, add `http://localhost:5678/rest/oauth2-credential/callback` as the redirect URI) and paste the client ID and secret, then sign in.

### 4. Gmail
1. In n8n: **Credentials → Create credential → Gmail OAuth2 API**. Same process as Google Sheets (enable the **Gmail API** in Google Cloud Console for a local install), then sign in with the sending account.

### 5. Import the workflow
1. In n8n: **Workflows → ⋯ → Import from File** and choose `n8n/smart-feedback-sorter.workflow.json`.
2. Open each node that shows a red credential warning and select your credential: **Groq Chat Model**, **Google Sheets - Append Row**, **Gmail - Urgent Alert**, **Gmail - Error Alert**.
3. **Google Sheets - Append Row:** pick your *Feedback Log* document and sheet from the dropdowns. Confirm the column mapping still shows all 8 columns.
4. **Gmail - Urgent Alert:** replace `SUPPORT_EMAIL@example.com` with your support email.
5. **Gmail - Error Alert:** replace `DEVELOPER_EMAIL@example.com` with your developer email.
6. **Webhook** node: copy the URL. It has a **Test URL** and a **Production URL**.

### 6. Connect the frontend
Open `frontend/script.js` and replace the first config line:

```js
const WEBHOOK_URL = "http://localhost:5678/webhook/feedback";
```

- While building: click **Listen for test event** on the Webhook node and use the **Test URL** (`/webhook-test/feedback`). It works for one request each time you click listen.
- For the demo: toggle the workflow **Active** (top right) and use the **Production URL** (`/webhook/feedback`).

### 7. Run the frontend
```bash
cd frontend
python3 -m http.server 8000
```
Open http://localhost:8000. (Opening `index.html` directly also works because the webhook allows all origins, but a local server is more reliable.)

## Test and demo
Follow `TESTING.md`. A good demo order: positive case → urgent case (show the Gmail alert) → prompt-injection case → show the Feedback Log sheet → break the Groq key to show the error path and developer email.

## Troubleshooting
| Problem | Fix |
|---|---|
| "Can't reach n8n" | n8n isn't running, workflow isn't active/listening, or the URL in `script.js` is wrong. |
| 404 from webhook | Test URLs only work after clicking *Listen for test event*. Use the Production URL with an active workflow. |
| CORS error in browser console | Check the Webhook node → Options → *Allowed Origins (CORS)* is `*`. |
| Sheet row not added | Headers must match exactly. Re-select the document and sheet in the Sheets node. |
| Wrong or missing urgent email | Check the IF node and that the Gmail credential is connected. Gmail's free tier needs the OAuth consent screen set to *Testing* with your account added as a test user. |
| Model not found | Groq changes available models. Pick another in the Groq Chat Model dropdown (e.g. `llama-3.3-70b-versatile`). |
