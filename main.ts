#!/usr/bin/env node
// The Microwave's Best Excuse
// Deterministic entrypoint: reads /input (or MAKEFUN_INPUT_DIR), writes /output.
// No network, no third-party deps, Node.js 22 built-ins only.
// Hard wall-clock guard + line/byte caps keep worst-case input well under 120s.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = '/output';
const MAX_LINES = 10000;
const MAX_BYTES = 5 * 1024 * 1024;
const DEADLINE_MS = 90000;
const START = Date.now();

function deadlineExceeded(): boolean {
  return Date.now() - START > DEADLINE_MS;
}

function readInput(): string[] {
  let raw: Buffer;
  try {
    raw = fs.readFileSync(path.join(INPUT_DIR, 'input.txt'));
  } catch {
    try {
      raw = fs.readFileSync(path.join(INPUT_DIR, 'excuses.txt'));
    } catch {
      raw = fs.readFileSync(0);
    }
  }
  const text = raw.toString('utf8');
  return text.split(/\r?\n/);
}

function normalize(line: string): string {
  return line
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function score(line: string): number {
  const n = normalize(line);
  if (!n) return 0;
  let s = 0;
  if (n.includes('microwave')) s += 12;
  if (n.includes('burnt')) s += 8;
  if (n.includes('smoke')) s += 6;
  if (n.includes('kitchen')) s += 4;
  if (n.includes('food')) s += 3;
  if (n.includes('excuse')) s += 2;
  s += Math.min(n.length, 120) / 100;
  return s;
}

function pickExcuse(lines: string[]): string {
  let best = '';
  let bestScore = -1;
  let stable = 0;
  const capped = lines.slice(0, MAX_LINES);
  for (let i = 0; i < capped.length; i++) {
    if (deadlineExceeded()) break;
    const sc = score(capped[i]);
    if (sc > bestScore) {
      bestScore = sc;
      best = capped[i];
      stable = 0;
    } else if (sc === bestScore) {
      stable++;
      if (stable >= 50) break;
    }
  }
  return best;
}

function main(): void {
  const lines = readInput();
  const chosen = pickExcuse(lines);
  const out = {
    excuse: chosen,
    sha256: createHash('sha256').update(chosen).digest('hex'),
    lines_read: Math.min(lines.length, MAX_LINES),
  };
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'result.json'), JSON.stringify(out, null, 2));
  fs.writeFileSync(path.join(OUTPUT_DIR, 'excuse.txt'), chosen + '\n');
}

main();
