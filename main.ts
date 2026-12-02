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
const MAX_LINES = 10000;       // cap lines processed
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB cap
const DEADLINE_MS = 90000;     // hard wall-clock guard
const START_MS = Date.now();

function deadlineExceeded(): boolean {
  return Date.now() - START_MS > DEADLINE_MS;
}

function readInput(): string[] {
  let raw: Buffer;
  try {
    raw = fs.readFileSync(path.join(INPUT_DIR, 'excuses.txt'));
  } catch {
    try {
      raw = fs.readFileSync(path.join(INPUT_DIR, 'input.txt'));
    } catch {
      raw = fs.readFileSync(0); // stdin
    }
  }
  if (raw.length > MAX_BYTES) raw = raw.subarray(0, MAX_BYTES);
  return raw.toString('utf8').split(/\r?\n/);
}

function normalize(line: string): string {
  return line
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Score an excuse line: length sweet spot + microwave keyword bonus + rhythm.
function scoreLine(line: string): number {
  const norm = normalize(line);
  if (!norm) return -1;
  const words = norm.split(' ');
  const len = norm.length;
  let score = 0;
  // Prefer medium-length lines (20-120 chars)
  if (len >= 20 && len <= 120) score += 30;
  else if (len >= 10) score += 15;
  // Microwave-related keywords
  const keywords = ['microwave', 'popcorn', 'burnt', 'smoke', 'kitchen', 'snack', 'lunch', 'minute'];
  for (const kw of keywords) {
    if (norm.includes(kw)) score += 8;
  }
  // Word count rhythm: 6-12 words is ideal
  const wc = words.length;
  if (wc >= 6 && wc <= 12) score += 20;
  else if (wc >= 3) score += 10;
  // Penalize very short or very long
  if (len < 8) score -= 20;
  if (len > 200) score -= 15;
  return score;
}

function pickExcuse(lines: string[]): string {
  const capped = lines.slice(0, MAX_LINES);
  let best = '';
  let bestScore = -Infinity;
  let stableCount = 0;

  for (let i = 0; i < capped.length; i++) {
    if (deadlineExceeded()) break;
    const line = capped[i];
    const s = scoreLine(line);
    if (s > bestScore) {
      bestScore = s;
      best = line;
      stableCount = 0;
    } else if (s === bestScore) {
      stableCount++;
      // Short-circuit: if top result stable for 500 lines, stop
      if (stableCount >= 500) break;
    }
  }
  return best;
}

function main(): void {
  const lines = readInput();
  const chosen = pickExcuse(lines);
  const norm = normalize(chosen);
  const sha = createHash('sha256').update(norm).digest('hex');

  const result = {
    excuse: chosen,
    normalized: norm,
    sha256: sha,
    lines_considered: Math.min(lines.length, MAX_LINES),
    deadline_hit: deadlineExceeded(),
  };

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'best.txt'), chosen + '\n');
}

main();
// revised in build pass 2: tightened output
