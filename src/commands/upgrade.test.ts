import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it, onTestFinished } from "vitest";
import { helperSteps, nextInstallStep } from "../shared/upgrade-plan.ts";
import type { InstallStep } from "../shared/upgrade-plan.ts";
import {
  WINDOWS_UPGRADE_SCRIPT,
  assetNameForPlatform,
  binaryNameForPlatform,
  computeSha256,
  extractZipBinary,
  installBinary,
  parseChecksums,
  selectChecksumAsset,
  verifyChecksum,
} from "./upgrade.ts";
import type { Release } from "./upgrade.ts";

function localEntryHeader(
  name: Buffer,
  compressed: Buffer,
  uncompressedSize: number,
  method: number,
): Buffer {
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04_03_4b_50, 0);
  header.writeUInt16LE(method, 8);
  header.writeUInt32LE(compressed.length, 18);
  header.writeUInt32LE(uncompressedSize, 22);
  header.writeUInt16LE(name.length, 26);
  return Buffer.concat([header, name, compressed]);
}

function centralEntryHeader(
  name: Buffer,
  compressed: Buffer,
  uncompressedSize: number,
  method: number,
): Buffer {
  const header = Buffer.alloc(46);
  header.writeUInt32LE(0x02_01_4b_50, 0);
  header.writeUInt16LE(method, 10);
  header.writeUInt32LE(compressed.length, 20);
  header.writeUInt32LE(uncompressedSize, 24);
  header.writeUInt16LE(name.length, 28);
  return Buffer.concat([header, name]);
}

function endRecord(centralSize: number, centralOffset: number): Buffer {
  const record = Buffer.alloc(22);
  record.writeUInt32LE(0x06_05_4b_50, 0);
  record.writeUInt16LE(1, 8);
  record.writeUInt16LE(1, 10);
  record.writeUInt32LE(centralSize, 12);
  record.writeUInt32LE(centralOffset, 16);
  return record;
}

function singleFileZip(name: string, contents: string, method: number): Buffer {
  const binary = Buffer.from(contents);
  const compressed = method === 8 ? deflateRawSync(binary) : binary;
  const encodedName = Buffer.from(name);
  const local = localEntryHeader(encodedName, compressed, binary.length, method);
  const central = centralEntryHeader(encodedName, compressed, binary.length, method);
  return Buffer.concat([local, central, endRecord(central.length, local.length)]);
}

