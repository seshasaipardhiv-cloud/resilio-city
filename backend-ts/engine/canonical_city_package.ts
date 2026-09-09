import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { RoadClassDistribution } from './road_policy.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');

export type CanonicalBoundarySourceType =
  | 'OFFICIAL_GOVERNMENT_SURVEY'
  | 'VERIFIED_GOOGLE_GEOGRAPHIC'
  | 'DATAMEET_OFFICIAL_WARDS'
  | 'OTHER_GOVERNMENT_BACKED'
  | 'OSM_ADMIN_RELATION'
  | 'DOCUMENTED_FALLBACK';

export type CanonicalValidationStatus =
  | 'READY'
  | 'VERIFIED'
  | 'ACCEPTABLE'
  | 'PARTIAL'
  | 'REVIEW_REQUIRED'
  | 'FAILED'
  | 'INVALID';

export type CanonicalRoadCoverageStatus =
  | 'COMPLETE'
  | 'PARTIAL'
  | 'TRUNCATED'
  | 'BBOX_MISMATCH'
  | 'INVALID';

export interface CanonicalBoundaryRecord {
  source_type: CanonicalBoundarySourceType;
  source: string;
  source_url?: string | undefined;
  source_id: string | number;
  admin_level: string | number;
  geometry_type: string;
  area_km2: number;
  bbox: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
  sha256: string;
  retrieved_at: string;
  validation_status: CanonicalValidationStatus;
  independent_verification_source?: string | undefined;
  verification_area_km2?: number | undefined;
  area_discrepancy_pct?: number | undefined;
}

export interface CanonicalRoadsRecord {
  source_type: string;
  source: string;
  snapshot_version: string;
  feature_count: number;
  node_count: number;
  inside_count: number;
  crossing_count: number;
  outside_count: number;
  coverage_status: CanonicalRoadCoverageStatus;
  grid_cells_total?: number | undefined;
  grid_cells_covered?: number | undefined;
  grid_coverage_pct?: number | undefined;
  source_feature_count?: number | undefined;
  eligible_feature_count?: number | undefined;
  excluded_by_class_count?: number | undefined;
  excluded_by_geometry_count?: number | undefined;
  road_class_distribution?: RoadClassDistribution | undefined;
  coverage_classification?: 'COMPLETE' | 'PARTIAL' | 'TRUNCATED' | 'CENTRAL_ONLY' | undefined;
  named_road_count?: number | undefined;
  unnamed_road_count?: number | undefined;
  name_coverage_pct?: number | undefined;
  recommended_budget?: any | undefined;
}

export interface CanonicalRuntimeRecord {
  display_snapshot: string;
  simulation_snapshot: string;
  package_version: string;
  provisioned_at: string;
}

export interface CanonicalCityRecord {
  city_id: string;
  official_name: string;
  entity_name: string;
  entity_type: string; // e.g. Municipal Corporation, Municipality, Municipal Council, Nagar Palika, Nagar Parishad, ULB
  municipality_name: string;
  municipality_type: string;
  state: string;
  country: string;

  // Root manifest fields (Section 30 requirement)
  boundary_source: string;
  boundary_source_id: string | number;
  boundary_hash: string;
  boundary_area: number;
  road_source: string;
  road_snapshot_version: string;
  road_feature_count: number;
  inside_count: number;
  crossing_count: number;
  outside_count: number;
  validation_status: CanonicalValidationStatus;
  provisioning_timestamp: string;

  // Detailed structured sub-records (Section 5 requirement)
  boundary: CanonicalBoundaryRecord;
  roads: CanonicalRoadsRecord;
  runtime: CanonicalRuntimeRecord;

  // Presentation metadata
  theme?: string | undefined;
  emoji?: string | undefined;
  subtitle?: string | undefined;
  fit_bounds?: [[number, number], [number, number]] | undefined;
  center_lat?: number | undefined;
  center_lon?: number | undefined;
}

export type CityPackage = CanonicalCityRecord;

export class CityPackageService {
  private static packageCache = new Map<string, CanonicalCityRecord>();

  public static getPackageStorageDir(): string {
    const candidates = [
      path.join(APP_ROOT, 'city_packages'),
      path.join(process.cwd(), 'city_packages'),
      path.join(process.cwd(), 'backend-ts', 'city_packages'),
    ];
    for (const dir of candidates) {
      if (fs.existsSync(dir)) return dir;
    }
    const defaultDir = candidates[0]!;
    try {
      fs.mkdirSync(defaultDir, { recursive: true });
    } catch {
      // ignore
    }
    return defaultDir;
  }

  public static getPackageDir(cityId: string): string {
    const base = this.getPackageStorageDir();
    const cityDir = path.join(base, cityId);
    if (!fs.existsSync(cityDir)) {
      fs.mkdirSync(cityDir, { recursive: true });
    }
    return cityDir;
  }

  public static getPackageManifestPath(cityId: string): string {
    return path.join(this.getPackageDir(cityId), 'city_package.json');
  }

  public static saveCityPackage(pkg: CanonicalCityRecord): void {
    const filePath = this.getPackageManifestPath(pkg.city_id);
    fs.writeFileSync(filePath, JSON.stringify(pkg, null, 2), 'utf-8');
    this.packageCache.set(pkg.city_id, pkg);
  }

  public static getCityPackage(cityId: string): CanonicalCityRecord | null {
    if (this.packageCache.has(cityId)) {
      return this.packageCache.get(cityId)!;
    }
    const filePath = this.getPackageManifestPath(cityId);
    if (fs.existsSync(filePath)) {
      try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const pkg = JSON.parse(raw) as CanonicalCityRecord;
        this.packageCache.set(cityId, pkg);
        return pkg;
      } catch (err: any) {
        console.warn(`[CityPackageService] Failed to read package for ${cityId}: ${err.message}`);
      }
    }
    return null;
  }

  public static loadCityPackage(cityId: string): CanonicalCityRecord | null {
    return this.getCityPackage(cityId);
  }

  public static getAllCityPackages(): CanonicalCityRecord[] {
    const base = this.getPackageStorageDir();
    if (!fs.existsSync(base)) return [];
    const entries = fs.readdirSync(base, { withFileTypes: true });
    const packages: CanonicalCityRecord[] = [];
    for (const ent of entries) {
      if (ent.isDirectory()) {
        const pkg = this.getCityPackage(ent.name);
        if (pkg) packages.push(pkg);
      }
    }
    return packages;
  }

  public static hasCityPackage(cityId: string): boolean {
    return fs.existsSync(this.getPackageManifestPath(cityId));
  }
}
