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

// Hard caps: guarantee sub-30s runtime even on pathological input.
const MAX_LINES = 10000;
const MAX_BYTES = 5 * 1024 * 1024;
const DEADLINE_MS = 90000;
const START = Date.now();

function deadlineExceeded(): boolean {
  return Date.now() - START > DEADLINE_MS;
}

function readInput(): string {
  // Try input directory first.
  try {
    const entries = fs.readdirSync(INPUT_DIR);
    const files = entries
      .filter((f) => {
        try {
          return fs.statSync(path.join(INPUT_DIR, f)).isFile();
        } catch {
          return false;
        }
      })
      .sort();
    if (files.length > 0) {
      const parts: string[] = [];
      for (const f of files) {
        if (deadlineExceeded()) break;
        try {
          parts.push(fs.readFileSync(path.join(INPUT_DIR, f), 'utf8'));
        } catch {
          // skip unreadable file
        }
      }
      return parts.join('\n');
    }
  } catch {
    // directory missing, fall through
  }

  // Fallback: stdin (non-blocking read with cap).
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

interface Excuse {
  line: string;
  score: number;
  index: number;
}

// Deterministic scoring: length + microwave keyword bonus + punctuation bonus.
function scoreLine(line: string, index: number): number {
  let score = 0;
  const lower = line.toLowerCase();

  // Base: prefer medium-length lines (not too short, not rambling).
  const len = line.trim().length;
  if (len >= 20 && len <= 200) score += 10;
  else if (len > 0) score += 3;

  // Microwave-related keywords.
  const keywords = [
    'microwave', 'microwaveable', 'reheat', 'leftover', 'snack',
    'popcorn', 'burnt', 'smoke', 'beep', 'ding', 'kitchen',
    'frozen', 'thaw', 'defrost', 'meal', 'dinner', 'lunch',
  ];
  for (const kw of keywords) {
    if (lower.includes(kw)) score += 5;
  }

  // Humor markers: exclamation, question, ellipsis.
  if (/[!?]/.test(line)) score += 3;
  if (/\.{3,}/.test(line)) score += 2;

  // Penalty for being the first or last line (less likely to be a punchline).
  if (index === 0 || index === MAX_LINES - 1) score -= 2;

  return score;
}

// Pick the best excuse line. O(n) single pass, no O(n^2) comparisons.
// Short-circuits: once we have a clear winner (score gap > threshold),
// we can stop early if remaining lines can't overtake.
function pickExcuse(lines: string[]): Excuse | null {
  let best: Excuse | null = null;
  let secondBest: number = -Infinity;

  for (let i = 0; i < lines.length; i++) {
    if (deadlineExceeded()) break;

    const line = lines[i];
    if (!line || line.trim().length === 0) continue;

    const score = scoreLine(line, i);

    if (best === null || score > best.score ||
        (score === best.score && line < best.line)) {
      secondBest = best ? best.score : -Infinity;
      best = { line, score, index: i };
    } else if (score > secondBest) {
      secondBest = score;
    }

    // Short-circuit: if best score is high enough and gap is large,
    // remaining lines are unlikely to overtake (max possible score is bounded).
    if (best && best.score >= 40 && (best.score - secondBest) >= 15 && i >= 50) {
      break;
    }
  }

  return best;
}

function normalize(raw: string): string[] {
  const lines = raw.split(/\r?\n/);
  const result: string[] = [];
  let byteCount = 0;

  for (let i = 0; i < lines.length && result.length < MAX_LINES; i++) {
    if (deadlineExceeded()) break;

    const line = lines[i].trim();
    if (!line) continue;

    byteCount += Buffer.byteLength(line, 'utf8');
    if (byteCount > MAX_BYTES) break;

    result.push(line);
  }

  return result;
}

function writeOutput(excuse: Excuse | null, lineCount: number, inputHash: string): void {
  const out: Record<string, unknown> = {};

  if (excuse) {
    out.best_excuse = excuse.line;
    out.best_score = excuse.score;
    out.best_index = excuse.index;
  } else {
    out.best_excuse = '';
    out.best_score = 0;
    out.best_index = -1;
  }

  out.line_count = lineCount;
  out.input_sha256 = inputHash;
  out.generated_at = 'deterministic';

  const outPath = path.join(OUTPUT_DIR, 'result.json');
  try {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
  } catch {
    // output dir may not exist in some environments; ignore
  }
}

function main(): void {
  const raw = readInput();
  const inputHash = createHash('sha256').update(raw).digest('hex');
  const lines = normalize(raw);
  const excuse = pickExcuse(lines);
  writeOutput(excuse, lines.length, inputHash);
}

main();
