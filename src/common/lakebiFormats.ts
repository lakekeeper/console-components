/**
 * Generic-table formats LakeBI stores in the catalog (semantic models, reports and
 * geo layers). Each keeps its content as immutable `vN` files plus a `current.json`
 * pointer under the table's base location.
 */
export const LAKEBI_FORMATS = {
  ossie: { glyph: 'mdi-graph-outline', label: 'Semantic model (Ossie)' },
  'lakebi-report': { glyph: 'mdi-chart-box-outline', label: 'Report' },
  'lakebi-geo': { glyph: 'mdi-map-outline', label: 'Geo layer' },
} as const;

export type LakeBIFormat = keyof typeof LAKEBI_FORMATS;

export function isLakeBIFormat(format: string | null | undefined): format is LakeBIFormat {
  return !!format && Object.prototype.hasOwnProperty.call(LAKEBI_FORMATS, format.toLowerCase());
}

/** MDI glyph for a LakeBI format, or `null` for any other format. */
export function lakebiGlyph(format: string | null | undefined): string | null {
  return isLakeBIFormat(format) ? LAKEBI_FORMATS[format.toLowerCase() as LakeBIFormat].glyph : null;
}

/** Reader-facing name of a LakeBI format, or `null` for any other format. */
export function lakebiLabel(format: string | null | undefined): string | null {
  return isLakeBIFormat(format) ? LAKEBI_FORMATS[format.toLowerCase() as LakeBIFormat].label : null;
}
