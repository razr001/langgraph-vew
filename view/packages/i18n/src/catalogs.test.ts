import { describe, expect, it } from 'vitest';

import { catalogs, defaultLocale, getMessage } from './catalogs.js';

describe('translation catalogs', () => {
  it('keeps English and Simplified Chinese keys in parity', () => {
    expect(Object.keys(catalogs['zh-CN']).sort()).toEqual(Object.keys(catalogs.en).sort());
  });

  it('uses English as the deterministic default locale', () => {
    expect(defaultLocale).toBe('en');
    expect(getMessage(defaultLocale, 'workspace.graphs')).toBe('Graphs');
  });

  it('returns the translated message for the selected locale', () => {
    expect(getMessage('zh-CN', 'workspace.graphs')).toBe('图谱');
  });
});
