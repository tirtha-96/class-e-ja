import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import bn from '../src/i18n/bn.json';
import en from '../src/i18n/en.json';

function entries(node: object, prefix = ''): [string, unknown][] {
  return Object.entries(node).flatMap(([key, value]): [string, unknown][] =>
    typeof value === 'object' && value !== null
      ? entries(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, value]],
  );
}

describe('translations', () => {
  it('has the same keys in Bangla and English', () => {
    const keys = (file: object) =>
      entries(file)
        .map(([key]) => key)
        .sort();
    expect(keys(bn)).toEqual(keys(en));
  });

  it.each([
    ['bn', bn],
    ['en', en],
  ])('has no empty strings in %s', (_language, file) => {
    const empty = entries(file).filter(([, value]) => typeof value !== 'string' || !value.trim());
    expect(empty).toEqual([]);
  });

  /** What a student reads, without the values that are filled in and the name of the app. */
  const words = (file: object) =>
    entries(file)
      .filter(([key]) => !key.startsWith('language.'))
      .map(([key, value]) => [
        key,
        String(value)
          .replace(/{{\w+}}/g, '')
          .replace(/Class-e Ja!?/g, ''),
      ]);

  it('has only Bangla in Bangla', () => {
    expect(words(bn).filter(([, text]) => /[a-z]/i.test(text ?? ''))).toEqual([]);
  });

  it('has only English in English', () => {
    expect(words(en).filter(([, text]) => /[\u0980-\u09FF]/.test(text ?? ''))).toEqual([]);
  });

  it('has every text the app asks for, and nothing else', () => {
    const src = new URL('../src/', import.meta.url);
    const code = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((path) => /\.tsx?$/.test(path))
      .map((path) => readFileSync(new URL(path.replaceAll('\\', '/'), src), 'utf8'))
      .join('\n');
    const known = entries(en).map(([key]) => key.replace(/_(one|other)$/, ''));
    const sections = new Set(known.map((key) => key.split('.')[0]));
    const isKey = (text: string) => sections.has(text.split('.')[0]);

    const written = [...code.matchAll(/'([a-zA-Z]+(?:\.\w+)+)'/g)]
      .map(([, key = '']) => key)
      .filter(isKey);
    // `examKind.${kind}` stands for every key that fits.
    const patterns = [...code.matchAll(/`([a-zA-Z]+\.[^`\s]*\$\{[^`]*)`/g)]
      .map(([, key = '']) => key)
      .filter(isKey)
      .map((key) => new RegExp(`^${key.replace(/\$\{[^}]*\}/g, '\\w+').replaceAll('.', '\\.')}$`));
    expect(written.filter((key) => !known.includes(key) && !known.includes(`${key}Hint`))).toEqual(
      [],
    );
    expect(patterns.filter((pattern) => !known.some((key) => pattern.test(key)))).toEqual([]);
    const used = new Set(written.flatMap((key) => [key, `${key}Hint`]));
    expect(
      known.filter((key) => !used.has(key) && !patterns.some((pattern) => pattern.test(key))),
    ).toEqual([]);
  });
});
