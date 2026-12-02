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
  // Prefer a file named input.txt in the input directory.
  const candidates = [
    path.join(INPUT_DIR, 'input.txt'),
    path.join(INPUT_DIR, 'input'),
    path.join(INPUT_DIR, 'data.txt'),
  ];
  for (const file of candidates) {
    try {
      if (fs.statSync(file).isFile()) {
        return fs.readFileSync(file, 'utf8');
      }
    } catch {
      // try next candidate
    }
  }
  // Otherwise read whatever single file the directory holds.
  try {
    const entries = fs.readdirSync(INPUT_DIR);
    const files = entries.filter((name) => {
      try {
        return fs.statSync(path.join(INPUT_DIR, name)).isFile();
      } catch {
        return false;
      }
    });
    if (files.length > 0) {
      files.sort();
      return fs.readFileSync(path.join(INPUT_DIR, files[0]), 'utf8');
    }
  } catch {
    // fall through to stdin
  }
  return readStdin();
}

function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim();
}

function buildExcuse(text: string): string {
  const lines = normalize(text)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const words = lines.join(' ').split(/\s+/).filter((w) => w.length > 0);

  // Deterministic selection: no randomness, no time, no locale.
  const microwave = words.filter((w) => /microwave/i.test(w));
  const chosen =
    microwave.length > 0 ? microwave[0] : words.length > 0 ? words[0] : 'microwave';

  const tail =
    words.length > 3
      ? words.slice(-3).join(' ')
      : words.slice(1).join(' ');

  const excuse = `The ${chosen} needs ${tail ? tail + ' ' : ''}one more minute.`;
  return excuse.replace(/\s+/g, ' ').trim();
}

function main(): void {
  const raw = readInput();
  const excuse = buildExcuse(raw);

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const payload = JSON.stringify({ excuse }, null, 2);
  fs.writeFileSync(path.join(OUTPUT_DIR, 'result.json'), payload + '\n');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'excuse.txt'), excuse + '\n');
}

main();
