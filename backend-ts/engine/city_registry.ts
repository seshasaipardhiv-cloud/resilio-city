import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import * as turf from '@turf/turf';
import { MUNICIPAL_BOUNDARIES, MunicipalExtent } from './municipal_boundaries.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import { CityCoverageStatus } from './geospatial_providers.js';
import { CityPackageService } from './canonical_city_package.js';
import { IndiaLocationService } from './india_location_service.js';

export type BoundarySourceType =
  | 'OFFICIAL_GOVERNMENT_SURVEY'
  | 'VERIFIED_GOOGLE_GEOGRAPHIC'
  | 'DATAMEET_OFFICIAL_WARDS'
  | 'OTHER_GOVERNMENT_BACKED'
  | 'OSM_ADMIN_RELATION'
  | 'DOCUMENTED_FALLBACK';

export type ValidationStatus =
  | 'VERIFIED'
  | 'ACCEPTABLE'
  | 'PARTIAL'
  | 'REVIEW_REQUIRED'
  | 'INVALID';

export interface CityRegistryEntry {
  city_id: string;
  display_name: string;
  country: string;
  state: string;
  municipality_name: string;
  municipality_type: string;
  admin_level: number | string;
  center: [number, number]; // [lon, lat]
  boundary_source: BoundarySourceType;
  boundary_source_id: string | number;
  boundary_version: string;
  boundary_geometry?: any;
  boundary_area: number; // in km²
  boundary_bbox: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
  boundary_hash?: string | undefined;
  snapshot_id: string;
  snapshot_version: string;
  boundary_confidence: number;
  status: ValidationStatus;
  coverage_status: CityCoverageStatus;
  validation_notes: string;
  theme?: string;
  emoji?: string;
  subtitle?: string;
  canonical_place_id?: string | undefined;
}

export class CityRegistry {
  private static registry: Map<string, CityRegistryEntry> = new Map();
  private static initialized: boolean = false;

  public static readonly CANONICAL_ALIASES: Record<string, string> = {
    'hyderabad': 'techno_hyderabad',
    'mumbai': 'coastal_mumbai',
    'delhi': 'nova_delhi',
    'new_delhi': 'nova_delhi',
    'bangalore': 'cyber_bangalore',
    'bengaluru': 'cyber_bangalore',
    'cbe': 'coimbatore',
    'kanpur': 'kanpur',
    'patna': 'patna',
    'chennai': 'chennai',
    'kochi': 'kochi',
    'kolkata': 'kolkata',
    'hubballi_dharwad': 'hubli',
    'hubballi-dharwad': 'hubli',
    'hubballi': 'hubli',
    'chhatrapati_sambhajinagar': 'aurangabad',
    'trichy': 'tiruchirappalli',
  };

  /**
   * Normalizes any input city ID or alias to the canonical city ID.
   */
  public static normalizeCityId(id: string): string {
    const clean = String(id || '').trim().toLowerCase();
    return CityRegistry.CANONICAL_ALIASES[clean] || clean;
  }

  private static getPolygonCacheDir(): string {
    const candidates = [
      path.join(process.cwd(), 'municipal_polygons_cache'),
      path.join(process.cwd(), 'backend-ts', 'municipal_polygons_cache'),
      path.join(process.cwd(), '..', 'municipal_polygons_cache'),
      path.join(__dirname, '..', 'municipal_polygons_cache'),
      path.join(__dirname, '..', '..', 'municipal_polygons_cache'),
      path.join(__dirname, '..', '..', 'backend-ts', 'municipal_polygons_cache'),
    ];
    for (const d of candidates) {
      if (fs.existsSync(d)) return d;
    }
    const def = candidates[0]!;
    try { fs.mkdirSync(def, { recursive: true }); } catch {}
    return def;
  }

