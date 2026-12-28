// Load test of the Weild Weeks server. No dependency: Node 24 only.
//
//   node loadtest/run.mjs                 list the scenarios
//   node loadtest/run.mjs health          run one scenario
//   BASE_URL=http://localhost:3000 node loadtest/run.mjs health     test your local API
//   TOKEN=<session token> node loadtest/run.mjs events              scenarios marked "login"
//
// Each run writes loadtest/results/<scenario>-<date>.html (open it in a browser:
// summary + charts) and the raw measurements next to it in .json.
//
// How it sends requests: at a FIXED RATE ("open model"). "500 requests in a minute"
// means one request every 120 ms, whether or not the previous ones have answered,
// exactly like 500 students who don't wait for each other. If the server slows down,
// requests pile up instead of the test politely slowing down with it.
//
// TOKEN: the API needs a logged-in user for most routes. On the website, log in,
// open the browser console (F12) and type localStorage.getItem("session-token").
// It is YOUR session: keep it out of Git, chats and screenshots.
//
// Be reasonable with the production server: it is a small VM on ViaRézo's network.
// The default scenarios stay well below anything that could disturb other services.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE_URL = (process.env.BASE_URL ?? "https://weildweeks.cs-campus.fr").replace(/\/$/, "");
const TOKEN = process.env.TOKEN ?? "";
const TIMEOUT_MS = 10_000; // a request without an answer after 10 s counts as failed

// A scenario = one URL + stages of constant rate (requests per second, for N seconds).
const perMinute = (n) => n / 60;
const SCENARIOS = {
  health: {
    description: "500 requêtes en 1 minute sur /api/health (API + base de données, sans connexion)",
    path: "/api/health",
    stages: [{ rps: perMinute(500), seconds: 60 }],
  },
  site: {
    description: "500 ouvertures du site en 1 minute (page d'accueil servie par nginx)",
    path: "/",
    stages: [{ rps: perMinute(500), seconds: 60 }],
  },
  events: {
    description: "500 chargements du programme en 1 minute sur /api/events (connexion requise)",
    path: "/api/events",
    login: true,
    stages: [{ rps: perMinute(500), seconds: 60 }],
  },
  spike: {
    description:
      "Pic : calme, puis 40 requêtes/s pendant 15 s (tout le monde ouvre l'appli après une annonce), puis calme",
    path: "/api/events",
    login: true,
    stages: [
      { rps: 2, seconds: 15 },
      { rps: 40, seconds: 15 },
      { rps: 2, seconds: 15 },
    ],
  },
  ramp: {
    description: "Montée progressive : 5, 10, 20, 40 puis 80 requêtes/s (20 s chacun) pour trouver la limite",
    path: "/api/events",
    login: true,
    stages: [5, 10, 20, 40, 80].map((rps) => ({ rps, seconds: 20 })),
  },
  stress: {
    description:
      "Recherche de la limite : paliers de 15 s de 20 à 2 560 requêtes/s, arrêt automatique dès que le serveur décroche",
    // Without TOKEN: the API + database without login. With TOKEN: the real programme.
    // From a home connection the network gives up long before the server: to measure the
    // server itself, run it ON the VM (see loadtest/README.md).
    path: TOKEN ? "/api/events" : "/api/health",
    stages: [20, 40, 80, 120, 160, 240, 320, 480, 640, 960, 1280, 1920, 2560].map((rps) => ({ rps, seconds: 15 })),
    // Stop after a stage where more than 5 % of requests failed or 95 % took more than 2 s:
    // the limit is found, going further would only hammer a server that is already down.
    stopWhen: { failedRatio: 0.05, p95Ms: 2000 },
  },
};

// Safety net for every scenario: never more than this many requests waiting for an
// answer at once. Past it the server is clearly saturated (and the test computer would run
// out of connections), so the test stops.
const MAX_IN_FLIGHT = 2000;

