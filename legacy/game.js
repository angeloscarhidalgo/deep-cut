// Deep Cut: a rarity-scored daily trivia game. Pure browser JS, no build step.
// Language packs register themselves in window.LANG_PACKS (see lang/*.js).

(function () {
  const PACKS = window.LANG_PACKS || {};
  const ROUND_SIZE = 5;
  const SECONDS = 25;

  // ---------- text matching ----------
  function normalize(s) {
    return s
      .toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // strip accents
      .replace(/[^\p{L}\p{N}\s]/gu, " ")                // drop punctuation
      .replace(/\b(the|a|an|el|la|los|las|un|una)\b/g, " ") // leading articles
      .replace(/\s+/g, " ")
      .trim();
  }

  function singular(s) {
    if (s.length > 4 && s.endsWith("es")) return s.slice(0, -2);
    if (s.length > 3 && s.endsWith("s")) return s.slice(0, -1);
    return s;
  }

  function levenshtein(a, b) {
    const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = dp[0];
      dp[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const tmp = dp[j];
        dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = tmp;
      }
    }
    return dp[b.length];
  }

  // Returns the matching answer entry, or null.
  function match(input, answers) {
    const n = normalize(input);
    if (!n) return null;
    const ns = singular(n);
    let best = null, bestDist = Infinity;
    for (const ans of answers) {
      const forms = [ans.text, ...(ans.aliases || [])].map(normalize);
      for (const f of forms) {
        if (f === n || singular(f) === ns) return ans;
        const d = levenshtein(ns, singular(f));
        const allowed = f.length >= 8 ? 2 : f.length >= 5 ? 1 : 0;
        if (d <= allowed && d < bestDist) { best = ans; bestDist = d; }
      }
    }
    return best;
  }

  // ---------- scoring ----------
  // Rarer correct answers score more: 100 * (1 - sqrt(share)), min 5.
  function score(ans, answers) {
    const total = answers.reduce((s, a) => s + a.weight, 0);
    const share = ans.weight / total;
    return Math.max(5, Math.round(100 * (1 - Math.sqrt(share))));
  }

  // ---------- daily selection ----------
  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }
  function seededRandom(seedStr) {
    let h = 2166136261;
    for (const c of seedStr) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return () => {
      h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
      return ((h >>> 0) % 100000) / 100000;
    };
  }
  function dailyPrompts(pack) {
    const rand = seededRandom(todayKey() + pack.code);
    const pool = pack.prompts.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, ROUND_SIZE).map((p) => ({
      q: p.q,
      answers: p.answers.map(([text, weight, aliases]) => ({ text, weight, aliases })),
    }));
  }

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  let pack, round, idx, results, timerId, remaining;

  function t(key, vars = {}) {
    let s = pack.ui[key] ?? PACKS.en.ui[key] ?? key;
    for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
    return s;
  }

  function applyLang(code) {
    pack = PACKS[code] || PACKS.en;
    document.documentElement.lang = pack.code;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    $("answer").placeholder = t("placeholder");
    localStorage.setItem("deepcut.lang", pack.code);
  }

  function show(name) {
    ["start", "play", "end"].forEach((s) => $("screen-" + s).classList.toggle("hidden", s !== name));
  }

  function start() {
    round = dailyPrompts(pack);
    idx = 0;
    results = [];
    show("play");
    nextPrompt();
  }

  function nextPrompt() {
    if (idx >= round.length) return end();
    const p = round[idx];
    $("progress").textContent = t("progress", { n: idx + 1, total: round.length });
    $("prompt").textContent = p.q;
    $("answer").value = "";
    $("answer").disabled = false;
    $("answer-form").classList.remove("hidden");
    $("feedback").classList.add("hidden");
    $("btn-next").classList.add("hidden");
    $("answer").focus();
    remaining = SECONDS;
    tick();
    clearInterval(timerId);
    timerId = setInterval(() => { remaining--; tick(); if (remaining <= 0) submit(true); }, 1000);
  }

  function tick() {
    $("timer").textContent = remaining + "s";
    $("timer").classList.toggle("low", remaining <= 5);
  }

  function submit(timedOut) {
    clearInterval(timerId);
    const p = round[idx];
    const input = $("answer").value;
    const ans = timedOut && !input.trim() ? null : match(input, p.answers);
    const pts = ans ? score(ans, p.answers) : 0;
    results.push({ q: p.q, input, ans, pts });

    const top = p.answers.slice().sort((a, b) => b.weight - a.weight).slice(0, 3).map((a) => a.text);
    const fb = $("feedback");
    fb.className = "feedback " + (ans ? "good" : "bad");
    fb.innerHTML = "";
    const big = document.createElement("div");
    big.className = "pts";
    big.textContent = ans ? `+${pts}` : "0";
    const line = document.createElement("div");
    line.textContent = ans
      ? t("correct", { answer: ans.text })
      : timedOut && !input.trim() ? t("timeout") : t("wrong");
    const common = document.createElement("div");
    common.className = "common";
    common.textContent = t("common", { list: top.join(", ") });
    fb.append(big, line, common);

    $("answer").disabled = true;
    $("answer-form").classList.add("hidden");
    $("btn-next").classList.remove("hidden");
    $("btn-next").focus();
  }

  function end() {
    show("end");
    const total = results.reduce((s, r) => s + r.pts, 0);
    $("total").textContent = total;
    const ol = $("recap");
    ol.innerHTML = "";
    for (const r of results) {
      const li = document.createElement("li");
      li.textContent = `${r.q} — ${r.ans ? r.ans.text : "✗"} (${r.pts})`;
      ol.append(li);
    }
    localStorage.setItem(`deepcut.${pack.code}.${todayKey()}`, String(total));
  }

  async function share() {
    const total = results.reduce((s, r) => s + r.pts, 0);
    const bars = results.map((r) => (r.pts >= 70 ? "🟪" : r.pts >= 40 ? "🟦" : r.pts > 0 ? "🟩" : "⬜")).join("");
    const text = `${t("title")} ${todayKey()} (${pack.code})\n${bars} ${total}`;
    try {
      await navigator.clipboard.writeText(text);
      $("share-status").textContent = t("copied");
    } catch {
      $("share-status").textContent = text;
    }
  }

  // ---------- boot ----------
  const sel = $("lang");
  for (const p of Object.values(PACKS)) {
    const o = document.createElement("option");
    o.value = p.code;
    o.textContent = p.name;
    sel.append(o);
  }
  const saved = localStorage.getItem("deepcut.lang");
  const browser = (navigator.language || "en").slice(0, 2);
  const initial = PACKS[saved] ? saved : PACKS[browser] ? browser : "en";
  sel.value = initial;
  applyLang(initial);
  sel.addEventListener("change", () => { applyLang(sel.value); show("start"); clearInterval(timerId); });

  $("btn-start").addEventListener("click", start);
  $("answer-form").addEventListener("submit", (e) => { e.preventDefault(); submit(false); });
  $("btn-next").addEventListener("click", () => { idx++; nextPrompt(); });
  $("btn-share").addEventListener("click", share);

  // exposed for tests
  window.DeepCut = { normalize, match, score };
})();
