import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { prepareChange } from "./alias-index.ts";
import { deleteStoredSecret, getStoredSecret, setStoredSecret } from "./secret-store.ts";

it("rejects the index name before touching the credential manager", async () => {
  const index = "__lazyotp_alias_index__";
  await expect(setStoredSecret("work", index, "dummy")).rejects.toThrow(/reserved/);
  await expect(getStoredSecret("work", index)).rejects.toThrow(/reserved/);
  await expect(deleteStoredSecret("work", index)).rejects.toThrow(/reserved/);
});

function storeDirectory() {
  const home = mkdtempSync(join(tmpdir(), "otp-store-"));
  onTestFinished(() => rmSync(home, { recursive: true }));
  return home;
}

function runBun(home: string, ...args: string[]) {
  return spawnSync("bun", ["--no-env-file", ...args], {
    encoding: "utf8",
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
}

function runStoreProbe(probe: string) {
  return runBun(storeDirectory(), "-e", probe);
}

describe.each(["set", "delete"])("alias write trace: %s", (operation) => {
  const index = "__lazyotp_alias_index__";
  const probe = "src/models/alias-probe.ts";
  const add = operation === "set";
  const initial = add ? [] : ["mail"];
  const repaired = [...initial, "github"];
  const plan = prepareChange(repaired, "mail", add);
  const trace = [
    JSON.stringify(repaired),
    ...plan.map((write) => (write.kind === "credential" ? `${operation} mail` : write.value)),
  ];
  const steps = ["repair", ...plan.map((write) => write.kind)];

  it.each([...steps, "deny-commit", "complete"])("recovers after %s", (stop) => {
    const home = storeDirectory();
    for (const name of repaired) {
      writeFileSync(join(home, name), "old");
    }
    writeFileSync(join(home, index), JSON.stringify([...initial, { pending: "github" }]));
    const crashAt = steps.indexOf(stop) + 1;
    const child = runBun(home, probe, home, operation, crashAt ? String(crashAt) : stop);
    const count = stop === "deny-commit" ? steps.indexOf("commit") : crashAt || trace.length;
    expect(child.status).toBe(crashAt ? 86 : 0);
    expect(child.stderr).toMatch(
      stop === "deny-commit" ? /repair pending: index unavailable/ : /^$/,
    );
    expect(child.stdout.trim().split(/\r?\n/)).toEqual(trace.slice(0, count));

    const aliases = readdirSync(home)
      .filter((file) => file !== index && file !== ".lazyotp")
      .sort();
    const hasMail = steps.slice(0, count).includes("credential") ? add : !add;
    expect(aliases).toEqual(hasMail ? ["github", "mail"] : ["github"]);
    const restart = runBun(home, probe, home, "list");
    expect(restart.status).toBe(0);
    expect(restart.stderr).toBe("");
    expect(restart.stdout.split(/\r?\n/).at(-1)).toBe(JSON.stringify(aliases));
    const entries: unknown = JSON.parse(readFileSync(join(home, index), "utf8"));
    expect(entries).toEqual(expect.arrayContaining(aliases));
    expect(entries).toHaveLength(aliases.length);
  });

  it("skips index writes when membership stays the same", () => {
    const home = storeDirectory();
    const aliases = add ? ["mail"] : [];
    if (add) {
      writeFileSync(join(home, "mail"), "old");
    }
    writeFileSync(join(home, index), JSON.stringify(aliases));
    const child = runBun(home, probe, home, operation);
    expect(child.status).toBe(0);
    expect(child.stderr).toBe("");
    expect(child.stdout.trim()).toBe(`${operation} mail`);
    expect(readFileSync(join(home, index), "utf8")).toBe(JSON.stringify(aliases));
  });
});

it("repairs interrupted writes before listing or changing another alias", () => {
  const result = runStoreProbe(`
    import assert from "node:assert/strict";
    import { setStoredSecret, deleteStoredSecret, listStoredAliases } from "./src/shared/secret-store.ts";
    const index = "__lazyotp_alias_index__";
    const entries = new Map();
    let stop;
    function interrupt(at) {
      if (stop === at) throw Error("interrupted");
    }
    Bun.secrets = {
      async get({name}) {
        if (name !== index) interrupt("recover");
        return entries.get(name) ?? null;
      },
      async set({name, value}) {
        if (name === index) {
          assert.ok(!value.includes("dummy"));
          interrupt("index");
        } else interrupt("before");
        entries.set(name, value);
        if (name !== index) interrupt("after");
      },
      async delete({name}) {
        interrupt("before");
        const deleted = entries.delete(name);
        interrupt("after");
        return deleted;
      },
    };
    for (const add of [true, false]) {
      for (const boundary of ["before", "after"]) {
        entries.clear();
        entries.set(index, JSON.stringify(add ? ["keep"] : ["keep", "mail"]));
        if (!add) entries.set("mail", "old");
        const change = () => add ? setStoredSecret("work", "mail", "dummy") : deleteStoredSecret("work", "mail");
        stop = "index";
        await assert.rejects(change, /interrupted/);
        assert.equal(entries.has("mail"), !add);
        stop = boundary;
        await assert.rejects(change, /interrupted/);
        const present = boundary === "after" ? add : !add;
        assert.equal(entries.has("mail"), present);
        stop = "recover";
        await assert.rejects(listStoredAliases("work"), /interrupted/);
        stop = "index";
        await assert.rejects(() => setStoredSecret("work", "other", "dummy"), /interrupted/);
        assert.ok(!entries.has("other"));
        stop = undefined;
        const expected = present ? ["keep", "mail"] : ["keep"];
        if (add) {
          await setStoredSecret("work", "other", "dummy");
          expected.push("other");
        }
        assert.deepEqual(await listStoredAliases("work"), expected);
        assert.deepEqual(JSON.parse(entries.get(index)).sort(), expected);
      }
    }
  `);
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
});

it("holds the service lock across credential changes and list recovery", () => {
  // A second SQLite connection probes each await boundary. No OS credentials are used.
  const result = runStoreProbe(`
    import assert from "node:assert/strict";
    import { join } from "node:path";
    import { Database } from "bun:sqlite";
    import { setStoredSecret, deleteStoredSecret, listStoredAliases } from "./src/shared/secret-store.ts";
    const path = join(process.env.HOME, ".lazyotp", "locks", Bun.SHA256.hash("work", "hex") + ".sqlite");
    const entries = new Map();
    async function check() {
      await Bun.sleep(0);
      using db = new Database(path, { create: false });
      db.run("PRAGMA busy_timeout = 0");
      assert.throws(() => db.run("BEGIN IMMEDIATE"), { code: "SQLITE_BUSY" });
    }
    Bun.secrets = {
      async get({name}) { await check(); return entries.get(name) ?? null; },
      async set({name, value}) { await check(); entries.set(name, value); },
      async delete({name}) { await check(); return entries.delete(name); },
    };
    await setStoredSecret("work", "mail", "dummy");
    assert.equal(entries.get("__lazyotp_alias_index__"), '["mail"]');
    assert.equal(await deleteStoredSecret("work", "mail"), true);
    assert.equal(entries.get("__lazyotp_alias_index__"), '[]');
    entries.set("__lazyotp_alias_index__", '[{"pending":"mail"}]');
    assert.deepEqual(await listStoredAliases("work"), []);
    assert.equal(entries.get("__lazyotp_alias_index__"), '[]');
    using db = new Database(path);
    db.run("BEGIN IMMEDIATE");
  `);
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
});
