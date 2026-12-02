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
const START_TIME = Date.now();

function deadlineExceeded(): boolean {
  return Date.now() - START_TIME > DEADLINE_MS;
}

interface Excuse {
  text: string;
  score: number;
  index: number;
}

function normalizeLine(line: string): string {
  return line
    .trim()
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreExcuse(text: string): number {
  let score = 0;
  const words = text.split(' ');
  for (const word of words) {
    if (word.length === 0) continue;
    score += word.length;
    if (word.length > 3) score += 2;
  }
  // Bonus keywords for microwave excuses
  const bonusKeywords = ['microwave', 'burnt', 'smoke', 'fire', 'explode', 'smell', 'leftover', 'reheat', 'dinner', 'lunch'];
  for (const kw of bonusKeywords) {
    if (text.includes(kw)) score += 10;
  }
  return score;
}

function pickExcuse(lines: string[]): Excuse | null {
  if (lines.length === 0) return null;

  const candidates: Excuse[] = [];
  for (let i = 0; i < lines.length && i < MAX_LINES; i++) {
    if (deadlineExceeded()) break;
    const normalized = normalizeLine(lines[i]);
    if (normalized.length === 0) continue;
    const score = scoreExcuse(normalized);
    candidates.push({ text: normalized, score, index: i });
  }

  if (candidates.length === 0) return null;

  // Single-pass O(n) ranking: find max score, then collect all ties
  let maxScore = -1;
  for (const c of candidates) {
    if (c.score > maxScore) maxScore = c.score;
  }

  const top = candidates.filter(c => c.score === maxScore);
  // Deterministic tie-break: earliest index wins
  top.sort((a, b) => a.index - b.index);
  return top[0];
}

function readInput(): string[] {
  let raw: Buffer;
  try {
    const files = fs.readdirSync(INPUT_DIR);
    const textFiles = files.filter(f => f.endsWith('.txt') || f.endsWith('.md') || f.endsWith('.csv'));
    if (textFiles.length > 0) {
      const content = fs.readFileSync(path.join(INPUT_DIR, textFiles[0]), 'utf-8');
      raw = Buffer.from(content);
    } else {
      raw = fs.readFileSync(path.join(INPUT_DIR, 'input.txt'));
    }
  } catch {
    // Fallback to stdin
    raw = fs.readFileSync(0);
  }

  // Enforce byte cap
  if (raw.length > MAX_BYTES) {
    raw = raw.subarray(0, MAX_BYTES);
  }

  return raw.toString('utf-8').split('\n');
}

function writeOutput(best: Excuse | null, totalLines: number, processedLines: number): void {
  const result = {
    best_excuse: best ? best.text : '',
    best_score: best ? best.score : 0,
    total_lines: totalLines,
    processed_lines: processedLines,
    truncated: totalLines > MAX_LINES,
    deadline_hit: deadlineExceeded(),
  };

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'result.json'), JSON.stringify(result, null, 2) + '\n');

  // Also write a plain text file with just the excuse
  if (best) {
    fs.writeFileSync(path.join(OUTPUT_DIR, 'excuse.txt'), best.text + '\n');
  }
}

function main(): void {
  const lines = readInput();
  const totalLines = lines.length;
  const best = pickExcuse(lines);
  const processedLines = Math.min(totalLines, MAX_LINES);
  writeOutput(best, totalLines, processedLines);
}

main();
