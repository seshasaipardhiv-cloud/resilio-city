/**
 * Resilio City Resilience Engine — Stage R12
 * Spatial Normalization & Alignment Engine
 *
 * Enforces:
 * - Strict coordinate range validation.
 * - City and municipal bounding box containment verification.
 * - Road corridor proximity matching without arbitrary snapping.
 * - Assignment of UNMAPPED_OBSERVATION when matching fails.
 * - Precise Flood MRF lattice cell coordinate association.
 */

import { SpatialMappingDetails, GeographicCoverageArea } from './municipal_data_types.js';

export interface SpatialAlignmentResult {
  success: boolean;
  city_id: string;
  city_name: string;
  latitude: number;
  longitude: number;
  mapping: SpatialMappingDetails;
  error?: string;
}

export interface KnownRoadAsset {
  road_id: string;
  road_name: string;
  city_id: string;
  center_lat: number;
  center_lon: number;
}

export class MunicipalSpatialAlignment {
  public static readonly CANONICAL_MUNICIPAL_BOUNDS: Record<string, GeographicCoverageArea> = {
    techno_hyderabad: {
      city_id: 'techno_hyderabad',
      city_name: 'Hyderabad Metropolitan Area',
      bounding_box: [17.15, 78.20, 17.65, 78.70]
    },
    mumbai: {
      city_id: 'mumbai',
      city_name: 'Mumbai Metropolitan Region',
      bounding_box: [18.85, 72.75, 19.35, 73.15]
    },
    chennai: {
      city_id: 'chennai',
      city_name: 'Chennai Metropolitan Area',
      bounding_box: [12.85, 80.05, 13.30, 80.35]
    },
    bengaluru: {
      city_id: 'bengaluru',
      city_name: 'Bengaluru Bruhat Mahanagara Palike',
      bounding_box: [12.75, 77.40, 13.20, 77.85]
    },
    puri_bhubaneswar: {
      city_id: 'puri_bhubaneswar',
      city_name: 'Puri / Bhubaneswar Coastal Corridor',
      bounding_box: [19.70, 85.70, 20.45, 86.05]
    },
    delhi: {
      city_id: 'delhi',
      city_name: 'National Capital Territory of Delhi',
      bounding_box: [28.40, 76.85, 28.90, 77.40]
    },
    himachal_mandi: {
      city_id: 'himachal_mandi',
      city_name: 'Himachal Pradesh Mandi-Kullu Valley',
      bounding_box: [31.50, 76.90, 32.15, 77.30]
    }
  };

  public static readonly CANONICAL_CORRIDORS: KnownRoadAsset[] = [
    { road_id: 'HYD_RD_TOLICHOWKI_01', road_name: 'Tolichowki Main Road', city_id: 'techno_hyderabad', center_lat: 17.4012, center_lon: 78.4125 },
    { road_id: 'HYD_RD_SHAIKPET_02', road_name: 'Shaikpet Flyover Corridor', city_id: 'techno_hyderabad', center_lat: 17.4145, center_lon: 78.3980 },
    { road_id: 'MUM_RD_BANDRA_01', road_name: 'S.V. Road Bandra West', city_id: 'mumbai', center_lat: 19.0596, center_lon: 72.8397 },
    { road_id: 'MUM_RD_ANDHERI_SUBWAY_02', road_name: 'Andheri Subway Underpass', city_id: 'mumbai', center_lat: 19.1197, center_lon: 72.8464 },
    { road_id: 'CHN_RD_OMR_KARAPAKKAM_01', road_name: 'Old Mahabalipuram Road (OMR)', city_id: 'chennai', center_lat: 12.9150, center_lon: 80.2280 },
    { road_id: 'CHN_RD_VELACHERY_02', road_name: 'Velachery Main Road', city_id: 'chennai', center_lat: 12.9780, center_lon: 80.2190 },
    { road_id: 'BLR_RD_BELLANDUR_ORR_01', road_name: 'Outer Ring Road (ORR) Bellandur', city_id: 'bengaluru', center_lat: 12.9290, center_lon: 77.6740 },
    { road_id: 'DEL_RD_ITO_YAMUNA_01', road_name: 'Vikas Marg ITO Yamuna Bridge', city_id: 'delhi', center_lat: 28.6300, center_lon: 77.2510 }
  ];

