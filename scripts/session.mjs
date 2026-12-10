// Lance une partie : build si les sources ont changé, démarre le serveur,
// affiche l'URL joueurs avec un QR code et l'URL de la console MJ.
// Usage : pnpm session
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { constants } from "node:os";
import { dirname, join, resolve } from "node:path";
import QRCode from "qrcode";

const root = resolve(import.meta.dirname, "..");
const stampFile = join(root, "node_modules/.cache/rpg-session/build-hash");
const buildOutputs = [
  "apps/api/dist/main.js",
  "apps/player/dist/index.html",
  "apps/gm/dist/index.html",
];
const rootInputs = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.base.json"];

function fail(message) {
  console.error(message);
  process.exit(1);
}

// Ordre par code UTF-16, indépendant de la locale : l'empreinte doit rester stable.
const byCodeUnit = (a, b) => Number(a > b) - Number(a < b);

function sourceHash() {
  const listed = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "apps", "packages"],
    { cwd: root, encoding: "utf8" },
  );
  const files = [...new Set([...listed.split("\0").filter(Boolean), ...rootInputs])].sort(
    byCodeUnit,
  );
  const hash = createHash("sha256");
  for (const file of files) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    hash.update(`${file}\0`).update(readFileSync(path)).update("\0");
  }
  return hash.digest("hex");
}

function buildIfNeeded() {
  const hash = sourceHash();
  const stamp = existsSync(stampFile) ? readFileSync(stampFile, "utf8") : null;
  if (stamp === hash && buildOutputs.every((file) => existsSync(join(root, file)))) {
    console.log("build à jour");
    return;
  }
  console.log("build en cours…");
  const build = spawnSync("pnpm", ["build"], { cwd: root, stdio: "inherit" });
  if (build.status !== 0) fail("Le build a échoué.");
  mkdirSync(dirname(stampFile), { recursive: true });
  writeFileSync(stampFile, hash);
}

function readPublicUrl(port) {
  const raw = process.env.PUBLIC_URL;
  if (!raw) {
    console.warn(
      "Attention : PUBLIC_URL n'est pas défini dans .env, l'URL affichée ne marche que sur ce PC.\n" +
        "Les téléphones ont besoin de l'URL Tailscale Funnel (https://mon-pc.<tailnet>.ts.net).",
    );
    return new URL(`http://localhost:${port}`);
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail(`PUBLIC_URL n'est pas une URL valide : ${raw}`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    fail(`PUBLIC_URL doit commencer par https:// : ${raw}`);
  }
  if (url.protocol !== "https:") {
    console.warn(
      "Attention : PUBLIC_URL n'est pas en HTTPS, la PWA et les notifications push ne marcheront pas.",
    );
  }
  return url;
}

function assertPortFree(port) {
  return new Promise((done) => {
    const probe = createServer();
    probe.once("error", () =>
      fail(`Le port ${port} est déjà utilisé (un pnpm dev ou une autre partie tourne ?).`),
    );
    probe.listen(port, () => probe.close(done));
  });
}

async function waitHealthy(port, server) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline && server.exitCode === null && server.signalCode === null) {
    try {
      const response = await fetch(`http://localhost:${port}/api/health`, {
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok) return true;
    } catch {}
    await new Promise((wait) => setTimeout(wait, 200));
  }
  return false;
}

const envFile = join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  fail("PORT doit être un entier entre 1 et 65535.");
}
const publicUrl = readPublicUrl(port);

buildIfNeeded();
await assertPortFree(port);

const server = spawn(process.execPath, ["apps/api/dist/main.js"], { cwd: root, stdio: "inherit" });
let stopRequested = false;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    stopRequested = true;
    server.kill(signal);
  });
}
const exited = new Promise((done) =>
  server.on("exit", (code, signal) => done(code ?? 128 + constants.signals[signal])),
);

if (!(await waitHealthy(port, server))) {
  if (server.exitCode === null && server.signalCode === null) {
    server.kill("SIGTERM");
    console.error("Le serveur n'a pas répondu sur /api/health en 15 s, arrêt.");
    await exited;
    process.exit(1);
  }
  process.exit(await exited);
}

const playersUrl = new URL("/", publicUrl).href;
const qr = await QRCode.toString(playersUrl, { type: "terminal", small: true });
console.log(
  [
    "",
    "Partie lancée",
    "",
    `Joueurs : ${playersUrl}`,
    "",
    qr,
    `Console MJ : ${new URL("/gm/", publicUrl).href}`,
    "",
    "Ctrl-C pour arrêter la partie",
  ].join("\n"),
);

const code = await exited;
if (stopRequested) {
  console.log("Partie arrêtée.");
  process.exit(0);
}
console.error(`Le serveur s'est arrêté de lui-même (code ${code}).`);
process.exit(code);
