import {
  DEFAULT_ALIAS,
  DEFAULT_DIGITS,
  DEFAULT_PERIOD,
  DEFAULT_SERVICE,
} from "../shared/constants.ts";

export function usage(): string {
  return `
otp - Generate one-time passwords

Usage:
  otp [alias]              Print the current code (default alias: "${DEFAULT_ALIAS}")
  otp add [alias]          Store or replace a secret in the OS credential manager
  otp rm [alias]           Delete a stored secret
  otp ls                   List aliases without secrets
  otp --secret             Generate a code without storing the secret
  otp upgrade              Install the latest release
  otp version              Print the version
  otp help                 Show this help

For add and --secret, enter a Base32 secret or otpauth URL at the hidden prompt
or pipe one line to stdin. Omitting the alias in add or rm targets "${DEFAULT_ALIAS}".

Options:
  -s, --service <name>     Credential service (default: "${DEFAULT_SERVICE}")
  -a, --alias <name>       Select an alias, even a command name like "ls"
  -d, --digits <n>         Code length, 1 to 10 (default: ${DEFAULT_DIGITS})
  -p, --period <seconds>   Code lifetime (default: ${DEFAULT_PERIOD})
  -v, --version            Print the version
  -h, --help               Show this help

Examples:
  otp add github
  otp github | pbcopy
  otp rm github
`.trim();
}
