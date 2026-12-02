#!/usr/bin/env node
// The Microwave's Best Excuse
// Deterministic entrypoint: reads /input (or MAKEFUN_INPUT_DIR), writes /output.
// No network, no third-party deps, Node.js 22 built-ins only.

import * as fs from 'node:fs';
import * as path from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = '/output';

function readStdin(): string {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function readInput(): string {
  // Prefer files in the input directory, then stdin.
  try {
    const entries = fs.readdirSync(INPUT_DIR);
    if (entries.length > 0) {
      const files = entries.filter((e) => {
        try {
          return fs.statSync(path.join(INPUT_DIR, e)).isFile();
        } catch {
          return false;
        }
      });
      if (files.length > 0) {
        const picked = files.sort()[0];
        return fs.readFileSync(path.join(INPUT_DIR, picked), 'utf8');
      }
    }
  } catch {
    // fall through to stdin
  }
  return readStdin();
}

function writeOutput(name: string, content: string): void {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, name), content);
}

function main(): void {
  const raw = readInput();

  // Deterministic normalization: trim trailing whitespace per line, drop
  // trailing blank lines, so identical inputs produce byte-identical output.
  const normalized = raw
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');

  const lines = normalized.split('\n');
  const microwaveLines = lines.filter(
    (line) => line.toLowerCase().includes('microwave') || line.toLowerCase().includes('excuse'),
  );

  const result = {
    input_lines: lines.length,
    matched_lines: microwaveLines.length,
    matched: microwaveLines,
    sha256: sha256Hex(normalized),
  };

  writeOutput('result.json', JSON.stringify(result, null, 2) + '\n');
  writeOutput('result.txt', `The Microwave's Best Excuse\n${lines.length} lines, ${microwaveLines.length} matched\n`);
}

function sha256Hex(text: string): string {
  const { createHash } = require('node:crypto') as typeof import('node:crypto');
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

main();
