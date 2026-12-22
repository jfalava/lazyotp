# otp in Blood

An experiment: lazyotp's `otp`, written in [Blood](https://github.com/anomalyco/blood) 0.0.19 as
`otp-blood`. It has everything except `upgrade`.

**Do not use it with real secrets.** Blood is pre-alpha and its cryptography is unaudited.

```bash
cd blood
blood test
blood build -o otp-blood
echo GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ | ./otp-blood --secret -p 4294967296 # 755224 (RFC 4226, counter 0)
echo GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ | ./otp-blood add test
./otp-blood test
./otp-blood ls
./otp-blood rm test
```

## Storage

Secrets go to the Secret Service through libsecret's `secret-tool`, so storage works on Linux only.
Every entry carries the attribute `application=lazyotp-blood`, and every lookup, listing and
deletion asks for it. The official `otp` does not set it, so neither program can see or change the
other's entries, even with the same `--service` and alias. There is no alias index and no lock file:
`ls` searches the credential manager.

To delete everything it stored: `secret-tool clear application lazyotp-blood`.

## Known differences from the TypeScript CLI

- Mistyped options exit with status 2 and Blood's own wording, not status 1.
- `-h` wins over a mistyped option after it, and `--help-all` exists.
- Services and aliases cannot start with `-` or contain control characters.
- Secrets over 8191 bytes are not stored, because `secret-tool` would cut them off.
- `ls` sorts by byte, so `Z` comes before `a`.
- Letters that JavaScript uppercases to several, such as `ß` to `SS`, are refused.
- `otpauth://` URLs with an IPv6 host are refused.
