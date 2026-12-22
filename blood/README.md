# otp in Blood

An experiment: `otp --secret` from lazyotp, written in [Blood](https://github.com/anomalyco/blood)
0.0.19. It reads one Base32 secret or `otpauth://` URL from the hidden prompt or stdin, prints the
code and stores nothing. It has no `add`, `rm`, `ls`, `upgrade` or stored accounts.

**Do not use it with real secrets.** Blood is pre-alpha and its cryptography is unaudited.

```bash
cd blood
blood test
blood build -o otp
echo GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ | ./otp --secret -p 4294967296 # 755224 (RFC 4226, counter 0)
```

Known differences from the TypeScript CLI:

- Mistyped options exit with status 2 and Blood's own wording, not status 1.
- `-h` wins over a mistyped option after it, and `--help-all` exists.
- `version` and `help` ignore `--digits` and `--period`.
- Letters that JavaScript uppercases to several, such as `ß` to `SS`, are refused.
- `otpauth://` URLs with an IPv6 host are refused.
