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
});