  /**
   * Calculate Haversine distance in meters between two lat/lon pairs.
   */
  public static haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // Earth radius in meters
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Align incoming latitude and longitude to municipal boundary and infrastructure assets.
   */
  public static align(lat: number, lon: number, hintCityId?: string): SpatialAlignmentResult {
    // 1. Validate physical coordinate range
    if (typeof lat !== 'number' || typeof lon !== 'number' || isNaN(lat) || isNaN(lon)) {
      return {
        success: false,
        city_id: hintCityId || 'UNKNOWN',
        city_name: 'Unknown',
        latitude: lat,
        longitude: lon,
        mapping: { mapping_status: 'UNMAPPED_OBSERVATION' },
        error: 'COORDINATE_IS_NOT_A_VALID_NUMBER'
      };
    }

    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return {
        success: false,
        city_id: hintCityId || 'UNKNOWN',
        city_name: 'Unknown',
        latitude: lat,
        longitude: lon,
        mapping: { mapping_status: 'UNMAPPED_OBSERVATION' },
        error: `COORDINATE_OUT_OF_GLOBAL_BOUNDS: (${lat}, ${lon}) exceeds valid WGS84 range.`
      };
    }

    // 2. Identify municipal boundary containment
    let matchedCity: GeographicCoverageArea | null = null;

    if (hintCityId && this.CANONICAL_MUNICIPAL_BOUNDS[hintCityId]) {
      const candidate = this.CANONICAL_MUNICIPAL_BOUNDS[hintCityId];
      const [minLat, minLon, maxLat, maxLon] = candidate.bounding_box;
      if (lat >= minLat && lat <= maxLat && lon >= minLon && lon <= maxLon) {
        matchedCity = candidate;
      }
    }

    if (!matchedCity) {
      for (const city of Object.values(this.CANONICAL_MUNICIPAL_BOUNDS)) {
        const [minLat, minLon, maxLat, maxLon] = city.bounding_box;
        if (lat >= minLat && lat <= maxLat && lon >= minLon && lon <= maxLon) {
          matchedCity = city;
          break;
        }
      }
    }

    if (!matchedCity) {
      return {
        success: false,
        city_id: hintCityId || 'OUTSIDE_MUNICIPAL_JURISDICTION',
        city_name: 'Outside Monitored Municipalities',
        latitude: lat,
        longitude: lon,
        mapping: { mapping_status: 'UNMAPPED_OBSERVATION' },
        error: `SPATIAL_CONTAINMENT_FAILED: Point (${lat}, ${lon}) does not fall inside any monitored municipal boundary.`
      };
    }

    // 3. Match to nearest known road corridor (within 50m radius)
    let closestRoad: KnownRoadAsset | null = null;
    let minRoadDist = Infinity;

    for (const road of this.CANONICAL_CORRIDORS) {
      if (road.city_id === matchedCity.city_id) {
        const dist = this.haversineDistanceMeters(lat, lon, road.center_lat, road.center_lon);
        if (dist < minRoadDist) {
          minRoadDist = dist;
          closestRoad = road;
        }
      }
    }

    const mapping: SpatialMappingDetails = {
      mapping_status: 'MAPPED'
    };

    if (closestRoad && minRoadDist <= 100) {
      mapping.mapped_road_id = closestRoad.road_id;
      mapping.mapped_asset_id = closestRoad.road_name;
      mapping.distance_to_asset_m = Math.round(minRoadDist * 10) / 10;
    } else {
      // Unmapped road asset — preserve original coordinates without arbitrary snapping
      mapping.mapping_status = 'UNMAPPED_OBSERVATION';
    }

    // 4. Calculate Flood MRF lattice cell index (5x5 grid across bounding box)
    const [minLat, minLon, maxLat, maxLon] = matchedCity.bounding_box;
    const r = Math.min(4, Math.max(0, Math.floor(((maxLat - lat) / (maxLat - minLat)) * 5)));
    const c = Math.min(4, Math.max(0, Math.floor(((lon - minLon) / (maxLon - minLon)) * 5)));
    mapping.mapped_cell_id = `CELL_${matchedCity.city_id}_R${r}_C${c}`;

    return {
      success: true,
      city_id: matchedCity.city_id,
      city_name: matchedCity.city_name,
      latitude: lat,
      longitude: lon,
      mapping
    };
  }
}
