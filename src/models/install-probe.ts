import assert from "node:assert/strict";
import { chmodSync, readFileSync, renameSync, rmSync, writeSync } from "node:fs";
import { open } from "node:fs/promises";
import { installBinary } from "../commands/upgrade.ts";
import type { InstallIO } from "../commands/upgrade.ts";
import type { InstallStep } from "../shared/upgrade-plan.ts";

// Only this child exits mid-operation. The parent inspects the surviving files.
const [, , target, platform, fault, crash] = process.argv;
assert.ok(target);

function attempt(step: InstallStep) {
  writeSync(1, `${step}\n`);
  if (step === fault || (fault === "cleanup" && step === "write")) {
    throw new Error(`denied ${step}`);
  }
}

function completed(step: InstallStep) {
  if (step === crash) {
    process.exit(86);
  }
}

const io: InstallIO = {
  windows: platform === "windows",
  async open(path, flags, mode) {
    attempt("open");
    const file = await open(path, flags, mode);
    completed("open");
    return {
      async writeFile(data) {
        if (fault === "write") {
          await file.writeFile("n");
        }
        attempt("write");
        await file.writeFile(data);
        completed("write");
      },
      async close() {
        await file.close();
        attempt("close");
        completed("close");
      },
    };
  },
  chmodSync(path, mode) {
    attempt("chmod");
    chmodSync(path, mode);
    completed("chmod");
  },
  renameSync(from, to) {
    attempt("rename");
    renameSync(from, to);
    completed("rename");
  },
  rmSync(path, options) {
    attempt("cleanup");
    rmSync(path, options);
    completed("cleanup");
  },
  spawn(path, destination, message) {
    attempt("spawn");
    assert.equal(destination, target);
    assert.equal(readFileSync(path, "utf8"), "new");
    assert.equal(message, "installed");
    completed("spawn");
  },
};

try {
  const result = await installBinary(Buffer.from("new"), target, "installed", io);
  writeSync(1, `${result}\n`);
} catch (error) {
  if (!(error instanceof Error) || error.message !== `denied ${fault}`) {
    throw error;
  }
  process.exitCode = 1;
}
