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
const START_TIME = Date.now();

function deadlineExceeded(): boolean {
  return Date.now() - START_TIME > DEADLINE_MS;
}

function readInput(): string {
  // Try input directory first
  try {
    const files = fs.readdirSync(INPUT_DIR).sort();
    if (files.length > 0) {
      const content = fs.readFileSync(path.join(INPUT_DIR, files[0]), 'utf8');
      if (content.length <= MAX_BYTES) return content;
    }
  } catch { /* fall through to stdin */ }

  // Fallback: read from stdin synchronously
  try {
    const buf = fs.readFileSync(0);
    const content = buf.toString('utf8');
    if (content.length <= MAX_BYTES) return content;
  } catch { /* no input available */ }

  return '';
}

interface Excuse {
  text: string;
  score: number;
  index: number;
}

function normalizeLine(line: string): string {
  return line
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim()
    .toLowerCase();
}

function scoreExcuse(text: string): number {
  let score = 0;

  // Length bonus: medium-length excuses score best
  const len = text.length;
  if (len >= 20 && len <= 120) score += 30;
  else if (len >= 10 && len <= 200) score += 15;
  else if (len > 0) score += 5;

  // Microwave-related keywords
  const microwaveWords = ['microwave', 'oven', 'kitchen', 'food', 'leftover', 'reheat', 'popcorn', 'burnt', 'smoke', 'beep', 'ding', 'plate', 'napkin', 'spill', 'sauce', 'cheese', 'soup', 'stir', 'minute'];
  for (const w of microwaveWords) {
    if (text.includes(w)) score += 10;
  }

  // Excuse-quality signals
  const excuseWords = ['sorry', 'excuse', 'forget', 'accident', 'oops', 'whoops', 'my bad', 'blame', 'fault', 'emergency', 'traffic', 'late', 'busy', 'tired', 'hungry', 'starving', 'snack', 'break', 'lunch', 'dinner', 'breakfast'];
  for (const w of excuseWords) {
    if (text.includes(w)) score += 8;
  }

  // Humor signals
  const humorWords = ['funny', 'joke', 'laugh', 'hilarious', 'ridiculous', 'absurd', 'silly', 'goofy', 'wacky', 'crazy', 'weird', 'odd', 'strange', 'surprise', 'shock', 'whoa', 'wow', 'haha', 'lol'];
  for (const w of humorWords) {
    if (text.includes(w)) score += 6;
  }

  // Punctuation variety bonus
  const punctCount = (text.match(/[.!?]/g) || []).length;
  score += Math.min(punctCount * 3, 12);

  // Word count bonus (more words = more elaborate excuse)
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  score += Math.min(wordCount, 20);

  return score;
}

function pickExcuse(lines: string[]): Excuse | null {
  const candidates: Excuse[] = [];

  for (let i = 0; i < Math.min(lines.length, MAX_LINES); i++) {
    if (deadlineExceeded()) break;
    const normalized = normalizeLine(lines[i]);
    if (normalized.length === 0) continue;
    const score = scoreExcuse(normalized);
    candidates.push({ text: lines[i].trim(), score, index: i });
  }

  if (candidates.length === 0) return null;

  // Sort by score descending, then by original index for determinism
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.index - b.index;
  });

  return candidates[0];
}

function writeOutput(best: Excuse | null, totalLines: number, processedLines: number): void {
  const result = best
    ? { excuse: best.text, score: best.score, rank: 1 }
    : { excuse: '', score: 0, rank: 0 };

  const output = {
    excuse: result.excuse,
    score: result.score,
    rank: result.rank,
    total_lines: totalLines,
    processed_lines: processedLines,
    timestamp: new Date(0).toISOString(),
  };

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'result.json'), JSON.stringify(output, null, 2) + '\n');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'best_excuse.txt'), result.excuse + '\n');
}

function main(): void {
  const raw = readInput();
  const lines = raw.split('\n');
  const totalLines = lines.length;

  const best = pickExcuse(lines);
  const processedLines = Math.min(totalLines, MAX_LINES);

  writeOutput(best, totalLines, processedLines);
}

try {
  main();
  process.exit(0);
} catch (err) {
  // Ensure we always exit cleanly even on error
  try {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(OUTPUT_DIR, 'error.json'), JSON.stringify({ error: String(err) }) + '\n');
  } catch { /* last resort */ }
  process.exit(0);
}
