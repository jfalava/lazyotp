# lazyotp

`otp` generates one-time passwords and stores secrets in your OS credential manager via `Bun.secrets`:

- macOS: Keychain Services
- Linux: `libsecret`
- Windows: Credential Manager

## Install

Download `lazyotp-<platform>-<arch>.zip` from the [latest release](https://github.com/jfalava/lazyotp/releases/latest).
Extract `otp` (`otp.exe` on Windows) and put it on your `PATH`.

If you already use `lazyotp`, upgrading in place keeps the old filename. Rename the executable to
`otp` once and update your scripts. Your saved secrets and aliases stay under the `lazyotp` service.
Replace `lazyotp code github` with `otp github`, `set` with `add`, `list` with `ls`, and `delete`
with `rm`. Pass secrets through the prompt or stdin instead of command arguments.

### macOS Gatekeeper

macOS may quarantine a binary downloaded through a browser and report that
`otp` is damaged, cannot be opened, or was killed. Remove the quarantine
attribute from the installed binary:

```bash
otp_path="$(command -v otp)"
xattr -d com.apple.quarantine "$otp_path"
chmod 755 "$otp_path"
```

If macOS still blocks it, apply an ad-hoc signature and clear the quarantine
attribute again:

```bash
otp_path="$(command -v otp)"
codesign --force --sign - "$otp_path"
xattr -d com.apple.quarantine "$otp_path"
```

## Usage

Run `otp add github` and paste the Base32 secret or `otpauth://` URL at the hidden prompt.
Run `otp github` to print just the current code. Adding the same alias again replaces its secret.

```bash
otp add github
otp github
otp github | pbcopy
otp ls
otp rm github
```

For a default account, run `otp add` and then `otp`. **`otp rm` without an alias deletes the default account.**
If an alias matches a command, use `otp --alias version` to get its code.

If `otp add` or `otp rm` stops midway, the next `otp ls`, `otp add` or `otp rm` for that
service checks whether the credential exists and repairs the list. It never repeats the change.
The reserved `__lazyotp_alias_index__` entry records the pending alias, never its secret.
Older versions left no record of interrupted changes, so `otp` can't discover aliases they lost.

These three commands wait up to five seconds for the service lock. The empty lock files under
`~/.lazyotp/locks/` contain no credentials. Generating a code takes no lock.

Use `otp --secret` to generate a one-off code without saving anything. Both `add` and `--secret`
accept one line on stdin, so scripts can avoid putting secrets in shell history or process arguments.

```bash
otp --secret < secret.txt
otp add work --service company < secret.txt
otp work --service company --digits 8 --period 60
```

`otp version`, `otp --version` and `otp -v` print the installed version.
Use `otp help`, `otp --help` or `otp -h` for all options.

### Upgrade to the latest release binary

```bash
otp upgrade
```

On Linux and macOS, `otp` replaces the executable in one rename. On Windows, a PowerShell
helper waits for `otp` to exit before replacing it. The command's exit status only confirms
that it scheduled the upgrade. The helper reports the result. Check with `otp version`.

Optional environment variables for upgrade behavior:

- `LAZYOTP_API_URL` (default: `https://api.github.com/repos/jfalava/lazyotp`)
- `LAZYOTP_BIN_PATH` (default: current executable path)
- `LAZYOTP_UPGRADE_TIMEOUT_MS` (default: `15000`)

## Run from source

Run `bun link` in the checkout to put `otp` on your `PATH`. Update the checkout to get new versions.

```bash
bun link
otp help
```

## Verification

Run `bun install --frozen-lockfile` and `bun run check` with Bun and Node.js 24 or 26 on your PATH.
CI and releases run the same checks. Only development tools need Node.js.

`bun run lint` and `bun run typecheck` each fail if [TLA-ts](https://www.tla-ts.com/) finds an
invariant violation in `src/models`. The full `bun run check` runs the models once through `lint`,
then uses `typecheck:ts` for the compiler alone. Run `bun run tla:check` to check just the models.
See [STANDARD.md](../STANDARD.md) for the script exceptions.

The CLI and the models share the write order in `src/shared/alias-index.ts` and the upgrade
steps in `src/shared/upgrade-plan.ts`. Keep the safety rules in `src/models` independent of
those plans. The alias model covers two writers and two aliases in one service. It assumes
each credential write is atomic. Each upgrade model covers one installation.

`bun run test` compares the operations the CLI performs with those plans. It interrupts child
processes between writes, restarts alias recovery against temporary credentials, and checks the
installed file after failures. GitHub Actions also runs the Windows helper with PowerShell.
Local runs skip the helper tests if neither `pwsh` nor Windows PowerShell is available.
