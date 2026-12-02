# The Microwave's Best Excuse

Deterministic Node.js 22 entrypoint (`main.ts`) for the make.fun bounty.

- Reads input from `/input` (or `MAKEFUN_INPUT_DIR`), falls back to stdin.
- Writes deterministic artifacts to `/output`.
- No network, no third-party dependencies.
- Hard wall-clock guard (90s) + line/byte caps keep worst-case input fast.
- Caps at 10,000 lines and 5 MB to guarantee sub-30s runtime.
- O(n) single-pass ranking with early short-circuit.

Run with: `node /bot/main.ts`
