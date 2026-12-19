import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { deleteStoredSecret, listStoredAliases, setStoredSecret } from "../shared/secret-store.ts";

// The parent starts another CLI process against these same fake credentials after each crash.
const [, , directory, operation, stop] = process.argv;
assert.ok(directory);
const index = "__lazyotp_alias_index__";
let writes = 0;
let changed = false;

function record(event: string) {
  writeSync(1, `${event}\n`);
  if (++writes === Number(stop)) {
    process.exit(86);
  }
}

const store: typeof Bun.secrets = {
  get({ name }) {
    const path = join(directory, name);
    return Promise.resolve(existsSync(path) ? readFileSync(path, "utf8") : null);
  },
  set({ name, value }) {
    if (stop === "deny-commit" && changed && name === index) {
      throw new Error("index unavailable");
    }
    writeFileSync(join(directory, name), value);
    changed ||= name !== index;
    record(name === index ? value : `set ${name}`);
    return Promise.resolve();
  },
  delete({ name }) {
    const path = join(directory, name);
    const present = existsSync(path);
    rmSync(path, { force: true });
    changed = true;
    record(`delete ${name}`);
    return Promise.resolve(present);
  },
};
Object.assign(Bun, { secrets: store });
assert.equal(Bun.secrets, store);

if (operation === "set") {
  await setStoredSecret("work", "mail", "new");
} else if (operation === "delete") {
  await deleteStoredSecret("work", "mail");
} else {
  writeSync(1, JSON.stringify(await listStoredAliases("work")));
}
