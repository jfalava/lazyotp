import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// SQLite provides a cross-process writer lock that the OS releases on exit,
// even after a crash. The file stays empty: secrets and aliases live in Bun.secrets.
export async function withServiceLock<T>(service: string, mutate: () => Promise<T>): Promise<T> {
  const directory = join(homedir(), ".lazyotp", "locks");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const name = process.platform === "win32" ? service.toLowerCase() : service;
  using lock = new Database(join(directory, `${Bun.SHA256.hash(name, "hex")}.sqlite`));
  lock.run("PRAGMA busy_timeout = 5000");
  lock.run("BEGIN IMMEDIATE");
  return await mutate();
}
