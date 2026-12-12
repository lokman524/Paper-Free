import "dotenv/config";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { Client } from "pg";

const isWindows = process.platform === "win32";
const exe = (name: string) => (isWindows ? `${name}.exe` : name);

// Keep PostgreSQL binaries and data outside the repository. The repository path may
// contain non-ASCII characters (for example a Chinese Windows username folder),
// which initdb/PostgreSQL cannot reliably handle on Windows.
const runtimeHome = process.env.PAPERFREE_PG_HOME || path.join(os.tmpdir(), "paper-free-postgres");
const dataDir = process.env.PAPERFREE_PG_DATA || path.join(os.tmpdir(), "paper-free-postgres-data");
const port = Number(process.env.PAPERFREE_PG_PORT || 5432);
const databaseName = process.env.PAPERFREE_PG_DATABASE || "paperfree";

const platformName = process.platform === "win32" ? "windows" : process.platform;
const platformDir = `${platformName}-${process.arch}`;
const packageDir = path.resolve(
  process.cwd(),
  `../../node_modules/@embedded-postgres/${platformDir}/native`
);

let server: ChildProcess | null = null;

function copyDirectory(source: string, destination: string) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(from, to);
    } else if (entry.isFile()) {
      fs.copyFileSync(from, to);
    }
    // Symlinks in the npm package are represented by pg-symlinks.json and are
    // not needed on Windows, where the real files are already present.
  }
}

function copyBinariesIfNeeded() {
  const binDir = path.join(runtimeHome, "bin");
  if (fs.existsSync(path.join(binDir, exe("initdb")))) return;
  if (!fs.existsSync(packageDir)) {
    throw new Error(
      `PostgreSQL binaries were not found at ${packageDir}. Run npm install first.`
    );
  }
  console.log(`Copying PostgreSQL binaries to ${runtimeHome}`);
  fs.mkdirSync(runtimeHome, { recursive: true });
  copyDirectory(packageDir, runtimeHome);
}

async function canConnect(): Promise<boolean> {
  const client = new Client({ host: "127.0.0.1", port, user: "postgres", database: "postgres" });
  try {
    await client.connect();
    await client.end();
    return true;
  } catch {
    await client.end().catch(() => undefined);
    return false;
  }
}

async function waitForServer(timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await canConnect()) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("PostgreSQL did not start in time");
}

async function createDatabaseIfNeeded() {
  const client = new Client({ host: "127.0.0.1", port, user: "postgres", database: "postgres" });
  await client.connect();
  try {
    const result = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [databaseName]);
    if (result.rowCount === 0) {
      await client.query(`CREATE DATABASE "${databaseName}"`);
      console.log(`Created database "${databaseName}"`);
    } else {
      console.log(`Database "${databaseName}" already exists`);
    }
  } finally {
    await client.end();
  }
}

async function main() {
  if (await canConnect()) {
    console.log(`PostgreSQL is already running on 127.0.0.1:${port}`);
    await createDatabaseIfNeeded();
    console.log("Database is ready. Press Ctrl+C to exit this helper.");
    return;
  }

  copyBinariesIfNeeded();
  fs.mkdirSync(dataDir, { recursive: true });

  const initialised = fs.existsSync(path.join(dataDir, "PG_VERSION"));
  if (!initialised) {
    console.log(`Initialising PostgreSQL in ${dataDir}`);
    const initdb = spawn(
      path.join(runtimeHome, "bin", exe("initdb")),
      ["-D", dataDir, "-U", "postgres", "-A", "trust", "--locale=C", "--encoding=UTF8"],
      { stdio: "inherit" }
    );
    const code = await new Promise<number | null>((resolve) => initdb.on("exit", resolve));
    if (code !== 0) throw new Error(`initdb failed with exit code ${code}`);
  }

  console.log(`Starting PostgreSQL on 127.0.0.1:${port}`);
  server = spawn(
    path.join(runtimeHome, "bin", exe("postgres")),
    ["-D", dataDir, "-p", String(port), "-h", "127.0.0.1"],
    { stdio: "inherit" }
  );

  server.on("exit", (code) => {
    if (code !== null && code !== 0) {
      console.error(`PostgreSQL exited with code ${code}`);
      process.exitCode = code;
    }
  });

  await waitForServer();
  console.log("PostgreSQL is ready.");
  await createDatabaseIfNeeded();
  console.log("Database is ready. Press Ctrl+C to stop.");
}

async function shutdown() {
  console.log("Stopping PostgreSQL...");
  if (server && !server.killed) {
    server.kill();
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

main().catch((error) => {
  console.error(error);
  void shutdown().finally(() => process.exit(1));
});
