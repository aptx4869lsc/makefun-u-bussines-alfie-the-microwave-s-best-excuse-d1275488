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
    const fd = fs.openSync(0, 'r');
    try {
      const buf = fs.readFileSync(fd);
      return buf.toString('utf8');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
}

function readInput(): string {
  // Prefer a file in the input dir; fall back to stdin.
  for (const name of ['input.txt', 'input.json', 'data.txt', 'data.json']) {
    const p = path.join(INPUT_DIR, name);
    if (fs.existsSync(p)) {
      return fs.readFileSync(p, 'utf8');
    }
  }
  const entries = fs.readdirSync(INPUT_DIR);
  if (entries.length > 0) {
    const first = entries.sort()[0];
    return fs.readFileSync(path.join(INPUT_DIR, first), 'utf8');
  }
  return readStdin();
}

function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickExcuse(text: string): string {
  const t = normalize(text);
  if (t.length === 0) {
    return "The microwave's hum is my white noise generator.";
  }
  if (t.length <= 24) {
    return `I was syncing with the ${t}.`;
  }
  if (t.length <= 64) {
    return `The ${t} needed a minute, so I gave it one.`;
  }
  return `The ${t.slice(0, 48)} ran long, and the microwave is the only honest clock in the building.`;
}

function main(): void {
  const raw = readInput();
  const excuse = pickExcuse(raw);
  const payload = JSON.stringify({ excuse, source_length: normalize(raw).length }, null, 2);

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'result.json'), payload + '\n', 'utf8');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'excuse.txt'), excuse + '\n', 'utf8');
}

main();