it("refuses to replace the Bun interpreter when run from source", () => {
  const result = spawnSync("bun", ["--no-env-file", "index.ts", "upgrade"], {
    encoding: "utf8",
    env: { ...process.env, LAZYOTP_BIN_PATH: undefined, LAZYOTP_API_URL: "file:///missing" },
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Cannot upgrade otp from source");
});

function upgradeDirectory(): string {
  const dir = mkdtempSync(join(tmpdir(), "otp upgrade-"));
  onTestFinished(() => rmSync(dir, { recursive: true }));
  return dir;
}

function plannedTrace(windows: boolean, fault = "") {
  const trace: InstallStep[] = [];
  let step: InstallStep | ReturnType<typeof nextInstallStep> = "open";
  let failed = false;
  while (step !== "installed" && step !== "scheduled" && step !== "error") {
    if (trace.includes(step)) {
      throw new Error(`Repeated installation step: ${step}`);
    }
    trace.push(step);
    failed ||= step === fault || (fault === "cleanup" && step === "write");
    step = nextInstallStep(step, failed, windows);
  }
  return trace;
}

function probeInstall(windows: boolean, fault = "", crash = "") {
  const dir = upgradeDirectory();
  const target = join(dir, "otp");
  writeFileSync(target, "old", { mode: 0o755 });
  const originalMode = statSync(target).mode;
  const result = spawnSync(
    "bun",
    [
      "--no-env-file",
      "src/models/install-probe.ts",
      target,
      windows ? "windows" : "posix",
      fault,
      crash,
    ],
    { encoding: "utf8" },
  );
  expect(result.stderr).toBe("");
  expect(result.status).toBe(crash ? 86 : fault ? 1 : 0);
  expect(statSync(target).mode).toBe(originalMode);
  return {
    trace: result.stdout.trim().split(/\r?\n/),
    binary: readFileSync(target, "utf8"),
    files: readdirSync(dir),
  };
}

describe.each([false, true])("installation trace (Windows: %s)", (windows) => {
  const steps = [...plannedTrace(windows), "cleanup"];
  it("completes the platform plan", () => {
    const { trace, binary, files } = probeInstall(windows);
    expect(trace.pop()).toMatch(windows ? /^Upgrade scheduled/ : /^installed$/);
    expect(trace).toEqual(plannedTrace(windows));
    expect(binary).toBe(windows ? "old" : "new");
    expect(files).toHaveLength(windows ? 2 : 1);
  });
  it.each(steps)("preserves the executable on failed %s", (step) => {
    const { trace, binary, files } = probeInstall(windows, step);
    expect(trace).toEqual(plannedTrace(windows, step));
    expect(binary).toBe("old");
    expect(files).toHaveLength(step === "cleanup" ? 2 : 1);
  });
  it.each(steps)("leaves a runnable target on exit after %s", (step) => {
    const fault = step === "cleanup" ? "write" : "";
    const { trace, binary } = probeInstall(windows, fault, step);
    expect(trace.at(-1)).toBe(step);
    expect(trace).toEqual(plannedTrace(windows, fault).slice(0, trace.length));
    expect(binary).toBe(step === "rename" ? "new" : "old");
  });
});

describe.skipIf(process.platform === "win32")("POSIX replacement", () => {
  it("replaces the executable without touching existing backup or temp files", async () => {
    const dir = upgradeDirectory();
    const target = join(dir, "otp");
    writeFileSync(target, "old");
    writeFileSync(`${target}.bak`, "backup");
    writeFileSync(`${target}.tmp`, "pending");
    expect(await installBinary(Buffer.from("new"), target, "installed")).toBe("installed");
    expect(readFileSync(target, "utf8")).toBe("new");
    expect(statSync(target).mode & 0o777).toBe(0o755);
    expect(readFileSync(`${target}.bak`, "utf8")).toBe("backup");
    expect(readFileSync(`${target}.tmp`, "utf8")).toBe("pending");
  });

  it("keeps the target and removes staging on rename failure", async () => {
    const dir = upgradeDirectory();
    const target = join(dir, "otp");
    mkdirSync(target);
    await expect(installBinary(Buffer.from("new"), target, "installed")).rejects.toThrow(/rename/);
    expect(statSync(target).isDirectory()).toBe(true);
    expect(readdirSync(dir)).toEqual(["otp"]);
  });
});

const powershell = process.platform === "win32" ? "powershell.exe" : "pwsh";
const havePowerShell = spawnSync(powershell, ["-NoProfile", "-Command", "exit 0"]).status === 0;
// Exercise the live-owner path without racing a process exit or waiting on a timer.
const liveOwner = `function Get-Process {
  [pscustomobject]@{} | Add-Member -PassThru -MemberType ScriptMethod -Name WaitForExit -Value {
    [Console]::WriteLine('waited')
  }
}`;

describe.runIf(havePowerShell || process.env["GITHUB_ACTIONS"] === "true")(
  "Windows upgrade helper",
  () => {
    it.each([
      { scenario: "success", exists: true, status: 0 },
      { scenario: "missing target", exists: false, status: 1 },
      { scenario: "exit after replace", exists: true, status: 86 },
      { scenario: "exit after cleanup", exists: false, status: 86 },
    ])("$scenario", ({ exists, status }) => {
      const dir = upgradeDirectory();
      const target = join(dir, "otp.exe");
      const temp = `${target}.tmp`;
      writeFileSync(temp, "new");
      if (exists) {
        writeFileSync(target, "old");
      }
      // Trace records a whole source line per statement. Give the exit its own line.
      const script =
        status === 86
          ? WINDOWS_UPGRADE_SCRIPT.replaceAll(
              /\[IO\.File\]::(?:Replace|Delete)\(.+\)/g,
              "$&\n  exit 86",
            )
          : WINDOWS_UPGRADE_SCRIPT;
      const owner = exists ? liveOwner : "";
      const result = spawnSync(
        powershell,
        ["-NoProfile", "-NonInteractive", "-Command", `${owner}\nSet-PSDebug -Trace 1; ${script}`],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            LAZYOTP_UPGRADE_PID: "2147483647",
            LAZYOTP_UPGRADE_TARGET: target,
            LAZYOTP_UPGRADE_TEMP: temp,
            LAZYOTP_UPGRADE_SUCCESS: "installed",
          },
        },
      );
      expect(result.status).toBe(status);
      const trace = result.stdout.split(/\r?\n/).flatMap((line) => {
        if (exists ? line === "waited" : line.includes("Get-Process -Id")) {
          return ["wait"];
        }
        if (line.includes("::Replace(")) {
          return ["replace"];
        }
        if (line.includes("::Out.WriteLine(")) {
          return ["report"];
        }
        return [];
      });
      expect(trace).toEqual(status === 0 ? helperSteps : helperSteps.slice(0, 2));
      expect(result.stdout.split(/\r?\n/).includes("installed")).toBe(status === 0);
      expect(existsSync(temp)).toBe(false);
      expect(result.stderr).toMatch(exists ? /^$/ : /otp upgrade failed/);
      expect(existsSync(target) && readFileSync(target, "utf8")).toBe(exists ? "new" : false);
    });
  },
);

