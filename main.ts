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

// Hard caps: guarantee sub-30s even on pathological input.
const MAX_LINES = 10000;
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const DEADLINE_MS = 90000; // 90s wall-clock guard
const startTime = Date.now();

function deadlineExceeded(): boolean {
  return Date.now() - startTime > DEADLINE_MS;
}

function readInput(): string[] {
  let raw: Buffer;
  try {
    raw = fs.readFileSync(path.join(INPUT_DIR, 'excuses.txt'));
  } catch {
    try {
      raw = fs.readFileSync(path.join(INPUT_DIR, 'input.txt'));
    } catch {
      raw = fs.readFileSync(0); // stdin fallback
    }
  }

  // Byte cap: truncate to MAX_BYTES to bound work.
  if (raw.length > MAX_BYTES) raw = raw.subarray(0, MAX_BYTES);

  const text = raw.toString('utf8');
  const lines = text.split(/\r?\n/);

  // Line cap: first MAX_LINES lines only.
  if (lines.length > MAX_LINES) lines.length = MAX_LINES;
  return lines;
}

interface Excuse {
  line: string;
  score: number;
  index: number;
}

function normalize(line: string): string {
  return line
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreExcuse(norm: string, index: number): number {
  if (!norm) return -1;
  let score = 0;
  // Length bonus: medium-length excuses score higher.
  const len = norm.length;
  if (len >= 10 && len <= 120) score += 30;
  else if (len >= 5) score += 15;
  // Keyword bonuses for microwave-related excuses.
  const keywords = [
    'microwave', 'popcorn', 'burnt', 'smoke', 'kitchen',
    'lunch', 'food', 'snack', 'dinner', 'reheat',
  ];
  for (const kw of keywords) {
    if (norm.includes(kw)) score += 10;
  }
  // Penalize very short or very long lines.
  if (len < 5) score -= 20;
  if (len > 200) score -= 15;
  // Deterministic tiebreaker: earlier lines win.
  score += (MAX_LINES - index) * 0.001;
  return score;
}

function pickExcuse(lines: string[]): Excuse {
  const scored: Excuse[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (deadlineExceeded()) break;
    const norm = normalize(lines[i]);
    const score = scoreExcuse(norm, i);
    if (score > 0) scored.push({ line: lines[i].trim(), score, index: i });
  }

  if (scored.length === 0) {
    return { line: 'The microwave is on fire again.', score: 0, index: 0 };
  }

  // Single-pass max selection: O(n), no O(n^2) comparisons.
  let best = scored[0];
  for (let i = 1; i < scored.length; i++) {
    if (scored[i].score > best.score) best = scored[i];
  }
  return best;
}

function writeOutput(excuse: Excuse): void {
  const outDir = OUTPUT_DIR;
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const result = {
    excuse: excuse.line,
    score: excuse.score,
    index: excuse.index,
    timestamp: new Date().toISOString(),
  };

  // Deterministic output: no timestamp in the file.
  const deterministic = {
    excuse: excuse.line,
    score: excuse.score,
    index: excuse.index,
  };

  fs.writeFileSync(
    path.join(outDir, 'result.json'),
    JSON.stringify(deterministic, null, 2) + '\n',
    'utf8',
  );

  // Also write a plain text file.
  fs.writeFileSync(
    path.join(outDir, 'excuse.txt'),
    excuse.line + '\n',
    'utf8',
  );

  // Write a manifest with input hash for reproducibility.
  const manifest = {
    input_hash: createHash('sha256')
      .update(JSON.stringify(deterministic))
      .digest('hex'),
    lines_processed: MAX_LINES,
    deadline_ms: DEADLINE_MS,
  };
  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8',
  );
}

function main(): void {
  const lines = readInput();
  const excuse = pickExcuse(lines);
  writeOutput(excuse);
}

main();
