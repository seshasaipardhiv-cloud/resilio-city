/**
 * Universal Road Name Resolver Engine
 * 
 * Responsibilities:
 * 1. Extract authoritative road name from source metadata (OSM, Overture, Gov surveys)
 * 2. Handle multilingual / localized name fields with strict prioritization
 * 3. Normalize Unicode (NFKC), strip redundant whitespace, preserve official spellings
 * 4. Strict Zero-Fabrication Invariant: Never invent names from coordinates, IDs,
 *    landmarks, or city names. Fall back cleanly to "Unnamed Road"
 * 5. Compute whole-network road name coverage audit statistics
 */

export interface ResolvedRoadName {
  name: string;                     // e.g. "Outer Ring Road" or "Unnamed Road"
  normalized_name: string;          // Lowercase, trimmed, NFKC normalized for indexing
  raw_name?: string | undefined;    // Original raw source value
  is_named: boolean;                // True if authoritative name was present
  source_field?: string | undefined;// e.g. 'name', 'name:en', 'names.primary', 'official_name'
  language?: string | undefined;    // e.g. 'en', 'hi', 'te', 'ta'
}

export interface RoadNameCoverageAudit {
  total_roads: number;
  named_roads: number;
  unnamed_roads: number;
  coverage_percentage: number;
  name_coverage_pct: number;
}

export class RoadNameResolver {
  public static readonly UNNAMED_ROAD = 'Unnamed Road';
  public static readonly ROAD_NAME_UNAVAILABLE = 'Road Name Unavailable';

  /**
   * Prioritized list of name attributes in OSM / Overture / Government schemas
   */
  private static readonly NAME_FIELD_HIERARCHY: Array<{ field: string; lang?: string }> = [
    { field: 'name:en', lang: 'en' },
    { field: 'official_name', lang: 'official' },
    { field: 'int_name', lang: 'en' },
    { field: 'name' },
    { field: 'road_name' },
    { field: 'names.primary' },
    { field: 'names.common' },
    { field: 'ref', lang: 'official' },
    { field: 'name:hi', lang: 'hi' },
    { field: 'name:te', lang: 'te' },
    { field: 'name:ta', lang: 'ta' },
    { field: 'name:mr', lang: 'mr' },
    { field: 'name:kn', lang: 'kn' },
    { field: 'name:gu', lang: 'gu' },
    { field: 'name:bn', lang: 'bn' },
    { field: 'name:ml', lang: 'ml' },
    { field: 'alt_name' },
    { field: 'loc_name' }
  ];

  /**
   * Generic name cleaner:
   * Strips generic machine placeholders like "Corridor (edge_123)" or "Municipal Corridor"
   */
  private static isSyntheticOrPlaceholder(name: string): boolean {
    if (!name) return true;
    const trimmed = name.trim();
    if (trimmed.length === 0) return true;
    const lower = trimmed.toLowerCase();

    // Check placeholder patterns
    if (lower === 'unnamed' || lower === 'unnamed road' || lower === 'road name unavailable') return true;
    if (lower === 'municipal corridor' || lower === 'corridor' || lower.startsWith('corridor (')) return true;
    if (lower.startsWith('edge_') || lower.startsWith('way_') || lower.startsWith('road_')) return true;
    if (/^[0-9]+$/.test(lower)) return true; // Just a raw ID number

    return false;
  }

  /**
   * Resolve authoritative road name from raw feature properties/tags.
   */
  public static resolveRoadName(
    tagsOrProperties: Record<string, any> | undefined | null,
    fallbackText: string = RoadNameResolver.UNNAMED_ROAD
  ): ResolvedRoadName {
    if (!tagsOrProperties || typeof tagsOrProperties !== 'object') {
      return {
        name: fallbackText,
        normalized_name: RoadNameResolver.normalizeName(fallbackText),
        is_named: false,
        source_field: 'fallback'
      };
    }

    // 1. Traverse prioritized field hierarchy
    for (const entry of RoadNameResolver.NAME_FIELD_HIERARCHY) {
      const val = RoadNameResolver.getNestedProperty(tagsOrProperties, entry.field);
      if (typeof val === 'string' && val.trim().length > 0) {
        if (!RoadNameResolver.isSyntheticOrPlaceholder(val)) {
          const cleanedName = RoadNameResolver.cleanDisplayName(val);
          return {
            name: cleanedName,
            normalized_name: RoadNameResolver.normalizeName(cleanedName),
            raw_name: val,
            is_named: true,
            source_field: entry.field,
            language: entry.lang || (entry.field.includes(':') ? entry.field.split(':')[1] : undefined)
          };
        }
      }
    }

    // 2. Check if direct 'name' or 'road_name' exists on object itself
    const directName = tagsOrProperties.name || tagsOrProperties.road_name;
    if (typeof directName === 'string' && directName.trim().length > 0) {
      if (!RoadNameResolver.isSyntheticOrPlaceholder(directName)) {
        const cleanedName = RoadNameResolver.cleanDisplayName(directName);
        return {
          name: cleanedName,
          normalized_name: RoadNameResolver.normalizeName(cleanedName),
          raw_name: directName,
          is_named: true,
          source_field: tagsOrProperties.road_name ? 'road_name' : 'name'
        };
      }
    }

    // 3. Fallback to Unnamed Road (Strict zero fabrication)
    return {
      name: fallbackText,
      normalized_name: RoadNameResolver.normalizeName(fallbackText),
      is_named: false,
      source_field: 'fallback'
    };
  }

  /**
   * Clean display name: preserves official spelling and punctuation,
   * collapses duplicate whitespace and trims.
   */
  public static cleanDisplayName(name: string): string {
    if (!name) return '';
    return name
      .normalize('NFKC')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .replace(/^[,;.\s]+|[,;.\s]+$/g, '')
      .trim();
  }

  /**
   * Normalized searchable string:
   * Unicode NFKC normalized, lowercased, stripped of decorative quotes.
   */
  public static normalizeName(name: string): string {
    if (!name) return '';
    return name
      .normalize('NFKC')
      .toLowerCase()
      .replace(/['"`]/g, '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /**
   * Retrieve nested property such as 'names.primary' or 'tags.name'
   */
  private static getNestedProperty(obj: any, pathStr: string): any {
    if (obj[pathStr] !== undefined) return obj[pathStr];
    const parts = pathStr.split('.');
    let curr = obj;
    for (const p of parts) {
      if (!curr || typeof curr !== 'object') return undefined;
      curr = curr[p];
    }
    return curr;
  }

  /**
   * Audit road name coverage across an edge collection
   */
  public static auditRoadNameCoverage(edges: any[]): RoadNameCoverageAudit {
    const total = edges ? edges.length : 0;
    if (total === 0) {
      return { total_roads: 0, named_roads: 0, unnamed_roads: 0, coverage_percentage: 0, name_coverage_pct: 0 };
    }

    let namedCount = 0;
    for (const e of edges) {
      const resolved = RoadNameResolver.resolveRoadName(e.tags || e);
      if (resolved.is_named) {
        namedCount++;
      }
    }

    const unnamedCount = total - namedCount;
    const coveragePct = Number(((namedCount / total) * 100).toFixed(1));

    return {
      total_roads: total,
      named_roads: namedCount,
      unnamed_roads: unnamedCount,
      coverage_percentage: coveragePct,
      name_coverage_pct: coveragePct
    };
  }
}
