import { parseArgv } from "./cli/argv.ts";
import { usage } from "./cli/usage.ts";
import { commandAdd } from "./commands/add.ts";
import { commandCode } from "./commands/code.ts";
import { commandDelete } from "./commands/delete.ts";
import { commandList } from "./commands/list.ts";
import { VERSION } from "./shared/constants.ts";
import { printLine } from "./shared/output.ts";

export async function runCli(argv: string[]): Promise<void> {
  const action = await parseArgv(argv);
  switch (action.command) {
    case "help":
      return printLine(usage());
    case "version":
      return printLine(VERSION);
    case "code":
      return commandCode(action);
    case "add":
      return commandAdd(action.service, action.alias);
    case "rm":
      return commandDelete(action.service, action.alias);
    case "ls":
      return commandList(action.service);
    case "upgrade": {
      const { commandUpgrade } = await import("./commands/upgrade.ts");
      return commandUpgrade();
    }
  }
}
