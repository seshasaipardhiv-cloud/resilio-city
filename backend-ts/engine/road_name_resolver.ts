/**
 * Universal Road Name Resolver Engine
 * 
 * Responsibilities:
 * 1. Extract authoritative road name from source metadata (Google, Gov, OSM, Overture)
 * 2. Strict Section 44 Priority Hierarchy:
 *    1. Authorized Google Maps source where permitted
 *    2. Official government road dataset name
 *    3. OSM `name` / `name:en`
 *    4. OSM localized names (Hindi, Telugu, Tamil, Marathi, etc.)
 *    5. Overture road name
 *    6. Verified route reference (`ref`, e.g. NH-44, SH-1)
 * 3. Strict Zero-Fabrication Invariant: Never invent names from coordinates, IDs,
 *    landmarks, or city names. Fall back cleanly to "Unnamed Road"
 * 4. Record comprehensive provenance:
 *    source_name, resolved_name, name_source, name_source_id, name_language, name_confidence
 * 5. Compute whole-network road name coverage audit statistics
 */

export interface ResolvedRoadName {
  name: string;                     // e.g. "Outer Ring Road" or "Unnamed Road"
  source_name?: string | undefined; // Raw name from source
  resolved_name: string;            // Cleaned authoritative display name
  normalized_name: string;          // Lowercase, trimmed, NFKC normalized for indexing
  is_named: boolean;                // True if authoritative name was present
  name_source: 'GOOGLE' | 'GOVERNMENT' | 'OSM' | 'OVERTURE' | 'ROUTE_REF' | 'NONE';
  name_source_id?: string | undefined;
  name_language?: string | undefined; // e.g. 'en', 'hi', 'te', 'ta'
  language?: string | undefined;      // Backward compatible alias
  name_confidence: number;          // 0.0 to 1.0
  source_field?: string | undefined;// e.g. 'google_name', 'official_name', 'name'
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
   * Section 44 Priority Hierarchy:
   * 1. Google (authorized) -> 2. Government -> 3. OSM name -> 4. OSM localized -> 5. Overture -> 6. Ref
   */
  private static readonly NAME_FIELD_HIERARCHY: Array<{
    field: string;
    source: 'GOOGLE' | 'GOVERNMENT' | 'OSM' | 'OVERTURE' | 'ROUTE_REF';
    lang?: string;
    confidence: number;
  }> = [
    // 1. Authorized Google source where configured/permitted
    { field: 'google_name', source: 'GOOGLE', lang: 'en', confidence: 0.98 },
    { field: 'google_place_name', source: 'GOOGLE', lang: 'en', confidence: 0.98 },
    { field: 'google_road_name', source: 'GOOGLE', lang: 'en', confidence: 0.98 },

    // 2. Official government road dataset name
    { field: 'official_name', source: 'GOVERNMENT', lang: 'official', confidence: 0.95 },
    { field: 'gov_road_name', source: 'GOVERNMENT', lang: 'official', confidence: 0.95 },
    { field: 'pwd_name', source: 'GOVERNMENT', lang: 'official', confidence: 0.95 },

    // 3. OSM Primary name (tags.name)
    { field: 'name', source: 'OSM', confidence: 0.92 },
    { field: 'road_name', source: 'OSM', confidence: 0.92 },

    // 4. OSM localized names (Indian official languages + English)
    { field: 'name:en', source: 'OSM', lang: 'en', confidence: 0.90 },
    { field: 'int_name', source: 'OSM', lang: 'en', confidence: 0.89 },
    { field: 'name:hi', source: 'OSM', lang: 'hi', confidence: 0.88 },
    { field: 'name:te', source: 'OSM', lang: 'te', confidence: 0.88 },
    { field: 'name:ta', source: 'OSM', lang: 'ta', confidence: 0.88 },
    { field: 'name:kn', source: 'OSM', lang: 'kn', confidence: 0.88 },
    { field: 'name:mr', source: 'OSM', lang: 'mr', confidence: 0.88 },
    { field: 'name:gu', source: 'OSM', lang: 'gu', confidence: 0.88 },
    { field: 'name:bn', source: 'OSM', lang: 'bn', confidence: 0.88 },
    { field: 'name:ml', source: 'OSM', lang: 'ml', confidence: 0.88 },
    { field: 'name:pa', source: 'OSM', lang: 'pa', confidence: 0.88 },
    { field: 'name:or', source: 'OSM', lang: 'or', confidence: 0.88 },

    // 5. Overture road names
    { field: 'names.primary', source: 'OVERTURE', confidence: 0.85 },
    { field: 'names.common', source: 'OVERTURE', confidence: 0.85 },
    { field: 'names.official', source: 'OVERTURE', confidence: 0.85 },

    // 6. Verified route reference (e.g. NH-44, SH-1, ORR)
    { field: 'ref', source: 'ROUTE_REF', lang: 'official', confidence: 0.80 },
    { field: 'alt_name', source: 'OSM', confidence: 0.75 },
    { field: 'loc_name', source: 'OSM', confidence: 0.70 }
  ];

