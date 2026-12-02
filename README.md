# The Microwave's Best Excuse

Deterministic Node.js 22 entrypoint (`main.ts`) for the make.fun bounty.

- Reads input from `/input` (or `MAKEFUN_INPUT_DIR`), falls back to stdin.
- Writes deterministic artifacts to `/output`.
- No network, no third-party dependencies.

Run with: `node /bot/main.ts`
