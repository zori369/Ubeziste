/* Read only the public financial summary; no API key or donor records. */
(() => {
  "use strict";
  const root = document.querySelector("[data-funding]");
  if (!root) return;
  const endpoint = "https://docs.google.com/spreadsheets/d/1ILM9dTkxMh29GQVWazymm98W6P9TtdtnqutFcNx311g/gviz/tq";
  const get = selector => root.querySelector(selector);
  const numberFormat = new Intl.NumberFormat(root.dataset.locale, {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const money = n => numberFormat.format(n) + " €";
  function query(range, suffix) {
    return new Promise((resolve, reject) => {
      const callback = "__ubezisteFunding_" + suffix;
      const script = document.createElement("script");
      const url = new URL(endpoint);
      url.search = new URLSearchParams({gid: "102", range, headers: "0", tqx: "out:json;responseHandler:" + callback}).toString();
      let done = false;
      const finish = (error, value) => {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        script.remove();
        window[callback] = () => {};
        if (error) reject(error); else resolve(value);
      };
      const timeout = setTimeout(() => finish(new Error("Financial data timeout")), 8000);
      window[callback] = response => {
        if (response?.status !== "ok" || !Array.isArray(response?.table?.rows)) {
          finish(new Error("Financial data unavailable")); return;
        }
        finish(null, response.table.rows);
      };
      script.onerror = () => finish(new Error("Financial data unavailable"));
      script.onload = () => { if (!done) finish(new Error("Missing financial response")); };
      script.src = url.toString();
      script.async = true;
      script.referrerPolicy = "no-referrer";
      document.head.appendChild(script);
    });
  }
  function parseDate(cell) {
    const raw = cell?.v;
    const match = typeof raw === "string" && raw.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})(?:,.*)?\)$/);
    if (match) return String(Number(match[3])).padStart(2, "0") + "." + String(Number(match[2]) + 1).padStart(2, "0") + "." + match[1];
    if (typeof cell?.f === "string" && /^\d{2}\.\d{2}\.\d{4}$/.test(cell.f)) return cell.f;
    throw new Error("Missing transaction date");
  }
  Promise.all([query("A5:B6", "amounts"), query("A8:B8", "date")]).then(([amounts, dates]) => {
    if (amounts.length !== 2 || dates.length !== 1 ||
        amounts[0]?.c?.[0]?.v !== "Изчислена наличност" ||
        amounts[1]?.c?.[0]?.v !== "Цел на кампанията" ||
        dates[0]?.c?.[0]?.v !== "Последна вписана операция") throw new Error("Financial summary changed");
    const balance = amounts[0]?.c?.[1]?.v;
    const goal = amounts[1]?.c?.[1]?.v;
    if (!Number.isFinite(balance) || !Number.isFinite(goal) || goal <= 0) throw new Error("Invalid financial values");
    const date = parseDate(dates[0]?.c?.[1]);
    const percent = balance / goal * 100;
    const percentText = numberFormat.format(percent) + "%";
    get("[data-funding-available]").textContent = money(balance);
    get("[data-funding-goal]").textContent = money(goal);
    get("[data-funding-percent]").textContent = percentText;
    const progress = get("[data-funding-progress]");
    progress.max = goal;
    progress.value = Math.max(0, Math.min(balance, goal));
    progress.textContent = percentText;
    get("[data-funding-meta]").textContent = root.dataset.updated + ": " + date;
  }).catch(() => {
    // The static figures are explicitly labelled as a verified snapshot.
    get("[data-funding-meta]").textContent += " · " + root.dataset.error;
  });
})();
