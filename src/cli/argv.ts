import {
  DEFAULT_ALIAS,
  DEFAULT_DIGITS,
  DEFAULT_PERIOD,
  DEFAULT_SERVICE,
} from "../shared/constants.ts";
import type { Flags } from "./flags.ts";

const COMMANDS = ["add", "rm", "ls", "upgrade", "help", "version"] as const;

export type CodeOptions = {
  command: "code";
  service: string;
  alias: string;
  secret: boolean;
  digits: number;
  period: number;
};

type Action =
  | CodeOptions
  | { command: "add" | "rm"; service: string; alias: string }
  | { command: "ls"; service: string }
  | { command: "help" | "version" | "upgrade" };

function positiveInt(value: string | undefined, name: string, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n < 1) {
    throw new Error(`--${name} must be a positive integer`);
  }
  return n;
}

function readAlias(args: string[], flags: Flags): string {
  if (args.length > 1 || (args.length > 0 && flags.alias !== undefined)) {
    throw new Error("Pass only one alias. Use 'otp --help' for usage.");
  }
  const alias = (args[0] ?? flags.alias ?? DEFAULT_ALIAS).trim();
  if (!alias) {
    throw new Error("Alias must not be empty");
  }
  return alias;
}

function codeOptions(args: string[], flags: Flags, service: string): CodeOptions {
  if (flags.secret && (args.length || flags.alias !== undefined || flags.service !== undefined)) {
    throw new Error("Use --secret without an alias or service. Enter the secret on stdin.");
  }
  const digits = positiveInt(flags.digits, "digits", DEFAULT_DIGITS);
  if (digits > 10) {
    throw new Error("--digits must be <= 10");
  }
  return {
    command: "code",
    service,
    alias: readAlias(args, flags),
    secret: flags.secret ?? false,
    digits,
    period: positiveInt(flags.period, "period", DEFAULT_PERIOD),
  };
}

function namedAction(
  command: (typeof COMMANDS)[number],
  args: string[],
  flags: Flags,
  service: string,
): Action {
  if (command === "add" || command === "rm") {
    return { command, service, alias: readAlias(args, flags) };
  }
  if (
    args.length > 0 ||
    flags.alias !== undefined ||
    (command !== "ls" && flags.service !== undefined)
  ) {
    throw new Error(`Usage: otp ${command}`);
  }
  return command === "ls" ? { command, service } : { command };
}

function resolveAction(args: string[], flags: Flags): Action {
  const command = COMMANDS.find((name) => name === args[0]);
  const service = flags.service ?? DEFAULT_SERVICE;
  if (!service.trim()) {
    throw new Error("--service must not be empty");
  }
  if (!command) {
    return codeOptions(args, flags, service);
  }
  if (flags.secret || flags.digits !== undefined || flags.period !== undefined) {
    throw new Error("--secret, --digits and --period are only for generating codes");
  }
  return namedAction(command, args.slice(1), flags, service);
}

export async function parseArgv(argv: string[]): Promise<Action> {
  // Avoid loading node:util on the common `otp [alias]` path.
  if (!argv.some((arg) => arg.startsWith("-"))) {
    return resolveAction(argv, {});
  }
  const { parseFlags } = await import("./flags.ts");
  const { values, positionals } = parseFlags(argv);
  if (values.help || values.version) {
    return { command: values.help ? "help" : "version" };
  }
  return resolveAction(positionals, values);
}
