import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import i18n from '../src/i18n';
import { notesFor } from '../src/native/update';

describe('notesFor', () => {
  const page = '## Eins\r\n\r\n- One\r\n- Two\r\n\r\n## Zwei\n\n- Three';

  it('takes only the part below the heading', () => {
    expect(notesFor(page, 'Eins')).toBe('• One\n• Two');
    expect(notesFor(page, 'Zwei')).toBe('• Three');
  });

  it('shows nothing when a release has no notes for students', () => {
    expect(notesFor('Test release', 'Eins')).toBe('');
  });

  it.each(['bn', 'en'])('finds the notes of the next release in %s', (language) => {
    const file = new URL('../../../.github/release/notes.md', import.meta.url);
    const text = notesFor(readFileSync(file, 'utf8'), i18n.getFixedT(language)('update.whatsNew'));
    expect(text.split('\n').length).toBeGreaterThan(2);
    expect(text).not.toContain('#');
  });
});
