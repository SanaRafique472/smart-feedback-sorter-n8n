// ---- Configuration -------------------------------------------------------
// Paste your n8n webhook URL here (Production URL once the workflow is active,
// or the Test URL while you are in "Listen for test event" mode).
const WEBHOOK_URL = "http://localhost:5678/webhook/feedback";
// --------------------------------------------------------------------------

const REQUEST_TIMEOUT_MS = 60000;
const $ = (id) => document.getElementById(id);

const form = $("feedback-form");
const submitBtn = $("submit-btn");
const panels = { empty: $("empty"), loading: $("loading"), error: $("error"), result: $("result") };

function show(name) {
  Object.entries(panels).forEach(([key, el]) => { el.hidden = key !== name; });
}

function showError(title, text) {
  $("error-title").textContent = title;
  $("error-text").textContent = text;
  show("error");
}

function setBusy(busy) {
  submitBtn.disabled = busy;
  submitBtn.classList.toggle("busy", busy);
  submitBtn.querySelector(".btn-label").textContent = busy ? "Analyzing…" : "Submit Feedback";
}

function setFieldError(field, message) {
  const wrap = $(field).closest(".field");
  wrap.classList.toggle("invalid", Boolean(message));
  wrap.querySelector(".field-error").textContent = message || "";
}

function validate(data) {
  let ok = true;
  const rules = {
    name: data.name ? "" : "Enter your name.",
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) ? "" : "Enter a valid email address.",
    message: data.message.length >= 5 ? "" : "Write at least a few words of feedback.",
  };
  Object.entries(rules).forEach(([field, msg]) => { setFieldError(field, msg); if (msg) ok = false; });
  return ok;
}

function badge(el, value) {
  const text = String(value ?? "unknown");
  el.textContent = text;
  el.className = "badge " + text.toLowerCase().trim().replace(/\s+/g, "-");
}

function renderResult(data) {
  badge($("sentiment"), data.sentiment);
  badge($("category"), data.category);
  badge($("urgency"), data.urgency);
  $("summary").textContent = data.summary || "No summary returned.";
  const level = String(data.urgency || "").toLowerCase();
  $("urgency-band").className = "band " + level;
  $("urgency-band-text").textContent =
    level === "high" ? "High urgency: support has been alerted" : level ? `${level[0].toUpperCase()}${level.slice(1)} urgency` : "Analysis complete";
  $("raw").textContent = JSON.stringify(data, null, 2);
  show("result");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    name: $("name").value.trim(),
    email: $("email").value.trim(),
    message: $("message").value.trim(),
  };
  if (!validate(payload)) return;

  if (WEBHOOK_URL === "YOUR_N8N_WEBHOOK_URL") {
    showError("Webhook not set up yet", "Open frontend/script.js and replace YOUR_N8N_WEBHOOK_URL with the webhook URL from your n8n Webhook node.");
    return;
  }

  setBusy(true);
  show("loading");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    let data = null;
    try { data = await response.json(); } catch (_) { /* not JSON */ }

    if (!response.ok) {
      const msg = data && data.error ? data.error : "The server could not process your feedback.";
      showError("We couldn't analyze your feedback", `${msg} Your message was not saved, so please try again.`);
      return;
    }
    if (!data || !data.sentiment || !data.category || !data.urgency || !data.summary) {
      showError("Unexpected response", "n8n replied, but the response did not contain the four expected fields. Check the Respond to Webhook node.");
      return;
    }
    renderResult(data);
  } catch (err) {
    if (err.name === "AbortError") {
      showError("Taking too long", "n8n did not answer within 60 seconds. Check that the workflow is running, then try again.");
    } else {
      showError("Can't reach n8n", "Make sure n8n is running, the workflow is active (or listening for a test event) and the webhook URL in script.js is correct.");
    }
  } finally {
    clearTimeout(timer);
    setBusy(false);
  }
});

$("message").addEventListener("input", (e) => { $("count").textContent = e.target.value.length; });
["name", "email", "message"].forEach((id) => $(id).addEventListener("input", () => setFieldError(id, "")));