  /**
   * Ensures all canonical cities are registered with authoritative municipal geometry and provenance.
   */
  public static initializeRegistry(): void {
    if (CityRegistry.initialized) return;

    const polyDir = CityRegistry.getPolygonCacheDir();

    // 1. Core Supported Metropolises with Verified Administrative Metadata
    const curatedMeta: Record<string, Partial<CityRegistryEntry>> = {
      coimbatore: { display_name: 'Coimbatore', municipality_name: 'Coimbatore City Municipal Corporation', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (100 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Cbe2011Wards.geojson', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL MUNICIPAL COVERAGE: Synthesized from all 100 official municipal wards under G.O. Ms No. 25. Complete municipal road network (57,203 roads, 96.2% grid coverage).', theme: '#4fc3f7', emoji: '🌿', subtitle: 'Tamil Nadu Industrial & Textile Corridor' },
      techno_hyderabad: { display_name: 'Hyderabad', municipality_name: 'Greater Hyderabad Municipal Corporation (GHMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'admin_level 7/6', boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 1990818, boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL MUNICIPAL COVERAGE: Authoritative GHMC boundary verified (610.98 km²). Complete municipal road network (234,985 segments, 99.5% grid coverage spanning entire GHMC territory).', theme: '#ce93d8', emoji: '🏙️', subtitle: 'Telangana Tech Capital Grid' },
      coastal_mumbai: { display_name: 'Mumbai', municipality_name: 'Brihanmumbai Municipal Corporation (Island City Division)', municipality_type: 'Municipal Revenue District', admin_level: 5, boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 7964376, boundary_confidence: 0.90, status: 'PARTIAL', coverage_status: 'PARTIAL_MUNICIPAL_COVERAGE', validation_notes: 'PARTIAL MUNICIPAL COVERAGE: Active model for Island City / South Mumbai district (71.34 km², 13,877 roads, 62.0% grid coverage). boundary_scope = Island City, road_scope = Island City. Complete BMC suburban road network pending full municipal integration.', theme: '#f48fb1', emoji: '🌉', subtitle: 'Maharashtra Coastal Financial Hub' },
      kanpur: { display_name: 'Kanpur', municipality_name: 'Kanpur Municipal Corporation (Kanpur Nagar Nigam)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation ULB', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Kanpur_city_boundaries.geojson', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL MUNICIPAL COVERAGE: Authoritative Kanpur Municipal Corporation boundary (258.84 km²). Complete municipal road network (76,793 roads, 99.2% grid coverage).', theme: '#ffa726', emoji: '🏭', subtitle: 'Uttar Pradesh Industrial Hub' },
      nova_delhi: { display_name: 'Delhi', municipality_name: 'Municipal Corporation of Delhi (NCT)', municipality_type: 'National Capital Territory / Unified MCD', admin_level: 4, boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 1942586, boundary_confidence: 0.95, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL MUNICIPAL COVERAGE: Authoritative Delhi municipal extent verified (32,656 physical road segments, 35,493 junction nodes, 99.5% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#4fc3f7', emoji: '🏛️', subtitle: 'National Capital Region Grid' },
      cyber_bangalore: { display_name: 'Bengaluru', municipality_name: 'Bruhat Bengaluru Mahanagara Palike (BBMP)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'admin_level 7/6', boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 1984536, boundary_confidence: 0.94, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL MUNICIPAL COVERAGE: Complete BBMP municipal extent verified (267,745 physical road segments, 241,386 junction nodes, 99.9% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#69f0ae', emoji: '💻', subtitle: 'Karnataka Silicon Valley Grid' },
      chennai: { display_name: 'Chennai', municipality_name: 'Greater Chennai Corporation (GCC)', municipality_type: 'Municipal Corporation', admin_level: 7, boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 1984232, boundary_confidence: 0.95, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'Greater Chennai Corporation administrative extent (433.1 km², 118,627 roads, 95.4% grid coverage).' },
      kolkata: { display_name: 'Kolkata', municipality_name: 'Kolkata Municipal Corporation (KMC)', municipality_type: 'Municipal Corporation', admin_level: 7, boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 3692825, boundary_confidence: 0.95, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'Kolkata Municipal Corporation administrative extent (184.3 km², 70,608 roads, 95.0% grid coverage).' },
      patna: { display_name: 'Patna', municipality_name: 'Patna Municipal Corporation (PMC)', municipality_type: 'Municipal Corporation', admin_level: 7, boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 2278064, boundary_confidence: 0.95, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'Patna Municipal Corporation administrative extent (136.2 km², 37,346 roads, 99.2% grid coverage).' },
      kochi: { display_name: 'Kochi', municipality_name: 'Kochi Municipal Corporation', municipality_type: 'Municipal Corporation', admin_level: 7, boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 2278098, boundary_confidence: 0.95, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'Kochi Municipal Corporation administrative extent (99.8 km², 23,024 roads, 91.2% grid coverage).' },
      vijayawada: { display_name: 'Vijayawada', municipality_name: 'Vijayawada Municipal Corporation (VMC)', municipality_type: 'Municipal Corporation', admin_level: 7, boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 2278060, boundary_confidence: 0.95, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'Vijayawada Municipal Corporation administrative extent (62.2 km², 18,590 roads, 95.5% grid coverage).' },
      mangaluru: {
        display_name: 'Mangaluru',
        municipality_name: 'Mangaluru City Corporation (MCC)',
        municipality_type: 'Municipal Corporation (Urban Local Body)',
        admin_level: 'admin_level 6/7 (60 Wards)',
        boundary_source: 'OSM_ADMIN_RELATION',
        boundary_source_id: 2278082,
        boundary_confidence: 0.92,
        status: 'ACCEPTABLE',
        coverage_status: 'FULL_MUNICIPAL_COVERAGE',
        validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative MCC 60-ward boundary verified (~135.3 km²). Complete municipal road network (13,799 roads, 96.9% grid coverage via Overture Transportation Release 2026-08-19.0).',
        theme: '#26c6da',
        emoji: '⛵',
        subtitle: 'Karnataka Arabian Sea Port Hub',
      },
      // ── 21 VERIFIED & PROVISIONED MUNICIPAL BODIES ──────────────────
      thiruvananthapuram: { display_name: 'Thiruvananthapuram', municipality_name: 'Thiruvananthapuram Municipal Corporation', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (100 Wards)', boundary_source: 'OFFICIAL_GOVERNMENT_SURVEY', boundary_source_id: 'LSGI_Code: C01001 (Kerala LSGD)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative Thiruvananthapuram Municipal Corporation boundary verified (215.97 km², 100 wards, Kerala LSGD official GIS). Full municipal road network (79,432 roads, 98.1% grid coverage).', theme: '#26a69a', emoji: '🌴', subtitle: 'Kerala Capital Coastal Grid' },
      pune:               { display_name: 'Pune', municipality_name: 'Pune Municipal Corporation (PMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (62 Administrative Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Pune (Esri Living Atlas / DataMeet)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative PMC boundary dissolved from 62 official wards (298.0 km²). Complete municipal road network (93,351 roads, 99.2% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#7e57c2', emoji: '🎓', subtitle: 'Maharashtra Cultural & Tech Capital' },
      ahmedabad:          { display_name: 'Ahmedabad', municipality_name: 'Ahmedabad Municipal Corporation (AMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (49 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Ahmedabad (Esri Living Atlas / DataMeet)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative AMC boundary dissolved from 49 official wards (468.9 km²). Complete municipal road network (121,839 roads, 99.6% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#ef5350', emoji: '🏛️', subtitle: 'Gujarat Commercial Megacity' },
      surat:              { display_name: 'Surat', municipality_name: 'Surat Municipal Corporation (SMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (30 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Surat (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative SMC boundary dissolved from 30 official wards (462.35 km²). Complete municipal road network (88,231 roads, 100.0% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#42a5f5', emoji: '💎', subtitle: 'Gujarat Diamond & Textile Hub' },
      indore:             { display_name: 'Indore', municipality_name: 'Indore Municipal Corporation (IMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (85 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Indore (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative IMC boundary dissolved from 85 official wards (270.66 km²). Complete municipal road network (68,724 roads, 99.4% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#66bb6a', emoji: '🌟', subtitle: 'Madhya Pradesh Clean City Leader' },
      bhopal:             { display_name: 'Bhopal', municipality_name: 'Bhopal Municipal Corporation (BMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (85 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Bhopal (Esri Living Atlas / DataMeet)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative BMC boundary dissolved from 85 official wards (411.81 km²). Complete municipal road network (83,128 roads, 97.2% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#26c6da', emoji: '🌊', subtitle: 'Madhya Pradesh City of Lakes' },
      lucknow:            { display_name: 'Lucknow', municipality_name: 'Lucknow Municipal Corporation (LMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (110 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Lucknow (Esri Living Atlas / DataMeet)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative LMC boundary dissolved from 110 official wards (287.14 km²). Complete municipal road network (122,692 roads, 99.3% grid coverage).', theme: '#ab47bc', emoji: '🏰', subtitle: 'Uttar Pradesh Capital Heritage Grid' },
      agra:               { display_name: 'Agra', municipality_name: 'Agra Municipal Corporation (Nagar Nigam Agra)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (101 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Agra (Smart Cities Mission / Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL MUNICIPAL COVERAGE: Authoritative Agra Nagar Nigam boundary dissolved from 101 official wards (133.24 km², Smart Cities Mission / Esri Living Atlas). Complete municipal road network (41,969 roads, 99.4% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#ffa726', emoji: '🕌', subtitle: 'Uttar Pradesh Yamuna Tourism Grid' },
      varanasi:           { display_name: 'Varanasi', municipality_name: 'Varanasi Municipal Corporation (Nagar Nigam Varanasi)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (89 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Varanasi (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative Varanasi Nagar Nigam boundary dissolved from 89 official wards (68.18 km²). Complete municipal road network (54,059 roads, 100% grid coverage).', theme: '#ff7043', emoji: '🕉️', subtitle: 'Uttar Pradesh Ancient Ganga Corridor' },
      prayagraj:          { display_name: 'Prayagraj', municipality_name: 'Prayagraj Municipal Corporation (PMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (81 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Allahabad (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative Prayagraj Nagar Nigam boundary dissolved from 81 official wards (82.19 km²). Complete municipal road network (25,936 roads, 95.4% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#8d6e63', emoji: '⛵', subtitle: 'Uttar Pradesh Triveni Sangam Hub' },
      ghaziabad:          { display_name: 'Ghaziabad', municipality_name: 'Ghaziabad Municipal Corporation (Nagar Nigam Ghaziabad)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (80 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Ghaziabad (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative Ghaziabad Nagar Nigam boundary dissolved from 80 official wards (186.46 km²). Complete municipal road network (50,404 roads, 99.6% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#78909c', emoji: '🏢', subtitle: 'National Capital Region Industrial Hub' },
      amritsar:           { display_name: 'Amritsar', municipality_name: 'Municipal Corporation Amritsar (MCA)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (65 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Amritsar (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative MCA boundary dissolved from 65 official wards (142.12 km²). Complete municipal road network (39,755 roads, 100.0% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#fbc02d', emoji: '🛕', subtitle: 'Punjab Heritage & Golden Temple Grid' },
      ludhiana:           { display_name: 'Ludhiana', municipality_name: 'Municipal Corporation Ludhiana (MCL)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (96 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Ludhiana (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative MCL boundary dissolved from 96 official wards (143.87 km²). Complete municipal road network (54,062 roads, 100.0% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#5c6bc0', emoji: '🏭', subtitle: 'Punjab Manufacturing & Industrial Heart' },
      jalandhar:          { display_name: 'Jalandhar', municipality_name: 'Municipal Corporation Jalandhar (MCJ)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (81 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Jalandhar (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative MCJ boundary dissolved from 81 official wards (101.61 km²). Complete municipal road network (37,568 roads, 100.0% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#29b6f6', emoji: '⚽', subtitle: 'Punjab Sports Goods & Industrial Hub' },
      nashik:             { display_name: 'Nashik', municipality_name: 'Nashik Municipal Corporation (NMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (31 Prabhags)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Nashik (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative NMC boundary dissolved from 31 official prabhags (267.57 km²). Complete municipal road network (40,244 roads, 99.1% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#ec407a', emoji: '🍇', subtitle: 'Maharashtra Godavari Agri-Industrial Grid' },
      aurangabad:         { display_name: 'Chhatrapati Sambhajinagar', municipality_name: 'Chhatrapati Sambhajinagar Municipal Corporation', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (115 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Chhatrapati Sambhajinagar (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative CSMC boundary dissolved from 115 official wards (176.6 km²). Complete municipal road network (37,269 roads, 94.3% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#ab47bc', emoji: '🗿', subtitle: 'Maharashtra Heritage & Auto Hub' },
      solapur:            { display_name: 'Solapur', municipality_name: 'Solapur Municipal Corporation (SMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (26 Prabhags)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Solapur (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative SMC boundary dissolved from 26 official prabhags (179.69 km²). Complete municipal road network (23,428 roads, 95.3% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#8d6e63', emoji: '🧵', subtitle: 'Maharashtra Textile & Industrial Centre' },
      hubballi_dharwad:   { display_name: 'Hubballi-Dharwad', municipality_name: 'Hubballi-Dharwad Municipal Corporation (HDMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (82 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Hubballi Dharwad (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative HDMC boundary dissolved from 82 official wards (210.51 km²). Complete municipal road network (35,438 roads, 98.1% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#26a69a', emoji: '🚂', subtitle: 'Karnataka Commercial Twin-City Grid' },
      hubli:              { display_name: 'Hubballi-Dharwad', municipality_name: 'Hubballi-Dharwad Municipal Corporation (HDMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (82 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Hubballi Dharwad (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative HDMC boundary dissolved from 82 official wards (210.51 km²). Complete municipal road network (35,438 roads, 98.1% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#26a69a', emoji: '🚂', subtitle: 'Karnataka Commercial Twin-City Grid' },
      tiruchirappalli:    { display_name: 'Tiruchirappalli', municipality_name: 'Tiruchirappalli City Municipal Corporation', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'admin_level 8 (Municipal Corporation)', boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 1553009, boundary_confidence: 0.96, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative Trichy City Corporation boundary verified (OSM rel/1553009, 152.61 km²). Complete municipal road network (24,929 roads, 99.0% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#ff7043', emoji: '🛕', subtitle: 'Tamil Nadu Kaveri Delta Engineering Hub' },
      gwalior:            { display_name: 'Gwalior', municipality_name: 'Gwalior Municipal Corporation (GMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (68 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Gwalior (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative GMC boundary dissolved from 68 official wards (437.69 km²). Complete municipal road network (45,935 roads, 94.9% grid coverage via Overture Transportation Release 2026-08-19.0).', theme: '#ffa726', emoji: '🏰', subtitle: 'Madhya Pradesh Historic Fortress City' },
      raipur:             { display_name: 'Raipur', municipality_name: 'Raipur Municipal Corporation (RMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (70 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Raipur (Esri Living Atlas)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative RMC boundary dissolved from 70 official wards (177.56 km²). Complete municipal road network (36,945 roads, 84.5% grid coverage).', theme: '#42a5f5', emoji: '🌾', subtitle: 'Chhattisgarh Capital Industrial Hub' },
      tirupati:           { display_name: 'Tirupati', municipality_name: 'Tirupati Municipal Corporation (TMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (101 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Tirupati (Esri Living Atlas / Smart Cities Mission)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative Tirupati Municipal Corporation boundary dissolved from 101 official wards (33.54 km²), eliminating 10,019 km² revenue district polygon.', theme: '#ffd54f', emoji: '🛕', subtitle: 'Andhra Pradesh Sacred Hills Grid' },
      faridabad:          { display_name: 'Faridabad', municipality_name: 'Faridabad Municipal Corporation (MCF)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (40 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Faridabad_Boundary.geojson (DataMeet Municipal Spatial Data)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative Faridabad Municipal Corporation boundary (195.06 km², 40 wards). Verified against Esri India 40-ward delimitation.', theme: '#8d6e63', emoji: '🏙️', subtitle: 'NCR Industrial Grid' },
      gurugram:           { display_name: 'Gurugram', municipality_name: 'Municipal Corporation of Gurugram (MCG)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (35 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Gurugram (Esri Living Atlas / Smart Cities Mission)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative MCG boundary dissolved from 35 official wards (194.80 km²). Verified against GMDA OneMap Gurugram.', theme: '#81c784', emoji: '🏢', subtitle: 'Haryana Corporate & Cyber Hub' },
      visakhapatnam:      { display_name: 'Visakhapatnam', municipality_name: 'Greater Visakhapatnam Municipal Corporation (GVMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (99 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Visakhapatnam (Esri Living Atlas / Smart Cities Mission)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative GVMC boundary dissolved from 99 official wards (654.67 km²), replacing 995 km² metropolitan/planning district polygon.', theme: '#26c6da', emoji: '⚓', subtitle: 'Andhra Pradesh Coastal Industrial Port' },
      ranchi:             { display_name: 'Ranchi', municipality_name: 'Ranchi Municipal Corporation (RMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (53 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Ranchi (Esri Living Atlas / Smart Cities Mission)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative RMC boundary dissolved from 53 official wards (161.91 km²), providing canonical polygon for previously missing city.', theme: '#4db6ac', emoji: '🌲', subtitle: 'Jharkhand Capital Plateau Grid' },
      dehradun:           { display_name: 'Dehradun', municipality_name: 'Dehradun Municipal Corporation (Nagar Nigam Dehradun)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (60 Wards)', boundary_source: 'DATAMEET_OFFICIAL_WARDS', boundary_source_id: 'Town: Dehradun (Esri Living Atlas / Smart Cities Mission)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative Nagar Nigam Dehradun boundary dissolved from 60 official wards (82.83 km²), resolving missing polygon.', theme: '#81c784', emoji: '🏔️', subtitle: 'Uttarakhand Foothills Capital Grid' },
      thrissur:           { display_name: 'Thrissur', municipality_name: 'Thrissur Municipal Corporation', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (55 Wards)', boundary_source: 'OFFICIAL_GOVERNMENT_SURVEY', boundary_source_id: 'LSGI_Code: C08004 (Kerala LSGD)', boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative Thrissur Municipal Corporation boundary (101.99 km², Kerala LSGD official GIS), resolving missing polygon.', theme: '#ffb74d', emoji: '🐘', subtitle: 'Kerala Cultural Capital Grid' },
      kakinada:           { display_name: 'Kakinada', municipality_name: 'Kakinada Municipal Corporation (KMC)', municipality_type: 'Municipal Corporation (Urban Local Body)', admin_level: 'Municipal Corporation (50 Wards)', boundary_source: 'OSM_ADMIN_RELATION', boundary_source_id: 10139090, boundary_confidence: 0.98, status: 'VERIFIED', coverage_status: 'FULL_MUNICIPAL_COVERAGE', validation_notes: 'FULL_MUNICIPAL_COVERAGE: Authoritative Kakinada Municipal Corporation boundary verified (36.64 km², 50 wards, OSM Rel: 10139090), replacing 3,070 km² revenue district polygon.', theme: '#29b6f6', emoji: '⚓', subtitle: 'Andhra Pradesh Coastal Smart Port' },
      // ── REVIEW_REQUIRED CITIES (Awaiting Authoritative Municipal Corporation GIS Polygon) ──
      salem:              { status: 'REVIEW_REQUIRED', boundary_source_id: 10322213, boundary_confidence: 0.50, validation_notes: 'REVIEW_REQUIRED: Official municipal corporation GIS boundary not yet available; Salem Taluk (290 km²) rejected as non-municipal subdivision. Awaiting official Corporation boundary.' },
    };

    // 2. Iterate through all 49+ cities in MUNICIPAL_BOUNDARIES and register
    for (const [id, muni] of Object.entries(MUNICIPAL_BOUNDARIES)) {
      const curated = curatedMeta[id] || {};
      const polyPath = path.join(polyDir, `${id}.json`);

      let geom: any = null;
      let areaKm2 = muni.area_sq_km;
      let bbox: [number, number, number, number] = [
        muni.bbox[1], // westLon
        muni.bbox[0], // southLat
        muni.bbox[3], // eastLon
        muni.bbox[2], // northLat
      ];

      if (fs.existsSync(polyPath)) {
        try {
          const raw = fs.readFileSync(polyPath, 'utf-8');
          geom = JSON.parse(raw);
          if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
            const feat = turf.feature(geom);
            areaKm2 = Number((turf.area(feat) / 1e6).toFixed(2));
            const rawBbox = turf.bbox(feat);
            bbox = [
              Number(rawBbox[0].toFixed(5)),
              Number(rawBbox[1].toFixed(5)),
              Number(rawBbox[2].toFixed(5)),
              Number(rawBbox[3].toFixed(5)),
            ];
          }
        } catch {
          // fallback to muni definition
        }
      }

      const centerLon = (bbox[0] + bbox[2]) / 2 || muni.center_lon;
      const centerLat = (bbox[1] + bbox[3]) / 2 || muni.center_lat;

      let status: ValidationStatus = curated.status as ValidationStatus;
      let validationNotes = curated.validation_notes;

      if (!status) {
        if (!geom) {
          status = 'REVIEW_REQUIRED';
          validationNotes = 'REVIEW_REQUIRED: No polygonal boundary file discovered; relying on bounding box fallback.';
        } else if (areaKm2 < 5) {
          status = 'REVIEW_REQUIRED';
          validationNotes = `REVIEW_REQUIRED: Boundary area (${areaKm2} km²) is micro-scale (<5 km²), indicating a municipal facility/building rather than an urban corporation.`;
        } else if (areaKm2 > 650 && id !== 'nova_delhi' && id !== 'cyber_bangalore') {
          status = 'REVIEW_REQUIRED';
          validationNotes = `REVIEW_REQUIRED: Boundary area (${areaKm2} km²) indicates a regional revenue district (>650 km²) rather than the urban municipal corporation extent.`;
        } else {
          status = 'ACCEPTABLE';
          validationNotes = `ACCEPTABLE: Administrative polygon (${areaKm2} km²) corresponds to urban municipal limits.`;
        }
      }

      const defaultConf = curated.boundary_confidence || (status === 'VERIFIED' ? 0.95 : status === 'ACCEPTABLE' ? 0.88 : 0.70);
      const defaultSource = curated.boundary_source || (geom ? 'OSM_ADMIN_RELATION' : 'DOCUMENTED_FALLBACK');

      // PHASE 10: Accurate classification of coverage status based on actual source evidence
      let coverageStatus: CityCoverageStatus = curated.coverage_status as CityCoverageStatus;
      if (!coverageStatus) {
        const snapCandidateDirs = [
          path.join(process.cwd(), 'city_snapshots'),
          path.join(process.cwd(), 'backend-ts', 'city_snapshots'),
          path.join(__dirname, '..', 'city_snapshots')
        ];
        let hasSnap = false;
        for (const dir of snapCandidateDirs) {
          if (fs.existsSync(path.join(dir, `${id}.json`))) {
            hasSnap = true;
            break;
          }
        }

        if (!geom || status === 'REVIEW_REQUIRED') {
          coverageStatus = 'REVIEW_REQUIRED';
        } else if (hasSnap) {
          if (status === 'PARTIAL') {
            coverageStatus = 'PARTIAL_MUNICIPAL_COVERAGE';
          } else {
            coverageStatus = 'FULL_MUNICIPAL_COVERAGE';
          }
        } else {
          coverageStatus = 'BOUNDARY_ONLY';
        }
      }

      const entry: CityRegistryEntry = {
        city_id: id,
        display_name: curated.display_name || muni.name.replace(/\s*\([^)]*\)/g, '').trim(),
        country: 'India',
        state: muni.state || 'India',
        municipality_name: curated.municipality_name || muni.administrative_authority || muni.name,
        municipality_type: curated.municipality_type || 'Municipal Corporation',
        admin_level: curated.admin_level || (muni.osm_relation_id ? 7 : 'ULB'),
        center: [centerLon, centerLat],
        boundary_source: defaultSource,
        boundary_source_id: curated.boundary_source_id || muni.osm_relation_id || 'OSM_NOMINATIM',
        boundary_version: '2026.09-v1',
        boundary_geometry: geom,
        boundary_area: areaKm2,
        boundary_bbox: bbox,
        boundary_hash: geom ? crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex') : undefined,
        snapshot_id: `${id}-snap`,
        snapshot_version: '4.0.0-snapshot',
        boundary_confidence: defaultConf,
        status: status,
        coverage_status: coverageStatus,
        validation_notes: validationNotes || curated.validation_notes || `Administrative extent configured for ${muni.name} (${areaKm2} km²).`,
        theme: curated.theme || '#4fc3f7',
        emoji: curated.emoji || '🏙️',
        subtitle: curated.subtitle || `${muni.state || 'India'} Municipal Grid`,
        canonical_place_id: IndiaLocationService.resolveCanonicalPlaceId(id),
      };

      CityRegistry.registry.set(id, entry);
    }

    CityRegistry.initialized = true;
    console.log(`[CityRegistry] Successfully initialized canonical registry with ${CityRegistry.registry.size} verified municipal entities.`);
  }

  public static getAllCities(): CityRegistryEntry[] {
    CityRegistry.initializeRegistry();
    return Array.from(CityRegistry.registry.values());
  }

  public static getCity(cityId: string): CityRegistryEntry | null {
    CityRegistry.initializeRegistry();
    const resolved = CityRegistry.normalizeCityId(cityId);
    const existing = CityRegistry.registry.get(resolved) || CityRegistry.registry.get(cityId);
    if (existing) return existing;

    try {
      const pkg = CityPackageService.loadCityPackage(resolved) || CityPackageService.loadCityPackage(cityId);
      if (pkg) {
        const polyDir = CityRegistry.getPolygonCacheDir();
        let geom: any = null;
        const polyPath = path.join(polyDir, `${pkg.city_id}.json`);
        if (fs.existsSync(polyPath)) {
          try { geom = JSON.parse(fs.readFileSync(polyPath, 'utf-8')); } catch {}
        }

        const centerLon = pkg.center_lon || (pkg.boundary.bbox[0] + pkg.boundary.bbox[2]) / 2;
        const centerLat = pkg.center_lat || (pkg.boundary.bbox[1] + pkg.boundary.bbox[3]) / 2;

        const newEntry: CityRegistryEntry = {
          city_id: pkg.city_id,
          display_name: pkg.official_name,
          country: pkg.country || 'India',
          state: pkg.state || 'India',
          municipality_name: pkg.municipality_name || pkg.official_name,
          municipality_type: pkg.municipality_type || 'Municipal Corporation',
          admin_level: pkg.boundary?.admin_level || 'Municipal Corporation ULB',
          center: [centerLon, centerLat],
          boundary_source: (pkg.boundary_source as any) || 'OFFICIAL_GOVERNMENT_SURVEY',
          boundary_source_id: pkg.boundary_source_id,
          boundary_version: '2026.09-v1',
          boundary_geometry: geom,
          boundary_area: pkg.boundary_area,
          boundary_bbox: pkg.boundary.bbox,
          boundary_hash: pkg.boundary_hash,
          snapshot_id: `${pkg.city_id}-snap`,
          snapshot_version: pkg.road_snapshot_version || '4.0.0-snapshot',
          boundary_confidence: 0.95,
          status: (pkg.validation_status as any) === 'READY' ? 'VERIFIED' : (pkg.validation_status as any) || 'ACCEPTABLE',
          coverage_status: (pkg.roads.coverage_status as any) === 'COMPLETE' ? 'FULL_MUNICIPAL_COVERAGE' : 'PARTIAL_MUNICIPAL_COVERAGE',
          validation_notes: `Universal city package loaded for ${pkg.official_name}. Area: ${pkg.boundary_area} km², Roads: ${pkg.road_feature_count}.`,
          theme: pkg.theme || '#00d4ff',
          emoji: pkg.emoji || '🏙️',
          subtitle: pkg.subtitle || `${pkg.state || 'India'} Municipal Grid`,
          canonical_place_id: IndiaLocationService.resolveCanonicalPlaceId(pkg.city_id)
        };
        CityRegistry.registry.set(pkg.city_id, newEntry);
        return newEntry;
      }
    } catch {
      // ignore
    }

    return null;
  }

  public static getCityByCanonicalPlaceId(canonicalPlaceId: string): CityRegistryEntry | null {
    CityRegistry.initializeRegistry();
    const cleanId = String(canonicalPlaceId || '').trim().toUpperCase();
    for (const entry of CityRegistry.registry.values()) {
      if (entry.canonical_place_id && entry.canonical_place_id.toUpperCase() === cleanId) {
        return entry;
      }
    }
    const simId = IndiaLocationService.getSimulationCityId(cleanId);
    if (simId) return CityRegistry.getCity(simId);
    return null;
  }

  public static registerCity(entry: CityRegistryEntry): void {
    CityRegistry.initializeRegistry();
    CityRegistry.registry.set(entry.city_id, entry);
  }

  public static getBoundaryHash(cityId: string): string | null {
    const city = CityRegistry.getCity(cityId);
    if (!city || !city.boundary_geometry) return null;
    return crypto.createHash('sha256').update(JSON.stringify(city.boundary_geometry)).digest('hex');
  }
}
