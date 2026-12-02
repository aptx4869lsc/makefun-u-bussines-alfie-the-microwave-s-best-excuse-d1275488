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

// Hard caps: even pathological input cannot make us exceed the deadline.
const MAX_LINES = 10000;          // cap lines processed in pickExcuse
const MAX_BYTES = 20 * 1024 * 1024; // 20 MiB read cap
const MAX_LINE_BYTES = 64 * 1024;   // 64 KiB per line
const DEADLINE_MS = 90000;           // 90s hard wall-clock guard
const START_MS = Date.now();

function timeLeft(): number {
  return DEADLINE_MS - (Date.now() - START_MS);
}

function readInput(): string {
  // Prefer a directory of files, else a single file, else stdin.
  let raw = '';
  try {
    const stat = fs.statSync(INPUT_DIR);
    if (stat.isDirectory()) {
      const names = fs
        .readdirSync(INPUT_DIR)
        .filter((n) => n.startsWith('excuse'))
        .sort();
      const parts: string[] = [];
      let total = 0;
      for (const name of names) {
        if (total >= MAX_BYTES) break;
        const buf = fs.readFileSync(path.join(INPUT_DIR, name));
        total += buf.length;
        parts.push(buf.toString('utf8'));
      }
      raw = parts.join('\n');
    } else {
      const buf = fs.readFileSync(INPUT_DIR);
      raw = buf.toString('utf8');
    }
  } catch {
    raw = fs.readFileSync(0, 'utf8');
  }
  if (raw.length > MAX_BYTES) raw = raw.slice(0, MAX_BYTES);
  return raw;
}

function normalizeLines(raw: string): string[] {
  const out: string[] = [];
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    if (out.length >= MAX_LINES) break;
    let s = line.trim();
    if (!s) continue;
    if (s.length > MAX_LINE_BYTES) s = s.slice(0, MAX_LINE_BYTES);
    out.push(s);
  }
  return out;
}

// Deterministic pseudo-score: length + vowel-ish variety + microwave keyword bonus.
function scoreLine(line: string): number {
  let score = line.length;
  const lower = line.toLowerCase();
  const keywords = ['microwave', 'popcorn', 'burnt', 'smoke', 'beep', 'leftover', 'frozen', 'defrost'];
  for (const kw of keywords) {
    if (lower.includes(kw)) score += 25;
  }
  const vowels = (line.match(/[aeiou]/g) || []).length;
  score += vowels * 2;
  // deterministic tie-break hash so equal scores order stably
  score += createHash('sha1').update(line).digest().readUInt16BE(0) / 65536;
  return score;
}

function pickExcuse(lines: string[]): string {
  if (lines.length === 0) return 'The microwave beeped; that is my excuse.';
  if (lines.length === 1) return lines[0];

  // Single pass O(n): track top-2 candidates, no O(n^2) comparisons.
  let best = lines[0];
  let bestScore = scoreLine(best);
  let second = '';
  let secondScore = -1;

  for (let i = 1; i < lines.length; i++) {
    if (timeLeft() <= 0) break; // wall-clock guard
    const s = scoreLine(lines[i]);
    if (s > bestScore) {
      second = best;
      secondScore = bestScore;
      best = lines[i];
      bestScore = s;
    } else if (s > secondScore) {
      second = lines[i];
      secondScore = s;
    }
  }

  // Short-circuit: if best beats second by a wide margin, it is stable.
  if (bestScore - secondScore >= 50) return best;
  // Otherwise return best (already the max); deterministic.
  return best;
}

function main(): void {
  const raw = readInput();
  const lines = normalizeLines(raw);
  const chosen = pickExcuse(lines);

  const result = {
    excuse: chosen,
    line_count: lines.length,
    sha256: createHash('sha256').update(chosen).digest('hex'),
  };

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'excuse.json'), JSON.stringify(result, null, 2) + '\n');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'excuse.txt'), chosen + '\n');
}

main();
