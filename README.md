# lazyotp

`otp` generates one-time passwords and stores secrets in the Secret Service through libsecret's
`secret-tool`. It is written in [Blood](https://github.com/anomalyco/blood) 0.0.30.

**Do not use it with real secrets.** This is an experiment: Blood is pre-alpha and its cryptography
is unaudited.

## Install

`otp` needs `secret-tool` (`libsecret-tools` on Debian and Ubuntu) to store secrets.

The [v0.7.2 prerelease](https://github.com/jfalava/lazyotp/releases/tag/v0.7.2) has a binary for
Linux x64 with glibc 2.34 or newer:

```bash
curl -fLO https://github.com/jfalava/lazyotp/releases/download/v0.7.2/otp-linux-x64.tar.gz
curl -fLO https://github.com/jfalava/lazyotp/releases/download/v0.7.2/checksums.txt
sha256sum -c checksums.txt && tar xzf otp-linux-x64.tar.gz
```

Put `otp` on your `PATH`. It cannot upgrade itself, so download newer versions by hand.

## Build from source

You need Linux and Clang 16 or newer.

```bash
curl -fsSL https://blood-lang.org/install.sh | sh
export PATH="$HOME/.blood/bin:$PATH"
blood build -o otp
```

## Usage

Run `otp add github` and paste the Base32 secret or `otpauth://` URL at the hidden prompt.
Run `otp github` to print just the current code. Adding the same alias again replaces its secret.

```bash
otp add github
otp github
otp ls
otp rm github
```

For a default account, run `otp add` and then `otp`. **`otp rm` without an alias deletes the default account.**
If an alias matches a command, use `otp --alias version` to get its code.

Use `otp --secret` to generate a one-off code without saving anything. Both `add` and `--secret`
accept one line on stdin, so scripts can avoid putting secrets in shell history or process arguments.

```bash
otp --secret < secret.txt
otp add work --service company < secret.txt
otp work --service company --digits 8 --period 60
```

Use `otp help` for all options.

## Storage

Every entry carries the attribute `application=lazyotp-blood`, and every lookup, listing and
deletion asks for it. To delete everything `otp` stored: `secret-tool clear application lazyotp-blood`.

Services and aliases cannot start with `-` or contain control characters. Secrets over 8191 bytes
are refused, because `secret-tool` would cut them off.

## The TypeScript version

Releases up to v0.6.2 are the earlier TypeScript CLI, which also ran on macOS and Windows. This
version cannot see the secrets it stored. To move one, run `otp add` again with the original secret.

## Verification

```bash
blood check
blood lint
blood test
```