  /**
   * Check whether Google Maps Platform Provider is configured
   */
  public static isGoogleProviderConfigured(): boolean {
    const key = process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY;
    return typeof key === 'string' && key.trim().length > 0;
  }

  /**
   * Generic name cleaner:
   * Strips generic machine placeholders like "Corridor (edge_123)" or "Municipal Corridor"
   */
  public static isSyntheticOrPlaceholder(name: string): boolean {
    if (!name) return true;
    const trimmed = name.trim();
    if (trimmed.length === 0) return true;
    const lower = trimmed.toLowerCase();

    // Check placeholder patterns
    if (lower === 'unnamed' || lower === 'unnamed road' || lower === 'road name unavailable') return true;
    if (lower === 'municipal corridor' || lower === 'corridor' || lower.startsWith('corridor (')) return true;
    if (lower.startsWith('edge_') || lower.startsWith('way_') || lower.startsWith('road_')) return true;
    if (/^[0-9]+$/.test(lower)) return true; // Just a raw numeric ID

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
        source_name: undefined,
        resolved_name: fallbackText,
        normalized_name: RoadNameResolver.normalizeName(fallbackText),
        is_named: false,
        name_source: 'NONE',
        name_confidence: 0.0,
        source_field: 'fallback'
      };
    }

    const props = (tagsOrProperties.properties || tagsOrProperties.tags)
      ? { ...tagsOrProperties, ...(tagsOrProperties.properties || {}), ...(tagsOrProperties.tags || {}) }
      : tagsOrProperties;

    const sourceId = props.google_place_id || props.osm_id || props.id;

    // 1. Traverse prioritized field hierarchy
    for (const entry of RoadNameResolver.NAME_FIELD_HIERARCHY) {
      const val = RoadNameResolver.getNestedProperty(props, entry.field);
      if (typeof val === 'string' && val.trim().length > 0) {
        if (!RoadNameResolver.isSyntheticOrPlaceholder(val)) {
          const cleanedName = RoadNameResolver.cleanDisplayName(val);
          const lang = entry.lang || (entry.field.includes(':') ? entry.field.split(':')[1] : undefined);
          return {
            name: cleanedName,
            source_name: val,
            resolved_name: cleanedName,
            normalized_name: RoadNameResolver.normalizeName(cleanedName),
            is_named: true,
            name_source: entry.source,
            name_source_id: sourceId ? String(sourceId) : undefined,
            name_language: lang,
            language: lang,
            name_confidence: entry.confidence,
            source_field: entry.field
          };
        }
      }
    }

    // 2. Check direct 'name' or 'road_name' properties
    const directName = props.name || props.road_name;
    if (typeof directName === 'string' && directName.trim().length > 0) {
      if (!RoadNameResolver.isSyntheticOrPlaceholder(directName)) {
        const cleanedName = RoadNameResolver.cleanDisplayName(directName);
        const directLang = props.road_name_language || 'en';
        const declaredSource = props.name_source || props.road_name_source;
        const resolvedSource: 'GOOGLE' | 'GOVERNMENT' | 'OSM' | 'OVERTURE' | 'ROUTE_REF' =
          declaredSource === 'GOOGLE' ? 'GOOGLE' :
          declaredSource === 'GOVERNMENT' ? 'GOVERNMENT' :
          declaredSource === 'OVERTURE' ? 'OVERTURE' :
          declaredSource === 'ROUTE_REF' ? 'ROUTE_REF' :
          (String(props.id || '').startsWith('ovt_') ? 'OVERTURE' : 'OSM');

        return {
          name: cleanedName,
          source_name: directName,
          resolved_name: cleanedName,
          normalized_name: RoadNameResolver.normalizeName(cleanedName),
          is_named: true,
          name_source: resolvedSource,
          name_source_id: sourceId ? String(sourceId) : undefined,
          name_language: directLang,
          language: directLang,
          name_confidence: typeof props.name_confidence === 'number' ? props.name_confidence : 0.88,
          source_field: props.road_name ? 'road_name' : 'name'
        };
      }
    }

    // 3. Fallback to Unnamed Road (Strict zero fabrication: never invent names from coords or class)
    return {
      name: fallbackText,
      source_name: undefined,
      resolved_name: fallbackText,
      normalized_name: RoadNameResolver.normalizeName(fallbackText),
      is_named: false,
      name_source: 'NONE',
      name_source_id: sourceId ? String(sourceId) : undefined,
      name_confidence: 0.0,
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
