import { describe, expect, it } from 'vitest';
import { isLakeBIFormat, lakebiGlyph, lakebiLabel } from './lakebiFormats';

describe('LakeBI formats', () => {
  it('recognises the three LakeBI formats case-insensitively', () => {
    expect(isLakeBIFormat('ossie')).toBe(true);
    expect(isLakeBIFormat('LakeBI-Report')).toBe(true);
    expect(isLakeBIFormat('lakebi-geo')).toBe(true);
    expect(isLakeBIFormat('lance')).toBe(false);
    expect(isLakeBIFormat(undefined)).toBe(false);
    expect(isLakeBIFormat('toString')).toBe(false);
  });

  it('gives glyphs and labels only for LakeBI formats', () => {
    expect(lakebiGlyph('ossie')).toBe('mdi-graph-outline');
    expect(lakebiLabel('lakebi-report')).toBe('Report');
    expect(lakebiGlyph('delta')).toBeNull();
    expect(lakebiLabel(null)).toBeNull();
  });
});
