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

// Hard caps: even pathological input stays well under the 120s platform timeout.
const MAX_LINES = 10000;          // cap number of lines processed
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB byte cap
const DEADLINE_MS = 90000;        // 90s wall-clock guard
const startTime = Date.now();

function deadlineExceeded(): boolean {
  return Date.now() - startTime > DEADLINE_MS;
}

// Read input deterministically: files sorted by name, then concatenated.
function readInput(): string {
  let content = '';
  let bytesRead = 0;

  let files: string[] = [];
  try {
    files = fs.readdirSync(INPUT_DIR).sort();
  } catch {
    // /input missing -> fall back to stdin
    try {
      content = fs.readFileSync(0, 'utf8');
    } catch {
      content = '';
    }
    return content;
  }

  for (const file of files) {
    if (deadlineExceeded()) break;
    const full = path.join(INPUT_DIR, file);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(full);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;

    let piece: string;
    try {
      piece = fs.readFileSync(full, 'utf8');
    } catch {
      continue;
    }

    bytesRead += Buffer.byteLength(piece, 'utf8');
    if (bytesRead > MAX_BYTES) {
      piece = piece.slice(0, Math.max(0, MAX_BYTES - (bytesRead - Buffer.byteLength(piece, 'utf8'))));
      content += piece;
      break;
    }
    content += piece;
  }

  return content;
}

// Normalize an excuse line: lowercase, strip punctuation, collapse whitespace.
function normalize(line: string): string {
  return line
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Score an excuse line by keyword relevance and length balance.
function scoreLine(norm: string): number {
  if (!norm) return 0;
  const words = norm.split(' ');
  let score = 0;
  for (const w of words) {
    if (w.length < 2) continue;
    score += w.length;
  }
  // mild preference for medium-length excuses
  const len = norm.length;
  if (len >= 20 && len <= 120) score += 10;
  return score;
}

// Pick the best excuse: single pass, O(n), with early short-circuit.
function pickExcuse(lines: string[]): string {
  let best = '';
  let bestScore = -1;
  let stableCount = 0;

  for (let i = 0; i < lines.length; i++) {
    if (deadlineExceeded()) break;
    const norm = normalize(lines[i]);
    if (!norm) continue;
    const s = scoreLine(norm);
    if (s > bestScore) {
      bestScore = s;
      best = lines[i].trim();
      stableCount = 0;
    } else if (s === bestScore && lines[i].trim() < best) {
      // deterministic tie-break: lexicographically smaller wins
      best = lines[i].trim();
      stableCount = 0;
    } else {
      stableCount++;
      // short-circuit: once the top result is stable for 1000 lines, stop
      if (stableCount >= 1000) break;
    }
  }

  return best;
}

function main(): void {
  const raw = readInput();

  // Split into lines, cap at MAX_LINES
  const allLines = raw.split(/\r?\n/);
  const lines = allLines.slice(0, MAX_LINES);

  const chosen = pickExcuse(lines);

  // Deterministic output
  const out = {
    excuse: chosen,
    linesConsidered: lines.length,
    inputBytes: Buffer.byteLength(raw, 'utf8'),
  };

  try {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  } catch {
    // /output may already exist
  }

  const outPath = path.join(OUTPUT_DIR, 'result.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n', 'utf8');

  // Also write a plain-text artifact for convenience
  fs.writeFileSync(path.join(OUTPUT_DIR, 'excuse.txt'), chosen + '\n', 'utf8');
}

main();
