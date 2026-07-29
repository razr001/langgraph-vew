import { describe, expect, it } from 'vitest';

import {
  clampWorkspaceSplit,
  getWorkspaceSplitFromPointer,
  parseWorkspaceSplitPreferences,
} from './workspace-split.js';

describe('workspace split', () => {
  it('calculates the left pane percentage from the pointer position', () => {
    expect(getWorkspaceSplitFromPointer(720, { left: 0, width: 1200 })).toBe(60);
  });

  it('keeps both panes above the minimum width', () => {
    expect(clampWorkspaceSplit(10, 1200)).toBeCloseTo(29.53, 2);
    expect(clampWorkspaceSplit(90, 1200)).toBeCloseTo(70.47, 2);
  });

  it('falls back to an even split when the container is too narrow', () => {
    expect(clampWorkspaceSplit(20, 700)).toBe(50);
  });

  it('accepts only valid persisted percentages', () => {
    expect(parseWorkspaceSplitPreferences('{"standard":62,"trace":38}')).toEqual({
      standard: 62,
      trace: 38,
    });
    expect(parseWorkspaceSplitPreferences('{"standard":101,"trace":"38"}')).toEqual({});
    expect(parseWorkspaceSplitPreferences('not-json')).toEqual({});
  });
});