// ---------- Running ----------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Sends one request and measures it. Never throws: failures are results too. */
async function hit(url, startedAt) {
  const sentAt = performance.now();
  try {
    const response = await fetch(url, {
      headers: TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {},
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.arrayBuffer(); // the answer counts once fully received
    return { t: sentAt - startedAt, ms: performance.now() - sentAt, status: response.status };
  } catch (error) {
    const reason = error?.name === "TimeoutError" ? "timeout" : (error?.cause?.code ?? error?.name ?? "error");
    return { t: sentAt - startedAt, ms: performance.now() - sentAt, status: 0, error: reason };
  }
}

async function run(name, scenario) {
  const url = BASE_URL + scenario.path;
  const total = scenario.stages.reduce((n, s) => n + Math.round(s.rps * s.seconds), 0);
  const duration = scenario.stages.reduce((n, s) => n + s.seconds, 0);
  console.log(`\n${name}: ${scenario.description}`);
  console.log(`${total} requêtes vers ${url} en ${duration} s\n`);

  const startedAt = performance.now();
  const pending = [];
  let inFlight = 0;
  let stopReason = null;
  let lastGoodStage = null; // highest rate the server handled correctly
  const stagesRun = [];
  for (const stage of scenario.stages) {
    const count = Math.round(stage.rps * stage.seconds);
    const interval = 1000 / stage.rps;
    const stageStart = performance.now();
    const stagePending = [];
    for (let i = 0; i < count && !stopReason; i++) {
      // Wait until this request's planned time (computed from the stage start, so delays don't add up).
      const wait = stageStart + i * interval - performance.now();
      if (wait > 0) await sleep(wait);
      if (inFlight >= MAX_IN_FLIGHT) {
        stopReason = `plus de ${MAX_IN_FLIGHT} requêtes sans réponse en même temps à ${stage.rps} req/s`;
        break;
      }
      inFlight++;
      const request = hit(url, startedAt).finally(() => inFlight--);
      pending.push(request);
      stagePending.push(request);
    }
    stagesRun.push(stage);
    if (stopReason) break;

    if (scenario.stopWhen) {
      // Give the stage's last requests up to 3 s to answer, then judge the stage.
      await Promise.race([Promise.all(stagePending), sleep(3000)]);
      const settled = [];
      for (const p of stagePending) settled.push(await Promise.race([p, Promise.resolve(null)]));
      const done = settled.filter(Boolean);
      const failed = done.filter((r) => !isOk(r)).length + (settled.length - done.length);
      const latencies = done.filter(isOk).map((r) => r.ms).sort((a, b) => a - b);
      const ratio = failed / settled.length;
      const p95 = percentile(latencies, 95);
      process.stdout.write(
        `  palier ${stage.rps} req/s : ${(ratio * 100).toFixed(1)} % d'échecs, 95 % sous ${Math.round(p95)} ms\n`,
      );
      if (ratio > scenario.stopWhen.failedRatio || p95 > scenario.stopWhen.p95Ms) {
        stopReason = `à ${stage.rps} req/s : ${(ratio * 100).toFixed(1)} % d'échecs, 95 % sous ${Math.round(p95)} ms`;
        break;
      }
      lastGoodStage = stage.rps;
    } else {
      process.stdout.write(`  palier ${stage.rps.toFixed(1)} req/s terminé, ${pending.length}/${total} envoyées\n`);
    }
  }
  if (stopReason) console.log(`  ⛔ arrêt : ${stopReason}`);
  console.log("  attente des dernières réponses…");
  const results = await Promise.all(pending);
  return {
    name,
    description: scenario.description,
    url,
    stages: stagesRun,
    stopReason,
    lastGoodStage,
    date: new Date().toISOString(),
    results,
  };
}

// ---------- Statistics ----------

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

const isOk = (r) => r.status >= 200 && r.status < 300;

function summarize(run) {
  const ok = run.results.filter(isOk);
  const latencies = ok.map((r) => r.ms).sort((a, b) => a - b);
  const errors = {};
  for (const r of run.results.filter((r) => !isOk(r))) {
    const key = r.error ?? `HTTP ${r.status}`;
    errors[key] = (errors[key] ?? 0) + 1;
  }
  return {
    sent: run.results.length,
    ok: ok.length,
    failed: run.results.length - ok.length,
    errors,
    p50: percentile(latencies, 50),
    p95: percentile(latencies, 95),
    p99: percentile(latencies, 99),
    max: latencies.at(-1) ?? 0,
  };
}

/** One row per second of the test (by sending time): sent, ok, failed, p50, p95. */
function perSecond(run) {
  // From the last request actually sent (a test can stop early, or pause between stages).
  // (A loop, not Math.max(...list): that crashes past ~100 000 measurements.)
  let lastT = 0;
  for (const r of run.results) if (r.t > lastT) lastT = r.t;
  const seconds = Math.floor(lastT / 1000) + 1;
  const rows = Array.from({ length: seconds }, (_, s) => ({ s, ok: 0, failed: 0, latencies: [] }));
  for (const r of run.results) {
    const row = rows[Math.min(seconds - 1, Math.floor(r.t / 1000))];
    if (isOk(r)) {
      row.ok++;
      row.latencies.push(r.ms);
    } else row.failed++;
  }
  return rows.map(({ s, ok, failed, latencies }) => {
    const sorted = latencies.sort((a, b) => a - b);
    return { s, ok, failed, p50: Math.round(percentile(sorted, 50)), p95: Math.round(percentile(sorted, 95)) };
  });
}

// ---------- Main ----------

const name = process.argv[2];
const scenario = SCENARIOS[name];
if (!scenario) {
  console.log("Scénarios disponibles (node loadtest/run.mjs <nom>):\n");
  for (const [key, s] of Object.entries(SCENARIOS)) {
    console.log(`  ${key.padEnd(8)} ${s.description}${s.login ? "  [TOKEN requis]" : ""}`);
  }
  process.exit(name ? 1 : 0);
}
if (scenario.login && !TOKEN) {
  console.error(`Le scénario "${name}" demande une connexion : définis TOKEN (voir l'en-tête de ce fichier).`);
  process.exit(1);
}

const result = await run(name, scenario);
const summary = summarize(result);
const seconds = perSecond(result);

console.log(`\nEnvoyées : ${summary.sent}   réussies : ${summary.ok}   échouées : ${summary.failed}`);
if (summary.failed) console.log("Erreurs :", summary.errors);
console.log(
  `Temps de réponse : médiane ${summary.p50.toFixed(0)} ms, 95 % sous ${summary.p95.toFixed(0)} ms, ` +
    `99 % sous ${summary.p99.toFixed(0)} ms, max ${summary.max.toFixed(0)} ms`,
);
if (scenario.stopWhen) {
  console.log(
    result.lastGoodStage
      ? `\n📈 Plus haut palier tenu correctement : ${result.lastGoodStage} requêtes/s`
      : "\n📈 Aucun palier tenu correctement",
  );
  console.log(result.stopReason ? `   Décroche ${result.stopReason}` : "   Le serveur a tenu tous les paliers : la limite est plus haut");
} else {
  console.log(summary.failed === 0 ? "\n✅ RÉUSSI : toutes les requêtes ont eu une réponse correcte" : "\n❌ ÉCHEC : des requêtes ont échoué");
}

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "results");
mkdirSync(outDir, { recursive: true });
const stamp = result.date.replace(/[:.]/g, "-").slice(0, 19);
const base = join(outDir, `${name}-${stamp}`);
writeFileSync(`${base}.json`, JSON.stringify({ ...result, summary }, null, 1));
const { renderReport } = await import("./report.mjs");
writeFileSync(`${base}.html`, renderReport({ ...result, results: undefined, stopWhen: scenario.stopWhen }, summary, seconds));
console.log(`Rapport : ${base}.html`);
process.exit(scenario.stopWhen || summary.failed === 0 ? 0 : 1);
