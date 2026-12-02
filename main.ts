#!/usr/bin/env node
// The Microwave's Best Excuse
// Deterministic entrypoint: reads /input (or MAKEFUN_INPUT_DIR), writes /output.
// No network, no third-party deps, Node.js 22 built-ins only.

import * as fs from 'node:fs';
import * as path from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = '/output';

function readStdin(): string {
  try {
    if (!fs.existsSync(0)) return '';
    const chunks: Buffer[] = [];
    const fd = 0;
    const buf = Buffer.alloc(64 * 1024);
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (n <= 0) break;
      chunks.push(Buffer.from(buf.subarray(0, n)));
    }
    return Buffer.concat(chunks).toString('utf8');
  } catch {
    return '';
  }
}

function collectInput(): string {
  const parts: string[] = [];
  try {
    if (fs.existsSync(INPUT_DIR)) {
      const walk = (dir: string) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const e of entries) {
          const full = path.join(dir, e.name);
          if (e.isDirectory()) walk(full);
          else if (e.isFile()) parts.push(fs.readFileSync(full, 'utf8'));
        }
      };
      walk(INPUT_DIR);
    }
  } catch {
    // ignore
  }
  const stdin = readStdin();
  if (parts.length === 0) return stdin;
  return parts.join('\n');
}

function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function buildExcuse(input: string): string {
  const clean = normalize(input);
  const seed = clean.length;
  const words = clean.split(/\s+/).filter(Boolean);
  const picked = words.slice(0, 12);
  const core = picked.length > 0 ? picked.join(' ') : 'the microwave beeped';
  const variants = [
    `${core} — the microwave's best excuse.`,
    `${core}; the microwave cleared it.`,
    `${core}. The microwave takes the blame.`,
  ];
  return variants[seed % variants.length];
}

function main(): void {
  const raw = collectInput();
  const excuse = buildExcuse(raw);
  const payload = JSON.stringify({ excuse, input_chars: raw.length, deterministic: true }, null, 2);
  try {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(OUTPUT_DIR, 'result.json'), payload + '\n', 'utf8');
    fs.writeFileSync(path.join(OUTPUT_DIR, 'excuse.txt'), excuse + '\n', 'utf8');
  } catch {
    // output dir may be absent in some local runs; still exit 0
  }
}

main();
