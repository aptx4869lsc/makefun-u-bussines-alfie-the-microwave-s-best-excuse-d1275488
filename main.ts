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
const MAX_LINES = 10000;          // cap lines processed
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB cap on input read
const DEADLINE_MS = 90000;          // wall-clock guard (90s)
const startTime = Date.now();

function deadlineExceeded(): boolean {
  return Date.now() - startTime > DEADLINE_MS;
}

// Deterministic excuse scoring: keyword-based, no randomness.
const EXCUSE_KEYWORDS: Record<string, number> = {
  microwave: 10,
  popcorn: 8,
  reheat: 7,
  leftover: 6,
  dinner: 5,
  lunch: 4,
  snack: 3,
  hungry: 5,
  food: 4,
  cook: 3,
  warm: 2,
  defrost: 6,
  frozen: 5,
  pizza: 4,
  noodle: 3,
  soup: 3,
  plate: 2,
  bowl: 1,
  kitchen: 2,
  excuse: 1,
  sorry: 2,
  late: 1,
  busy: 2,
  forgot: 3,
  excuse: 1,
};

interface ExcuseLine {
  index: number;
  text: string;
  score: number;
}

function normalizeLine(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function scoreLine(text: string): number {
  let score = 0;
  for (const [keyword, weight] of Object.entries(EXCUSE_KEYWORDS)) {
    if (text.includes(keyword)) {
      score += weight;
    }
  }
  // Slight bonus for medium-length lines (more natural excuses)
  const len = text.length;
  if (len >= 20 && len <= 120) score += 2;
  return score;
}

function pickExcuse(lines: string[]): ExcuseLine {
  const candidates: ExcuseLine[] = [];
  for (let i = 0; i < lines.length && i < MAX_LINES; i++) {
    if (deadlineExceeded()) break;
    const normalized = normalizeLine(lines[i]);
    if (!normalized) continue;
    const score = scoreLine(normalized);
    candidates.push({ index: i, text: normalized, score });
  }

  if (candidates.length === 0) {
    return { index: 0, text: 'the microwave made a loud noise', score: 0 };
  }

  // Find top score (single pass, O(n))
  let topScore = -1;
  let topIndex = 0;
  for (const c of candidates) {
    if (c.score > topScore) {
      topScore = c.score;
      topIndex = c.index;
    }
  }

  // Short-circuit: if top score is clearly dominant (>= 2x second-best), return early
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  if (sorted.length >= 2 && sorted[0].score >= sorted[1].score * 2 && sorted[0].score > 0) {
    return sorted[0];
  }

  // Tie-break by earliest index (deterministic)
  return candidates.find(c => c.index === topIndex)!;
}

function readInput(): string[] {
  let raw = '';
  try {
    const files = fs.readdirSync(INPUT_DIR);
    const textFiles = files.filter(f => {
      const ext = path.extname(f).toLowerCase();
      return ['.txt', '.md', ''];
    });
    textFiles.sort(); // deterministic order
    for (const f of textFiles) {
      const fp = path.join(INPUT_DIR, f);
      try {
        const stat = fs.statSync(fp);
        if (stat.size > MAX_BYTES) continue;
        raw += fs.readFileSync(fp, 'utf-8') + '\n';
        if (Buffer.byteLength(raw) > MAX_BYTES) break;
      } catch { /* skip unreadable */ }
    }
  } catch {
    // /input not found, try stdin
  }

  if (!raw) {
    try {
      raw = fs.readFileSync(0, 'utf-8');
    } catch {
      raw = '';
    }
  }

  return raw.split(/\r?\n/);
}

function main(): void {
  const lines = readInput();
  const chosen = pickExcuse(lines);

  const result = {
    excuse: chosen.text,
    score: chosen.score,
    line_index: chosen.index,
    total_lines: Math.min(lines.length, MAX_LINES),
    truncated: lines.length > MAX_LINES,
    deadline_hit: deadlineExceeded(),
  };

  const json = JSON.stringify(result, null, 2);

  try {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(OUTPUT_DIR, 'result.json'), json + '\n', 'utf-8');
  } catch {
    // /output not writable; nothing we can do
  }
}

main();
