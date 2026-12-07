// Change this to your deployed FastAPI URL when you host the backend.
const API_URL = "https://mental-health-signal-uwmt.onrender.com";

const form = document.getElementById("form");
const submitBtn = document.getElementById("submit");
const resultEl = document.getElementById("result");
const bar = document.getElementById("bar");
const scoreEl = document.getElementById("score");
const bandEl = document.getElementById("band");
const msgEl = document.getElementById("msg");
const factsEl = document.getElementById("facts");
const errorEl = document.getElementById("error");
const hoursWarn = document.getElementById("hoursWarn");

const CIRC = 2 * Math.PI * 52; // matches the SVG circle radius

const BANDS = [
  { min: 8, state: "good", title: "Thriving", text: "Habits look balanced. Keep sleep and activity steady." },
  { min: 6, state: "ok",   title: "Stable",   text: "Mostly healthy patterns, with some room to improve." },
  { min: 4, state: "warn", title: "Strained", text: "Screen time, sleep or stress may be weighing on wellbeing." },
  { min: 0, state: "bad",  title: "At risk",  text: "Several signals point to poor wellbeing. Consider talking to a counsellor or someone you trust." },
];

/* ---------- Sliders ---------- */
const sliders = form.querySelectorAll('input[type="range"]');

function syncSlider(input) {
  const out = form.querySelector(`output[for="${input.id}"]`);
  out.textContent = `${input.value} h`;
  const pct = ((input.value - input.min) / (input.max - input.min)) * 100;
  input.style.setProperty("--p", pct + "%");
}

function checkHours() {
  const total = [...sliders].reduce((sum, s) => sum + parseFloat(s.value), 0);
  hoursWarn.hidden = total <= 24;
}

sliders.forEach((s) => {
  syncSlider(s);
  s.addEventListener("input", () => { syncSlider(s); checkHours(); });
});
checkHours();

/* ---------- Build request ---------- */
function buildPayload() {
  const fd = new FormData(form);
  return {
    age: parseInt(fd.get("age"), 10),
    gender: fd.get("gender"),
    country: fd.get("country").trim(),
    academic_level: fd.get("academic_level"),
    most_used_platform: fd.get("most_used_platform"),
    purpose_of_use: fd.get("purpose_of_use"),
    avg_daily_usage_hours: parseFloat(fd.get("avg_daily_usage_hours")),
    daily_unlocks: parseInt(fd.get("daily_unlocks"), 10),
    study_hours: parseFloat(fd.get("study_hours")),
    physical_activity_hours: parseFloat(fd.get("physical_activity_hours")),
    sleep_hours_per_night: parseFloat(fd.get("sleep_hours_per_night")),
    stress_level: fd.get("stress_level"),
  };
}

function validate(p) {
  const problems = [];
  const mark = (id, bad) => document.getElementById(id).classList.toggle("invalid", bad);

  const ageBad = !(p.age >= 10 && p.age <= 100);
  const unlocksBad = !(p.daily_unlocks >= 0 && p.daily_unlocks <= 10000);
  const countryBad = !p.country;
  mark("age", ageBad); mark("unlocks", unlocksBad); mark("country", countryBad);

  if (ageBad) problems.push("Age must be between 10 and 100.");
  if (unlocksBad) problems.push("Phone unlocks must be between 0 and 10,000.");
  if (countryBad) problems.push("Enter a country.");
  return problems;
}

/* ---------- Render ---------- */
function showError(text) {
  errorEl.textContent = text;
  errorEl.hidden = false;
}

function animateScore(target) {
  const start = performance.now();
  const dur = 1100;
  const tick = (now) => {
    const t = Math.min((now - start) / dur, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    scoreEl.textContent = (target * eased).toFixed(1);
    if (t < 1) requestAnimationFrame(tick);
    else scoreEl.textContent = target.toFixed(1);
  };
  requestAnimationFrame(tick);
}

function showResult(score, p) {
  const clamped = Math.max(0, Math.min(10, score));
  const band = BANDS.find((b) => clamped >= b.min);

  resultEl.dataset.state = band.state;
  bandEl.textContent = band.title;
  msgEl.textContent = band.text;
  errorEl.hidden = true;

  bar.style.strokeDashoffset = CIRC * (1 - clamped / 10);
  animateScore(score);

  factsEl.innerHTML = `
    <li><b>${p.avg_daily_usage_hours} h</b>social media</li>
    <li><b>${p.sleep_hours_per_night} h</b>sleep</li>
    <li><b>${p.stress_level}</b>stress</li>`;
  factsEl.hidden = false;

  resultEl.classList.remove("pop");
  void resultEl.offsetWidth; // restart animation
  resultEl.classList.add("pop");

  if (window.matchMedia("(max-width: 860px)").matches) {
    resultEl.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

/* ---------- Submit ---------- */
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = buildPayload();
  const problems = validate(payload);
  if (problems.length) {
    showError(problems.join(" "));
    return;
  }

  submitBtn.disabled = true;
  submitBtn.classList.add("loading");
  errorEl.hidden = true;

  try {
    const res = await fetch(`${API_URL}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const detail = await res.json().catch(() => null);
      const first = detail?.detail?.[0];
      const field = first?.loc?.slice(-1)[0];
      throw new Error(
        res.status === 422 && first
          ? `The server rejected "${field}": ${first.msg}.`
          : `The server returned an error (${res.status}).`
      );
    }

    const data = await res.json();
    showResult(data.predicted_score, payload);
  } catch (err) {
    const offline = err instanceof TypeError;
    showError(
      offline
        ? `Can't reach the API at ${API_URL}. Start the server with "uvicorn main:app --reload" and try again.`
        : err.message
    );
  } finally {
    submitBtn.disabled = false;
    submitBtn.classList.remove("loading");
  }
});

form.addEventListener("input", (e) => e.target.classList.remove("invalid"));