describe("upgrade release names", () => {
  it("uses zipped platform and architecture assets", () => {
    expect(assetNameForPlatform("darwin", "arm64")).toBe("lazyotp-darwin-arm64.zip");
    expect(assetNameForPlatform("linux", "x64")).toBe("lazyotp-linux-x64.zip");
    expect(assetNameForPlatform("win32", "x64")).toBe("lazyotp-windows-x64.zip");
  });

  it("rejects unsupported platforms and architectures", () => {
    expect(assetNameForPlatform("freebsd", "x64")).toBeUndefined();
    expect(assetNameForPlatform("linux", "riscv64")).toBeUndefined();
  });

  it("uses the executable name stored inside each archive", () => {
    expect(binaryNameForPlatform("darwin")).toBe("otp");
    expect(binaryNameForPlatform("linux")).toBe("otp");
    expect(binaryNameForPlatform("win32")).toBe("otp.exe");
  });
});

function twoFileZip(nameA: string, nameB: string): Buffer {
  const binary = Buffer.from("binary-content");
  const compressed = deflateRawSync(binary);
  const encA = Buffer.from(nameA);
  const encB = Buffer.from(nameB);
  const localA = localEntryHeader(encA, compressed, binary.length, 8);
  const localB = localEntryHeader(encB, compressed, binary.length, 8);
  const centralA = centralEntryHeader(encA, compressed, binary.length, 8);
  const centralB = centralEntryHeader(encB, compressed, binary.length, 8);
  const centralOffset = localA.length + localB.length;
  const centralData = Buffer.concat([centralA, centralB]);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06_05_4b_50, 0);
  end.writeUInt16LE(2, 8);
  end.writeUInt16LE(2, 10);
  end.writeUInt32LE(centralData.length, 12);
  end.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([localA, localB, centralData, end]);
}

function singleFileZipWithMethod(name: string, contents: string, method: number): Buffer {
  return singleFileZip(name, contents, method);
}

