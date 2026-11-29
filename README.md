# lazyotp

Simple OTP CLI that stores secrets in your OS credential manager via `Bun.secrets`:

- macOS: Keychain Services
- Linux: `libsecret`
- Windows: Credential Manager

## Install

Check the [latest](https://github.com/jfalava/lazyotp/releases) release and download the version compatible with your platform.

### macOS Gatekeeper

macOS may quarantine a binary downloaded through a browser and report that
`lazyotp` is damaged, cannot be opened, or was killed. Remove the quarantine
attribute from the installed binary:

```bash
lazyotp_path="$(command -v lazyotp)"
xattr -d com.apple.quarantine "$lazyotp_path"
chmod 755 "$lazyotp_path"
```

If macOS still blocks it, apply an ad-hoc signature and clear the quarantine
attribute again:

```bash
lazyotp_path="$(command -v lazyotp)"
codesign --force --sign - "$lazyotp_path"
xattr -d com.apple.quarantine "$lazyotp_path"
```

## Usage

### Store an OTP secret with an alias

```bash
lazyotp set github AAAABBBBCCCCDDD
```

You can also pass an `otpauth://...` URL:

```bash
lazyotp set aws 'otpauth://totp/MyApp:user@example.com?secret=AAAABBBBCCCCDDD&issuer=MyApp'
```

### Generate a code by alias

```bash
lazyotp code github
```

### Pipe a code easily

```bash
lazyotp code github | pbcopy
```

### Generate a one-off code without storing

```bash
lazyotp code --secret AAAABBBBCCCCDDD
```

### Delete a stored alias

```bash
lazyotp delete github
```

### Upgrade to the latest release binary

```bash
lazyotp upgrade
```

Optional environment variables for upgrade behavior:

- `LAZYOTP_API_URL` (default: `https://api.github.com/repos/jfalava/lazyotp`)
- `LAZYOTP_BIN_PATH` (default: current executable path)
- `LAZYOTP_UPGRADE_TIMEOUT_MS` (default: `15000`)

### Default alias and custom service

```bash
lazyotp set AAAABBBBCCCCDDD
lazyotp code
lazyotp set work AAAABBBBCCCCDDD --service company
lazyotp code work --service company
```

## Global command

If you want `lazyotp` on your PATH:

```bash
bun link
lazyotp help
```

## Scripts

| Script                            | Writes files | What it does                                                                                                                                                                             |
| --------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run check`                   | no           | The gate: `lint`, `format:check`, `typecheck` and `test`.                                                                                                                                |
| `bun run fix`                     | yes          | `lint:fix`, then `format`.                                                                                                                                                               |
| `bun run lint` / `lint:fix`       | no / yes     | `oxlint --type-aware --type-check` with `oxlint.config.ts`: the built-in rules, the `@effect/tsgo` recommended preset and the vendored anti-slop rules in `tools/oxlint/anti-slop`.      |
| `bun run format` / `format:check` | yes / no     | `oxfmt`.                                                                                                                                                                                 |
| `bun run typecheck`               | no           | `effect-tsgo tsrs --noEmit`: TypeScript and Effect diagnostics in one pass, tests included.                                                                                              |
| `bun run test`                    | no           | The vitest suite, run once.                                                                                                                                                              |
| `bun run start`                   | no           | Runs the CLI from source, for example `bun run start code github`.                                                                                                                       |
| `bun run build`                   | `dist/`      | `dist/lazyotp` for this host.                                                                                                                                                            |
| `bun run build:<target>`          | `dist/`      | The release binary for one target: `darwin-arm64`, `linux-x64`, `linux-arm64` or `windows-x64`, written to `dist/lazyotp-<target>` (`.exe` on Windows). `build:all` builds every target. |

`bun install` runs `prepare`, which patches tsrs and oxlint with the Effect builds (`effect-tsgo patch --no-typescript --tsrs --oxlint`). Bun is pinned once, in `packageManager`, and tools are pinned to exact versions in `devDependencies`. Bump `@effect/tsgo`, `tsrs` and `oxlint` together: `prepare` fails the install on a tsrs or oxlint version that `@effect/tsgo` does not support.

## CI and releases

- `.github/workflows/ci.yml` runs on every push to any branch and on every pull request. Its `changes` job decides whether anything but documentation changed, and only then does its `check` job run `bun run check` after a frozen install. Changes that touch only `README.md`, `AGENTS.md` or `CLAUDE.md` (anywhere), a root `LICENSE*`, `.agents/`, `.zed/`, `.vscode/` or `.github/dependabot.yml` skip `check`; every other path, including the workflow files, runs it. lazyotp adds nothing to that list. `check` is skipped only when `changes` reports no code; if `changes` fails, `check` runs anyway. `main` should require only the `check` job (shown as `CI / check`) to pass before merging, and a skipped `check` counts as passing.
- `.github/workflows/release.yml` publishes a release when a `v<version>` tag matching `package.json` is pushed. It runs `bun run check`, builds each target with `bun run build:<target>`, packages it as `lazyotp-<target>.zip` holding `lazyotp` (`lazyotp.exe` on Windows), and attaches the archives and `checksums.txt` to a GitHub release marked Latest. `lazyotp upgrade` reads the latest release, picks the archive for its platform and verifies it against `checksums.txt`, so those names must not change.
- To release, bump `version` in `package.json`, merge it to `main`, then tag that commit `v<version>` and push the tag.
- Dependabot keeps the SHA-pinned actions current.

## Exceptions to the scripts standard

| Where   | Exception                               | Why                                                                                                                             |
| ------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Scripts | `start` runs the CLI from source.       | It is not a standard verb, but it is how to run lazyotp without building it.                                                    |
| Lint    | `max-statements` is off in `*.test.ts`. | Test helpers such as the ZIP fixtures in `upgrade.test.ts` build their input step by step; machine-memory's base does the same. |
| Release | The macOS binary is not signed.         | There is no signing certificate for lazyotp; the Gatekeeper steps above cover the downloaded binary.                            |
