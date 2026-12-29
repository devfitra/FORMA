import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../src/i18n/messages';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`]);
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();

describe('terjemahan', () => {
  it('setiap teks t(...) di kode punya terjemahan', () => {
    const missing = files('src').filter((f) => f.endsWith('.ts')).flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/\bt\((?:[\w.]+(?:\s*===\s*'\w+')?\s*\?\s*)?'((?:[^'\\]|\\.)+)'(?:\s*:\s*'([^']+)')?/g)]
        .flatMap((m) => [m[1], m[2]]).filter((k): k is string => !!k && !(k in MESSAGES)));
    expect(missing).toEqual([]);
  });
  it('variabel sama di semua bahasa', () => {
    for (const [key, values] of Object.entries(MESSAGES)) for (const v of values) expect(vars(v), key).toBe(vars(key));
  });
});