describe("extractZipBinary", () => {
  it.each([0, 8])("extracts compression method %i", (method) => {
    const archive = singleFileZip("otp", "compiled-binary", method);
    const binary = extractZipBinary(archive, "otp");
    expect(Buffer.from(binary).toString()).toBe("compiled-binary");
  });

  it("lets the previous updater extract otp as the only file", () => {
    const archive = singleFileZip("otp", "compiled-binary", 8);
    const binary = extractZipBinary(archive, "lazyotp");
    expect(Buffer.from(binary).toString()).toBe("compiled-binary");
  });

  it("rejects data that is not a ZIP archive", () => {
    expect(() => extractZipBinary(Buffer.from("not-an-archive"), "otp")).toThrow(
      "not a valid ZIP archive",
    );
  });

  it("throws for unsupported compression method", () => {
    // method 12 (bzip2) is neither stored (0) nor deflated (8)
    const archive = singleFileZipWithMethod("otp", "compiled-binary", 12);
    expect(() => extractZipBinary(archive, "otp")).toThrow("unsupported ZIP compression method");
  });

  it("throws when the target name is absent and multiple files exist", () => {
    const archive = twoFileZip("other-a", "other-b");
    expect(() => extractZipBinary(archive, "otp")).toThrow("does not contain otp");
  });

  it("throws for an invalid central-directory entry magic number", () => {
    // Corrupt the first byte of the central directory signature
    const archive = singleFileZip("otp", "binary", 8);
    // The central directory starts right after the local file entry.
    // local header = 30 + name.length + compressed.length bytes
    const name = Buffer.from("otp");
    const compressed = deflateRawSync(Buffer.from("binary"));
    const localSize = 30 + name.length + compressed.length;
    const corrupted = Buffer.from(archive);
    corrupted[localSize] = 0xff; // break the 0x02014b50 signature
    expect(() => extractZipBinary(corrupted, "otp")).toThrow("invalid ZIP entry");
  });
});

describe("computeSha256", () => {
  it("computes the hex SHA-256 digest of input data", () => {
    const data = new TextEncoder().encode("hello world");
    expect(computeSha256(data)).toBe(
      "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9",
    );
  });
});

