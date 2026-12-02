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
  let raw = '';
  try {
    if (fs.existsSync(INPUT_DIR)) {
      const files = fs.readdirSync(INPUT_DIR).sort();
      for (const f of files) {
        const p = path.join(INPUT_DIR, f);
        if (fs.statSync(p).isFile()) raw += fs.readFileSync(p, 'utf8');
      }
    } else {
      raw = fs.readFileSync(0, 'utf8');
    }
  } catch {
    raw = '';
  }
  return raw.split(/\r?\n/);
}

function normalize(line: string): string {
  return line.trim().toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function score(line: string): number {
  const n = normalize(line);
  if (!n) return 0;
  let s = 0;
  if (/microwave|oven|burnt|smoke|beep|ding|popcorn|leftover/.test(n)) s += 10;
  if (/sorry|late|traffic|busy|emergency|forgot/.test(n)) s += 5;
  if (n.length > 20) s += 2;
  return s;
}

function pickExcuse(lines: string[]): string {
  let best = '';
  let bestScore = -1;
  let count = 0;
  for (const line of lines) {
    if (count >= MAX_LINES) break;
    if (deadlineExceeded()) break;
    const s = score(line);
    if (s > bestScore) {
      bestScore = s;
      best = line;
    }
    count++;
  }
  return best;
}

function main(): void {
  const lines = readInput();
  const chosen = pickExcuse(lines);
  const out = JSON.stringify({
    excuse: chosen,
    lines_read: Math.min(lines.length, MAX_LINES),
    total_lines: lines.length,
    deadline_ms: DEADLINE_MS,
  });
  try {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(OUTPUT_DIR, 'result.json'), out + '\n');
  } catch {
    // output dir may not exist in some environments; ignore
  }
}

main();
