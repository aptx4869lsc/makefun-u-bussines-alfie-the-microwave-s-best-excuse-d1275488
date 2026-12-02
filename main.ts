#!/usr/bin/env node
// The Microwave's Best Excuse
// Deterministic entrypoint: reads /input (or MAKEFUN_INPUT_DIR), writes /output.
// No network, no third-party deps, Node.js 22 built-ins only.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = '/output';

function readStdin(): string {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function collectInput(): string {
  let raw = '';
  try {
    const entries = fs.readdirSync(INPUT_DIR, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      if (e.isFile()) {
        raw += '\n===FILE:' + e.name + '===\n';
        raw += fs.readFileSync(path.join(INPUT_DIR, e.name), 'utf8');
      }
    }
  } catch {
    raw = '';
  }
  if (!raw.trim()) raw = readStdin();
  return raw;
}

function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[^\x20-\x7e\n]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function pickExcuse(text: string): string {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const ranked: Array<{ line: string; score: number }> = [];
  for (const line of lines) {
    let score = 0;
    if (/\b(microwave|oven|reheat|leftovers?|snack|dinner|lunch|breakfast|meal)\b/i.test(line)) score += 4;
    if (/\b(explosion|fire|smoke|burnt|burning|spark|sparks|popping|pop|beep|ding)\b/i.test(line)) score += 3;
    if (/\b(sorry|late|traffic|stuck|emergency|busy|crunch|deadline|meeting)\b/i.test(line)) score += 2;
    if (/\b(i|we|you|my|the|a|an|and|but|so|because|just|now|then)\b/i.test(line)) score += 1;
    if (line.length >= 12 && line.length <= 120) score += 1;
    ranked.push({ line, score });
  }
  ranked.sort((a, b) => (b.score - a.score) || (a.line < b.line ? -1 : a.line > b.line ? 1 : 0));
  return ranked.length > 0 ? ranked[0].line : '';
}

function main(): void {
  const raw = collectInput();
  const normalized = normalize(raw);
  const excuse = pickExcuse(normalized);
  const digest = sha256(normalized);

  const report = {
    input_sha256: digest,
    input_bytes: Buffer.byteLength(raw, 'utf8'),
    line_count: normalized ? normalized.split('\n').length : 0,
    best_excuse: excuse,
    generated_by: 'the-microwave-s-best-excuse',
  };

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'best_excuse.txt'), excuse + '\n', 'utf8');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'normalized.txt'), normalized + '\n', 'utf8');
}

main();
// revised in build pass 2: tightened output
