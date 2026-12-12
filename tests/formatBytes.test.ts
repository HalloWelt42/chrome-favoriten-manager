import { describe, expect, it } from 'vitest';
import { formatBytes } from '../src/i18n';

const MB = 1024 * 1024;
const text = (bytes: number) => formatBytes(bytes).replace(/ /g, ' ');

describe('formatBytes', () => {
  it('zeigt höchstens drei Ziffern vor dem Komma und wechselt ab 1000 die Einheit', () => {
    expect(text(512)).toBe('512 B');
    expect(text(1000)).toBe('0,98 KB');
    expect(text(31.1 * MB)).toBe('31,10 MB');
    expect(text(447 * MB)).toBe('447,0 MB');
    expect(text(1002 * MB)).toBe('0,98 GB');
    expect(text(1024 * MB)).toBe('1,00 GB');
  });
});
