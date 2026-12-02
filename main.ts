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

// Hard caps: guarantee bounded work even on pathological input.
const MAX_LINES = 10000;
const MAX_BYTES = 5 * 1024 * 1024;
const DEADLINE_MS = 90000;
const startTime = Date.now();

function deadlineExceeded(): boolean {
  return Date.now() - startTime > DEADLINE_MS;
}

// Read input: directory of text files, or stdin fallback.
function readInput(): string[] {
  let raw = '';
  try {
    if (fs.existsSync(INPUT_DIR)) {
      const stat = fs.statSync(INPUT_DIR);
      if (stat.isDirectory()) {
        const files = fs.readdirSync(INPUT_DIR).filter(f => {
          try { return fs.statSync(path.join(INPUT_DIR, f)).isFile(); } catch { return false; }
        }).sort();
        for (const f of files) {
          if (deadlineExceeded()) break;
          try {
            const content = fs.readFileSync(path.join(INPUT_DIR, f), 'utf8');
            raw += content + '\n';
          } catch { /* skip unreadable */ }
        }
      } else {
        raw = fs.readFileSync(INPUT_DIR, 'utf8');
      }
    } else {
      raw = fs.readFileSync(0, 'utf8');
    }
  } catch {
    raw = '';
  }
  if (raw.length > MAX_BYTES) raw = raw.slice(0, MAX_BYTES);
  return raw.split(/\r?\n/);
}

// Normalize a line: trim, collapse whitespace, lowercase for matching.
function normalize(line: string): string {
  return line.trim().replace(/\s+/g, ' ').toLowerCase();
}

// Score an excuse line: longer, more specific lines score higher.
// Deterministic: same input -> same score.
function scoreLine(line: string): number {
  const norm = normalize(line);
  if (!norm) return 0;
  let score = norm.length;
  // Bonus for excuse keywords.
  const keywords = ['microwave', 'excuse', 'sorry', 'late', 'busy', 'forgot', 'traffic', 'work', 'emergency', 'please'];
  for (const kw of keywords) {
    if (norm.includes(kw)) score += 10;
  }
  // Bonus for punctuation variety.
  const punct = line.match(/[.!?]/g);
  if (punct) score += punct.length * 2;
  return score;
}

// Pick the best excuse: single pass, O(n), with early exit on stable top.
function pickExcuse(lines: string[]): string {
  let best = '';
  let bestScore = -1;
  let stableCount = 0;
  const seen = new Set<string>();

  for (let i = 0; i < lines.length && i < MAX_LINES; i++) {
    if (deadlineExceeded()) break;
    const line = lines[i];
    const norm = normalize(line);
    if (!norm) continue;
    if (seen.has(norm)) continue;
    seen.add(norm);

    const score = scoreLine(line);
    if (score > bestScore) {
      bestScore = score;
      best = line.trim();
      stableCount = 0;
    } else {
      stableCount++;
    }
    // Short-circuit: if top result stable for 1000 non-improving lines, stop.
    if (stableCount > 1000) break;
  }
  return best;
}

// Deterministic output: write result + summary.
function writeOutput(best: string, lineCount: number, truncated: boolean): void {
  try { fs.mkdirSync(OUTPUT_DIR, { recursive: true }); } catch { /* exists */ }
  const result = {
    excuse: best,
    input_lines: lineCount,
    truncated,
    timestamp: 'deterministic',
  };
  fs.writeFileSync(path.join(OUTPUT_DIR, 'result.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'excuse.txt'), best + '\n', 'utf8');
}

function main(): void {
  const lines = readInput();
  const truncated = lines.length > MAX_LINES;
  const best = pickExcuse(lines);
  writeOutput(best, lines.length, truncated);
}

main();
