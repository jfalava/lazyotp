import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { VERSION } from "../shared/constants.ts";
import { parseArgv } from "./argv.ts";

describe("parseArgv", () => {
  it("generates a code for the default account without arguments", async () => {
    expect(await parseArgv([])).toEqual({
      command: "code",
      alias: "default",
      service: "lazyotp",
      digits: 6,
      period: 30,
      secret: false,
    });
  });

  it("reads a bare alias with or without flags", async () => {
    expect(await parseArgv(["github"])).toMatchObject({ command: "code", alias: "github" });
    expect(
      await parseArgv(["-d", "8", "github", "--service=work", "--period", "60"]),
    ).toMatchObject({
      command: "code",
      alias: "github",
      service: "work",
      digits: 8,
      period: 60,
    });
  });

  it.each(["add", "rm"])("accepts a default or named account for %s", async (command) => {
    expect(await parseArgv([command])).toEqual({ command, alias: "default", service: "lazyotp" });
    expect(await parseArgv([command, "github", "-s", "work"])).toEqual({
      command,
      alias: "github",
      service: "work",
    });
  });

  it("distinguishes command names from aliases", async () => {
    expect(await parseArgv(["ls", "-s", "work"])).toEqual({ command: "ls", service: "work" });
    expect(await parseArgv(["--alias", "ls"])).toMatchObject({ command: "code", alias: "ls" });
    expect(await parseArgv(["rm", "version"])).toMatchObject({ command: "rm", alias: "version" });
    expect(await parseArgv(["upgrade"])).toEqual({ command: "upgrade" });
  });

  it("shows help instead of performing an action", async () => {
    expect(await parseArgv(["help"])).toEqual({ command: "help" });
    expect(await parseArgv(["rm", "github", "-h"])).toEqual({ command: "help" });
    expect(await parseArgv(["add", "--help"])).toEqual({ command: "help" });
  });

  it.each(["--digits", "-p", "--alias", "--service", "--digitz"])(
    "rejects missing or unknown options: %s",
    async (option) => {
      await expect(parseArgv([option])).rejects.toThrow(option);
    },
  );

  it.each(["--digits=0", "--digits=11", "--period=-1", "--digits=6x", "--period=1.5", "--period="])(
    "rejects invalid code settings: %s",
    async (option) => {
      await expect(parseArgv([option])).rejects.toThrow(/digits|period/);
    },
  );

  it.each([
    [["--alias", "  "], "Alias must not be empty"],
    [["--service="], "--service must not be empty"],
    [["rm", "one", "two"], "only one alias"],
    [["rm", "github", "-a", "work"], "only one alias"],
    [["ls", "github"], "Usage: otp ls"],
    [["upgrade", "now"], "Usage: otp upgrade"],
    [["version", "extra"], "Usage: otp version"],
    [["add", "github", "secret"], "only one alias"],
    [["--secret", "github"], "without an alias"],
    [["--secret=secret"], "--secret"],
    [["rm", "--secret"], "only for generating codes"],
    [["add", "-d", "8"], "only for generating codes"],
  ])("rejects invalid command arguments %j", async (args, message) => {
    await expect(parseArgv(args)).rejects.toThrow(message);
  });
});

describe("otp CLI", () => {
  it.each(["version", "--version", "-v"])("prints only the package version for %s", (arg) => {
    const result = spawnSync("bun", ["index.ts", arg], { encoding: "utf8" });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${VERSION}\n`);
    expect(result.stderr).toBe("");
  });

  it("reads a one-off otpauth URL from a pipe without printing a prompt", () => {
    // A period longer than the Unix epoch so far selects RFC 4226 counter zero.
    const result = spawnSync("bun", ["index.ts", "--secret", "-p", "4294967296"], {
      encoding: "utf8",
      input: "otpauth://totp/Example?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ\r\n",
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("755224\n");
    expect(result.stderr).toBe("");
  });

  it.each(["", "MZXW6===\nMZXW6===\n"])("rejects missing or multiple secrets on stdin", (input) => {
    const result = spawnSync("bun", ["index.ts", "--secret"], { input, encoding: "utf8" });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("single line");
    expect(result.stderr).not.toContain("MZXW6");
  });
});
