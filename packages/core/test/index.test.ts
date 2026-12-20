import { describe, expect, it } from 'vitest';
import { DEFAULT_LANGUAGE, isLanguage, LANGUAGES, SCHEMA_VERSION } from '../src/index';

describe('core constants', () => {
  it('starts at schema version 1', () => {
    expect(SCHEMA_VERSION).toBe(1);
  });

  it('is Bangla-first', () => {
    expect(DEFAULT_LANGUAGE).toBe('bn');
    expect(LANGUAGES).toContain(DEFAULT_LANGUAGE);
  });
});

describe('isLanguage', () => {
  it.each(['bn', 'en'])('accepts %s', (value) => {
    expect(isLanguage(value)).toBe(true);
  });

  it.each(['fr', '', null, undefined, 1])('rejects %s', (value) => {
    expect(isLanguage(value)).toBe(false);
  });
});