describe("parseChecksums", () => {
  it("parses standard and bsd style checksum entries", () => {
    const text = [
      "# Release checksums",
      "B94D27B9934D3E08A52E52D7DA7DABFAC484EFE37A5380EE9088F7ACE2EFCDE9  lazyotp-linux-x64.zip",
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 *./lazyotp-windows-x64.zip",
      "SHA256 (lazyotp-darwin-arm64.zip) = 1122334455667788990011223344556677889900112233445566778899001122",
      "",
    ].join("\n");
    const parsed = parseChecksums(text);
    expect(parsed.get("lazyotp-linux-x64.zip")).toBe(
      "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9",
    );
    expect(parsed.get("lazyotp-windows-x64.zip")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(parsed.get("lazyotp-darwin-arm64.zip")).toBe(
      "1122334455667788990011223344556677889900112233445566778899001122",
    );
  });

  it("handles CRLF line endings", () => {
    const text =
      "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9  lazyotp-linux-x64.zip\r\ne3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  lazyotp-darwin-arm64.zip\r\n";
    const parsed = parseChecksums(text);
    expect(parsed.size).toBe(2);
    expect(parsed.get("lazyotp-linux-x64.zip")).toBe(
      "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9",
    );
    expect(parsed.get("lazyotp-darwin-arm64.zip")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });

  it("normalizes forward-slash paths to basename", () => {
    const text =
      "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9  dist/lazyotp-linux-x64.zip";
    const parsed = parseChecksums(text);
    expect(parsed.get("lazyotp-linux-x64.zip")).toBe(
      "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9",
    );
  });

  it("normalizes back-slash paths to basename (BSD style)", () => {
    const text = String.raw`SHA256 (dist\lazyotp-windows-x64.zip) = b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9`;
    const parsed = parseChecksums(text);
    expect(parsed.get("lazyotp-windows-x64.zip")).toBe(
      "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9",
    );
  });

  it("returns an empty map for comment-only input", () => {
    const text = "# header\n\n# another comment\n";
    const parsed = parseChecksums(text);
    expect(parsed.size).toBe(0);
  });

  it("skips lines that do not match either checksum format", () => {
    const text = [
      "this is not a checksum line",
      "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9  lazyotp-linux-x64.zip",
    ].join("\n");
    const parsed = parseChecksums(text);
    expect(parsed.size).toBe(1);
    expect(parsed.get("lazyotp-linux-x64.zip")).toBeTruthy();
  });
});

describe("selectChecksumAsset", () => {
  it("finds checksums.txt in release assets", () => {
    const release: Release = {
      tag_name: "v1.0.0",
      assets: [
        { name: "lazyotp-darwin-arm64.zip", browser_download_url: "https://example.com/darwin" },
        { name: "checksums.txt", browser_download_url: "https://example.com/checksums.txt" },
      ],
    };
    expect(selectChecksumAsset(release)?.name).toBe("checksums.txt");
  });

  it("finds fallback SHA256SUMS or checksums.sha256 assets", () => {
    const release: Release = {
      tag_name: "v1.0.0",
      assets: [
        { name: "lazyotp-darwin-arm64.zip", browser_download_url: "https://example.com/darwin" },
        { name: "SHA256SUMS", browser_download_url: "https://example.com/sha256sums" },
      ],
    };
    expect(selectChecksumAsset(release)?.name).toBe("SHA256SUMS");
  });

  it("falls back to checksums.sha256 when neither checksums.txt nor SHA256SUMS is present", () => {
    const release: Release = {
      tag_name: "v1.0.0",
      assets: [
        {
          name: "checksums.sha256",
          browser_download_url: "https://example.com/checksums.sha256",
        },
      ],
    };
    expect(selectChecksumAsset(release)?.name).toBe("checksums.sha256");
  });

  it("returns undefined when no checksum asset exists", () => {
    const release: Release = {
      tag_name: "v1.0.0",
      assets: [
        { name: "lazyotp-darwin-arm64.zip", browser_download_url: "https://example.com/darwin" },
      ],
    };
    expect(selectChecksumAsset(release)).toBeUndefined();
  });

  it("prefers LAZYOTP_CHECKSUM_ASSET env override when set", () => {
    const release: Release = {
      tag_name: "v1.0.0",
      assets: [
        { name: "checksums.txt", browser_download_url: "https://example.com/checksums.txt" },
        { name: "custom-sums.txt", browser_download_url: "https://example.com/custom-sums.txt" },
      ],
    };
    process.env["LAZYOTP_CHECKSUM_ASSET"] = "custom-sums.txt";
    try {
      expect(selectChecksumAsset(release)?.name).toBe("custom-sums.txt");
    } finally {
      delete process.env["LAZYOTP_CHECKSUM_ASSET"];
    }
  });

  it("returns undefined when LAZYOTP_CHECKSUM_ASSET names an asset that does not exist", () => {
    const release: Release = {
      tag_name: "v1.0.0",
      assets: [
        { name: "checksums.txt", browser_download_url: "https://example.com/checksums.txt" },
      ],
    };
    process.env["LAZYOTP_CHECKSUM_ASSET"] = "missing.txt";
    try {
      expect(selectChecksumAsset(release)).toBeUndefined();
    } finally {
      delete process.env["LAZYOTP_CHECKSUM_ASSET"];
    }
  });
});

describe("verifyChecksum", () => {
  it("succeeds when hash matches", () => {
    const data = new TextEncoder().encode("hello world");
    const hash = "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9";
    expect(() => verifyChecksum(data, hash.toUpperCase(), "file.zip")).not.toThrow();
  });

  it("throws when hash does not match", () => {
    const data = new TextEncoder().encode("hello world");
    const mismatch = "0000000000000000000000000000000000000000000000000000000000000000";
    expect(() => verifyChecksum(data, mismatch, "file.zip")).toThrow(
      "Checksum verification failed for file.zip",
    );
  });
});
