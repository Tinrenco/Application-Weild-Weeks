// Builds the HTML report of a load test: one self-contained file (no internet needed),
// with a summary, two charts drawn in SVG and the per-second table.
// Called by run.mjs; the charts are drawn in the browser from the embedded data.

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function renderReport(run, summary, seconds) {
  const passed = summary.failed === 0;
  const pct = summary.sent ? ((summary.ok / summary.sent) * 100).toFixed(1) : "0";
  const errors = Object.entries(summary.errors)
    .map(([k, n]) => `${escapeHtml(k)} : ${n}`)
    .join(", ");
  const tiles = [
    ["Requêtes envoyées", summary.sent],
    ["Réussies", `${summary.ok} (${pct} %)`],
    ["Médiane", `${Math.round(summary.p50)} ms`],
    ["95 % sous", `${Math.round(summary.p95)} ms`],
    ["Max", `${Math.round(summary.max)} ms`],
  ];
  const rows = seconds
    .map((r) => `<tr><td>${r.s}</td><td>${r.ok}</td><td>${r.failed}</td><td>${r.p50}</td><td>${r.p95}</td></tr>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Test de charge : ${escapeHtml(run.name)}</title>
<style>
  .viz-root {
    color-scheme: light;
    --page: #f9f9f9; --surface-1: #ffffff;
    --text-primary: #191919; --text-secondary: #666666;
    --grid: #e7e7e7; --axis: #c2c2c2; --border: rgba(11,11,11,0.10);
    --series-1: #257de0; --series-2: #f47230;
    --good: #0aac23; --critical: #dc3c3d;
  }
  @media (prefers-color-scheme: dark) {
    :root:where(:not([data-theme="light"])) .viz-root {
      color-scheme: dark;
      --page: #0b0b0b; --surface-1: #191919;
      --text-primary: #efefef; --text-secondary: #9c9c9c;
      --grid: #303030; --axis: #474747; --border: rgba(255,255,255,0.10);
      --series-1: #338ced; --series-2: #e76624;
    }
  }
  :root[data-theme="dark"] .viz-root {
    color-scheme: dark;
    --page: #0b0b0b; --surface-1: #191919;
    --text-primary: #efefef; --text-secondary: #9c9c9c;
    --grid: #303030; --axis: #474747; --border: rgba(255,255,255,0.10);
    --series-1: #338ced; --series-2: #e76624;
  }
  body { margin: 0; }
  .viz-root { background: var(--page); color: var(--text-primary); min-height: 100vh;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif; padding: 24px; box-sizing: border-box; }
  .wrap { max-width: 960px; margin: 0 auto; display: grid; gap: 16px; }
  h1 { font-size: 20px; margin: 0; }
  .sub { color: var(--text-secondary); font-size: 13px; margin: 4px 0 0; }
  .verdict { display: flex; gap: 8px; align-items: center; font-weight: 700; padding: 12px 16px;
    border-radius: 12px; background: var(--surface-1); border: 1px solid var(--border); }
  .verdict .dot { width: 12px; height: 12px; border-radius: 50%; flex: none; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
  .tile, .card { background: var(--surface-1); border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; }
  .tile .label { color: var(--text-secondary); font-size: 12px; }
  .tile .value { font-size: 22px; font-weight: 700; margin-top: 4px; }
  .card h2 { font-size: 15px; margin: 0 0 2px; }
  .legend { display: flex; gap: 16px; color: var(--text-secondary); font-size: 12px; margin: 6px 0 4px; }
  .legend span::before { content: ""; display: inline-block; width: 10px; height: 10px; border-radius: 2px;
    margin-right: 6px; vertical-align: -1px; background: var(--c); }
  svg { display: block; width: 100%; height: auto; overflow: visible; }
  svg text { fill: var(--text-secondary); font-size: 11px; font-variant-numeric: tabular-nums; }
  .tip { position: fixed; pointer-events: none; background: var(--surface-1); color: var(--text-primary);
    border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; font-size: 12px;
    box-shadow: 0 4px 16px rgba(0,0,0,.12); display: none; white-space: nowrap; }
  details { font-size: 13px; }
  table { border-collapse: collapse; margin-top: 8px; font-variant-numeric: tabular-nums; }
  th, td { text-align: right; padding: 3px 12px; border-bottom: 1px solid var(--grid); }
</style>
</head>
<body>
<div class="viz-root">
<div class="wrap">
  <div>
    <h1>Test de charge : ${escapeHtml(run.name)}</h1>
    <p class="sub">${escapeHtml(run.description)}<br>${escapeHtml(run.url)}, ${new Date(run.date).toLocaleString("fr-FR")}</p>
  </div>
  ${
    run.stopWhen
      ? `<div class="verdict">
    <span class="dot" style="background:var(${run.stopReason ? "--critical" : "--good"})"></span>
    <span>📈 Plus haut palier tenu correctement : ${run.lastGoodStage ?? "aucun"} requêtes/s<br>
    <span class="sub">${run.stopReason ? `Le serveur décroche ${escapeHtml(run.stopReason)}` : "Tous les paliers tenus : la limite est plus haut"}
    ${summary.failed ? ` · erreurs : ${errors}` : ""}</span></span>
  </div>`
      : `<div class="verdict">
    <span class="dot" style="background:var(${passed ? "--good" : "--critical"})"></span>
    ${passed ? "✓ Réussi : toutes les requêtes ont eu une réponse correcte" : `✗ Échec : ${summary.failed} requêtes en erreur (${errors})`}
  </div>`
  }
  <div class="tiles">
    ${tiles.map(([l, v]) => `<div class="tile"><div class="label">${l}</div><div class="value">${v}</div></div>`).join("")}
  </div>
  <div class="card">
    <h2>Requêtes par seconde</h2>
    <p class="sub">Selon le moment d'envoi. En rouge : sans réponse correcte (erreur ou plus de 10 s).</p>
    <div class="legend"><span style="--c:var(--series-1)">Réussies</span><span style="--c:var(--critical)">Échouées</span></div>
    <svg id="bars" role="img" aria-label="Requêtes réussies et échouées par seconde"></svg>
  </div>
  <div class="card">
    <h2>Temps de réponse (ms)</h2>
    <p class="sub">Médiane : la moitié des requêtes de cette seconde ont répondu plus vite. 95 % : presque toutes.</p>
    <div class="legend"><span style="--c:var(--series-1)">Médiane</span><span style="--c:var(--series-2)">95 %</span></div>
    <svg id="lines" role="img" aria-label="Temps de réponse médian et 95e centile par seconde"></svg>
  </div>
  <details class="card">
    <summary>Tableau seconde par seconde</summary>
    <table><thead><tr><th>Seconde</th><th>Réussies</th><th>Échouées</th><th>Médiane (ms)</th><th>95 % (ms)</th></tr></thead>
    <tbody>${rows}</tbody></table>
  </details>
</div>
<div class="tip" id="tip"></div>
</div>
<script>
const DATA = ${JSON.stringify(seconds)};
const W = 900, H = 260, M = { l: 44, r: 56, t: 12, b: 28 };
const NS = "http://www.w3.org/2000/svg";
const el = (name, attrs, parent) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.appendChild(e);
  return e;
};
const niceMax = (v) => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v);
};
const x = (s) => M.l + (s / DATA.length) * (W - M.l - M.r);
const band = (W - M.l - M.r) / DATA.length;
const tip = document.getElementById("tip");
function showTip(evt, d) {
  tip.innerHTML = "<b>Seconde " + d.s + "</b><br>Réussies : " + d.ok + "<br>Échouées : " + d.failed +
    "<br>Médiane : " + d.p50 + " ms<br>95 % : " + d.p95 + " ms";
  tip.style.display = "block";
  const left = Math.min(evt.clientX + 14, innerWidth - tip.offsetWidth - 8);
  tip.style.left = left + "px";
  tip.style.top = evt.clientY + 14 + "px";
}
function frame(svg, max, unit) {
  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  const y = (v) => H - M.b - (v / max) * (H - M.t - M.b);
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i;
    el("line", { x1: M.l, x2: W - M.r, y1: y(v), y2: y(v), stroke: i ? "var(--grid)" : "var(--axis)" }, svg);
    el("text", { x: M.l - 6, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = Math.round(v) + unit;
  }
  const step = Math.max(1, Math.ceil(DATA.length / 12 / 5) * 5);
  for (let s = 0; s < DATA.length; s += step) {
    el("text", { x: x(s) + band / 2, y: H - 8, "text-anchor": "middle" }, svg).textContent = s + " s";
  }
  return y;
}
function hover(svg, onMove) {
  DATA.forEach((d) => {
    const r = el("rect", { x: x(d.s), y: M.t, width: band, height: H - M.t - M.b, fill: "transparent" }, svg);
    r.addEventListener("mousemove", (e) => { showTip(e, d); onMove?.(d); });
    r.addEventListener("mouseleave", () => { tip.style.display = "none"; onMove?.(null); });
  });
}

// Chart 1: stacked bars, successes at the bottom, failures on top.
{
  const svg = document.getElementById("bars");
  const max = niceMax(Math.max(...DATA.map((d) => d.ok + d.failed)));
  const y = frame(svg, max, "");
  const w = Math.max(1, band - 2); // 2 px gap between bars
  const rounded = (x0, y0, h, fill) => {
    if (h <= 0) return;
    const r = Math.min(4, w / 2, h);
    el("path", { fill, d: "M" + x0 + "," + (y0 + h) + "v" + -(h - r) + "q0," + -r + " " + r + "," + -r +
      "h" + (w - 2 * r) + "q" + r + ",0 " + r + "," + r + "v" + (h - r) + "z" }, svg);
  };
  DATA.forEach((d) => {
    const x0 = x(d.s) + 1;
    const hOk = y(0) - y(d.ok), hFail = y(0) - y(d.failed);
    if (d.failed) {
      el("rect", { x: x0, y: y(d.ok), width: w, height: Math.max(0, hOk), fill: "var(--series-1)" }, svg);
      rounded(x0, y(d.ok) - hFail - (hOk ? 2 : 0), hFail, "var(--critical)");
    } else rounded(x0, y(d.ok), hOk, "var(--series-1)");
  });
  hover(svg);
}

// Chart 2: response-time lines, with a crosshair on hover.
{
  const svg = document.getElementById("lines");
  const max = niceMax(Math.max(...DATA.map((d) => d.p95)));
  const y = frame(svg, max, "");
  const series = [["p50", "var(--series-1)", "Médiane"], ["p95", "var(--series-2)", "95 %"]];
  const ends = [];
  for (const [key, color, label] of series) {
    const pts = DATA.filter((d) => d.ok).map((d) => [x(d.s) + band / 2, y(d[key])]);
    if (!pts.length) continue;
    el("polyline", { points: pts.map((p) => p.join(",")).join(" "), fill: "none", stroke: color,
      "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    ends.push([pts.at(-1), label]);
  }
  // Direct labels at the line ends, pushed apart if they would overlap.
  if (ends.length === 2 && Math.abs(ends[0][0][1] - ends[1][0][1]) < 14) {
    const mid = (ends[0][0][1] + ends[1][0][1]) / 2;
    const up = ends[0][0][1] < ends[1][0][1] ? 0 : 1;
    ends[up][0] = [ends[up][0][0], mid - 7]; ends[1 - up][0] = [ends[1 - up][0][0], mid + 7];
  }
  for (const [[px, py], label] of ends) {
    el("text", { x: px + 6, y: py + 4, style: "fill:var(--text-primary)" }, svg).textContent = label;
  }
  const cross = el("line", { y1: M.t, y2: H - M.b, stroke: "var(--axis)", visibility: "hidden" }, svg);
  const dots = series.map(([, color]) => el("circle", { r: 4, fill: color, stroke: "var(--surface-1)",
    "stroke-width": 2, visibility: "hidden" }, svg));
  hover(svg, (d) => {
    const show = d && d.ok;
    cross.setAttribute("visibility", show ? "visible" : "hidden");
    dots.forEach((c, i) => {
      c.setAttribute("visibility", show ? "visible" : "hidden");
      if (show) { c.setAttribute("cx", x(d.s) + band / 2); c.setAttribute("cy", y(d[series[i][0]])); }
    });
    if (show) { cross.setAttribute("x1", x(d.s) + band / 2); cross.setAttribute("x2", x(d.s) + band / 2); }
  });
}
</script>
</body>
</html>`;
}
