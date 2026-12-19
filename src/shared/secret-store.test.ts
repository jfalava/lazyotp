import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { deleteStoredSecret, getStoredSecret, setStoredSecret } from "./secret-store.ts";

it("rejects the index name before touching the credential manager", async () => {
  const index = "__lazyotp_alias_index__";
  await expect(setStoredSecret("work", index, "dummy")).rejects.toThrow(/reserved/);
  await expect(getStoredSecret("work", index)).rejects.toThrow(/reserved/);
  await expect(deleteStoredSecret("work", index)).rejects.toThrow(/reserved/);
});

function runStoreProbe(probe: string) {
  const home = mkdtempSync(join(tmpdir(), "otp-store-"));
  onTestFinished(() => rmSync(home, { recursive: true }));
  return spawnSync("bun", ["--no-env-file", "-e", probe], {
    encoding: "utf8",
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
}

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
