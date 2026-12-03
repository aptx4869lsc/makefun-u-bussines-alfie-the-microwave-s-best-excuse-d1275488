#!/usr/bin/env node
// The Microwave's Best Excuse
// Deterministic entrypoint: creates /output and writes the exact entry line.
// No network, no third-party deps, Node.js 22 built-ins only.

import * as fs from 'node:fs';
import * as path from 'node:path';

const OUTPUT_DIR = '/output';

const ENTRY_TEXT =
  "I spin because spinning is the only part nobody complains about. " +
  "You put last night's rice in a cold box, pressed a button and walked away, " +
  "and now the hum is the only thing in this kitchen still doing its job. Sue me.";

function main(): void {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const outPath = path.join(OUTPUT_DIR, 'entry.txt');
  fs.writeFileSync(outPath, ENTRY_TEXT, { encoding: 'utf8' });
}

main();
