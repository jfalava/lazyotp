import { parseArgs } from "node:util";

export function parseFlags(args: string[]) {
  return parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      secret: { type: "boolean" },
      alias: { type: "string", short: "a" },
      service: { type: "string", short: "s" },
      digits: { type: "string", short: "d" },
      period: { type: "string", short: "p" },
    },
  });
}

export type Flags = ReturnType<typeof parseFlags>["values"];
