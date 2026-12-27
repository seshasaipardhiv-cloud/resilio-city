import RoadCoverage from '../components/RoadCoverage';
import {streetCache,extent,tiles,scanCity} from '../utils/roadCoverage';
import {NearbyPanel,useFacilities} from '../components/NearbyPanel';
import {roadOrigin,nearby,type Facility,type Point as RoadPoint} from '../utils/nearbyFacilities';
import {GroundControls, GroundResults, useGroundStudy} from '../components/GroundStudy';
import { TerrainLayer } from '@deck.gl/geo-layers';
import { _TerrainExtension as TerrainExtension } from '@deck.gl/extensions';
import { municipalMask, municipalRoads } from '../../../backend-ts/engine/municipal_geometry';
import { fetchStreets, missingStreets, type Street } from '../utils/nearbyStreets';
import { MaskExtension } from '@deck.gl/extensions';
import { SolidPolygonLayer } from '@deck.gl/layers';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Brand } from '../components/Atlas';
import axios from 'axios';
import { FlyToInterpolator } from '@deck.gl/core';
import DeckGL from '@deck.gl/react';
import { LineLayer, ScatterplotLayer, BitmapLayer, PathLayer } from '@deck.gl/layers';
import { TileLayer, TripsLayer } from '@deck.gl/geo-layers';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import RoadModal from '../components/RoadModal';
import { validateAndProcessGISGraph, fitBounds, fitMunicipalCamera, fitMunicipalBoundary, extractBoundaryPaths, ThreeGISRendererEngine } from '../utils/gis_pipeline';
import { getCachedCity, setCachedCity } from '../utils/cityCache';
import ResilioOperationStatus from '../components/ResilioOperationStatus';
import { MultiHazardAnalysisPanel } from '../components/MultiHazardAnalysisPanel';
import { MunicipalResilienceDashboard } from '../components/MunicipalResilienceDashboard';
import { EmergencyRoutingPanel } from '../components/EmergencyRoutingPanel';
import { ExplainabilityPanel } from '../components/ExplainabilityPanel';
import { RecommendedBudgetPanel } from '../components/RecommendedBudgetPanel';
import { ProbabilisticConnectivityHUD } from '../components/ProbabilisticConnectivityHUD';
import { CitizenObservationHistoryPanel } from '../components/CitizenObservationHistoryPanel';
import { CitizenInundationForm } from '../components/CitizenInundationForm';
import { CompoundCascadeForensicPanel } from '../components/CompoundCascadeForensicPanel';
import { AdaptationInterventionPanel } from '../components/AdaptationInterventionPanel';
import { AdaptationScenarioForensicPanel } from '../components/AdaptationScenarioForensicPanel';
import { ValidationDashboard } from '../components/ValidationDashboard';
import { MunicipalDataSourcesPanel } from '../components/MunicipalDataSourcesPanel';
import { LiveMonitoringDashboard } from '../components/LiveMonitoringDashboard';
import type { CitizenInundationObservation } from '../types/citizen_telemetry_types';
import { API } from '../utils/api';

interface Props {
  cityId: string;
  cityName: string;
  preloadedData?: any;
  onSwitchCity?: (cityId: string, cityName: string) => void;
  onBack: () => void;
}

const HAZARD_EMOJIS: Record<string, string> = {
  Flood: '🌊', Earthquake: '🏚️', Cyclone: '🌪️', Landslide: '⛰️', Wildfire: '🔥', Heatwave: '☀️'
};

type Color = [number,number,number,number];
const roadPalette:Color[]=[[0,255,157,220],[120,255,80,230],[255,210,0,240],[255,100,30,245],[255,40,80,255],[220,20,60,255],[131,144,158,210]];
function rciColor(rci:number,prob:number,closed?:boolean,blocked?:boolean):Color {
  if(closed || blocked)return roadPalette[5];
  if(prob>=.65 || (Number.isFinite(rci) && rci<=30))return roadPalette[4];
  if(prob>=.45 || (Number.isFinite(rci) && rci<=50))return roadPalette[3];
  if(prob>=.25 || (Number.isFinite(rci) && rci<=70))return roadPalette[2];
  if(!Number.isFinite(rci))return roadPalette[6];
  return roadPalette[rci<=85?1:0];
}
function roadColor(p:any){return rciColor(p?.rci,p?.failure_probability,p?.is_closed,p?.is_blocked_by_debris)}
function riskText(value:unknown) {return typeof value==='number' && Number.isFinite(value) ? Math.round(value*100)+'%' : '—'}

const SVC_COLORS: Record<string,[number,number,number]> = {
  hospital: [255, 55, 55], fire_station: [255, 145, 0], police: [60, 130, 255],
};

const DEFAULT_CITY_COORDINATES: Record<string, { lat: number; lon: number }> = {
  techno_hyderabad: { lat: 17.3850, lon: 78.4867 },
  hyderabad: { lat: 17.3850, lon: 78.4867 },
  coastal_mumbai: { lat: 18.9750, lon: 72.8258 },
  mumbai: { lat: 18.9750, lon: 72.8258 },
  cyber_bangalore: { lat: 12.9716, lon: 77.5946 },
  bengaluru: { lat: 12.9716, lon: 77.5946 },
  madurai: { lat: 9.9252, lon: 78.1198 },
  pune: { lat: 18.5204, lon: 73.8567 },
  chennai: { lat: 13.0827, lon: 80.2707 },
  nova_delhi: { lat: 28.6139, lon: 77.2090 },
};

export interface OperationStatus {
  state: 'IDLE' | 'QUEUED' | 'RUNNING' | 'COMPLETE' | 'FAILED' | 'CANCELLED';
  operation: 'CITY_LOAD' | 'SIMULATION' | 'OPTIMIZATION' | 'EMERGENCY_ANALYSIS';
  phase: string;
  phaseStep?: number;
  totalRoads?: number;
  completedBatches?: number;
  totalBatches?: number;
  activeWorkers?: number;
  batchSize?: number;
  networkCascadeStatus?: 'QUEUED' | 'RUNNING' | 'COMPLETE';
  emergencyStatus?: 'QUEUED' | 'RUNNING' | 'COMPLETE';
  candidateEvaluationStatus?: 'QUEUED' | 'RUNNING' | 'COMPLETE';
  facilitiesDiscovered?: number;
  bestResponder?: string;
  bestResponderEta?: string;
  routeAnalysisStatus?: 'QUEUED' | 'RUNNING' | 'COMPLETE';
  gcc?: number;
  reach?: number;
  affectedRoadsCount?: number;
  affectedFacilitiesCount?: number;
  roadsUpgraded?: number;
  budgetUtilized?: number;
  errorMessage?: string;
  isCached?: boolean;
  hazard?: string;
  intensity?: number;
  budget?: number;
  snapshotVersion?: string;
  retryAvailable?: boolean;
  timings?: {
    phase_a_hazard_batches?: number;
    phase_b_merge?: number;
    phase_c_cascade?: number;
    phase_d_metrics?: number;
    total_pipeline?: number;
  };
  message: string;
  timestamp: number;
}

const cityFlight=new FlyToInterpolator({speed:1.35});
export default function MapView({ cityId, cityName, preloadedData, onSwitchCity, onBack }: Props) {
  const initialCached = getCachedCity(cityId);
  const [geoData, setGeoData]         = useState<any>(initialCached ? initialCached.geoData : null);
  const [analysis, setAnalysis]       = useState<any>(initialCached ? initialCached.analysis : null);
  const [loading, setLoading]         = useState(!initialCached && !preloadedData);
  const [loadMsg, setLoadMsg]         = useState('');
  const [opStatus, setOpStatus]       = useState<OperationStatus>(initialCached ? {
    state: 'IDLE',
    operation: 'CITY_LOAD',
    phase: 'Instant Client Cache Restore',
    phaseStep: 4,
    totalRoads: initialCached.validated?.validRoads?.length ?? 0,
    isCached: true,
    snapshotVersion: initialCached.snapshotVersion,
    message: `Restored ${initialCached.validated?.validRoads?.length ?? 0} corridors from client memory.`,
    timestamp: Date.now()
  } : {
    state: 'RUNNING',
    operation: 'CITY_LOAD',
    phase: 'Snapshot Ingestion',
    phaseStep: 1,
    totalRoads: undefined,
    isCached: false,
    message: `Checking persistent snapshot storage for '${cityName}'...`,
    timestamp: Date.now()
  });
  const [hazard, setHazard]           = useState('Flood');
  const [intensity, setIntensity]     = useState(0.5);
  const [simMode, setSimMode]         = useState<'deterministic' | 'monte_carlo'>('deterministic');
  const [simSeed, setSimSeed]         = useState<number>(42);
  const [budget, setBudget]           = useState(50000000);
  const [simHistory, setSimHistory]   = useState<any[]>([]);
  const [toast, setToast]             = useState<{msg: string; type: 'info'|'success'|'warning'|'error'}>({msg:'', type:'info'});
  const [simRunning, setSim]          = useState(false);
  const [optimizing, setOpt]          = useState(false);
  const [selectedRoad, setSelectedRoad] = useState<any>(null);
  const [emergencySvcs, setEmergencySvcs] = useState<any[]>([]);
  const [activeEventIdx, setActiveEventIdx] = useState<number | null>(null);
  const [repairReport, setRepairReport] = useState<any>(null);
  const [cascadeAnalysis, setCascadeAnalysis] = useState<any>(null);
  const [showCascade, setShowCascade] = useState(false);
  const [showServices, setShowServices] = useState(true);
  const [dashOffset, setDashOffset]   = useState(0);
  const animFrameRef = useRef<number>(0);
  const toastRef = useRef<any>(null);

  const showToast = useCallback((msg: string, type: 'info'|'success'|'warning'|'error' = 'info') => {
    setToast({ msg, type });
    if (toastRef.current) clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToast({msg:'', type:'info'}), 4000);
  }, []);

  // ── New Production Features State ──────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

  // ── Stage 9.5 Road Search & Budget Recommendation State ────────────────────
  const [roadSearchQuery, setRoadSearchQuery] = useState('');
  const [roadSearchResults, setRoadSearchResults] = useState<any[]>([]);
  const [roadSearching, setRoadSearching] = useState(false);
  const [roadSuggestions, setRoadSuggestions] = useState<any[]>([]);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState<number>(-1);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const roadSearchTimeoutRef = useRef<any>(null);
  const suggestionAbortRef = useRef<AbortController | null>(null);
  const suggestionSequenceRef = useRef<number>(0);
  const [recommendedBudget, setRecommendedBudget] = useState<any | null>(null);

  // ── Stage R3/R4 Recommended Budget Plan State ──────────────────────────────
  const [r3BudgetPlan, setR3BudgetPlan] = useState<any | null>(null);
  const [r3BudgetLoading, setR3BudgetLoading] = useState<boolean>(false);
  const [r3BudgetError, setR3BudgetError] = useState<string | null>(null);
  const [floodRainfallMm, setFloodRainfallMm] = useState<number>(175);
  const [floodDurationHrs, setFloodDurationHrs] = useState<number>(6);
  const [cycloneWindSpeedKmh, setCycloneWindSpeedKmh] = useState<number>(140);
  const [cycloneWindDirectionDeg, setCycloneWindDirectionDeg] = useState<number>(75);
  const [cycloneSurgeM, setCycloneSurgeM] = useState<number>(1.5);
  const [cycloneRainfallMm, setCycloneRainfallMm] = useState<number>(120);
  // ── Stage R7.1 Physical Spatial Source States ─────────────────────────────
  const [earthquakeLat, setEarthquakeLat] = useState<number>(17.3850);
  const [earthquakeLon, setEarthquakeLon] = useState<number>(78.4867);
  const [earthquakeDepthKm, setEarthquakeDepthKm] = useState<number>(10);
  const [cycloneCenterLat, setCycloneCenterLat] = useState<number>(17.7500);
  const [cycloneCenterLon, setCycloneCenterLon] = useState<number>(78.8500);
  // ── Stage 5C & Stage 6 Wildfire Simulation State ──────────────────────────
  const [wildfireIntensityLevel, setWildfireIntensityLevel] = useState<'moderate' | 'high' | 'extreme'>('high');
  const [wildfireForecastHours, setWildfireForecastHours] = useState<number>(24);
  const [wildfireWindSpeedKmh, setWildfireWindSpeedKmh] = useState<number>(35);
  const [wildfireWindDirectionDeg, setWildfireWindDirectionDeg] = useState<number>(45);
  const [wildfireTempC, setWildfireTempC] = useState<number>(38);
  const [wildfireRhPct, setWildfireRhPct] = useState<number>(20);
  const [wildfireConfidenceThreshold, setWildfireConfidenceThreshold] = useState<number>(0.5);
  const [wildfireSimResult, setWildfireSimResult] = useState<any | null>(null);
  const [showWildfireGrid, setShowWildfireGrid] = useState<boolean>(true);
  const [wildfireDataMode, setWildfireDataMode] = useState<'NEAR_REAL_TIME' | 'OFFLINE_SCENARIO'>('NEAR_REAL_TIME');
  const [wildfireObservedHotspots, setWildfireObservedHotspots] = useState<any[]>([]);
  const [wildfireDataQuality, setWildfireDataQuality] = useState<any | null>(null);
  // ── Stage 7D Heatwave Simulation State ─────────────────────────────────────
  const [heatwaveTempC, setHeatwaveTempC] = useState<number>(43.5);
  const [heatwaveRhPct, setHeatwaveRhPct] = useState<number>(35);
  const [heatwaveWindSpeedKmh, setHeatwaveWindSpeedKmh] = useState<number>(12.6); // ~3.5 m/s
  const [heatwaveGhi, setHeatwaveGhi] = useState<number>(850);
  const [heatwaveForecastHours, setHeatwaveForecastHours] = useState<number>(24);
  const [heatwaveSimResult, setHeatwaveSimResult] = useState<any | null>(null);
  const [showHeatwaveGrid, setShowHeatwaveGrid] = useState<boolean>(true);
  const [heatwaveDataMode, setHeatwaveDataMode] = useState<'DETERMINISTIC' | 'MONTE_CARLO'>('DETERMINISTIC');
  const [heatwaveSeed, setHeatwaveSeed] = useState<number>(42);
  // ── Stage 8 Real Road Condition State ──────────────────────────────────────
  const [showRoadConditionLayer, setShowRoadConditionLayer] = useState<boolean>(false);
  const [cityRoadConditions, setCityRoadConditions] = useState<any[]>([]);
  const [roadConditionCoverage, setRoadConditionCoverage] = useState<any | null>(null);
  const [roadConditionLoading, setRoadConditionLoading] = useState<boolean>(false);
  // ── Stage 8A/8I Pothole / Corridor / 3D State ──────────────────────────────────
  const [showPotholeLayer, setShowPotholeLayer] = useState<boolean>(false);
  const [is3DMode, setIs3DMode] = useState<boolean>(false);
  const [conditionFilter, setConditionFilter] = useState<'ALL' | 'POTHOLE' | 'POOR' | 'CRITICAL'>('ALL');
  const [cityCorridor, setCityCorridor] = useState<any[]>([]);
  const [corridorLoading, setCorridorLoading] = useState<boolean>(false);
  const [crossSectionRoadId, setCrossSectionRoadId] = useState<string | null>(null);
  const [crossSectionData, setCrossSectionData] = useState<any | null>(null);
  const [crossSectionLoading, setCrossSectionLoading] = useState<boolean>(false);
  const [potholeApiCounts, setPotholeApiCounts] = useState<{ current: number; stale: number }>({ current: 0, stale: 0 });
  const [verifiedObservations, setVerifiedObservations] = useState<any[]>([]);
  const [timeline3DState, setTimeline3DState] = useState<'BASELINE' | 'DISASTER' | 'POST_EVENT' | 'REPAIR'>('BASELINE');

  // Stage 9: Unified Digital Twin & Routing State
  const [showResilienceDashboard, setShowResilienceDashboard] = useState<boolean>(false);
  const [showEmergencyRouting, setShowEmergencyRouting] = useState<boolean>(false);
  const [selectedEmergencyRoute, setSelectedEmergencyRoute] = useState<any>(null);
  const [showMultiHazardFilters, setShowMultiHazardFilters] = useState<boolean>(false);
  const [showTelemetry, setShowTelemetry] = useState<boolean>(false);

  // Stage R3: Timeline, Explainability & Recommended Budget State
  const [showTimelinePanel, setShowTimelinePanel] = useState<boolean>(false);
  const [showRecommendedBudget, setShowRecommendedBudget] = useState<boolean>(false);
  const [showExplainabilityPanel, setShowExplainabilityPanel] = useState<boolean>(false);
  const [selectedExplanationRoadId, setSelectedExplanationRoadId] = useState<string | null>(null);
  const [selectedExplanationRoadName, setSelectedExplanationRoadName] = useState<string | null>(null);

  // Stage R4: Observability, Evidence Timeline & Location Emergency Routing State
  const [showObservabilityPanel, setShowObservabilityPanel] = useState<boolean>(false);
  const [showRoadTimelinePanel, setShowRoadTimelinePanel] = useState<boolean>(false);
  const [emergencyRoad,setEmergencyRoad]=useState<string>();
  const [emergencyRoutingOrigin, setEmergencyRoutingOrigin] = useState<{ lat: number; lon: number } | null>(null);
  // Stage R8.7: Probabilistic Connectivity HUD state
  const [showProbabilisticHUD, setShowProbabilisticHUD] = useState<boolean>(true);

  // Stage R8.9: Citizen Inundation Telemetry state
  const [showCitizenObsHistory, setShowCitizenObsHistory] = useState<boolean>(false);
  const [showCitizenInundationForm, setShowCitizenInundationForm] = useState<boolean>(false);
  const [citizenObsMarkers, setCitizenObsMarkers] = useState<CitizenInundationObservation[]>([]);
  const [focusedCitizenObs, setFocusedCitizenObs] = useState<CitizenInundationObservation | null>(null);

  // Stage R9.1: Compound & Cascading Disaster Forensics state
  const [showCompoundCascadePanel, setShowCompoundCascadePanel] = useState<boolean>(false);
  const [compoundCascadeHour, setCompoundCascadeHour] = useState<number>(12);

  // Stage R10: Infrastructure Adaptation & Policy Intervention Simulator state
  const [showAdaptationPanel, setShowAdaptationPanel] = useState<boolean>(false);

  // Stage R10.1: Adaptation Scenario Timeline & Counterfactual Digital Twin state
  const [showAdaptationScenarioPanel, setShowAdaptationScenarioPanel] = useState<boolean>(false);
  const [adaptationScenarioYear, setAdaptationScenarioYear] = useState<number>(5);
  const [showValidationDashboard, setShowValidationDashboard] = useState<boolean>(false);

  // Stage R12: Municipal Data Sources & Ingestion State + Refactored Reports Menu
  const [showReportsMenu, setShowReportsMenu] = useState<boolean>(false);
  const reportsMenuRef = useRef<HTMLDivElement>(null);
  const [reportsMenuPos, setReportsMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [showMunicipalDataPanel, setShowMunicipalDataPanel] = useState<boolean>(false);
  const [showLiveMonitoringDashboard, setShowLiveMonitoringDashboard] = useState<boolean>(false);

  // Stage R12.2: Global Top Toolbar Horizontal Scrolling Controls
  const topbarScrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState<boolean>(false);
  const [canScrollRight, setCanScrollRight] = useState<boolean>(false);

  const updateTopbarScrollState = useCallback(() => {
    const el = topbarScrollContainerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = topbarScrollContainerRef.current;
    if (!el) return;
    updateTopbarScrollState();
    el.addEventListener('scroll', updateTopbarScrollState, { passive: true });
    window.addEventListener('resize', updateTopbarScrollState);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => updateTopbarScrollState());
      observer.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', updateTopbarScrollState);
      window.removeEventListener('resize', updateTopbarScrollState);
      if (observer) observer.disconnect();
    };
  }, [updateTopbarScrollState, cityId]);

  const handleScrollTopbarLeft = () => {
    if (topbarScrollContainerRef.current) {
      topbarScrollContainerRef.current.scrollBy({ left: -260, behavior: 'smooth' });
    }
  };

  const handleScrollTopbarRight = () => {
    if (topbarScrollContainerRef.current) {
      topbarScrollContainerRef.current.scrollBy({ left: 260, behavior: 'smooth' });
    }
  };

  const handleTopbarWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && topbarScrollContainerRef.current) {
      topbarScrollContainerRef.current.scrollLeft += e.deltaY;
    }
  };

  const toggleReportsMenu = () => {
    if (reportsMenuRef.current) {
      const rect = reportsMenuRef.current.getBoundingClientRect();
      setReportsMenuPos({ top: rect.bottom + 8, left: Math.max(8,Math.min(rect.left,innerWidth-248)) });
    }
    setShowReportsMenu(s => !s);
  };

  // Keyboard (Escape) & Click-Outside Handler for Reports Menu
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showReportsMenu) {
        setShowReportsMenu(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (reportsMenuRef.current && !reportsMenuRef.current.contains(e.target as Node)) {
        setShowReportsMenu(false);
      }
    };
    const handleReposition = () => {
      if (showReportsMenu && reportsMenuRef.current) {
        const rect = reportsMenuRef.current.getBoundingClientRect();
        setReportsMenuPos({ top: rect.bottom + 8, left: Math.max(8,Math.min(rect.left,innerWidth-248)) });
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleReposition);
    const scrollEl = topbarScrollContainerRef.current;
    scrollEl?.addEventListener('scroll', handleReposition, { passive: true });

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleReposition);
      scrollEl?.removeEventListener('scroll', handleReposition);
    };
  }, [showReportsMenu]);

  // Stage 8G, Stage 9, Stage R3, Stage R4 Automated Test Hooks
  useEffect(() => {
    (window as any).__resilioSetSelectedRoad = setSelectedRoad;
    (window as any).__resilioSetShowPotholeLayer = setShowPotholeLayer;
    (window as any).__setTimeline3DState = setTimeline3DState;
    (window as any).__resilioSetShowResilienceDashboard = setShowResilienceDashboard;
    (window as any).__resilioSetShowEmergencyRouting = setShowEmergencyRouting;
    (window as any).__resilioSetShowTimelinePanel = setShowTimelinePanel;
    (window as any).__resilioSetShowRecommendedBudget = setShowRecommendedBudget;
    (window as any).__resilioSetShowExplainabilityPanel = setShowExplainabilityPanel;
    (window as any).__resilioSetShowObservabilityPanel = setShowObservabilityPanel;
    (window as any).__resilioSetShowRoadTimelinePanel = setShowRoadTimelinePanel;
    (window as any).__resilioSetEmergencyRoutingOrigin = setEmergencyRoutingOrigin;
    // Stage R8.9: Citizen Inundation Telemetry test hooks
    (window as any).__resilioSetShowCitizenObsHistory = setShowCitizenObsHistory;
    (window as any).__resilioSetShowCitizenInundationForm = setShowCitizenInundationForm;
    (window as any).__resilioSetCitizenObsMarkers = setCitizenObsMarkers;
    // Stage R9.1: Compound Cascade test hooks
    (window as any).__resilioSetShowCompoundCascade = setShowCompoundCascadePanel;
    (window as any).__resilioSetCompoundCascadeHour = setCompoundCascadeHour;
    // Stage R10: Adaptation Intervention test hooks
    (window as any).__resilioSetShowAdaptationPanel = setShowAdaptationPanel;
    // Stage R10.1: Adaptation Scenario test hooks
    (window as any).__resilioSetShowAdaptationScenarioPanel = setShowAdaptationScenarioPanel;
    (window as any).__resilioSetAdaptationScenarioYear = setAdaptationScenarioYear;
    // Stage R11: Model Validation Dashboard test hook
    (window as any).__resilioSetShowValidationDashboard = setShowValidationDashboard;
    // Stage R12: Municipal Data Integration & Reports Menu test hooks
    (window as any).__resilioSetShowReportsMenu = setShowReportsMenu;
    (window as any).__resilioSetShowMunicipalDataPanel = setShowMunicipalDataPanel;
  }, [setSelectedRoad, setShowPotholeLayer, setTimeline3DState, setShowResilienceDashboard, setShowEmergencyRouting, setShowTimelinePanel, setShowRecommendedBudget, setShowExplainabilityPanel, setShowObservabilityPanel, setShowRoadTimelinePanel, setEmergencyRoutingOrigin, setShowCitizenObsHistory, setShowCitizenInundationForm, setCitizenObsMarkers, setShowCompoundCascadePanel, setCompoundCascadeHour, setShowAdaptationPanel, setShowAdaptationScenarioPanel, setAdaptationScenarioYear, setShowValidationDashboard, setShowReportsMenu, setShowMunicipalDataPanel]);


  // Stage 8H.1 & 8I Window Debug Hooks (Strict Scientific Integrity Specification)
  useEffect(() => {
    const purpleCorridors = cityCorridor.filter((c: any) => c.has_pothole_observation || c.render_state === 'PURPLE');
    const staleCorridors = cityCorridor.filter((c: any) => c.pothole_observation_stale || c.render_state === 'YELLOW');
    const geomCount = cityCorridor.filter((c: any) => c.geometry?.coordinates?.length > 0).length;
    const observationIds = verifiedObservations.map((o: any) => o.observation_id || o.id);

    (window as any).__POTHOLE_LAYER_DEBUG = {
      enabled: showPotholeLayer,
      city: cityId,
      api_current_count: potholeApiCounts.current,
      api_stale_count: potholeApiCounts.stale,
      frontend_current_count: purpleCorridors.length,
      frontend_stale_count: staleCorridors.length,
      purple_layer_count: showPotholeLayer && purpleCorridors.length > 0 ? 2 : 0, // glow + core
      purple_geometry_count: purpleCorridors.length > 0 ? geomCount : 0,
      visible_purple_count: purpleCorridors.length,
      layer_visible: showPotholeLayer && purpleCorridors.length > 0,
      layer_order: 'terrain -> base map -> normal roads -> pothole glow -> pothole core -> pothole-markers-3d -> disaster overlays -> selections',
      // Backwards compatibility fields for existing helper consumers
      showPotholeLayer,
      cityCorridorCount: cityCorridor.length,
      potholeCorridors: purpleCorridors,
      staleCorridors: staleCorridors,
      hasGeometries: cityCorridor.some((c: any) => c.geometry?.coordinates?.length > 0),
      layerActive: showPotholeLayer && cityCorridor.length > 0
    };

    (window as any).__STAGE8I_DEBUG = {
      pothole_2d_observation_ids: observationIds,
      pothole_3d_observation_ids: observationIds,
      timeline_3d_state: timeline3DState,
      is_3d_mode: is3DMode,
      verified_observation_count: verifiedObservations.length,
      cross_section_visually_rendered: true,
      verified_observations: verifiedObservations
    };
  }, [showPotholeLayer, cityCorridor, cityId, potholeApiCounts, verifiedObservations, timeline3DState, is3DMode]);
  // ── Stage 8B Damage Fusion & Temporal Slider State ───────────────────────
  const [showDamageFusionLayer, setShowDamageFusionLayer] = useState<boolean>(false);
  const [fusionCorridors, setFusionCorridors] = useState<any[]>([]);
  const [fusionTemporalState, setFusionTemporalState] = useState<'BEFORE' | 'DURING' | 'AFTER'>('AFTER');
  const [fusionLoading, setFusionLoading] = useState<boolean>(false);
  const [highlightedCorridorId, setHighlightedCorridorId] = useState<string | null>(null);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [selectedBudgetTier, setSelectedBudgetTier] = useState<'MINIMUM_RISK_REDUCTION' | 'BALANCED_RESILIENCE' | 'MAXIMUM_PRACTICAL_RESILIENCE'>('BALANCED_RESILIENCE');
  const [budgetInputCr, setBudgetInputCr] = useState<string>('5.0');
  const [baseMapMode, setBaseMapMode] = useState<'dark' | 'satellite' | 'street'>('satellite');

  const [navStart, setNavStart] = useState<{ id: string; lat: number; lon: number; name: string } | null>(null);
  const [navEnd, setNavEnd] = useState<{ id: string; lat: number; lon: number; name: string } | null>(null);
  const [routeMode, setRouteMode] = useState<'shortest' | 'fastest' | 'safest' | 'flood_avoidance' | 'earthquake_safe'>('fastest');
  const [routeData, setRouteData] = useState<any>(null);
  const [routing, setRouting] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [showTwinStatus, setShowTwinStatus] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(()=>window.innerWidth>=960);
  const [resultsOpen, setResultsOpen] = useState(()=>window.innerWidth>=1200);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){
        setShowLegend(false);
        setShowTwinStatus(false);
        if(innerWidth<960){setControlsOpen(false);setResultsOpen(false)}
      }
    };
    const resize=()=>{if(innerWidth<960){setControlsOpen(false);setResultsOpen(false)}};
    window.addEventListener('keydown',key);window.addEventListener('resize',resize);
    return ()=>{window.removeEventListener('keydown',key);window.removeEventListener('resize',resize)};
  },[]);
  const [geoProfile, setGeoProfile] = useState<any>(null);
  const [cityBoundary, setCityBoundary] = useState<any | null>(null);
  const [showBoundaryPolygon, setShowBoundaryPolygon] = useState(true);
  const [showGeoDebugOverlay, setShowGeoDebugOverlay] = useState(false);
  const [renderMode, setRenderMode] = useState<'ALL' | 'BOUNDARY_ONLY' | 'ROADS_ONLY' | 'OVERLAY'>('ALL');
  const [debugContainmentColors, setDebugContainmentColors] = useState<boolean>(false);
  const [boundaryMetadata, setBoundaryMetadata] = useState<any>(null);
  const [roadBbox, setRoadBbox] = useState<[number, number, number, number] | null>(null);
  const [resilientCorridor, setResilientCorridor] = useState<any | null>(null);
  const [corridorNotice, setCorridorNotice] = useState<string | null>(null);
  const [availableCities, setAvailableCities] = useState<Array<{ id: string; name: string }>>([
    { id: 'techno_hyderabad', name: 'Hyderabad' },
    { id: 'coimbatore', name: 'Coimbatore' },
    { id: 'coastal_mumbai', name: 'Mumbai' },
    { id: 'nova_delhi', name: 'Delhi' },
    { id: 'cyber_bangalore', name: 'Bengaluru' },
    { id: 'chennai', name: 'Chennai' },
    { id: 'kolkata', name: 'Kolkata' },
    { id: 'pune', name: 'Pune' },
    { id: 'ahmedabad', name: 'Ahmedabad' },
    { id: 'surat', name: 'Surat' },
    { id: 'lucknow', name: 'Lucknow' },
    { id: 'kanpur', name: 'Kanpur' },
    { id: 'nagpur', name: 'Nagpur' },
    { id: 'indore', name: 'Indore' },
    { id: 'bhopal', name: 'Bhopal' },
    { id: 'visakhapatnam', name: 'Visakhapatnam' },
    { id: 'patna', name: 'Patna' },
    { id: 'ludhiana', name: 'Ludhiana' },
    { id: 'agra', name: 'Agra' },
    { id: 'varanasi', name: 'Varanasi' },
    { id: 'kochi', name: 'Kochi' },
    { id: 'madurai', name: 'Madurai' },
    { id: 'nashik', name: 'Nashik' },
    { id: 'faridabad', name: 'Faridabad' },
    { id: 'gurugram', name: 'Gurugram' },
    { id: 'noida', name: 'Noida' },
    { id: 'chandigarh', name: 'Chandigarh' },
    { id: 'thiruvananthapuram', name: 'Thiruvananthapuram' },
    { id: 'amritsar', name: 'Amritsar' },
    { id: 'vijayawada', name: 'Vijayawada' },
    { id: 'ranchi', name: 'Ranchi' },
    { id: 'guwahati', name: 'Guwahati' },
    { id: 'bhubaneswar', name: 'Bhubaneswar' },
    { id: 'jabalpur', name: 'Jabalpur' },
    { id: 'dehradun', name: 'Dehradun' },
    { id: 'mysuru', name: 'Mysuru' },
    { id: 'hubli', name: 'Hubballi-Dharwad' },
    { id: 'mangaluru', name: 'Mangaluru' },
    { id: 'tirupati', name: 'Tirupati' },
    { id: 'jodhpur', name: 'Jodhpur' },
    { id: 'raipur', name: 'Raipur' },
    { id: 'gwalior', name: 'Gwalior' },
    { id: 'prayagraj', name: 'Prayagraj' },
    { id: 'thrissur', name: 'Thrissur' },
    { id: 'tiruchirappalli', name: 'Tiruchirappalli' },
    { id: 'jalandhar', name: 'Jalandhar' },
    { id: 'aurangabad', name: 'Chhatrapati Sambhajinagar' },
    { id: 'solapur', name: 'Solapur' },
    { id: 'ghaziabad', name: 'Ghaziabad' },
    { id: 'kakinada', name: 'Kakinada' }
  ]);

  useEffect(() => {
    axios.get(`${API}/cities`).then(res => {
      if (Array.isArray(res.data) && res.data.length > 0) {
        const mapped = res.data.filter((c:any)=>c.cache_status==='ready').sort((a:any,b:any)=>a.name.localeCompare(b.name)).map((c: any) => ({
          id: c.id,
          name: c.name || c.display_name || c.id
        }));
        setAvailableCities(mapped);
      }
    }).catch(() => {});
  }, []);

  // ── Stage 9 Multi-Hazard Resilience State ─────────────────────────────────
  const [showMultiHazardPanel, setShowMultiHazardPanel] = useState(false);
  const [multiHazardMapLayer, setMultiHazardMapLayer] = useState<'none' | 'critical_roads' | 'earthquake' | 'flood' | 'cyclone'>('none');
  const [criticalRoadIdsSet, setCriticalRoadIdsSet] = useState<Set<string>>(new Set());

  const handleApplyMultiHazardLayer = (layer: 'none' | 'critical_roads' | 'earthquake' | 'flood' | 'cyclone', criticalRoads?: any[]) => {
    setMultiHazardMapLayer(layer);
    if (layer === 'critical_roads' && Array.isArray(criticalRoads)) {
      const ids = new Set<string>(criticalRoads.map((r: any) => r.road_id));
      setCriticalRoadIdsSet(ids);
      showToast(`🚨 Displaying ${ids.size} Cross-Hazard Critical Lifelines on Map`, 'info');
    } else {
      setCriticalRoadIdsSet(new Set());
      if (layer === 'none') showToast('Map overlay cleared', 'info');
    }
  };

  // ── Production GIS & Three.js Pipeline State (STEP 6, 8, 9, 11, 12, 13) ──
  const [mapError, setMapError] = useState<string | null>(null);
  const [pipelineStats, setPipelineStats] = useState<{ roadCount: number; nodeCount: number; center: [number, number]; backendStatus: string; geometryStatus: string; source?: string } | null>(null);

  const [fps, setFps] = useState(60);
  const threeEngineRef = useRef<ThreeGISRendererEngine | null>(null);
  const threeCanvasRef = useRef<HTMLCanvasElement>(null);

  // Live FPS Monitor (STEP 8 & 12)
  useEffect(() => {
    let frameId = 0, lastTime = performance.now(), frames = 0;
    const updateFps = (now: number) => {
      frames++;
      if (now - lastTime >= 1000) {
        setFps(Math.round((frames * 1000) / (now - lastTime)));
        frames = 0;
        lastTime = now;
      }
      frameId = requestAnimationFrame(updateFps);
    };
    frameId = requestAnimationFrame(updateFps);
    return () => cancelAnimationFrame(frameId);
  }, []);

  // Three.js Window Resize Listener (STEP 11)
  useEffect(() => {
    const onResize = () => {
      threeEngineRef.current?.handleResize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      threeEngineRef.current?.destroy();
    };
  }, []);

  const handleSearchInput = async (val: string) => {
    setSearchQuery(val);
    if (!val.trim() || val.trim().length < 1) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const resp = await axios.get(`${API}/api/v2/search`, {
        params: { q: val, city_id: cityId },
        timeout: 8000,
      });
      setSearchResults(Array.isArray(resp.data) ? resp.data : []);
    } catch {
      setSearchResults([]);
    }
    setSearching(false);
  };

  const handleSelectSearchResult = (res: any) => {
    // Fly camera to result with smooth animation
    setViewState((v: any) => ({
      ...v,
      longitude: res.lon,
      latitude: res.lat,
      zoom: res.road_type === 'motorway' || res.road_type === 'trunk' ? 14 : 16,
      pitch: 55,
      bearing: -8,
      transitionDuration: matchMedia('(prefers-reduced-motion: reduce)').matches?0:1600,
    }));
    setSearchResults([]);
    setSearchQuery(res.name);
    // Highlight matched road in the inspector
    if (res.target_id) {
      const feats = geoData?.features ?? [];
      const matched = feats.find((f: any) =>
        f.properties?.id === res.target_id ||
        f.properties?.osm_id === res.osm_id ||
        f.properties?.id === res.osm_id
      );
      if (matched) setSelectedRoad(matched);
    }
    showToast(`📍 ${res.name} — ${res.source} · ${(res.confidence * 100).toFixed(0)}% confidence`, 'success');
  };

  // ── Stage 1D Road Search & Autocomplete Handlers ───────────────────────────
  const handleRoadSearchInput = (val: string) => {
    setRoadSearchQuery(val);
    if (roadSearchTimeoutRef.current) clearTimeout(roadSearchTimeoutRef.current);
    if (suggestionAbortRef.current) {
      suggestionAbortRef.current.abort();
      suggestionAbortRef.current = null;
    }

    const trimmed = val.trim();
    if (!trimmed || trimmed.length < 1) {
      setRoadSuggestions([]);
      setShowSuggestions(false);
      setSelectedSuggestionIndex(-1);
      setRoadSearchResults([]);
      setRoadSearching(false);
      setIsSuggesting(false);
      return;
    }

    setIsSuggesting(true);
    const seq = ++suggestionSequenceRef.current;
    const abortController = new AbortController();
    suggestionAbortRef.current = abortController;

    roadSearchTimeoutRef.current = setTimeout(async () => {
      try {
        const resp = await axios.get(`${API}/city/${cityId}/roads/suggestions`, {
          params: { q: trimmed, limit: 8 },
          signal: abortController.signal,
          timeout: 4000
        });
        if (seq === suggestionSequenceRef.current) {
          const sugs = Array.isArray(resp.data?.suggestions) ? resp.data.suggestions : [];
          setRoadSuggestions(sugs);
          setShowSuggestions(sugs.length > 0);
          setSelectedSuggestionIndex(-1);
        }
      } catch (err: any) {
        if (axios.isCancel(err) || err.name === 'CanceledError' || err.name === 'AbortError') return;
        if (seq === suggestionSequenceRef.current) {
          setRoadSuggestions([]);
          setShowSuggestions(false);
        }
      } finally {
        if (seq === suggestionSequenceRef.current) {
          setIsSuggesting(false);
        }
      }
    }, 150);
  };

  const handleExecuteRoadSearch = async (queryToSearch: string) => {
    const q = (queryToSearch || roadSearchQuery).trim();
    if (!q) return;
    if (roadSearchTimeoutRef.current) clearTimeout(roadSearchTimeoutRef.current);
    setShowSuggestions(false);
    setRoadSearching(true);

    try {
      const resp = await axios.get(`${API}/city/${cityId}/roads/search`, {
        params: { q, limit: 15 },
        timeout: 6000
      });
      const results = Array.isArray(resp.data?.results) ? resp.data.results : [];
      setRoadSearchResults(results);
      if (results.length === 0) {
        showToast(`No corridors matching "${q}" found in ${cityName || cityId}.`, 'error');
      }
    } catch {
      setRoadSearchResults([]);
      showToast(`Search failed for "${q}".`, 'error');
    } finally {
      setRoadSearching(false);
    }
  };

  const handleSelectSuggestion = (sug: any) => {
    const rName = sug.road_name || 'Unnamed Road';
    setRoadSearchQuery(rName);
    setShowSuggestions(false);
    setSelectedSuggestionIndex(-1);
    handleExecuteRoadSearch(rName);
  };

  const handleRoadSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSuggestions && roadSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSuggestionIndex(prev => (prev + 1) % roadSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSuggestionIndex(prev => (prev <= 0 ? roadSuggestions.length - 1 : prev - 1));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowSuggestions(false);
        setRoadSearchResults([]);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (selectedSuggestionIndex >= 0 && selectedSuggestionIndex < roadSuggestions.length) {
          handleSelectSuggestion(roadSuggestions[selectedSuggestionIndex]);
        } else {
          handleExecuteRoadSearch(roadSearchQuery);
        }
        return;
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleExecuteRoadSearch(roadSearchQuery);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
      setRoadSearchResults([]);
    }
  };

  const handleSelectRoadSearchResult = (item: any) => {
    const roadId = item.road_id ?? item.id;
    const roadName = item.road_name || item.name || 'Unnamed Road';
    const feats = geoData?.features ?? [];
    let matched = feats.find((f:any) => roadId!=null && (f.id===roadId || f.properties?.id===roadId))
      ?? feats.find((f:any) => item.osm_id!=null && (f.properties?.osm_id===item.osm_id || f.properties?.id===item.osm_id));
    if (!matched) {
      showToast('This result has no mapped segment inside the municipality.', 'info');
      return;
    }
    const coords=matched.geometry.coordinates;
    const [lon,lat]=coords[Math.floor(coords.length/2)];
    if (lat && lon) {
      setViewState((v: any) => ({
        ...v,
        latitude: lat,
        longitude: lon,
        zoom: item.road_class === 'motorway' || item.road_class === 'trunk' ? 15 : 16.5,
        pitch: 55,
        bearing: -8,
        transitionDuration: matchMedia('(prefers-reduced-motion: reduce)').matches?0:1400,
      }));
    }

    setRoadSearchResults([]);
    setRoadSearchQuery(roadName);

    {
      matched = {
        ...matched,
        properties: {
          ...matched.properties,
          name: roadName,
          road_name: roadName,
          road_class: item.road_class || matched.properties?.road_class || matched.properties?.highway,
          rci: item.rci ?? matched.properties?.rci,
          criticality: item.criticality ?? matched.properties?.criticality,
          risk_level: item.risk_level || matched.properties?.risk_level,
          boundary_status: matched.properties?.boundary_status || item.boundary_status || 'UNKNOWN',
          road_name_source: item.source_field || matched.properties?.road_name_source || 'OpenStreetMap',
          road_name_language: item.language || matched.properties?.road_name_language || 'en',
        }
      };
    }

    // Stage 5C: Preserve Wildfire Exposure invariants if wildfire simulation has affected this road
    if (wildfireSimResult?.affected_roads && matched?.properties) {
      const targetId = matched.properties.id || matched.id;
      const wfMatch = wildfireSimResult.affected_roads.find((w: any) => w.road_id === targetId || w.road_id === matched.id);
      if (wfMatch) {
        matched.properties.wildfire_exposure = wfMatch;
        matched.properties.exposure_level = wfMatch.exposure_level;
        matched.properties.fire_overlap_length_m = wfMatch.fire_overlap_length_m;
        matched.properties.fire_overlap_ratio = wfMatch.fire_overlap_ratio;
        matched.properties.maximum_fire_probability = wfMatch.maximum_fire_probability;
        matched.properties.nearest_fire_distance_m = wfMatch.nearest_fire_distance_m;
        matched.properties.is_closed = wfMatch.is_closed;
        matched.properties.capacity_multiplier = wfMatch.capacity_multiplier;
        matched.properties.speed_multiplier = wfMatch.speed_multiplier;
      }
    }

    // Stage 7D: Preserve Heatwave Exposure invariants if heatwave simulation has affected this road
    if (heatwaveSimResult?.affected_roads && matched?.properties) {
      const targetId = matched.properties.id || matched.id;
      const hwMatch = heatwaveSimResult.affected_roads.find((h: any) => h.road_id === targetId || h.road_id === matched.id || h.name === roadName);
      if (hwMatch) {
        matched.properties.heatwave_impact = hwMatch;
        matched.properties.utci_category = hwMatch.utci_category;
        matched.properties.utci_deg_c = hwMatch.utci_deg_c;
        matched.properties.rutting_risk = hwMatch.rutting_risk;
        matched.properties.pavement_temp_c = hwMatch.pavement_temp_c;
        matched.properties.speed_multiplier = hwMatch.speed_multiplier ?? 1.0;
        matched.properties.capacity_multiplier = hwMatch.capacity_multiplier ?? 1.0;
        matched.properties.cooling_shelter_distance_m = hwMatch.cooling_shelter_distance_m;
        matched.properties.is_priority_corridor = hwMatch.is_priority_corridor;
      }
    }

    setSelectedRoad(matched);
    showToast(`🛣️ Inspected: ${roadName} (${item.road_class || 'Corridor'})`, 'info');
  };

  // ── Stage 9.5 Budget Recommendation Handlers ──────────────────────────────
  const fetchBudgetRecommendation = useCallback(async (cId: string, currentHazard: string, signal:AbortSignal) => {
    if (!cId) return;
    try {
      setBudgetLoading(true);
      setRecommendedBudget(null);
      const res=await axios.get(API+'/city/'+cId+'/budget/recommendation',{
        params:{hazard:currentHazard},signal,timeout:8000
      });
      if(signal.aborted) return;
      if (res.data?.status === 'SUCCESS') {
        if (res.data?.recommendations) {
          setRecommendedBudget(res.data.recommendations);
        }
      }
    } catch (e) {
      if(!signal.aborted) console.warn('Failed to fetch budget recommendation', e);
    } finally {
      if(!signal.aborted) setBudgetLoading(false);
    }
  }, []);

  const fetchR3BudgetPlan = useCallback(async (cId: string, currentBudgetInr: number, signal: AbortSignal) => {
    if (!cId) return;
    try {
      setR3BudgetLoading(true);
      setR3BudgetPlan(null);
      setR3BudgetError(null);
      const res = await axios.post(`${API}/api/cities/${cId}/recommended-budget`, {
        scenario_id: `scenario_${hazard.toLowerCase()}_2026`,
        available_budget_inr: currentBudgetInr
      }, { timeout: 8000, signal });
      if(signal.aborted)return;
      if (res.data && res.data.status !== 'BUDGET_NOT_COMPUTABLE') {
        setR3BudgetPlan(res.data);
      } else if (res.data?.status === 'BUDGET_NOT_COMPUTABLE') {
        setR3BudgetError(`Budget inputs missing: ${res.data.missing_inputs?.join(', ')}`);
      }
    } catch (e: any) {
      if(signal.aborted)return;
      console.warn('Failed to fetch Stage R3/R4 budget plan:', e);
      setR3BudgetError(e?.message || 'Budget plan calculation failed');
    } finally {
      if(!signal.aborted)setR3BudgetLoading(false);
    }
  }, [hazard]);

  const validBudget = budgetInputCr.trim() !== '' && Number.isFinite(Number(budgetInputCr)) && Number(budgetInputCr)>=0 && Number(budgetInputCr)<=100;
  const handleBudgetSliderChange = (valInr: number) => {
    setBudget(valInr);
    setBudgetInputCr((valInr / 1e7).toFixed(1));
  };

  const handleBudgetInputChange = (valCrStr: string) => {
    setBudgetInputCr(valCrStr);
    const num = parseFloat(valCrStr);
    if (!isNaN(num)) {
      const clamped = Math.max(0, Math.min(100, num));
      setBudget(Math.round(clamped * 1e7));
    }
  };

  const tierBudget = r3BudgetPlan?.scenarios?.[selectedBudgetTier]?.target_budget_inr ?? recommendedBudget?.[selectedBudgetTier]?.target_budget_inr;
  const handleUseRecommendedBudget = () => {
    if (!Number.isFinite(tierBudget) || tierBudget<0 || tierBudget>1e9) return;
    setBudget(Math.round(tierBudget));
    setBudgetInputCr(String(Math.round(tierBudget)/1e7));
  };

  const handleExportRepairPlan = () => {
    const plan = repairReport;
    if (!plan) {
      showToast('⚠️ No computed repair plan available to export', 'error');
      return;
    }
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resilio_${cityId}_repair_plan_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('📥 Modelled repair plan exported as JSON', 'success');
  };

  const handleSelectResilientRoute = (route: any) => {
    setResilientCorridor(route);
    setSelectedRoad(null);
    const hasPolyline = Boolean(route.polyline || (route.decodedCoordinates && route.decodedCoordinates.length >= 2));
    const prov = route.is_live ? 'LIVE GOOGLE ROUTE' : route.is_cached ? 'CACHED GOOGLE ROUTE' : 'RESILIO MODELED FALLBACK';

    setOpStatus({
      state: 'COMPLETE',
      operation: 'EMERGENCY_ANALYSIS',
      phase: hasPolyline ? '3D Green Corridor Engaged' : 'Analytical Route Selected',
      routeAnalysisStatus: 'COMPLETE',
      message: hasPolyline
        ? `3D Green Corridor active to ${route.facilityName} (${route.routeStatus}) · ${route.estimatedDuration} · [${prov}]`
        : `Analytical route selected to ${route.facilityName} (${route.routeStatus}) · ${route.estimatedDuration} · [${prov}]`,
      timestamp: Date.now()
    });

    if (hasPolyline && route.decodedCoordinates && route.decodedCoordinates.length >= 2) {
      setCorridorNotice(null);
      const mid = route.decodedCoordinates[Math.floor(route.decodedCoordinates.length / 2)];
      setViewState((v: any) => ({
        ...v,
        latitude: mid[0],
        longitude: mid[1],
        zoom: 14.2,
        pitch: 60,
        bearing: -12,
        transitionDuration: matchMedia('(prefers-reduced-motion: reduce)').matches?0:1600,
      }));
      showToast(`🚑 3D Green Corridor Engaged: ${route.facilityName} (${route.routeStatus}) · ${route.estimatedDuration}`, 'success');
    } else {
      setCorridorNotice(`ROUTE GEOMETRY UNAVAILABLE — ${prov} Active. No route line displayed.`);
      showToast(`📊 Analytical Route Selected: ${route.facilityName} (${route.routeStatus}) · Geometry modeled analytically`, 'info');
    }
  };

  useEffect(() => {
    if (navStart && navEnd) {
      setRouting(true);
      setOpStatus({
        state: 'RUNNING',
        operation: 'EMERGENCY_ANALYSIS',
        phase: 'Route Analysis',
        facilitiesDiscovered: emergencySvcs.length,
        routeAnalysisStatus: 'RUNNING',
        message: 'Querying response network corridors...',
        timestamp: Date.now()
      });
      axios.get(`${API}/api/v2/route`, {
        params: {
          city_id: cityId,
          mode: routeMode,
          source: navStart.id,
          target: navEnd.id,
          source_lat: navStart.lat,
          source_lon: navStart.lon,
          target_lat: navEnd.lat,
          target_lon: navEnd.lon
        }
      })
      .then(r => {
        setRouteData(r.data);
        if (r.data?.status === 'SUCCESS' && r.data?.polyline?.length) {
          const etaSecs = r.data.estimated_travel_time_seconds;
          const eta = Number.isFinite(etaSecs) && etaSecs>=0
            ? Math.floor(etaSecs/60)+'m '+Math.floor(etaSecs%60)+'s' : 'ETA unavailable';
          const distance = Number.isFinite(r.data.total_distance_meters)
            ? (r.data.total_distance_meters/1000).toFixed(2)+' km' : 'Distance unavailable';
          const routeSummary = 'Modelled route · '+distance+' · '+eta;
          setOpStatus({
            state: 'COMPLETE',
            operation: 'EMERGENCY_ANALYSIS',
            phase: 'Route estimate ready',
            facilitiesDiscovered: emergencySvcs.length,
            routeAnalysisStatus: 'COMPLETE',
            bestResponder: navStart.name || 'Emergency Unit',
            bestResponderEta: eta,
            message: routeSummary,
            timestamp: Date.now()
          });
          setTimeout(() => setOpStatus(p => p.operation === 'EMERGENCY_ANALYSIS' && p.state === 'COMPLETE' ? { ...p, state: 'IDLE' } : p), 5000);
          showToast(routeSummary, 'success');
        } else {
          setOpStatus({
            state: 'FAILED',
            operation: 'EMERGENCY_ANALYSIS',
            phase: 'Inaccessible Route',
            facilitiesDiscovered: emergencySvcs.length,
            routeAnalysisStatus: 'COMPLETE',
            errorMessage: 'No continuous resilient route found for selected mode.',
            message: 'Emergency corridor inaccessible due to severe hazard disruptions.',
            retryAvailable: true,
            timestamp: Date.now()
          });
          showToast('⚠ No continuous resilient route found for selected mode.', 'warning');
        }
      })
      .catch(() => {
        setOpStatus({
          state: 'FAILED',
          operation: 'EMERGENCY_ANALYSIS',
          phase: 'Route Calculation Error',
          facilitiesDiscovered: emergencySvcs.length,
          routeAnalysisStatus: 'COMPLETE',
          errorMessage: 'Emergency routing engine calculation timeout or failure.',
          message: 'Failed to compute emergency route.',
          retryAvailable: true,
          timestamp: Date.now()
        });
        showToast('⚠ Routing engine calculation failed.', 'error');
      })
      .finally(() => setRouting(false));
    } else {
      setRouteData(null);
    }
  }, [navStart, navEnd, routeMode, cityId, showToast, emergencySvcs.length]);

  const mapStage=useRef<HTMLDivElement>(null);
  const manualCamera=useRef(false);
  const mapWidth=()=>mapStage.current?.clientWidth||window.innerWidth;
  const mapHeight=()=>mapStage.current?.clientHeight||window.innerHeight;
  const [viewState, setViewState] = useState(() => {
    const initLon = preloadedData?.center?.[0] || preloadedData?.validated?.centerLon || initialCached?.validated?.centerLon || 0;
    const initLat = preloadedData?.center?.[1] || preloadedData?.validated?.centerLat || initialCached?.validated?.centerLat || 0;
    return {
      longitude: initLon,
      latitude: initLat,
      zoom: 12.5,
      pitch: 52,
      bearing: -12,
      transitionDuration: 0,
    };
  });

  // Only animate selected geometry. Avoid rebuilding all map layers at display refresh rate.
  useEffect(() => {
    if (!selectedRoad) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let timer:number|undefined;
    const sync=()=>{
      clearInterval(timer);
      if(!document.hidden && !reduce.matches)timer=window.setInterval(()=>setDashOffset(v=>(v+1.5)%60),50);
    };
    sync();
    document.addEventListener('visibilitychange',sync);
    reduce.addEventListener('change',sync);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',sync);reduce.removeEventListener('change',sync)};
  }, [selectedRoad]);
  const resetCityDependentState = useCallback(() => {
    setSimHistory([]);
    setSim(false);
    setOpt(false);
    setSelectedRoad(null);
    setActiveEventIdx(null);
    setRepairReport(null);
    setCascadeAnalysis(null);
    setShowCascade(false);
    setNavStart(null);
    setNavEnd(null);
    setRouteData(null);
    setResilientCorridor(null);
    setCorridorNotice(null);
    setShowMultiHazardPanel(false);
    setMultiHazardMapLayer('none');
    setCriticalRoadIdsSet(new Set());
    setSearchQuery('');
    setSearchResults([]);
    setRoadSearchQuery('');
    setRoadSearchResults([]);
    setRoadSearching(false);
    setRoadSuggestions([]);
    setShowSuggestions(false);
    setSelectedSuggestionIndex(-1);
    setIsSuggesting(false);
    setWildfireSimResult(null);
    const coords = DEFAULT_CITY_COORDINATES[cityId] || { lat: 17.3850, lon: 78.4867 };
    setEarthquakeLat(coords.lat);
    setEarthquakeLon(coords.lon);
    setEarthquakeDepthKm(10);
    setCycloneCenterLat(Number((coords.lat + 0.35).toFixed(4)));
    setCycloneCenterLon(Number((coords.lon + 0.35).toFixed(4)));
    if (suggestionAbortRef.current) {
      suggestionAbortRef.current.abort();
      suggestionAbortRef.current = null;
    }
  }, [cityId]);

  // ── Auto-evaluate Budget Recommendation on City/Hazard/Budget Change ──────
  useEffect(() => {
    const controller=new AbortController();
    setR3BudgetLoading(true);
    const timer = setTimeout(()=>fetchR3BudgetPlan(cityId,budget,controller.signal),400);
    return ()=>{controller.abort();clearTimeout(timer)};
  }, [cityId, budget, fetchR3BudgetPlan]);

  // ── Stage 6: Live Wildfire Observations Ingestion Hook ────────────────────
  useEffect(() => {
    setWildfireObservedHotspots([]);
    setWildfireDataQuality(null);
    if(hazard!=='Wildfire' || !cityId || wildfireDataMode!=='NEAR_REAL_TIME')return;
    const controller=new AbortController();
    axios.get(API+'/api/cities/'+encodeURIComponent(cityId)+'/wildfire/live-observations',
      {timeout:10000,signal:controller.signal}).then(({data})=>{
        if(!controller.signal.aborted && Array.isArray(data?.observations)){
          setWildfireObservedHotspots(data.observations);
          setWildfireDataQuality(data.data_quality ?? null);
        }
      }).catch(()=>{ /* Keep the explicit unavailable state. */ });
    return ()=>controller.abort();
  }, [hazard,cityId,wildfireDataMode]);

  // ── Stage 8: Real Road Conditions Ingestion Hook ──────────────────────────
  useEffect(() => {
    if (showRoadConditionLayer && cityId) {
      setRoadConditionLoading(true);
      Promise.all([
        axios.get(`${API}/api/cities/${cityId}/road-conditions?limit=500`, { timeout: 10000 }).catch(() => null),
        axios.get(`${API}/api/cities/${cityId}/road-conditions/coverage`, { timeout: 10000 }).catch(() => null)
      ]).then(([condRes, covRes]) => {
        if (condRes?.data?.observations) {
          setCityRoadConditions(condRes.data.observations);
        }
        if (covRes?.data?.coverage) {
          setRoadConditionCoverage(covRes.data.coverage);
        } else if (covRes?.data) {
          setRoadConditionCoverage(covRes.data);
        }
      }).finally(() => {
        setRoadConditionLoading(false);
      });
    }
  }, [showRoadConditionLayer, cityId]);

  // ── Stage 8A/8H/8I: Pothole Corridor Data Hook ──────────────────────────────────
  useEffect(() => {
    if (showPotholeLayer && cityId) {
      setCorridorLoading(true);
      axios.get(`${API}/api/cities/${cityId}/road-corridors/pothole-filter`, { timeout: 15000 })
        .then(res => {
          const curCount = res.data?.current_corridors ?? res.data?.current_pothole_corridors ?? 0;
          const stCount = res.data?.stale_corridors ?? res.data?.stale_pothole_corridors ?? 0;
          setPotholeApiCounts({ current: curCount, stale: stCount });

          const corridors = Array.isArray(res.data?.corridors)
            ? res.data.corridors
            : [
                ...(Array.isArray(res.data?.pothole_corridors) ? res.data.pothole_corridors : []),
                ...(Array.isArray(res.data?.stale_corridor_details) ? res.data.stale_corridor_details : (Array.isArray(res.data?.stale_corridors) ? res.data.stale_corridors : []))
              ];
          setCityCorridor(corridors);

          const verifiedObs = Array.isArray(res.data?.verified_observations)
            ? res.data.verified_observations
            : corridors.flatMap((c: any) => c.verified_observations || c.provenance_records || []);
          setVerifiedObservations(verifiedObs);
        })
        .catch(err => {
          console.warn('[Stage 8A/8H/8I] Pothole corridor fetch failed:', err.message);
          setPotholeApiCounts({ current: 0, stale: 0 });
          setCityCorridor([]);
          setVerifiedObservations([]);
        })
        .finally(() => setCorridorLoading(false));
    } else if (!showPotholeLayer) {
      setPotholeApiCounts({ current: 0, stale: 0 });
      setCityCorridor([]);
      setVerifiedObservations([]);
    }
  }, [showPotholeLayer, cityId]);

  // ── Stage 8A: Engineering Cross-Section Fetch ─────────────────────────────
  useEffect(() => {
    if (!crossSectionRoadId || !cityId) { setCrossSectionData(null); return; }
    setCrossSectionLoading(true);
    axios.get(`${API}/api/cities/${cityId}/roads/engineering-cross-section/${encodeURIComponent(crossSectionRoadId)}`, { timeout: 10000 })
      .then(res => setCrossSectionData(res.data))
      .catch(() => setCrossSectionData(null))
      .finally(() => setCrossSectionLoading(false));
  }, [crossSectionRoadId, cityId]);

  // ── Stage 8B: Damage Fusion Corridor Data Hook ────────────────────────────
  useEffect(() => {
    if (showDamageFusionLayer && cityId) {
      setFusionLoading(true);
      axios.get(`${API}/api/cities/${cityId}/damage-fusion?limit=250`, { timeout: 15000 })
        .then(res => {
          setFusionCorridors(res.data?.fused_corridors ?? []);
        })
        .catch(err => console.warn('[Stage 8B] Damage fusion fetch failed:', err.message))
        .finally(() => setFusionLoading(false));
    } else if (!showDamageFusionLayer) {
      setFusionCorridors([]);
      setHighlightedCorridorId(null);
    }
  }, [showDamageFusionLayer, cityId]);

  // ── Stage 8A/8B: Reset corridor/pothole/fusion on city change ────────────
  useEffect(() => {
    setCityCorridor([]);
    setShowPotholeLayer(false);
    setConditionFilter('ALL');
    setCrossSectionRoadId(null);
    setCrossSectionData(null);
    setShowDamageFusionLayer(false);
    setFusionCorridors([]);
    setHighlightedCorridorId(null);
  }, [cityId]);

  useEffect(()=>{
    const controller=new AbortController();
    fetchBudgetRecommendation(cityId,hazard,controller.signal);
    return ()=>controller.abort();
  },[cityId,hazard,fetchBudgetRecommendation]);

  const load = useCallback(async () => {
    setLoading(true);
    setMapError(null);
    resetCityDependentState();
    console.log('====================================================');
    console.log(`[STAGE 1: City Selection] City ID: ${cityId}, City Name: ${cityName}`);

    // Check preloadedData from dedicated atomic transition
    if (preloadedData && preloadedData.cityId === cityId) {
      console.log(`[STAGE 1: Preloaded Atomic Twin] Initializing '${cityName}' from transition payload...`);
      setGeoData(preloadedData.geoData);
      // Fit camera to authoritative municipal boundary extent (Stage 9.2D)
      const bounds = fitMunicipalBoundary(
        preloadedData.boundaryMetadata || preloadedData.boundary,
        mapWidth(),
        mapHeight()
      ) || fitMunicipalCamera(
        preloadedData.boundaryMetadata,
        preloadedData.bbox,
        preloadedData.validated,
        mapWidth(),
        mapHeight()
      );
      if (bounds) {
        setViewState(v => ({
          ...v,
          longitude: bounds.longitude,
          latitude: bounds.latitude,
          zoom: bounds.zoom,
          pitch: bounds.pitch,
          bearing: bounds.bearing,
          transitionDuration: 0
        } as any));
      } else if (preloadedData.validated?.centerLon && preloadedData.validated?.centerLat) {
        setViewState(v => ({
          ...v,
          longitude: preloadedData.validated.centerLon,
          latitude: preloadedData.validated.centerLat,
          zoom: 12.5,
          transitionDuration: 0
        } as any));
      }

      if (!threeEngineRef.current) {
        threeEngineRef.current = new ThreeGISRendererEngine(mapWidth(), mapHeight());
        if (threeCanvasRef.current) {
          threeEngineRef.current.attachRenderer(threeCanvasRef.current);
        }
      }
      threeEngineRef.current.buildRoadGeometryAsync(preloadedData.validated.validRoads, preloadedData.validated.centerLon, preloadedData.validated.centerLat);

      setPipelineStats({
        roadCount: preloadedData.validated.validRoads.length,
        nodeCount: preloadedData.validated.nodeCount,
        center: [preloadedData.validated.centerLon, preloadedData.validated.centerLat],
        backendStatus: 'Snapshot loaded',
        geometryStatus: `RESTORED (${preloadedData.validated.skippedCount || 0} anomalies skipped)`,
        source: preloadedData.roadSource || preloadedData.source || 'Source unavailable'
      });

      if (preloadedData.analysis) setAnalysis(preloadedData.analysis);
      if (preloadedData.emergencyServices) setEmergencySvcs(preloadedData.emergencyServices);
      if (preloadedData.boundary) setCityBoundary(preloadedData.boundary);
      if (preloadedData.boundaryMetadata) setBoundaryMetadata(preloadedData.boundaryMetadata);
      if (preloadedData.validated) setRoadBbox([preloadedData.validated.minLon, preloadedData.validated.minLat, preloadedData.validated.maxLon, preloadedData.validated.maxLat]);

      setOpStatus({
        state: 'IDLE',
        operation: 'CITY_LOAD',
        phase: 'Ready',
        phaseStep: 5,
        totalRoads: preloadedData.validated.validRoads.length,
        isCached: preloadedData.isCached,
        snapshotVersion: preloadedData.snapshotVersion || '4.0.0-snapshot',
        message: `Active twin '${cityName}' ready (${preloadedData.validated.validRoads.length.toLocaleString()} mapped corridors).`,
        timestamp: Date.now()
      });

      setLoading(false);
      return;
    }

    // Check client-side in-memory cache for instant navigation
    const cached = getCachedCity(cityId);
    if (cached) {
      console.log(`[STAGE 5: Client Cache Hit] Instant restore for '${cityName}' from client-side memory cache...`);
      setGeoData(cached.geoData);
      // Fit camera to authoritative municipal boundary extent on warm-cache restore (Stage 9.2D)
      const bounds = fitMunicipalBoundary(
        cached.boundaryMetadata || cached.boundary,
        mapWidth(),
        mapHeight()
      ) || fitMunicipalCamera(
        cached.boundaryMetadata,
        cached.viewport?.bbox || (cached as any).bbox,
        cached.validated,
        mapWidth(),
        mapHeight()
      );
      if (bounds) {
        setViewState(v => ({
          ...v,
          longitude: bounds.longitude,
          latitude: bounds.latitude,
          zoom: bounds.zoom,
          pitch: bounds.pitch,
          bearing: bounds.bearing,
          transitionDuration: 0
        } as any));
      } else if (cached.validated?.centerLon && cached.validated?.centerLat) {
        setViewState(v => ({
          ...v,
          longitude: cached.validated.centerLon,
          latitude: cached.validated.centerLat,
          zoom: 12.5,
          transitionDuration: 0
        } as any));
      }

      if (!threeEngineRef.current) {
        threeEngineRef.current = new ThreeGISRendererEngine(mapWidth(), mapHeight());
        if (threeCanvasRef.current) {
          threeEngineRef.current.attachRenderer(threeCanvasRef.current);
        }
      }
      threeEngineRef.current.buildRoadGeometryAsync(cached.validated.validRoads, cached.validated.centerLon, cached.validated.centerLat);

      setPipelineStats({
        roadCount: cached.validated.validRoads.length,
        nodeCount: cached.validated.nodeCount,
        center: [cached.validated.centerLon, cached.validated.centerLat],
        backendStatus: 'Cached snapshot',
        geometryStatus: `RESTORED (${cached.validated.skippedCount} anomalies skipped)`,
        source: cached.source || 'Source unavailable'
      });

      if (cached.analysis) {
        setAnalysis(cached.analysis);
        if (cached.analysis.sim_history?.length) {
          setSimHistory(cached.analysis.sim_history.map((s: any, i: number) => ({
            t: `T${i+1}`, GCC: s.gcc, Reach: s.reach, hazard: s.hazard, intensity: s.intensity,
          })));
        }
      }
      if (cached.emergencyServices) setEmergencySvcs(cached.emergencyServices);
      if (cached.geography) setGeoProfile(cached.geography);
      if (cached.boundary) setCityBoundary(cached.boundary);
      if ((cached as any).boundaryMetadata) setBoundaryMetadata((cached as any).boundaryMetadata);
      if (cached.validated) setRoadBbox([cached.validated.minLon, cached.validated.minLat, cached.validated.maxLon, cached.validated.maxLat]);

      setLoading(false);
      return;
    }

    setLoadMsg('Connecting to prepared snapshot...');
    setOpStatus({
      state: 'RUNNING',
      operation: 'CITY_LOAD',
      phase: 'Snapshot Ingestion',
      phaseStep: 1,
      message: `Checking persistent snapshot storage for '${cityName}'...`,
      timestamp: Date.now()
    });

    try {
      console.log(`[STAGE 2: API Request] Fetching network geometry from backend for ${cityId}...`);
      setLoadMsg('Ingesting road geometry...');

      // Load city model into backend memory from snapshot in <25ms
      try {
        await axios.get(`${API}/city/${cityId}/load`, { timeout: 180000 });
      } catch (e: any) {
        console.warn(`[STAGE 2 Notice] /city/${cityId}/load notice: ${e?.message || e}`);
      }

      setOpStatus(prev => ({
        ...prev,
        phase: 'Geometry Extraction',
        phaseStep: 2,
        message: 'Ingesting verified OpenStreetMap polyline road network...'
      }));

      let geo: any;
      try {
        geo = await axios.get(`${API}/city/${cityId}/geojson?clipped=true&geometry=municipal-v1`, { timeout: 180000 });
      } catch {
        geo = await axios.get(`${API}/city`, { timeout: 180000 });
      }
      console.log(`[STAGE 3: Backend Response] Received data payload for ${cityId}. Status: ${geo.status}, Features Count: ${geo.data?.features?.length ?? 0}`);

      setLoadMsg('Parsing geometry...');
      if (!geo.data?.municipal && geo.data?.features) {
        const {data}=await axios.get(`${API}/api/cities/${cityId}/boundary`,{timeout:30000});
        geo.data=municipalRoads(geo.data.features,data.boundary_geometry??data);
      }
      const rawFeatures = geo.data?.features ?? [];

      setOpStatus(prev => ({
        ...prev,
        phase: 'Graph & Topology Validation',
        phaseStep: 3,
        totalRoads: rawFeatures.length,
        message: `Validating node topology & intersection connectivity (${rawFeatures.length.toLocaleString()} segments)...`
      }));
      const validated = await validateAndProcessGISGraph(rawFeatures, cityId, (processed, total) => {
        setLoadMsg(`Validating corridors: ${processed.toLocaleString()} / ${total.toLocaleString()}...`);
      });

      if (!validated.isValid || validated.validRoads.length === 0) {
        console.error('[STAGE 5 Error] Geometry validation failed or returned 0 valid roads.');
        setMapError('Unable to load city data.');
        setOpStatus({
          state: 'FAILED',
          operation: 'CITY_LOAD',
          phase: 'Validation Error',
          message: 'Zero valid road geometry could be validated from live OpenStreetMap feeds.',
          timestamp: Date.now()
        });
        setLoading(false);
        return;
      }

      setOpStatus(prev => ({
        ...prev,
        phase: '3D WebGL Engine Synthesis',
        phaseStep: 4,
        totalRoads: validated.validRoads.length,
        message: `Synthesizing ${validated.validRoads.length.toLocaleString()} mapped corridors into WebGL renderer...`
      }));
      setLoadMsg('Rendering map...');
      // Pass strictly verified roads to DeckGL to prevent WebGL shader crashes (Black screen solution)
      setGeoData({ ...geo.data, features: validated.validRoads });
      setRoadBbox([validated.minLon, validated.minLat, validated.maxLon, validated.maxLat]);
      if (geo.data?.boundary_metadata) {
        setBoundaryMetadata(geo.data.boundary_metadata);
      }

      // STEP 4 & 10: Compute Bounds & automatically call fitBounds(), center camera, never leave at (0,0,0)
      // Fit camera to authoritative municipal boundary extent (Stage 9.2D)
      const bounds = fitMunicipalBoundary(
        geo.data?.boundary_metadata,
        mapWidth(),
        mapHeight()
      ) || fitMunicipalCamera(
        geo.data?.boundary_metadata,
        geo.data?.bbox,
        validated,
        mapWidth(),
        mapHeight()
      );
      if (bounds) {
        setViewState(v => ({
          ...v,
          longitude: bounds.longitude,
          latitude: bounds.latitude,
          zoom: bounds.zoom,
          pitch: bounds.pitch,
          bearing: bounds.bearing,
          transitionDuration: 0
        } as any));
      } else if (validated?.centerLon && validated?.centerLat) {
        setViewState(v => ({
          ...v,
          longitude: validated.centerLon,
          latitude: validated.centerLat,
          zoom: 12.5,
          transitionDuration: 0
        } as any));
      }

      // Initialize Three.js Safety & Production Lighting Engine (STEP 9, 11, 14)
      if (!threeEngineRef.current) {
        threeEngineRef.current = new ThreeGISRendererEngine(mapWidth(), mapHeight());
        if (threeCanvasRef.current) {
          threeEngineRef.current.attachRenderer(threeCanvasRef.current);
        }
      }
      await threeEngineRef.current.buildRoadGeometryAsync(validated.validRoads, validated.centerLon, validated.centerLat);

      const detectedSource = geo.data?.road_source || geo.data?.source || 'Source unavailable';
      setPipelineStats({
        roadCount: validated.validRoads.length,
        nodeCount: validated.nodeCount,
        center: [validated.centerLon, validated.centerLat],
          backendStatus: 'Snapshot loaded',
        geometryStatus: `VALIDATED (${validated.skippedCount} anomalies skipped)`,
        source: detectedSource
      });

      setOpStatus({
        state: 'COMPLETE',
        operation: 'CITY_LOAD',
        phase: 'Municipal Grid Operational',
        phaseStep: 4,
        totalRoads: validated.validRoads.length,
        message: `Grid online: ${validated.validRoads.length.toLocaleString()} corridors validated and rendered.`,
        timestamp: Date.now()
      });
      setTimeout(() => {
        setOpStatus(prev => prev.operation === 'CITY_LOAD' && prev.state === 'COMPLETE' ? { ...prev, state: 'IDLE' } : prev);
      }, 4000);

      // STEP 8: Print post-rendering verification report
      console.log('====================================================');
      console.log('[STAGE 8 & 9: RENDERED ENGINE STATE]');
      console.log(`  Rendered Roads:    ${validated.validRoads.length}`);
      console.log(`  Rendered Nodes:    ${validated.nodeCount}`);
      console.log(`  Camera Position:   [Lon: ${(bounds?.longitude ?? validated.centerLon).toFixed(4)}, Lat: ${(bounds?.latitude ?? validated.centerLat).toFixed(4)}, Zoom: ${bounds?.zoom ?? 12.5}]`);
      console.log(`  Camera Target:     [${validated.centerLon.toFixed(4)}, ${validated.centerLat.toFixed(4)}, 0.0000]`);
      console.log('====================================================');

      let analysisData = null;
      let emergencyData: any[] = [];
      let geoProfileData = null;
      let boundaryData = null;
      let bdryMetadataObj: any = geo.data?.boundary_metadata || null;

      try {
        const ana = await axios.get(`${API}/city/analysis?city_id=${encodeURIComponent(cityId)}`);
        analysisData = ana.data;
        setAnalysis(ana.data);
        if (ana.data.sim_history?.length) setSimHistory(ana.data.sim_history.map((s: any, i: number) => ({
          t: `T${i+1}`, GCC: s.gcc, Reach: s.reach, hazard: s.hazard, intensity: s.intensity,
        })));
        const svc = await axios.get(`${API}/city/emergency-services`);
        emergencyData = svc.data;
        setEmergencySvcs(svc.data);
        try {
          const geoP = await axios.get(`${API}/city/${cityId}/geography`, { timeout: 15000 });
          if (geoP.data) {
            geoProfileData = geoP.data;
            setGeoProfile(geoP.data);
          }
        } catch { /* geo profile fallback */ }
        // Fetch administrative boundary polygon from OSM cache
        try {
          const bdry = await axios.get(`${API}/city/${cityId}/boundary`, { timeout: 15000 });
          if (bdry.data?.boundary_geometry) {
            boundaryData = bdry.data.boundary_geometry;
            setCityBoundary(bdry.data.boundary_geometry);
          } else if (bdry.data?.coordinates && Array.isArray(bdry.data.coordinates)) {
            boundaryData = bdry.data.coordinates;
            setCityBoundary(bdry.data.coordinates);
          } else if (bdry.data) {
            boundaryData = bdry.data;
            setCityBoundary(bdry.data);
          }
          if (bdry.data) {
            bdryMetadataObj = bdry.data;
            setBoundaryMetadata(bdry.data);
            const refined = fitMunicipalBoundary(bdry.data, mapWidth(), mapHeight());
            if (refined) {
              setViewState(v => ({
                ...v,
                longitude: refined.longitude,
                latitude: refined.latitude,
                zoom: refined.zoom,
                transitionDuration: 0
              } as any));
            }
          }
        } catch { /* boundary fallback - not critical */ }
      } catch { /* Non-critical telemetry fallback */ }

      // Save into client cache for instant repeat visits
      setCachedCity(
        cityId,
        cityName,
        { ...geo.data, features: validated.validRoads },
        validated,
        analysisData,
        emergencyData,
        geoProfileData,
        boundaryData,
        opStatus.snapshotVersion || '4.0.0-snapshot',
        bdryMetadataObj,
        bounds,
        detectedSource
      );

    } catch (err: any) {
      console.error('[STAGE 2 Error] Failed to load or render network data:', err);
      setMapError('No map data available.');
      setOpStatus({
        state: 'FAILED',
        operation: 'CITY_LOAD',
        phase: 'Load Error',
        message: 'Failed to initialize city data from backend.',
        timestamp: Date.now()
      });
      showToast('⚠ Loading failed. Is the API server reachable?', 'error');
    } finally {
      setLoading(false);
    }
  }, [cityId, cityName, showToast]);

  useEffect(() => { load(); }, [load]);

  const handleSimulate = async () => {
    if (!geoData) return;
    const roadCount = geoData.features?.length || 0;
    const batchCount = Math.ceil(roadCount / 10);
    setSim(true);
    setLoadMsg(`Simulating ${HAZARD_EMOJIS[hazard] || '⚡'} ${hazard} across ${batchCount} batches...`);
    setOpStatus({
      state: 'QUEUED',
      operation: 'SIMULATION',
      phase: 'Job Queued',
      phaseStep: 1,
      hazard,
      intensity,
      batchSize: 10,
      totalRoads: roadCount,
      totalBatches: batchCount,
      completedBatches: 0,
      activeWorkers: undefined,
      networkCascadeStatus: 'QUEUED',
      emergencyStatus: 'QUEUED',
      message: `Enqueued ${hazard} simulation across ${batchCount} batches of 10...`,
      timestamp: Date.now()
    });

    try {
      setOpStatus(prev => ({
        ...prev,
        state: 'RUNNING',
        phase: 'Parallel Hazard Computation',
        phaseStep: 2,
        networkCascadeStatus: 'RUNNING',
        emergencyStatus: 'QUEUED',
        message: `Worker pool computing physical fragility curves (${hazard} @ ${(intensity * 100).toFixed(0)}%)...`
      }));

      // Stage 3: Enqueue asynchronous simulation job
      let simResponseData: any = null;
      const simPayload = {
        hazard,
        intensity,
        mode: simMode,
        seed: simSeed,
        rainfall_mm: hazard === 'Flood' ? floodRainfallMm : (hazard === 'Cyclone' ? cycloneRainfallMm : undefined),
        rainfall_duration_hrs: hazard === 'Flood' ? floodDurationHrs : undefined,
        epicenter: hazard === 'Earthquake' ? { lat: earthquakeLat, lon: earthquakeLon, depth_km: earthquakeDepthKm, source_assumption: 'point_source_depth_attenuation' } : undefined,
        storm_center: hazard === 'Cyclone' ? { lat: cycloneCenterLat, lon: cycloneCenterLon } : undefined,
        center_lat: hazard === 'Cyclone' ? cycloneCenterLat : undefined,
        center_lon: hazard === 'Cyclone' ? cycloneCenterLon : undefined,
        max_wind_speed_kmh: hazard === 'Cyclone' ? cycloneWindSpeedKmh : (hazard === 'Wildfire' ? wildfireWindSpeedKmh : undefined),
        wind_direction_deg: hazard === 'Cyclone' ? cycloneWindDirectionDeg : (hazard === 'Wildfire' ? wildfireWindDirectionDeg : undefined),
        storm_surge_m: hazard === 'Cyclone' ? cycloneSurgeM : undefined,
        initial_intensity: hazard === 'Wildfire' ? wildfireIntensityLevel : undefined,
        forecast_hours: hazard === 'Wildfire' ? wildfireForecastHours : undefined,
        temperature_c: hazard === 'Wildfire' ? wildfireTempC : undefined,
        relative_humidity_pct: hazard === 'Wildfire' ? wildfireRhPct : undefined,
        confidence_threshold: hazard === 'Wildfire' ? wildfireConfidenceThreshold : undefined
      };
      let acceptedJob = false;
      try {
        if (hazard === 'Wildfire') {
          const endpoint = wildfireDataMode === 'NEAR_REAL_TIME'
            ? `${API}/api/cities/${cityId}/simulate/wildfire-live`
            : `${API}/api/cities/${cityId}/simulate/wildfire`;
          const directRes = await axios.post(endpoint, {
            ...simPayload,
            force_offline: wildfireDataMode === 'OFFLINE_SCENARIO'
          }, { timeout: 45000 });
          simResponseData = directRes.data;
          if (directRes.data?.wildfire_result) {
            setWildfireSimResult(directRes.data.wildfire_result);
          }
        } else if (hazard === 'Cyclone') {
          const directRes = await axios.post(`${API}/api/cities/${cityId}/simulate/cyclone`, simPayload, { timeout: 30000 });
          simResponseData = directRes.data;
        } else if (hazard === 'Heatwave') {
          const endpoint = `${API}/api/cities/${cityId}/simulate/heatwave`;
          const directRes = await axios.post(endpoint, {
            ...simPayload,
            ambient_temp_c: heatwaveTempC,
            relative_humidity_pct: heatwaveRhPct,
            wind_speed_kmh: heatwaveWindSpeedKmh,
            solar_radiation_ghi_w_m2: heatwaveGhi
          }, { timeout: 45000 });
          simResponseData = directRes.data;
          if (directRes.data?.heatwave_result) {
            setHeatwaveSimResult(directRes.data.heatwave_result);
          }
        } else {
          const enqueueRes = await axios.post(`${API}/api/cities/${cityId}/simulations`, simPayload, { timeout: 10000 });
          const jobId = enqueueRes.data?.job_id;

        if (jobId) {
          acceptedJob = true;
          // Poll job status until COMPLETED or FAILED
          let pollAttempts = 0;
          while (pollAttempts < 240) { // Poll for up to 60 seconds (250ms interval)
            await new Promise(res => setTimeout(res, 250));
            pollAttempts++;

            try {
              const statusRes = await axios.get(`${API}/api/simulations/${jobId}`, { timeout: 10000 });
              const currentJob = statusRes.data;

              if (currentJob.status === 'PROCESSING') {
                setOpStatus(prev => ({
                  ...prev,
                  state: 'RUNNING',
                  hazard,
                  intensity,
                  totalBatches: currentJob.total_batches || batchCount,
                  completedBatches: currentJob.completed_batches || 0,
                  activeWorkers: currentJob.active_workers,
                  networkCascadeStatus: 'RUNNING',
                  emergencyStatus: 'QUEUED',
                  message: `Worker pool computing batch ${currentJob.completed_batches || 0}/${currentJob.total_batches || batchCount} (${hazard} @ ${(intensity * 100).toFixed(0)}%)...`
                }));
              } else if (currentJob.status === 'AGGREGATING') {
                setOpStatus(prev => ({
                  ...prev,
                  state: 'RUNNING',
                  hazard,
                  intensity,
                  totalBatches: currentJob.total_batches || batchCount,
                  completedBatches: currentJob.total_batches || batchCount,
                  activeWorkers: currentJob.active_workers,
                  networkCascadeStatus: 'COMPLETE',
                  emergencyStatus: 'RUNNING',
                  message: 'Deterministic merge complete. Evaluating topological graph connectivity & cascade...'
                }));
              } else if (currentJob.status === 'COMPLETED') {
                simResponseData = currentJob.result;
                break;
              } else if (currentJob.status === 'FAILED' || currentJob.status === 'CANCELLED') {
                throw new Error(currentJob.error || 'Simulation stopped.');
              }
            } catch (pollErr: any) {
              if (!axios.isAxiosError(pollErr) || pollErr.response?.status === 404) throw pollErr;
            }
          }
          if (!simResponseData) throw new Error('No worker result received. Check the job before retrying.');
        }
      }
    } catch (enqueueErr) {
        if (acceptedJob || !axios.isAxiosError(enqueueErr) || ![404,405].includes(enqueueErr.response?.status ?? 0)) throw enqueueErr;
        console.warn('Async job endpoint fallback to direct disaster simulation:', enqueueErr);
      }

      // Fallback to direct /city/disaster if async response wasn't captured
      if (!simResponseData) {
        const r = await axios.post(`${API}/cities/${encodeURIComponent(cityId)}/disaster`, simPayload);
        simResponseData = r.data;
      }
      const r = { data: simResponseData };
      if (r.data?.geo_intelligence?.applicable === false) {
        showToast(`⚠️ Implausible Simulation: ${r.data.summary || r.data.geo_intelligence.reasoning}`, 'warning');
        setSim(false);
        setLoadMsg('');
        setOpStatus({
          state: 'COMPLETE',
          operation: 'SIMULATION',
          phase: 'Hazard Inapplicable',
          message: r.data.summary || r.data.geo_intelligence.reasoning,
          timestamp: Date.now()
        });
        setTimeout(() => setOpStatus(prev => prev.state === 'COMPLETE' ? { ...prev, state: 'IDLE' } : prev), 4000);
        return;
      }
      let updatedFeatures = geoData.features;
      if (r.data?.edge_updates && geoData?.features) {
        const updateMap = new Map<string | number, Record<string, any>>(r.data.edge_updates.map((u: any) => [u.id ?? u.edge_id, u] as const));
        updatedFeatures = geoData.features.map((f: any) => {
          const fid = f.properties?.id ?? f.properties?.osm_id;
          const upd = updateMap.get(fid) || updateMap.get(f.id);
          if (upd) {
            return {
              ...f,
              properties: {
                ...f.properties,
                failure_probability: upd.failure_probability,
                damage_type: upd.damage_type,
                damage_state: upd.damage_state,
                rci: upd.rci,
                current_speed_kmh: upd.current_speed_kmh,
                pga_g: upd.pga_g,
                epicentral_distance_km: upd.epicentral_distance_km,
                age_provenance: upd.age_provenance,
                structural_state: upd.structural_state,
                navigability: upd.navigability,
                hazard_specific_metrics: upd.hazard_specific_metrics,
                is_closed: upd.is_closed,
                closure_probability: upd.closure_probability,
                capacity_multiplier: upd.capacity_multiplier,
                speed_multiplier: upd.speed_multiplier,
                debris_extent_m: upd.debris_extent_m,
                blockage_probability: upd.blockage_probability,
                is_blocked_by_debris: upd.is_blocked_by_debris,
                wildfire_exposure: upd.wildfire_exposure,
                exposure_level: upd.wildfire_exposure?.exposure_level ?? upd.exposure_level,
                fire_overlap_length_m: upd.wildfire_exposure?.fire_overlap_length_m,
                fire_overlap_ratio: upd.wildfire_exposure?.fire_overlap_ratio,
                maximum_fire_probability: upd.wildfire_exposure?.maximum_fire_probability,
                nearest_fire_distance_m: upd.wildfire_exposure?.nearest_fire_distance_m,
                estimated_fire_arrival_time_hrs: upd.wildfire_exposure?.estimated_fire_arrival_time_hrs
              }
            };
          }
          return f;
        });
        setGeoData({ ...geoData, features: updatedFeatures });
      }
      if (r.data?.wildfire_result) {
        setWildfireSimResult(r.data.wildfire_result);
      }
      let anaData = null;
      try {
        const ana = await axios.get(`${API}/city/analysis?city_id=${encodeURIComponent(cityId)}`);
        anaData = ana.data;
        setAnalysis(anaData);
      } catch { /* Fallback */ }
      const gcc   = r.data?.giant_component_pct;
      const reach = r.data?.reachability_pct;
      setRepairReport(null); // Clear optimization repair report when running raw disaster simulation
      const logEntry = {
        t: `T${simHistory.length+1}`, GCC: gcc, Reach: reach, hazard, intensity,
        edge_updates: r.data?.edge_updates || null,
        analysis: anaData || analysis,
        repair_report: null,
        cascade_analysis: r.data?.cascade_analysis || null,
        summary: r.data?.summary || `${hazard} at ${(intensity*100).toFixed(0)}%`,
        probabilistic_connectivity: r.data?.probabilistic_connectivity || null,
        liu_dta: r.data?.liu_dta || null,
        wu_connectivity: r.data?.wu_connectivity || null
      };
      if (r.data?.cascade_analysis) {
        setCascadeAnalysis(r.data.cascade_analysis);
        setShowCascade(true);
      }
      setSimHistory(h => {
        const newHist = [...h, logEntry];
        setActiveEventIdx(newHist.length - 1);
        return newHist;
      });

      if(innerWidth>=960) setResultsOpen(true);
      const execMeta = r.data?.execution_meta;
      const affectedRoads = typeof r.data?.affected_edges === 'number'
        ? r.data.affected_edges
        : (r.data?.edge_updates?.filter((e: any) => e.is_affected || (e.failure_probability ?? 0) >= 0.25)?.length ?? 0);
      const affectedFacilities = emergencySvcs?.some((s:any)=>typeof s.at_risk==='boolean') ? emergencySvcs.filter((s:any)=>s.at_risk).length : undefined;
      setOpStatus({
        state: 'COMPLETE',
        operation: 'SIMULATION',
        phase: 'Scenario Complete',
        phaseStep: 4,
        hazard,
        intensity,
        batchSize: execMeta?.batch_size || 10,
        totalBatches: execMeta?.total_batches || batchCount,
        completedBatches: execMeta?.total_batches || batchCount,
        totalRoads: execMeta?.total_roads || roadCount,
        activeWorkers: execMeta?.worker_count,
        networkCascadeStatus: 'COMPLETE',
        emergencyStatus: 'COMPLETE',
        gcc: gcc,
        reach: reach,
        affectedRoadsCount: affectedRoads,
        affectedFacilitiesCount: affectedFacilities,
        timings: execMeta?.phase_timings_ms,
        message: r.data.summary || `Simulated ${hazard} successfully across ${batchCount} batches.`,
        timestamp: Date.now()
      });
      setTimeout(() => {
        setOpStatus(prev => prev.operation === 'SIMULATION' && prev.state === 'COMPLETE' ? { ...prev, state: 'IDLE' } : prev);
      }, 7000);

      showToast(hazard+' scenario complete', 'success');
    } catch (err: any) {
      showToast('⚠ Simulation failed — check backend logs.', 'error');
      setOpStatus({
        state: 'FAILED',
        operation: 'SIMULATION',
        phase: 'Simulation Interrupted',
        hazard,
        intensity,
        errorMessage: err?.response?.data?.detail || err?.message || 'Worker task timeout or connection disruption.',
        retryAvailable: true,
        message: 'Disaster simulation failed — worker pipeline error.',
        timestamp: Date.now()
      });
    }
    setSim(false);
  };

  const handleOptimize = async () => {
    if (!geoData || !validBudget || optimizing || simRunning) return;
    setOpt(true);
    setOpStatus({
      state: 'RUNNING',
      operation: 'OPTIMIZATION',
      phase: 'OPTIMIZATION INITIALIZED',
      phaseStep: 1,
      budget,
      candidateEvaluationStatus: 'RUNNING',
      totalRoads: geoData.features?.length || 0,
      message: `Initializing municipal corridor optimization for ₹${(budget / 1e7).toFixed(2)} Cr...`,
      timestamp: Date.now()
    });

    try {
      // Step 2 Progress
      setOpStatus(prev => ({
        ...prev,
        phase: 'CANDIDATES IDENTIFIED',
        phaseStep: 2,
        message: 'Evaluating municipal boundary containment & high-risk corridors...'
      }));

      // Step 3 Progress
      setOpStatus(prev => ({
        ...prev,
        phase: 'BUDGET ALLOCATION',
        phaseStep: 3,
        message: `Allocating ₹${(budget / 1e7).toFixed(2)} Cr across eligible municipal corridors...`
      }));

      const r = await axios.post(`${API}/city/optimize`, {
        city_id: cityId,
        snapshot_version: opStatus.snapshotVersion || '4.0.0-snapshot',
        boundary_hash: boundaryMetadata?.sha256 || boundaryMetadata?.boundary_hash,
        budget,
        hazard,
        optimization_parameters: {
          allow_crossing: true,
          forbid_outside: true
        }
      });

      // Step 4 Progress
      setOpStatus(prev => ({
        ...prev,
        phase: 'REPAIR SELECTION',
        phaseStep: 4,
        message: `Selected ${r.data?.repaired_roads_count || 0} corridors for structural reinforcement.`
      }));

      // Step 5 Progress
      setOpStatus(prev => ({
        ...prev,
        phase: 'NETWORK IMPACT',
        phaseStep: 5,
        message: `Recalculating network resilience: ${r.data?.old_resilience_score} → ${r.data?.new_resilience_score}/100...`
      }));

      if (r.data?.edge_updates && geoData?.features) {
        const updateMap = new Map<string | number, Record<string, any>>(r.data.edge_updates.map((u: any) => [u.id ?? u.edge_id, u] as const));
        const updatedFeatures = geoData.features.map((f: any) => {
          const fid = f.properties?.id ?? f.properties?.osm_id;
          const upd = updateMap.get(fid) || updateMap.get(f.id);
          if (upd) {
            return {
              ...f,
              properties: {
                ...f.properties,
                failure_probability: upd.failure_probability,
                damage_type: upd.damage_type,
                damage_state: upd.damage_state || 'none',
                rci: upd.rci
              }
            };
          }
          return f;
        });
        setGeoData({ ...geoData, features: updatedFeatures });
      }

      let anaData = null;
      try {
        const ana = await axios.get(`${API}/city/analysis?city_id=${encodeURIComponent(cityId)}`);
        anaData = ana.data;
        setAnalysis(anaData);
      } catch { /* Fallback */ }

      setRepairReport({...r.data,budget_allocated_inr:r.data.budget_allocated_inr ?? r.data.budget_allocated ?? budget});
      setResultsOpen(true);
      if(innerWidth<960)setControlsOpen(false);
      const optEntry = {
        t: `T${simHistory.length+1} (Opt)`,
        GCC: r.data.giant_component_pct,
        Reach: r.data.reachability_pct,
        hazard: `${hazard} Optimized`,
        intensity,
        edge_updates: r.data?.edge_updates || null,
        analysis: anaData || analysis,
        repair_report: r.data,
        is_optimize: true,
        summary: r.data.summary || `Restored ${r.data.repaired_roads_count || 0} corridors`
      };
      setSimHistory(h => {
        const newHist = [...h, optEntry];
        setActiveEventIdx(newHist.length - 1);
        return newHist;
      });

      const upgradedCount = r.data?.repaired_roads_count || 0;
      setOpStatus({
        state: 'COMPLETE',
        operation: 'OPTIMIZATION',
        phase: 'OPTIMIZATION COMPLETE',
        phaseStep: 6,
        budget,
        candidateEvaluationStatus: 'COMPLETE',
        roadsUpgraded: upgradedCount,
        budgetUtilized: r.data?.total_cost || 0,
        totalRoads: geoData.features?.length || 0,
        message: r.data.summary || `Restored ${upgradedCount} corridors with ₹${((r.data?.total_cost || budget) / 1e7).toFixed(2)} Cr budget.`,
        timestamp: Date.now()
      });
      setTimeout(() => {
        setOpStatus(prev => prev.operation === 'OPTIMIZATION' && prev.state === 'COMPLETE' ? { ...prev, state: 'IDLE' } : prev);
      }, 5000);

      showToast(`✓ ${upgradedCount} corridors restored — resilience → ${r.data.new_resilience_score}/100`, 'success');
    } catch (err: any) {
      showToast('⚠ Optimization failed.', 'error');
      setOpStatus({
        state: 'FAILED',
        operation: 'OPTIMIZATION',
        phase: 'Optimization Interrupted',
        budget,
        errorMessage: err?.response?.data?.detail || err?.message || 'Budget optimization execution error.',
        retryAvailable: true,
        message: 'Infrastructure optimization failed.',
        timestamp: Date.now()
      });
    }
    setOpt(false);
  };

  const handleEventClick = (idx: number, event: any) => {
    setActiveEventIdx(idx);
    if (event.edge_updates && geoData?.features) {
      const updateMap = new Map<string | number, Record<string, any>>(event.edge_updates.map((u: any) => [u.id ?? u.edge_id, u] as const));
      const updatedFeatures = geoData.features.map((f: any) => {
        const fid = f.properties?.id ?? f.properties?.osm_id;
        const upd = updateMap.get(fid) || updateMap.get(f.id);
        if (upd) {
          return {
            ...f,
            properties: { ...f.properties, failure_probability: upd.failure_probability, damage_type: upd.damage_type, rci: upd.rci }
          };
        }
        return f;
      });
      setGeoData((prev: any) => ({ ...prev, features: updatedFeatures }));
    }
    if (event.analysis) {
      setAnalysis(event.analysis);
    }
    setRepairReport(event.repair_report || null);
    if (event.cascade_analysis) {
      setCascadeAnalysis(event.cascade_analysis);
      setShowCascade(true);
    } else {
      setCascadeAnalysis(null);
      setShowCascade(false);
    }
    if (geoData?.features?.length) {
      const f = geoData.features[Math.floor(geoData.features.length / 2)];
      const [lon, lat] = f.geometry.coordinates[0];
      setViewState((v: any) => ({ ...v, longitude: lon, latitude: lat, zoom: 13.2, pitch: 65, bearing: 25, transitionDuration: matchMedia('(prefers-reduced-motion: reduce)').matches?0:1300 }));
    }
    showToast(`📋 Displaying exact map results & report for ${event.hazard} (${event.t})`, 'info');
  };

  // Strictly filter out OUTSIDE roads from map display; INSIDE and CROSSING are displayed (Stage 9.1)
  const edges = useMemo(() => {
    const raw = geoData?.features ?? [];
    return raw.filter((f: any) => f.properties?.boundary_status !== 'OUTSIDE');
  }, [geoData]);
  const health = useMemo(()=>{
    const buckets = [
      {l:'Excellent',v:0,col:'#00ff9d'},{l:'Good',v:0,col:'#78ff50'},
      {l:'Moderate',v:0,col:'#ffd200'},{l:'Poor',v:0,col:'#ff641e'},
      {l:'Critical',v:0,col:'#ff2850'},{l:'Closed',v:0,col:'#dc143c'},
      {l:'Unscored',v:0,col:'#83909e'}
    ];
    let total=0, count=0;
    for(const edge of edges) {
      const p=edge.properties || {};
      if(Number.isFinite(p.rci)){total+=p.rci;count++}
      const color=roadColor(p);
      const index=roadPalette.indexOf(color);
      buckets[index].v++;
    }
    return {buckets,average:count?total/count:null};
  },[edges]);
  const failingCount = health.buckets[4].v;
  const avgRci = health.average ?? 0;
  const avgCrit = analysis?.average_criticality ?? 0;

  const geoContainmentStats = useMemo(() => {
    let inside=0, crossing=0;
    for (const f of edges) {
      if (f.properties?.boundary_status==='INSIDE') inside++;
      if (f.properties?.boundary_status==='CROSSING_BOUNDARY') crossing++;
    }
    return {inside,crossing,outside:geoData?.municipal?.outside??0};
  },[edges,geoData]);

  const getEdgeColor = useCallback((f: any): Color => {
    if (debugContainmentColors) {
      if (f.properties?.boundary_status==='INSIDE') return [0,255,157,240];
      if (f.properties?.boundary_status==='CROSSING_BOUNDARY') return [255,217,61,240];
      return [154,169,181,200];
    }
    return roadColor(f.properties);
  }, [debugContainmentColors]);

  const shape = boundaryMetadata?.boundary_geometry ?? cityBoundary?.boundary_geometry ?? cityBoundary;
  const mask = useMemo(()=>shape?.type==='Polygon'||shape?.type==='MultiPolygon'? municipalMask(shape):null,[shape]);
  const boundaryPaths = useMemo(()=>extractBoundaryPaths(shape),[shape]);
  const [extraStreets,setExtraStreets]=useState<Street[]>([]);
  const [visionLines,setVisionLines]=useState<RoadPoint[][]>([]);
  const [coverageOpen,setCoverageOpen]=useState(false);
  const [stationCache,saveStations]=useState<{places:any[];time:number}|null>(null);
  const [autoScan,setAutoScan]=useState(false);
  const streetKey=[cityId,boundaryMetadata?.boundary_hash??boundaryMetadata?.sha256??'',edges.length].join('/');
  const studyRoads=useMemo(()=>extraStreets.length?edges.concat(extraStreets.map((r,i)=>({
    geometry:{type:'LineString',coordinates:r.path},properties:{id:'osm-'+r.way+'-'+i,road_name:r.name,
      is_bridge:r.bridge,is_tunnel:r.tunnel,condition_source:'UNOBSERVED'}
  }))):edges,[edges,extraStreets]);
  const study=useGroundStudy(cityId,boundaryPaths,studyRoads,hazard);
  const screening=study.result;
  const relief=is3DMode && !!study.dem;
  const terrainZoom=study.dem?.zoom;
  const [pickedAt,setPickedAt]=useState<{index:number;point?:RoadPoint}|null>(null);
  const [stationFocus,focusStation]=useState<{facility:Facility;road:any}|null>(null);
  useEffect(()=>{focusStation(null);setSelectedRoad(null);setPickedAt(null);},[cityId]);
  useEffect(()=>{if(selectedRoad)focusStation(null);},[selectedRoad]);
  const selectedForLookup=useMemo(()=>{
    const road=selectedRoad??(screening&&study.inspect!=null?studyRoads[study.inspect]:null);
    if(!road)return null;
    if(selectedRoad&&roadOrigin(road))return road;
    if(!selectedRoad)return {...road,selectedPosition:pickedAt?.index===study.inspect?pickedAt?.point:undefined};
    return edges.find((e:any)=>e.properties?.id===road.properties?.id)??road;
  },[selectedRoad,screening,study.inspect,edges,studyRoads,pickedAt]);
  const lookup=useFacilities(cityId,roadOrigin(selectedForLookup),stationCache);
  const pickStudy=useCallback((index:number,point?:RoadPoint)=>{
    setPickedAt({index,point});focusStation(null);
    study.pick(index);
    setResultsOpen(true);
    if(innerWidth<960)setControlsOpen(false);
  },[study.pick]);
  const overlayColor=useCallback((index:number):Color=>{
    const level=screening?.classes[index];
    return level===2?[255,121,52,255]:level===1?[83,157,148,205]:[146,152,165,170];
  },[screening]);
  const frameCity=useCallback((duration=560)=>{
    const stage=mapStage.current;
    if(!stage?.clientWidth||!stage.clientHeight||!shape)return;
    const bounds=fitMunicipalBoundary(shape,stage.clientWidth,stage.clientHeight);
    if(!bounds)return;
    manualCamera.current=false;
    setIs3DMode(false);
    setViewState(v=>({...v,longitude:bounds.longitude,latitude:bounds.latitude,zoom:bounds.zoom,
      pitch:0,bearing:0,transitionDuration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:duration}));
  },[shape]);
  useEffect(()=>{
    manualCamera.current=false;
    const stage=mapStage.current;
    if(!stage || !shape || loading)return;
    frameCity(0);
    let width=stage.clientWidth,height=stage.clientHeight, timer=0;
    const observer=new ResizeObserver(()=>{
      if(width===stage.clientWidth && height===stage.clientHeight)return;
      width=stage.clientWidth;height=stage.clientHeight;
      clearTimeout(timer);
      timer=window.setTimeout(()=>{if(!manualCamera.current)frameCity(320);},120);
    });
    observer.observe(stage);
    return ()=>{clearTimeout(timer);observer.disconnect();};
  },[cityId,frameCity,shape,loading]);
  useEffect(()=>{if(selectedRoad)manualCamera.current=true;},[selectedRoad]);


  const [checking,setChecking]=useState(false);
  const streetRequest=useRef<AbortController|null>(null);
  useEffect(()=>{
    setExtraStreets([]);
    setVisionLines([]);setCoverageOpen(false);setChecking(false);setAutoScan(false);saveStations(null);
    const controller=new AbortController();
    const canonical=boundaryMetadata?.city_id??cityId;
    if(mask&&edges.length){
      const local=['coastal_mumbai','nova_delhi','techno_hyderabad'].includes(canonical)?
        fetch('/streets/'+canonical+'.json',{signal:controller.signal}).then(r=>r.json()).then(doc=>doc.roads).catch(()=>[]):[];
      Promise.all([streetCache(streetKey).catch(()=>null),local]).then(async([cached,bundled])=>{
        if(controller.signal.aborted||streetRequest.current)return;
        const items=cached?.roads??bundled;
        const safe:Street[]=Array.isArray(items)?items.flatMap((s:Street)=>mask.clip(s.path).parts.map(path=>({...s,path}))):[];
        if(cached?.places)saveStations({places:cached.places,time:cached.time});
        setExtraStreets(prev=>prev.length?prev:safe);
        const bounds=extent(boundaryPaths);
        if(cached||tiles(bounds).length!==1||controller.signal.aborted)return;
        const scan=new AbortController();
        streetRequest.current=scan;
        setAutoScan(true);
        try{
          let places:any[]=[];
          const additions=await scanCity(bounds,mask,edges,safe,scan.signal,()=>{},items=>{places=items;});
          if(scan.signal.aborted||controller.signal.aborted)return;
          setExtraStreets(additions);saveStations({places,time:Date.now()});
          void streetCache(streetKey,additions,places).catch(()=>{});
          if(additions.length>safe.length)showToast('Added '+(additions.length-safe.length).toLocaleString()+' mapped street segments. Run terrain again to include them.','success');
        }catch{
          if(!scan.signal.aborted)showToast('Street refresh unavailable. Showing the saved network. Retry in Scan roads.','warning');
        }finally{
          if(streetRequest.current===scan){streetRequest.current=null;setAutoScan(false);}
        }
      }).catch(()=>{});
    }
    return ()=>{controller.abort();streetRequest.current?.abort();streetRequest.current=null;};
  },[cityId,mask,boundaryMetadata?.city_id,streetKey]);

  async function findStreets(){
    if (!mask || !edges.length || streetRequest.current) return;
    const controller=new AbortController();
    streetRequest.current=controller;
    setChecking(true);
    const timer=setTimeout(()=>controller.abort(),30000);
    try {
      const ways=await fetchStreets(viewState.longitude,viewState.latitude,controller.signal);
      if (controller!==streetRequest.current) return;
      const added=missingStreets(ways,mask,edges,extraStreets);
      if (added.length){
        study.clear();setExtraStreets(prev=>prev.concat(added));
        if(renderMode==='BOUNDARY_ONLY')setRenderMode('ALL');
        showToast(`Added ${added.length} mapped segments in blue. Run terrain again to include them.`,'success');
      } else showToast('No additional mapped streets near the map centre.','info');
    } catch {
      if(controller===streetRequest.current)showToast('OpenStreetMap unavailable. Saved roads are still visible. Try again later.','warning');
    } finally {
      clearTimeout(timer);
      if(controller===streetRequest.current){streetRequest.current=null;setChecking(false);}
    }
  }

  const rciHist = useMemo(() => [0, 20, 40, 60, 80].map(b => ({
    range: `${b}–${b+20}`,
    count: edges.filter((f: any) => { const r = f.properties?.rci; return Number.isFinite(r) && r >= b && (r < b+20 || (b===80 && r===100)); }).length,
  })), [edges]);
  const simChart = simHistory;

  const flyTo = useCallback(([longitude,latitude]:number[],zoom:number)=>{
    if(!Number.isFinite(longitude) || !Number.isFinite(latitude))return;
    setViewState(v=>({...v,longitude,latitude,zoom,transitionDuration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:850}));
  },[]);
  function locateFacility(facility:Facility){
    focusStation({facility,road:selectedForLookup});
    setSelectedRoad(null);setShowServices(true);setIs3DMode(false);
    setViewState(v=>({...v,pitch:0,bearing:0}));
    if(innerWidth<960){setResultsOpen(false);setControlsOpen(false);}
    manualCamera.current=true;
    flyTo([facility.lon,facility.lat],15);
  }
  const savedPins=useMemo(()=>{
    if(!mask||!stationCache?.places?.length)return emergencySvcs;
    const [w,s,e,n]=extent(boundaryPaths);
    return nearby(stationCache.places,[(w+e)/2,(s+n)/2],Infinity).filter(f=>mask.contains(f.lon,f.lat));
  },[stationCache,mask,emergencySvcs,boundaryPaths]);
  const servicePins=useMemo(()=>stationFocus?[stationFocus.facility]:
    selectedForLookup?(lookup.data?.items??[]):savedPins,[stationFocus,selectedForLookup,lookup.data,savedPins]);
  const visibleCorridors=useMemo(()=>cityCorridor.filter((c:any)=>{
    if(conditionFilter==='ALL')return true;
    if(conditionFilter==='POTHOLE')return c.has_pothole_observation || c.render_state==='PURPLE';
    return (c.current_condition?.condition_rating ?? c.condition_rating)===conditionFilter;
  }),[cityCorridor,conditionFilter]);

  // ── Stage 8H: Pothole Edge Color Map ───────────────────────────────────────
  const potholeEdgeColorMap = useMemo(() => {
    const map = new Map<string, [number, number, number, number]>();
    if (!showPotholeLayer || !cityCorridor.length) return map;
    for (const c of visibleCorridors) {
      const isCurrent = c.render_state === 'PURPLE' || c.render_state === 'CURRENT_POTHOLE_PURPLE' || c.has_pothole_observation;
      const color: [number, number, number, number] = isCurrent ? [147, 51, 234, 255] : [234, 179, 8, 255];
      const edgeIds = c.constituent_edges || c.constituent_road_ids || c.road_ids || [];
      if (Array.isArray(edgeIds)) {
        for (const id of edgeIds) {
          map.set(String(id), color);
        }
      }
    }
    return map;
  }, [showPotholeLayer, cityCorridor, visibleCorridors]);

  // ── Memoized Heavy Base Road Layers ────────────────────────────────────────
  // Spread timestamps by distance so a bend with many vertices doesn't slow the tracer.
  const selectionPaths = useMemo(()=>{
    const coords=selectedRoad?.geometry?.coordinates;
    if(!Array.isArray(coords)||coords.length<2||typeof coords[0]?.[0]!=='number')return [];
    return (mask?mask.clip(coords).parts:[coords]).map(coordinates=>({geometry:{coordinates}}));
  },[selectedRoad,mask]);
  const trace = useMemo(() => {
    const path = selectionPaths[0]?.geometry.coordinates;
    if (!path || path.length<2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return [];
    const scale = Math.cos(path[0][1]*Math.PI/180);
    const distance = [0];
    for (let i=1;i<path.length;i++) {
      const dx = scale*(path[i][0]-path[i-1][0]), dy = path[i][1]-path[i-1][1];
      distance.push(distance[i-1]+Math.hypot(dx,dy));
    }
    const length = distance[distance.length-1];
    return length>0 ? [{path,times:distance.map(d=>42*d/length)}] : [];
  },[selectionPaths]);
  const baseRoadLayers = useMemo(() => {
    if (!edges.length || renderMode === 'BOUNDARY_ONLY') return [];
    // Keep the full GPU path buffer stable. Selection is a separate highlight layer.
    const criticalRoads = edges.filter((f: any) => (f.properties?.failure_probability ?? 0) > 0.7);

    const isLargeNetwork = edges.length > 25000;
    const glowData = isLargeNetwork
      ? edges.filter((f: any) => {
          const hw = f.properties?.highway_class || f.properties?.highway || f.properties?.type || '';
          return hw.includes('motorway') || hw.includes('trunk') || hw.includes('primary') || hw.includes('secondary');
        })
      : edges;

    return [
      // ─ GLOW LAYER: Wide soft glow behind roads using PathLayer ─
      new PathLayer({
        id: 'glow',
        data: glowData,
        getPath: (f: any) => f.geometry?.coordinates ?? [],
        getColor: (f: any) => { const c = screening?[35,56,50]:getEdgeColor(f); return [c[0], c[1], c[2], 22]; },
        getWidth: (f: any) => {
          const hw = f.properties?.highway_class || f.properties?.highway || f.properties?.type || '';
          if (hw.includes('motorway') || hw.includes('trunk')) return 18;
          if (hw.includes('primary')) return 14;
          if (hw.includes('secondary')) return 10;
          return 6;
        },
        widthUnits: 'pixels',
        capRounded: false, jointRounded: false,
        pickable: false,
        updateTriggers: { getColor: [screening, activeEventIdx, debugContainmentColors] },
      }),
      // ─ MAIN ROAD LAYER: Full polyline PathLayer ─
      new PathLayer({
        id: 'roads',
        transitions: matchMedia('(prefers-reduced-motion: reduce)').matches ? {} : {
          getColor: { duration: 560, easing: (t:number) => 1-(1-t)**3 },
          getWidth: 350,
        },
        data: edges,
        getPath: (f: any) => f.geometry?.coordinates ?? [],
        getColor: (f: any,{index}:any) => {
          if(screening)return overlayColor(index);
          const edgeId = String(f.properties?.id ?? f.id ?? '');
          if (potholeEdgeColorMap.has(edgeId)) {
            return potholeEdgeColorMap.get(edgeId)!;
          }
          return getEdgeColor(f);
        },
        getWidth: (f: any) => {
          const edgeId = String(f.properties?.id ?? f.id ?? '');
          if (potholeEdgeColorMap.has(edgeId)) {
            return 8; // High-visibility purple road width
          }
          const hw = f.properties?.highway_class || f.properties?.highway || f.properties?.type || '';
          const lanes = f.properties?.lanes ?? 2;
          if (hw.includes('motorway') || hw.includes('trunk')) return Math.max(6, lanes * 1.2);
          if (hw.includes('primary')) return Math.max(4, lanes * 1.0);
          if (hw.includes('secondary')) return Math.max(3, lanes * 0.9);
          if (hw.includes('residential') || hw.includes('living')) return 2;
          if (hw.includes('service')) return 1.5;
          return 2;
        },
        widthUnits: 'pixels',
        capRounded: true, jointRounded: true,
        pickable: true,
        autoHighlight: true, highlightColor: [255, 255, 255, 200],
        onClick: (info: any) => {
          if(!info.object)return false;
          if(screening)pickStudy(info.index,info.coordinate);
          else {focusStation(null);setSelectedRoad({...info.object,selectedPosition:info.coordinate});}
          return true;
        },
        updateTriggers: {
          getColor: [screening, activeEventIdx, debugContainmentColors, potholeEdgeColorMap],
          getWidth: [potholeEdgeColorMap]
        },
      }),
      // ─ STAGE 9 MULTI-HAZARD CRITICAL INFRASTRUCTURE CORRIDORS ─
      ...(multiHazardMapLayer === 'critical_roads' && criticalRoadIdsSet.size > 0 ? [
        new PathLayer({
          id: 'multi-hazard-critical-corridors',
          data: edges.filter((f: any) => criticalRoadIdsSet.has(f.properties?.id)),
          getPath: (f: any) => f.geometry?.coordinates ?? [],
          getColor: [255, 0, 128, 255], // High-contrast neon magenta
          getWidth: 8,
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
          pickable: true,
          onClick: (info: any) => { if (info.object){setSelectedRoad({...info.object,selectedPosition:info.coordinate});return true;} },
        })
      ] : []),
      // ─ CRITICAL FAILURE NODES ─
      new ScatterplotLayer({
        id: 'critical-nodes',
        data: criticalRoads.filter((f: any) => f.geometry?.coordinates?.[0]),
        getPosition: (f: any) => f.geometry.coordinates[0],
        getRadius: 5, radiusUnits: 'pixels',
        getFillColor: [255, 59, 107, 230],
        pickable: false,
      }),
    ];
  }, [edges, screening, overlayColor, pickStudy, activeEventIdx, getEdgeColor, renderMode, debugContainmentColors, multiHazardMapLayer, criticalRoadIdsSet, potholeEdgeColorMap]);

  // ── DeckGL Combined Layers (Fast lightweight updates for selected road flow) ──
  // Only render damage markers that can be located on this network.
  const locatedFusion = useMemo(()=>{
    if(!showDamageFusionLayer || !fusionCorridors.length)return [];
    const byId=new Map<string,number[]>();
    const add=(id:unknown,p:number[])=>{
      if(id!=null && Number.isFinite(p?.[0]) && Number.isFinite(p?.[1]))byId.set(String(id),p);
    };
    for(const edge of edges){
      const pts=edge.geometry?.coordinates;
      add(edge.properties?.id ?? edge.id,pts?.[Math.floor(pts.length/2)]);
    }
    for(const obs of cityRoadConditions)add(obs.road_id,[obs.longitude,obs.latitude]);
    return fusionCorridors.flatMap(c=>{
      const position=c.constituent_road_ids?.map((id:unknown)=>byId.get(String(id))).find(Boolean);
      return position ? [{...c,position}] : [];
    });
  },[edges,showDamageFusionLayer,fusionCorridors,cityRoadConditions]);

  const layers = useMemo(() => {
    if (!edges.length && !cityBoundary && !boundaryMetadata) return [];
    const combined: any[] = [];
    const pathPieces=(path:[number,number][]) => (mask?mask.clip(path).parts:[path]).map(path=>({path}));
    if (renderMode !== 'BOUNDARY_ONLY') {
      combined.push(...baseRoadLayers);
      if(extraStreets.length)combined.push(new PathLayer({
        id:'reference-streets', data:extraStreets,
        getPath:(f:Street)=>f.path, getWidth:3, widthUnits:'pixels',
        getColor:(_:Street,{index}:any)=>screening?overlayColor(edges.length+index):[101,195,255,235],
        updateTriggers:{getColor:[screening,edges.length]},pickable:true,autoHighlight:true,
        onClick:({object,index,coordinate}:any)=>{
          if(!object)return false;
          focusStation(null);
          if(screening)pickStudy(edges.length+index,coordinate);
          else setSelectedRoad({...studyRoads[edges.length+index],selectedPosition:coordinate});
          return true;
        }
      }));
      if(visionLines.length&&!screening)combined.push(new PathLayer({
        id:'segformer-candidates',data:visionLines,getPath:(path:RoadPoint[])=>path,
        getWidth:3,widthUnits:'pixels',getColor:[215,145,255,230],pickable:false
      }));

    }

    // ── STAGE 8A/8H: POTHOLE CORRIDOR PATH LAYERS (Positioned immediately above base roads) ──
    // Layer Order: terrain -> base map -> normal roads -> pothole glow -> pothole core -> disaster overlays -> selections
    if (showPotholeLayer && cityCorridor.length > 0) {
      const potholeCorridors = visibleCorridors.filter((c: any) =>
        c.has_pothole_observation || c.pothole_observation_stale || c.render_state === 'PURPLE' || c.render_state === 'YELLOW'
      );

      let potholePaths: any[] = [];
      potholeCorridors.forEach((c: any) => {
        const isCurrent = c.render_state === 'PURPLE' || c.has_pothole_observation;
        const color: [number, number, number, number] = isCurrent ? [147, 51, 234, 255] : [234, 179, 8, 255];
        const glowColor: [number, number, number, number] = isCurrent ? [168, 85, 247, 180] : [250, 204, 21, 160];

        if (c.geometry?.type === 'MultiLineString' && Array.isArray(c.geometry.coordinates)) {
          c.geometry.coordinates.forEach((lineCoords: number[][], idx: number) => {
            if (lineCoords && lineCoords.length >= 2) {
              potholePaths.push({
                corridor: c,
                path: lineCoords,
                color,
                glowColor,
                isCurrent,
                subIndex: idx
              });
            }
          });
        } else if (c.geometry?.type === 'LineString' && Array.isArray(c.geometry.coordinates) && c.geometry.coordinates.length >= 2) {
          potholePaths.push({
            corridor: c,
            path: c.geometry.coordinates,
            color,
            glowColor,
            isCurrent,
            subIndex: 0
          });
        }
      });

      if(mask)potholePaths=potholePaths.flatMap(d=>mask.clip(d.path).parts.map(path=>({...d,path})));
      if (potholePaths.length > 0) {
        // 1. Wide ambient purple glow beneath the road polyline (width 16px, minPixels 14)
        combined.push(new PathLayer({
          id: 'pothole-roads-glow',
          data: potholePaths,
          getPath: (d: any) => d.path,
          getColor: (d: any) => d.glowColor,
          getWidth: 16,
          widthMinPixels: 14,
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
          pickable: false,
          parameters: { depthTest: false }
        } as any));

        // 2. High-contrast vivid purple core polyline (width 8px, minPixels 8)
        combined.push(new PathLayer({
          id: 'pothole-roads-core',
          data: potholePaths,
          getPath: (d: any) => d.path,
          getColor: (d: any) => d.color,
          getWidth: 8,
          widthMinPixels: 8,
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 180],
          parameters: { depthTest: false },
          onClick: (info: any) => {
            if (!info.object) return;
            const d = info.object;
            const corridor = d.corridor || d;
            const isCurrent = corridor.render_state === 'PURPLE' || corridor.has_pothole_observation;
            const roadId = corridor.corridor_id || (corridor.constituent_edges && corridor.constituent_edges[0]) || 'pothole_corridor';

            // Build Section 5 complete road object for RoadModal
            const selectedObj = {
              id: roadId,
              properties: {
                id: roadId,
                road_name: corridor.road_name,
                road_class: corridor.road_class || 'primary',
                highway: corridor.road_class || 'primary',
                corridor_id: corridor.corridor_id,
                corridor_segment_count: corridor.segment_count || 1,
                corridor_length_m: corridor.total_length_m,
                is_pothole_corridor: true,
                pothole_count_observed: corridor.pothole_count ?? 1,
                current_condition: {
                  road_id: roadId,
                  condition_rating: corridor.condition_rating,
                  condition_score_0_100: corridor.condition_score,
                  freshness_category: corridor.pothole_observation_stale ? 'STALE' : corridor.freshness_category,
                  primary_source_name: corridor.source_provider,
                  source_type: 'POTHOLE',
                  last_observed_date: corridor.latest_observation_date,
                  match_confidence: corridor.match_confidence,
                  pothole_count_observed: corridor.pothole_count
                }
              },
              geometry: {
                type: 'LineString',
                coordinates: d.path
              }
            };

            focusStation(null);setSelectedRoad({...selectedObj,selectedPosition:info.coordinate});

            if (d.path && d.path.length > 0) {
              const midIdx = Math.floor(d.path.length / 2);
              const midPoint = d.path[midIdx];
              if (Array.isArray(midPoint) && typeof midPoint[0] === 'number' && typeof midPoint[1] === 'number') {
                flyTo([midPoint[0], midPoint[1]], 16);
              }
            }

            showToast(` Pothole Corridor: ${corridor.road_name} (${isCurrent ? 'CURRENT' : 'STALE'})`, 'warning');
          }
        } as any));

        // 3. STAGE 8I: True 3D Pothole Markers at exact GPS observation coordinates
        const observationsToRender = conditionFilter==='ALL' && verifiedObservations.length > 0
          ? verifiedObservations
          : potholeCorridors.flatMap((c: any) => c.verified_observations || c.provenance_records || []);

        if (observationsToRender.length > 0) {
          combined.push(new ScatterplotLayer({
            id: 'pothole-markers-3d',
            data: observationsToRender.filter((o:any)=>Number.isFinite(o.longitude) && Number.isFinite(o.latitude) && (!mask || mask.contains(o.longitude,o.latitude))),
            getPosition: (obs: any) => [obs.longitude, obs.latitude, 2],
            getRadius: 16,
            radiusMinPixels: 8,
            radiusMaxPixels: 30,
            getFillColor: [147, 51, 234, 255], // Vivid Purple
            getLineColor: [255, 255, 255, 255], // Crisp white border
            getLineWidth: 2,
            lineWidthMinPixels: 2,
            stroked: true,
            filled: true,
            pickable: true,
            parameters: { depthTest: false },
            onClick: (info: any) => {
              if (!info.object) return;
              const obs = info.object;
              const corridorId = obs.road_corridor_id ?? obs.road_id ?? obs.observation_id;
              const corridor = cityCorridor.find((c: any) => c.corridor_id === corridorId);
              const roadId = corridorId;

              const roadObj = {
                id: roadId,
                properties: {
                  id: roadId,
                  road_name: obs.road_name || corridor?.road_name || 'Corridor with Observed Pothole',
                  road_class: corridor?.road_class || 'primary',
                  highway: corridor?.road_class || 'primary',
                  corridor_id: corridorId,
                  corridor_segment_count: corridor?.segment_count,
                  corridor_length_m: corridor?.total_length_m,
                  is_pothole_corridor: true,
                  pothole_count_observed: corridor?.pothole_count ?? 1,
                  lat: obs.latitude, lon: obs.longitude,
                  provenance_record: obs,
                  provenance_records: [obs],
                  verified_observations: [obs],
                  current_condition: {
                    road_id: roadId,
                    condition_rating: obs.condition_rating,
                    condition_score_0_100: obs.condition_score,
                    freshness_category: obs.freshness_category,
                    primary_source_name: obs.source_provider,
                    source_type: 'POTHOLE',
                    last_observed_date: obs.observed_at,
                    match_confidence: obs.match_confidence,
                    pothole_count_observed: 1,
                    cracking_severity: obs.cracking,
                    rutting_depth_mm: obs.rutting,
                    waterlogging_susceptibility: obs.waterlogging
                  }
                },
                geometry: {
                  type: 'LineString',
                  coordinates: corridor?.geometry?.type==='LineString' ? corridor.geometry.coordinates : []
                }
              };

              setSelectedRoad({...roadObj,selectedPosition:[obs.longitude,obs.latitude]});
              flyTo([obs.longitude, obs.latitude], 17);
              showToast(` Pothole record: ${obs.observation_id} (${obs.source_provider})`, 'warning');
            }
          } as any));
        }
      }
    }

    // ── STAGE 8I: 3D TIMELINE OVERLAY LAYERS (DISASTER DAMAGE & REPAIRED STATE) ──
    if (timeline3DState === 'DISASTER' && (cityCorridor.length > 0 || edges.length > 0)) {
      const damagePaths: any[] = [];
      const sources = edges.filter((e:any)=>e.properties?.is_affected || (e.properties?.damage_type && e.properties.damage_type!=='none'));
      sources.forEach((c: any) => {
        const coords = c.geometry?.coordinates;
        if (Array.isArray(coords)) {
          if (Array.isArray(coords[0]) && Array.isArray(coords[0][0])) {
            coords.forEach((sub: any) => { if (sub.length >= 2) damagePaths.push({ path: sub }); });
          } else if (coords.length >= 2) {
            damagePaths.push({ path: coords });
          }
        }
      });

      if (damagePaths.length > 0) {
        combined.push(new PathLayer({
          id: 'disaster-damage-3d',
          data: damagePaths,
          getPath: (d: any) => d.path,
          getColor: [255, 59, 107, 230], // High hazard stress red
          getWidth: 10,
          widthMinPixels: 8,
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
          pickable: true,
          parameters: { depthTest: false }
        } as any));
      }
    }

    if (timeline3DState === 'REPAIR' && (cityCorridor.length > 0 || edges.length > 0)) {
      const repairPaths: any[] = [];
      const ids = new Set((repairReport?.repaired_road_ids ?? []).map(String));
      const sources = edges.filter((e:any)=>ids.has(String(e.properties?.id ?? e.id)));
      sources.forEach((c: any) => {
        const coords = c.geometry?.coordinates;
        if (Array.isArray(coords)) {
          if (Array.isArray(coords[0]) && Array.isArray(coords[0][0])) {
            coords.forEach((sub: any) => { if (sub.length >= 2) repairPaths.push({ path: sub }); });
          } else if (coords.length >= 2) {
            repairPaths.push({ path: coords });
          }
        }
      });

      if (repairPaths.length > 0) {
        combined.push(new PathLayer({
          id: 'repaired-corridors-3d',
          data: repairPaths,
          getPath: (d: any) => d.path,
          getColor: [0, 255, 157, 240], // Restored emerald green
          getWidth: 10,
          widthMinPixels: 8,
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
          pickable: true,
          parameters: { depthTest: false }
        } as any));
      }
    }

    // ── SELECTED ROAD: Full PathLayer highlight with animated glow ──
    if (selectedRoad && renderMode !== 'BOUNDARY_ONLY') {
      const sc = selectedRoad.geometry?.coordinates;
      if (Array.isArray(sc?.[0]) && typeof sc[0][0]==='number' && sc.length >= 2) {
        // Outer glow halo
        combined.push(new PathLayer({
          id: 'selected-halo',
          data: selectionPaths,
          getPath: (f: any) => f.geometry.coordinates,
          getColor: [255, 255, 255, 35],
          getWidth: 28, widthUnits: 'pixels',
          capRounded: true, jointRounded: true,
          pickable: false,
        }));
        // Bright base
        combined.push(new PathLayer({
          id: 'selected-base',
          data: selectionPaths,
          getPath: (f: any) => f.geometry.coordinates,
          getColor: [255, 255, 255, 100],
          getWidth: 10, widthUnits: 'pixels',
          capRounded: true, jointRounded: true,
          pickable: false,
        }));
        // Animated cyan flow path
        const glow = Math.floor(155 + 100 * Math.sin(dashOffset * 0.15));
        combined.push(new PathLayer({
          id: 'selected-flow',
          data: selectionPaths,
          getPath: (f: any) => f.geometry.coordinates,
          getColor: [0, 255, 157, glow],
          getWidth: 5, widthUnits: 'pixels',
          capRounded: true, jointRounded: true,
          pickable: false,
          updateTriggers: { getColor: [dashOffset] },
        }));

        if(trace.length) combined.push(new TripsLayer({
          id: 'road-trace', data: trace, pickable:false,
          getPath: (d:any)=>d.path, getTimestamps: (d:any)=>d.times,
          getColor:[255,255,245], currentTime:dashOffset, trailLength:18,
          fadeTrail:true, getWidth:6, widthUnits:'pixels', capRounded:true, jointRounded:true,
        }));
        combined.push(new ScatterplotLayer({
          id: 'selected-endpoints',
          data: [{ pos: sc[0] }, { pos: sc[sc.length-1] }],
          getPosition: (d: any) => d.pos,
          getRadius: 8, radiusUnits: 'pixels',
          getFillColor: [0, 212, 255, 255],
          getLineColor: [255, 255, 255, 255],
          stroked: true, getLineWidth: 2, lineWidthUnits: 'pixels',
          pickable: false,
        } as any));
      }
    }

    // Emergency services
    if (showServices && servicePins.length) {
      combined.push(new ScatterplotLayer({
        id: 'emergency-svcs',
        data: servicePins,
        getPosition: (d: any) => [d.lon, d.lat],
        getRadius: stationFocus?13:selectedForLookup?7:5, radiusUnits: 'pixels',
        getFillColor: (d: any) => SVC_COLORS[d.type] ?? [255, 255, 255],
        getLineColor: [255, 255, 255, 220],
        lineWidthUnits: 'pixels', getLineWidth: 2,
        stroked: true, pickable: true,
        onClick:({object}:any)=>{if(object){showToast(object.name||object.label||object.type,'info');return true;}return false;},
      } as any) as any);
      combined.push(new ScatterplotLayer({
        id: 'emergency-glow',
        data: servicePins,
        getPosition: (d: any) => [d.lon, d.lat],
        getRadius: stationFocus?28:selectedForLookup?15:10, radiusUnits: 'pixels',
        getFillColor: (d: any) => { const c = SVC_COLORS[d.type] ?? [255,255,255]; return [...c, 25] as any; },
        pickable: false,
      } as any) as any);
    }

    // ── CITY ADMINISTRATIVE BOUNDARY ── Official municipal border (Stage 9.2D)


    if (renderMode !== 'ROADS_ONLY' && showBoundaryPolygon && boundaryPaths.length > 0) {
      // Outer glow (wide, low opacity)
      combined.push(new PathLayer({
        id: 'city-boundary-glow',
        data: boundaryPaths,
        getPath: (d: any) => d.path,
        getColor: renderMode === 'OVERLAY' ? [0, 255, 255, 90] : [0, 220, 255, 40],
        getWidth: renderMode === 'OVERLAY' ? 20 : 14,
        widthUnits: 'pixels',
        capRounded: true, jointRounded: true,
        pickable: false,
      }));
      // Mid glow
      combined.push(new PathLayer({
        id: 'city-boundary-mid',
        data: boundaryPaths,
        getPath: (d: any) => d.path,
        getColor: renderMode === 'OVERLAY' ? [0, 255, 255, 180] : [0, 220, 255, 100],
        getWidth: renderMode === 'OVERLAY' ? 6 : 4,
        widthUnits: 'pixels',
        capRounded: true, jointRounded: true,
        pickable: false,
      }));
      // Crisp inner line
      combined.push(new PathLayer({
        id: 'city-boundary-line',
        data: boundaryPaths,
        getPath: (d: any) => d.path,
        getColor: [0, 255, 240, 240],
        getWidth: renderMode === 'OVERLAY' ? 3 : 2,
        widthUnits: 'pixels',
        capRounded: true, jointRounded: true,
        pickable: false,
        getDashArray: renderMode === 'OVERLAY' ? [12, 4] : [8, 4],
        dashJustified: true,
      }));
    }

    // High-Visibility Disaster Resilient Navigation Path
    if (routeData && routeData.polyline && routeData.polyline.length >= 2) {
      const routeSegments = pathPieces(routeData.polyline).flatMap(({path})=>
        path.slice(1).map((tgt,i)=>({src:path[i],tgt})));
      combined.push(new LineLayer({
        id: 'route-path-glow-outer',
        data: routeSegments,
        getSourcePosition: (d: any) => d.src,
        getTargetPosition: (d: any) => d.tgt,
        getColor: [0, 0, 0, 200],
        getWidth: 20, widthUnits: 'pixels', pickable: false,
      }));
      combined.push(new LineLayer({
        id: 'route-path-line',
        data: routeSegments,
        getSourcePosition: (d: any) => d.src,
        getTargetPosition: (d: any) => d.tgt,
        getColor: routeMode === 'flood_avoidance' ? [0, 212, 255, 255] : routeMode === 'earthquake_safe' ? [255, 217, 61, 255] : [0, 255, 157, 255],
        getWidth: 10, widthUnits: 'pixels', pickable: false,
      }));
    }

    // ── STAGE 8: 3D RESILIENT GREEN CORRIDOR ──
    if (resilientCorridor && resilientCorridor.decodedCoordinates && resilientCorridor.decodedCoordinates.length >= 2) {
      const corridorPath = resilientCorridor.decodedCoordinates.map((c: [number, number]) => [c[1], c[0]]);
      const corridorPieces=pathPieces(corridorPath);
      const isBlocked = resilientCorridor.routeStatus === 'BLOCKED';
      const corridorColor: [number, number, number] = isBlocked ? [255, 59, 107] : [0, 255, 157];

      // Layer 1: Wide Pulsing Ambient Glow
      combined.push(new PathLayer({
        id: 'green-corridor-outer-glow',
        data: corridorPieces,
        getPath: (d: any) => d.path,
        getColor: [...corridorColor, 45],
        getWidth: 26,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
        pickable: false,
      }));

      // Layer 2: Intermediate High-Contrast Aura
      combined.push(new PathLayer({
        id: 'green-corridor-aura',
        data: corridorPieces,
        getPath: (d: any) => d.path,
        getColor: [...corridorColor, 130],
        getWidth: 12,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
        pickable: false,
      }));

      // Layer 3: Solid Resilient Corridor Core Line
      combined.push(new PathLayer({
        id: 'green-corridor-core',
        data: corridorPieces,
        getPath: (d: any) => d.path,
        getColor: [...corridorColor, 255],
        getWidth: 5,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
        pickable: false,
      }));

      // Destination Medical Beacon
      const destCoord = corridorPath[corridorPath.length - 1];
      combined.push(new ScatterplotLayer({
        id: 'green-corridor-dest-beacon-glow',
        data: [{ pos: destCoord }],
        getPosition: (d: any) => d.pos,
        getRadius: 28,
        radiusUnits: 'pixels',
        getFillColor: [...corridorColor, 60],
        pickable: false,
      } as any));

      combined.push(new ScatterplotLayer({
        id: 'green-corridor-dest-beacon-core',
        data: [{ pos: destCoord }],
        getPosition: (d: any) => d.pos,
        getRadius: 14,
        radiusUnits: 'pixels',
        getFillColor: [...corridorColor, 240],
        getLineColor: [255, 255, 255, 255],
        lineWidthUnits: 'pixels',
        getLineWidth: 3,
        stroked: true,
        pickable: false,
      } as any));
    }

    // ── STAGE 8: REAL ROAD CONDITION OVERLAY ──
    if (showRoadConditionLayer && cityRoadConditions && cityRoadConditions.length > 0) {
      const validHotspots = cityRoadConditions.filter((c: any) => typeof c.latitude === 'number' && typeof c.longitude === 'number');
      if (validHotspots.length > 0) {
        // Hotspot halo
        combined.push(new ScatterplotLayer({
          id: 'road-condition-hotspots-glow',
          data: validHotspots,
          getPosition: (d: any) => [d.longitude, d.latitude],
          getRadius: 20,
          radiusUnits: 'pixels',
          getFillColor: (d: any) => {
            const pot = d.pothole_count ?? 0;
            const score = d.condition_score ?? 50;
            if (pot >= 3 || score < 40) return [255, 59, 107, 70]; // Red glow
            if (pot >= 1 || score < 70) return [255, 184, 48, 70]; // Amber glow
            return [0, 255, 157, 70]; // Green glow
          },
          pickable: false,
        } as any));

        // Hotspot core
        combined.push(new ScatterplotLayer({
          id: 'road-condition-hotspots-core',
          data: validHotspots,
          getPosition: (d: any) => [d.longitude, d.latitude],
          getRadius: 7,
          radiusUnits: 'pixels',
          getFillColor: (d: any) => {
            const pot = d.pothole_count ?? 0;
            const score = d.condition_score ?? 50;
            if (pot >= 3 || score < 40) return [255, 59, 107, 255];
            if (pot >= 1 || score < 70) return [255, 184, 48, 255];
            return [0, 255, 157, 255];
          },
          getLineColor: [255, 255, 255, 220],
          lineWidthUnits: 'pixels',
          getLineWidth: 2,
          stroked: true,
          pickable: true,
          onClick: (info: any) => {
            if (info.object) {
              const obs = info.object;
              setSelectedRoad({
                id: obs.road_id || 'obs_' + obs.observation_id,
                properties: {
                  id: obs.road_id,
                  road_name: obs.road_name || 'Observed Road Segment',
                  road_class: obs.road_class || 'primary',
                  highway: obs.road_class || 'primary',
                  current_condition: {
                    road_id: obs.road_id,
                    condition_rating: (obs.pothole_count >= 3 || (obs.condition_score && obs.condition_score < 40)) ? 'CRITICAL' : ((obs.pothole_count >= 1 || (obs.condition_score && obs.condition_score < 70)) ? 'POOR' : 'FAIR'),
                    condition_score_0_100: obs.condition_score,
                    freshness_category: obs.freshness_category,
                    primary_source_name: obs.source || 'Municipal Grievance',
                    source_type: obs.condition_type || 'COMPLAINT_DERIVED_CONDITION',
                    last_observed_date: obs.timestamp,
                    match_confidence: obs.match_type,
                    pothole_count_observed: obs.pothole_count,
                    cracking_severity: obs.cracking,
                    rutting_depth_mm: obs.rutting,
                    waterlogging_susceptibility: obs.waterlogging,
                    provenance_note: 'Physical survey / complaint record from ' + (obs.source || 'municipal portal') + '.'
                  }
                },
                geometry: {
                  type: 'Point',
                  coordinates: [obs.longitude, obs.latitude]
                }
              });
              showToast(`🛣️ Road Condition Inspected: ${obs.road_name || obs.road_id}`, 'info');
            }
          }
        } as any));
      }
    }



    // ── STAGE 8B: EVIDENCE-CONDITIONED FUSED DAMAGE CORRIDOR LAYER ──────
    if (showDamageFusionLayer && fusionCorridors.length > 0) {
      combined.push(new ScatterplotLayer({
        id: 'damage-fusion-halo',
        data: locatedFusion,
        getPosition: (c:any)=>c.position,
        getRadius: 28,
        radiusUnits: 'pixels',
        getFillColor: (c: any) => {
          const state = c.worst_segment_damage_state;
          if (state === 'CRITICAL') return [142, 68, 173, 75]; // Purple
          if (state === 'SEVERE') return [231, 76, 60, 75];    // Red
          if (state === 'MODERATE') return [230, 126, 34, 75]; // Orange
          if (state === 'MINOR') return [241, 196, 15, 75];    // Yellow
          return [46, 204, 113, 75];                          // Green
        },
        pickable: false,
      } as any));

      combined.push(new ScatterplotLayer({
        id: 'damage-fusion-core',
        data: locatedFusion,
        getPosition: (c:any)=>c.position,
        getRadius: 12,
        radiusUnits: 'pixels',
        getFillColor: (c: any) => {
          const state = c.worst_segment_damage_state;
          if (state === 'CRITICAL') return [142, 68, 173, 240]; //  Purple
          if (state === 'SEVERE') return [231, 76, 60, 230];    // 🔴 Red
          if (state === 'MODERATE') return [230, 126, 34, 220]; // 🟠 Orange
          if (state === 'MINOR') return [241, 196, 15, 220];    // 🟡 Yellow
          return [46, 204, 113, 220];                          // 🟢 Green
        },
        getLineColor: (c: any) => c.corridor_id === highlightedCorridorId ? [0, 229, 255, 255] : [255, 255, 255, 220],
        lineWidthUnits: 'pixels',
        getLineWidth: (c: any) => c.corridor_id === highlightedCorridorId ? 4 : 2,
        stroked: true,
        pickable: true,
        onClick: (info: any) => {
          if (!info.object) return;
          const corridor = info.object as any;
          setHighlightedCorridorId(corridor.corridor_id);
          const roadId = corridor.worst_segment_id || corridor.constituent_road_ids?.[0] || corridor.corridor_id;
          const coords = corridor.position;
          setSelectedRoad({
            id: roadId,
            properties: {
              id: roadId,
              road_name: corridor.corridor_name,
              road_class: corridor.road_class,
              highway: corridor.road_class,
              corridor_id: corridor.corridor_id,
              fused_damage_state: corridor.worst_segment_damage_state,
              fused_state_probability: corridor.worst_segment_probability,
              corridor_segment_count: corridor.segment_count,
              corridor_length_m: corridor.total_length_m,
              priority_score: corridor.repair_priority_score
            },
            geometry: { type: 'Point', coordinates: coords }
          });
          showToast(`🧬 Fused Damage: ${corridor.corridor_name} [${corridor.worst_segment_damage_state}] (P=${(corridor.worst_segment_probability * 100).toFixed(0)}%)`, 'info');
        }
      } as any));
    }

    // Real Satellite or Carto Street Tile Layer Overlay
    if (!relief && (baseMapMode === 'satellite' || (mask && baseMapMode === 'street'))) {
      if(baseMapMode==='street')combined.unshift(new SolidPolygonLayer({
        id:'municipal-footprint', operation:'mask',
        data:shape.type==='Polygon'?[shape.coordinates]:shape.coordinates,
        getPolygon:(polygon:any)=>polygon, pickable:false
      }));
      const tileUrl = baseMapMode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png';

      combined.unshift(new TileLayer({
        id: 'base-tiles-'+baseMapMode,
        data: tileUrl,
        minZoom: 0,
        maxZoom: 19,
        tileSize: 256,
        renderSubLayers: (props: any) => {
          const { boundingBox } = props.tile;
          return new BitmapLayer(props, {
            data: undefined,
            image: props.data,
            ...(baseMapMode==='street'?{extensions:[new MaskExtension()], maskId:'municipal-footprint',maskByInstance:false}:{}),
            bounds: [boundingBox[0][0], boundingBox[0][1], boundingBox[1][0], boundingBox[1][1]],
          });
        }
      } as any) as any);
    }

    // ── STAGE 6: OBSERVED ACTIVE FIRE SATELLITE DETECTIONS (NASA FIRMS VIIRS 375m) ──
    const obsPoints = (wildfireSimResult?.observed_active_hotspots && wildfireSimResult.observed_active_hotspots.length > 0)
      ? wildfireSimResult.observed_active_hotspots
      : wildfireObservedHotspots;

    if (obsPoints && obsPoints.length > 0 && (hazard === 'Wildfire' || wildfireSimResult)) {
      combined.push(new ScatterplotLayer({
        id: 'wildfire-observed-satellite-hotspots',
        data: obsPoints,
        getPosition: (d: any) => [d.longitude ?? d.lon, d.latitude ?? d.lat],
        getRadius: 160,
        radiusUnits: 'meters',
        getFillColor: [255, 30, 0, 245],
        getLineColor: [255, 240, 200, 255],
        stroked: true,
        getLineWidth: 2.5,
        lineWidthUnits: 'pixels',
        pickable: true
      } as any));
    }

    // ── STAGE 5C: WILDFIRE HYBRID PHYSICS SPREAD & ROAD IMPACT LAYERS ──
    if (wildfireSimResult && wildfireSimResult.fire_spread && Array.isArray(wildfireSimResult.fire_spread.grid_cells)) {
      const activeCells = wildfireSimResult.fire_spread.grid_cells.filter((c: any) => c.burn_probability > 0.05);
      // 375m native model grid cell footprints (ScatterplotLayer with radius ~187.5m in meters)
      if (showWildfireGrid && activeCells.length > 0) {
        combined.push(new ScatterplotLayer({
          id: 'wildfire-grid-cells',
          data: activeCells,
          getPosition: (d: any) => [d.center_lon, d.center_lat],
          getRadius: 187.5,
          radiusUnits: 'meters',
          getFillColor: (d: any) => {
            const p = d.burn_probability;
            if (d.state === 'BURNING') return [255, 60, 0, Math.floor(160 + 95 * p)];
            if (d.state === 'BURNED') return [120, 10, 10, Math.floor(120 + 80 * p)];
            return [255, 140, 0, Math.floor(80 + 100 * p)];
          },
          getLineColor: (d: any) => d.state === 'BURNING' ? [255, 220, 0, 240] : [200, 50, 0, 160],
          stroked: true,
          getLineWidth: 1.5,
          lineWidthUnits: 'pixels',
          pickable: true
        } as any));

        // Core flame hotspots for cells with high burn probability
        const hotspots = activeCells.filter((c: any) => c.burn_probability >= 0.4);
        if (hotspots.length > 0) {
          combined.push(new ScatterplotLayer({
            id: 'wildfire-flame-hotspots',
            data: hotspots,
            getPosition: (d: any) => [d.center_lon, d.center_lat],
            getRadius: 90,
            radiusUnits: 'meters',
            getFillColor: [255, 220, 0, 220],
            getLineColor: [255, 255, 255, 255],
            stroked: true,
            getLineWidth: 2,
            lineWidthUnits: 'pixels',
            pickable: false
          } as any));
        }
      }

      // Wildfire road impacts: highlight closed and at-risk road polylines
      if (wildfireSimResult.affected_roads && Array.isArray(wildfireSimResult.affected_roads)) {
        const closedRoads: any[] = [];
        const atRiskRoads: any[] = [];
        const feats = geoData?.features ?? [];
        const featMap = new Map();
        for (const f of feats) {
          const fid = f.properties?.id ?? f.properties?.osm_id ?? f.id;
          if (fid) featMap.set(fid, f);
        }

        for (const aff of wildfireSimResult.affected_roads) {
          const f = featMap.get(aff.road_id);
          if (f && f.geometry?.coordinates) {
            const item = { ...f, properties: { ...f.properties, wildfire_exposure: aff } };
            if (aff.exposure_level === 'CLOSED') {
              closedRoads.push(item);
            } else if (aff.exposure_level === 'PARTIALLY_AFFECTED' || aff.exposure_level === 'AT_RISK') {
              atRiskRoads.push(item);
            }
          }
        }

        if (closedRoads.length > 0) {
          combined.push(new PathLayer({
            id: 'wildfire-closed-roads-aura',
            data: closedRoads,
            getPath: (f: any) => f.geometry.coordinates,
            getColor: [255, 0, 50, 180],
            getWidth: 9,
            widthUnits: 'pixels',
            capRounded: true,
            jointRounded: true,
            pickable: false
          }));
          combined.push(new PathLayer({
            id: 'wildfire-closed-roads-core',
            data: closedRoads,
            getPath: (f: any) => f.geometry.coordinates,
            getColor: [255, 255, 255, 255],
            getWidth: 3,
            widthUnits: 'pixels',
            capRounded: true,
            jointRounded: true,
            pickable: true,
            onClick: (info: any) => { if (info.object) setSelectedRoad(info.object); }
          }));
        }

        if (atRiskRoads.length > 0) {
          combined.push(new PathLayer({
            id: 'wildfire-at-risk-roads',
            data: atRiskRoads,
            getPath: (f: any) => f.geometry.coordinates,
            getColor: [255, 140, 0, 200],
            getWidth: 6,
            widthUnits: 'pixels',
            capRounded: true,
            jointRounded: true,
            pickable: true,
            onClick: (info: any) => { if (info.object) setSelectedRoad(info.object); }
          }));
        }
      }
    }

    // STAGE 9: Emergency Route PathLayer (Real topological road network path)
    if (selectedEmergencyRoute && selectedEmergencyRoute.routeCoordinates && selectedEmergencyRoute.routeCoordinates.length >= 2) {
      const pathCoordinates = selectedEmergencyRoute.routeCoordinates.map(([lat, lon]: [number, number]) => [lon, lat]);
      combined.push(new PathLayer({
        id: 'emergency-route-glow',
        data: pathPieces(pathCoordinates),
        getPath: (d: any) => d.path,
        getColor: selectedEmergencyRoute.routeType === 'FASTEST_ROUTE' ? [245, 158, 11, 230] :
                  selectedEmergencyRoute.routeType === 'LOWEST_MODELED_RISK_ROUTE' ? [16, 185, 129, 230] : [6, 182, 212, 230],
        getWidth: 12,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
        pickable: true
      }));
      combined.push(new PathLayer({
        id: 'emergency-route-core',
        data: pathPieces(pathCoordinates),
        getPath: (d: any) => d.path,
        getColor: [255, 255, 255, 255],
        getWidth: 4,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
      }));
    }

    if(screening && study.inspect!=null && studyRoads[study.inspect] && renderMode!=='BOUNDARY_ONLY'){
      combined.push(new PathLayer({
        id:'terrain-selection',data:[studyRoads[study.inspect]],getPath:(d:any)=>d.geometry.coordinates,
        getColor:[255,255,255,255],getWidth:6,widthUnits:'pixels',pickable:false
      }));
    }
    if(relief){
      const ground=new TerrainLayer({
        id:'relief-'+baseMapMode,operation:'terrain+draw',tileSize:256,minZoom:0,maxZoom:terrainZoom,
        elevationData:'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
        elevationDecoder:{rScaler:256,gScaler:1,bScaler:1/256,offset:-32768},meshMaxError:3,
        ...(baseMapMode==='satellite'?{texture:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'}:{}),
        color:baseMapMode==='satellite'?[255,255,255]:[55,90,73],pickable:false,
        onTileError:()=>{setIs3DMode(false);setViewState((v:any)=>({...v,pitch:0,bearing:0}));showToast('Terrain mesh unavailable. Returned to flat imagery.','warning');}
      } as any);
      return [ground,...combined.map(layer=>layer instanceof PathLayer||layer instanceof LineLayer
        ?layer.clone({extensions:[new TerrainExtension()],terrainDrawMode:'drape'} as any):layer)];
    }
    return combined;
  }, [relief,terrainZoom,screening,study.inspect,baseRoadLayers, mask, shape, boundaryPaths, selectionPaths, extraStreets, studyRoads, visionLines, pickStudy, overlayColor, edges, locatedFusion, fusionCorridors, showDamageFusionLayer, visibleCorridors, conditionFilter, showRoadConditionLayer, cityRoadConditions, flyTo, repairReport, selectedRoad, trace, dashOffset, showServices, servicePins, stationFocus, routeData, routeMode, baseMapMode, cityBoundary, boundaryMetadata, showBoundaryPolygon, resilientCorridor, renderMode, wildfireSimResult, showWildfireGrid, wildfireObservedHotspots, geoData, showPotholeLayer, cityCorridor, verifiedObservations, timeline3DState, selectedEmergencyRoute]);

  // ── Intensity color helper ─────────────────────────────────────────────────
  const intensityColor = intensity >= 0.7 ? '#ff3b6b' : intensity >= 0.35 ? '#ffd93d' : '#00ff9d';
  const intensityLabel = intensity >= 0.7 ? 'HIGH' : intensity >= 0.35 ? 'MEDIUM' : 'LOW';

  return (
    <div className="workbench">

      {/* ── TOP NAV BAR ── */}
      <div className="map-bar">
        <button
          id="btn-back-cities"
          data-testid="btn-back-cities"
          onClick={onBack}
          style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(160,200,230,0.8)', padding: '6px 14px', borderRadius: 10, cursor: 'pointer', fontSize: 12, fontWeight: 600, transition: 'all 0.2s', fontFamily: 'Space Grotesk' }}
        >← Cities</button>
        <Brand/>
        {!onSwitchCity && <strong>{cityName}</strong>}
        {onSwitchCity && (() => {
          const cityOptions = [...availableCities];
          if (cityId && !cityOptions.some(c => c.id === cityId)) {
            cityOptions.unshift({ id: cityId, name: cityName || cityId });
          }
          return (
            <select
              id="select-city-nav" aria-label="Switch city"
              data-testid="select-city-nav"
              value={cityId}
              onChange={(e) => {
                const selId = e.target.value;
                const match = cityOptions.find(c => c.id === selId);
                if (selId && selId !== cityId) {
                  onSwitchCity(selId, match ? match.name : selId);
                }
              }}
              style={{
                background: 'rgba(0,212,255,0.08)',
                border: '1px solid rgba(0,212,255,0.3)',
                color: '#00d4ff',
                borderRadius: 8,
                padding: '3px 8px',
                fontSize: 11,
                fontWeight: 700,
                fontFamily: 'Space Grotesk',
                cursor: 'pointer',
                outline: 'none',
                maxWidth: 160,
              }}
            >
              {cityOptions.map((c) => (
                <option key={c.id} value={c.id} style={{ background: '#0a1224', color: '#fff' }}>
                  {c.name}
                </option>
              ))}
            </select>
          );
        })()}

        {/* ── 🛣️ STAGE 9.5 DEDICATED ROAD SEARCH BAR ── */}
        <div className="road-search">
          <div style={{
            display: 'flex', alignItems: 'center',
            background: roadSearching ? 'rgba(255,170,0,0.12)' : 'rgba(255,170,0,0.05)',
            border: `1px solid ${roadSearching ? 'rgba(255,170,0,0.7)' : 'rgba(255,170,0,0.35)'}`,
            borderRadius: 12, padding: '4px 12px',
            boxShadow: roadSearching ? '0 0 16px rgba(255,170,0,0.25)' : '0 0 8px rgba(255,170,0,0.08)',
            transition: 'all 0.25s',
          }}>
            <span style={{ fontSize: 13, marginRight: 8, flexShrink: 0 }}>🛣️</span>
            <span style={{ fontSize: 9.5, fontWeight: 800, color: '#ffb830', letterSpacing: 0.8, background: 'rgba(255,170,0,0.15)', padding: '2px 5px', borderRadius: 4, marginRight: 8, flexShrink: 0 }}>
              ROAD SEARCH
            </span>
            <input
              id="road-search-input" aria-label="Find a road"
              type="text"
              placeholder={`Search road in ${cityName || 'city'}...`}
              value={roadSearchQuery}
              onChange={(e) => handleRoadSearchInput(e.target.value)}
              onKeyDown={handleRoadSearchKeyDown}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showSuggestions && roadSuggestions.length > 0}
              aria-controls="road-search-suggestions-list"
              aria-activedescendant={selectedSuggestionIndex >= 0 ? `road-suggestion-${selectedSuggestionIndex}` : undefined}
              style={{
                background: 'transparent', border: 'none', outline: 'none',
                color: '#fff', fontSize: 12, width: '100%', minWidth: 140, flex: 1, fontFamily: 'Space Grotesk',
                letterSpacing: 0.2,
              }}
            />
            {isSuggesting && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginRight: 4 }}>
                <div style={{ width: 11, height: 11, border: '2px solid rgba(255,170,0,0.3)', borderTop: '2px solid #ffb830', borderRadius: '50%', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
              </div>
            )}
            {roadSearching && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <div style={{ width: 13, height: 13, border: '2px solid rgba(255,170,0,0.4)', borderTop: '2px solid #ffb830', borderRadius: '50%', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
              </div>
            )}
            {roadSearchQuery && !roadSearching && !isSuggesting && (
              <button
                onClick={() => { setRoadSearchQuery(''); setRoadSearchResults([]); setRoadSuggestions([]); setShowSuggestions(false); }}
                style={{ background: 'none', border: 'none', color: 'rgba(255,200,100,0.6)', cursor: 'pointer', fontSize: 13, padding: 0, lineHeight: 1 }}
              >✕</button>
            )}
          </div>

          {/* ── STAGE 1D: LIVE AUTOCOMPLETE SUGGESTIONS DROPDOWN ── */}
          {showSuggestions && roadSuggestions.length > 0 && !roadSearching && (
            <div
              id="road-search-suggestions-list"
              role="listbox"
              aria-label="Road name suggestions"
              className="custom-scroll"
              style={{
                position: 'absolute', top: '40px', left: 0, right: 0,
                background: 'rgba(6, 14, 26, 0.98)',
                border: '1px solid rgba(255, 170, 0, 0.55)',
                borderRadius: 12,
                maxHeight: 280, overflowY: 'auto', zIndex: 1200,
                boxShadow: '0 16px 40px rgba(0,0,0,0.95), 0 0 20px rgba(255,170,0,0.18)',
                backdropFilter: 'blur(12px)',
              }}
            >
              <div style={{
                padding: '6px 12px', borderBottom: '1px solid rgba(255,170,0,0.18)',
                fontSize: 9.5, color: '#ffb830', fontWeight: 800, letterSpacing: 1.1,
                textTransform: 'uppercase', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
              }}>
                <span>💡 {roadSuggestions.length} Road Suggestion{roadSuggestions.length > 1 ? 's' : ''}</span>
                <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 8.5 }}>Use ↑↓ arrows or click</span>
              </div>
              {roadSuggestions.map((sug: any, idx: number) => {
                const isSelected = idx === selectedSuggestionIndex;
                const rClass = sug.road_class || 'Corridor';
                const segCount = sug.segment_count || (sug.road_ids ? sug.road_ids.length : 1);
                return (
                  <div
                    key={`sug-${sug.road_name}-${idx}`}
                    id={`road-suggestion-${idx}`}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelectSuggestion(sug)}
                    style={{
                      padding: '8px 12px',
                      borderBottom: idx < roadSuggestions.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: isSelected ? 'rgba(255, 170, 0, 0.22)' : 'transparent',
                      transition: 'all 0.12s',
                    }}
                    onMouseEnter={() => setSelectedSuggestionIndex(idx)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, overflow: 'hidden' }}>
                      <span style={{ fontSize: 12, opacity: isSelected ? 1 : 0.7 }}>🛣️</span>
                      <span style={{
                        fontWeight: isSelected ? 700 : 600,
                        fontSize: 12,
                        color: isSelected ? '#ffb830' : '#fff',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        maxWidth: 200
                      }}>
                        {sug.road_name}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexShrink: 0 }}>
                      <span style={{
                        fontSize: 8.5, fontWeight: 700, letterSpacing: 0.4,
                        background: 'rgba(255,170,0,0.18)', color: '#ffb830',
                        padding: '1px 5px', borderRadius: 4, textTransform: 'uppercase'
                      }}>
                        {rClass}
                      </span>
                      {segCount > 1 && (
                        <span style={{
                          fontSize: 8.5, fontWeight: 600,
                          background: 'rgba(0,255,200,0.12)', color: '#00ffd0',
                          padding: '1px 5px', borderRadius: 4
                        }}>
                          {segCount} segs
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {roadSearchResults.length > 0 && (
            <div id="road-search-results-dropdown" className="custom-scroll" style={{
              position: 'absolute', top: '40px', left: 0, right: 0,
              background: 'rgba(5,12,22,0.98)',
              border: '1px solid rgba(255,170,0,0.45)',
              borderRadius: 12,
              maxHeight: 340, overflowY: 'auto', zIndex: 1100,
              boxShadow: '0 16px 48px rgba(0,0,0,0.95), 0 0 25px rgba(255,170,0,0.15)',
            }}>
              <div style={{ padding: '6px 12px', borderBottom: '1px solid rgba(255,170,0,0.18)', fontSize: 10, color: '#ffb830', fontWeight: 800, letterSpacing: 1.2, textTransform: 'uppercase', display: 'flex', justifyContent: 'space-between' }}>
                <span>{roadSearchResults.length} municipal corridor{roadSearchResults.length > 1 ? 's' : ''} found</span>
                <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 9 }}>Click to fly & inspect</span>
              </div>
              {roadSearchResults.map((res: any, idx: number) => {
                const rci=res.rci;
                const rciCol='rgb('+roadColor(res).slice(0,3).join(',')+')';
                const risk=res.risk_level || 'UNKNOWN';
                const riskCol=risk==='CRITICAL'?'#ff3b6b':risk==='HIGH'?'#ff7b35':risk==='MEDIUM'?'#ffd93d':risk==='LOW'?'#00ff9d':'#ccc';
                const rName = res.road_name || res.name || 'Unnamed Road';
                const rId = res.road_id || res.id || '';
                return (
                  <div
                    key={rId || idx}
                    onClick={() => handleSelectRoadSearchResult(res)}
                    style={{
                      padding: '8px 12px',
                      borderBottom: idx < roadSearchResults.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                      cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4,
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,170,0,0.12)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden' }}>
                        <span style={{ fontSize: 12 }}>🛣️</span>
                        <span style={{ fontWeight: 700, fontSize: 12.5, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 210 }}>
                          {rName}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                        <span style={{
                          fontSize: 9, fontWeight: 700, letterSpacing: 0.5,
                          background: 'rgba(255,170,0,0.18)', color: '#ffb830',
                          padding: '2px 6px', borderRadius: 4, textTransform: 'uppercase'
                        }}>
                          {res.road_class || 'Corridor'}
                        </span>
                        <span style={{
                          fontSize: 9, fontWeight: 700,
                          background: res.boundary_status === 'CROSSING' ? 'rgba(255,217,61,0.15)' : 'rgba(0,255,157,0.15)',
                          color: res.boundary_status === 'CROSSING' ? '#ffd93d' : '#00ff9d',
                          padding: '2px 6px', borderRadius: 4
                        }}>
                          {res.boundary_status || 'UNKNOWN'}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, paddingLeft: 18 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{ color: rciCol, fontWeight: 700 }}>RCI {Number.isFinite(rci)?rci.toFixed(1):"—"}</span>
                        <span style={{ color: 'rgba(255,255,255,0.2)' }}>•</span>
                        <span style={{ color: riskCol, fontWeight: 700 }}>{risk} RISK</span>
                        {res.length_km && (
                          <>
                            <span style={{ color: 'rgba(255,255,255,0.2)' }}>•</span>
                            <span style={{ color: 'rgba(160,200,230,0.6)' }}>{(res.length_km).toFixed(2)} km</span>
                          </>
                        )}
                      </div>
                      <span style={{ color: 'rgba(140,170,200,0.4)', fontSize: 9, fontFamily: 'monospace' }}>
                        {String(rId).slice(0,14)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* General search removed — Road Search above covers corridor lookup */}

        {/* ── BASE IMAGERY TOGGLE ── */}
        <div className="map-style" role="group" aria-label="Base map">
          {[
            { id: 'dark', label: 'Dark' },
            { id: 'satellite', label: 'Satellite' },
            { id: 'street', label: 'Street' }
          ].map(b => (
            <button
              key={b.id}
              aria-pressed={baseMapMode===b.id} onClick={() => {if(b.id==='street'&&is3DMode)frameCity();setBaseMapMode(b.id as any);}}
              style={{ background: baseMapMode === b.id ? 'rgba(0,212,255,0.25)' : 'transparent', border: 'none', color: baseMapMode === b.id ? '#ffffff' : 'rgba(160,200,230,0.6)', padding: '5px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 11, fontWeight: baseMapMode === b.id ? 700 : 500, transition: 'all 0.2s' }}
            >
              {b.label}
            </button>
          ))}
        </div>

        {/* ── STAGE R12.2: TOPBAR ACTION CONTROLS HORIZONTAL SCROLL REGION ── */}
        <div className="layers-bar">
          <div className="map-views">
            <button aria-expanded={controlsOpen} onClick={()=>{setControlsOpen(!controlsOpen);if(innerWidth<960)setResultsOpen(false)}}>Scenario</button>
            <button aria-expanded={resultsOpen} onClick={()=>{setResultsOpen(!resultsOpen);if(innerWidth<960)setControlsOpen(false)}}>Results</button>
          </div>
          {/* Scroll Left Button */}
          <button
            id="btn-topbar-scroll-left"
            data-testid="btn-topbar-scroll-left"
            onClick={handleScrollTopbarLeft}
            aria-label="Scroll navigation left"
            title="Scroll toolbar left"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 34,
              borderRadius: 8,
              border: `1px solid ${canScrollLeft ? 'rgba(0, 212, 255, 0.5)' : 'rgba(255, 255, 255, 0.08)'}`,
              background: canScrollLeft ? 'rgba(0, 212, 255, 0.18)' : 'rgba(255, 255, 255, 0.03)',
              color: canScrollLeft ? '#00d4ff' : 'rgba(160, 200, 230, 0.25)',
              cursor: canScrollLeft ? 'pointer' : 'default',
              fontSize: 12,
              fontWeight: 700,
              flexShrink: 0,
              transition: 'all 0.2s ease',
              boxShadow: canScrollLeft ? '0 0 10px rgba(0, 212, 255, 0.2)' : 'none'
            }}
          >
            ◀
          </button>

          {/* Horizontal Scrolling Track */}
          <div
            id="topbar-nav-scroll-container"
            data-testid="topbar-nav-scroll-container"
            ref={topbarScrollContainerRef}
            onWheel={handleTopbarWheel}
            role="region"
            aria-label="Top toolbar navigation items"
            tabIndex={0}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              overflowX: 'auto',
              overflowY: 'hidden',
              whiteSpace: 'nowrap',
              flex: '1 1 auto',
              minWidth: 0,
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
              WebkitOverflowScrolling: 'touch',
              scrollBehavior: 'smooth',
              padding: '2px 4px'
            }}
          >
            <button className="topbar-nav-btn" aria-pressed={showLegend} onClick={()=>{setShowLegend(!showLegend);setShowTwinStatus(false)}}>Legend</button>
            <button className="topbar-nav-btn" disabled={!shape} onClick={()=>frameCity()}>Fit city</button>
            <button className="topbar-nav-btn street-check" disabled={!mask||!edges.length||checking||study.state==='calculating'}
              aria-busy={checking||autoScan} onClick={()=>{if(autoScan)streetRequest.current?.abort();else setCoverageOpen(true);}} title="Scan all city streets or run a vision transformer on satellite imagery">
              {autoScan?'Stop city scan':checking?'Checking streets...':'Scan roads'}
            </button>
            <button className="topbar-nav-btn" aria-pressed={showTwinStatus} onClick={()=>{setShowTwinStatus(!showTwinStatus);setShowLegend(false)}}>Data status</button>
            <button
              id="btn-municipal-dashboard"
              data-testid="btn-municipal-resilience-dashboard"
              className="topbar-nav-btn" aria-pressed={showResilienceDashboard}
              onClick={() => setShowResilienceDashboard(true)}
              style={{
                background: 'linear-gradient(135deg, rgba(6,182,212,0.22) 0%, rgba(16,185,129,0.25) 100%)',
                border: '1px solid rgba(6,182,212,0.6)',
                color: '#38bdf8',
                padding: '7px 15px',
                borderRadius: 12,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 800,
                transition: 'all 0.2s',
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                boxShadow: '0 0 16px rgba(6,182,212,0.3)',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              Municipal Twin
            </button>

            {/* Budget Optimizer */}
            <button
              id="btn-recommended-budget"
              data-testid="btn-recommended-budget"
              className="topbar-nav-btn" aria-pressed={showRecommendedBudget}
              onClick={() => setShowRecommendedBudget(s => !s)}
              style={{
                background: showRecommendedBudget
                  ? 'linear-gradient(135deg, rgba(16,185,129,0.3) 0%, rgba(6,182,212,0.3) 100%)'
                  : 'rgba(255,255,255,0.07)',
                border: showRecommendedBudget
                  ? '1px solid rgba(16,185,129,0.8)'
                  : '1px solid rgba(255,255,255,0.14)',
                color: showRecommendedBudget ? '#34d399' : 'rgba(220,235,250,0.85)',
                padding: '7px 15px',
                borderRadius: 12,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 800,
                transition: 'all 0.2s',
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                boxShadow: showRecommendedBudget ? '0 0 18px rgba(16,185,129,0.4)' : 'none',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              Budget Optimizer
            </button>

            {/* Reports Menu */}
            <div ref={reportsMenuRef} style={{ position: 'relative', display: 'inline-block', flexShrink: 0 }}>
              <button
                id="btn-reports-menu-toggle"
                data-testid="btn-reports-menu-toggle"
              className="topbar-nav-btn" aria-pressed={showReportsMenu}
                onClick={toggleReportsMenu}
                aria-haspopup="true"
                aria-expanded={showReportsMenu}
                style={{
                  background: (showReportsMenu || showCitizenInundationForm || showCitizenObsHistory)
                    ? 'linear-gradient(135deg, rgba(0,212,255,0.3) 0%, rgba(124,58,237,0.25) 100%)'
                    : 'rgba(255,255,255,0.07)',
                  border: (showReportsMenu || showCitizenInundationForm || showCitizenObsHistory)
                    ? '1px solid rgba(0,212,255,0.7)'
                    : '1px solid rgba(255,255,255,0.14)',
                  color: (showReportsMenu || showCitizenInundationForm || showCitizenObsHistory) ? '#00d4ff' : 'rgba(220,235,250,0.85)',
                  padding: '7px 15px', borderRadius: 12, cursor: 'pointer',
                  fontSize: 12, fontWeight: 800, transition: 'all 0.2s',
                  display: 'flex', alignItems: 'center', gap: 7,
                  boxShadow: (showReportsMenu || showCitizenInundationForm || showCitizenObsHistory) ? '0 0 18px rgba(0,212,255,0.3)' : 'none',
                  whiteSpace: 'nowrap', flexShrink: 0
                }}
              >
                <span style={{ filter: (showCitizenInundationForm || showCitizenObsHistory) ? 'drop-shadow(0 0 6px rgba(0,212,255,0.8))' : 'none' }}></span>
                Reports
                <span style={{ fontSize: 9, opacity: 0.8, transform: showReportsMenu ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>▾</span>
              </button>

              {showReportsMenu && (
                <div
                  id="reports-popover-menu"
                  data-testid="reports-popover-menu"
                  style={{
                    position: 'fixed',
                    top: reportsMenuPos.top > 0 ? reportsMenuPos.top : (reportsMenuRef.current?.getBoundingClientRect().bottom ? reportsMenuRef.current.getBoundingClientRect().bottom + 8 : 56),
                    left: reportsMenuPos.left > 0 ? reportsMenuPos.left : (reportsMenuRef.current?.getBoundingClientRect().left ?? 300),
                    minWidth: 220,
                    background: 'rgba(10, 20, 35, 0.95)',
                    backdropFilter: 'blur(16px)',
                    border: '1px solid rgba(0, 212, 255, 0.3)',
                    borderRadius: 14,
                    padding: '8px',
                    boxShadow: '0 12px 36px rgba(0, 0, 0, 0.6), 0 0 20px rgba(0, 212, 255, 0.15)',
                    zIndex: 3000,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6
                  }}
                >
                  <button
                    id="btn-report-flood"
                    data-testid="btn-report-flood"
                    data-legacy-id="btn-citizen-inundation-form"
                    onClick={() => {
                      setShowCitizenInundationForm(s => !s);
                      setShowReportsMenu(false);
                    }}
                    style={{
                      background: showCitizenInundationForm
                        ? 'linear-gradient(135deg, rgba(0,212,255,0.35) 0%, rgba(0,80,200,0.25) 100%)'
                        : 'rgba(255,255,255,0.06)',
                      border: showCitizenInundationForm
                        ? '1px solid rgba(0,212,255,0.7)'
                        : '1px solid rgba(255,255,255,0.1)',
                      color: showCitizenInundationForm ? '#00d4ff' : 'rgba(220,235,250,0.9)',
                      padding: '9px 14px', borderRadius: 10, cursor: 'pointer',
                      fontSize: 12, fontWeight: 700,
                      display: 'flex', alignItems: 'center', gap: 9,
                      textAlign: 'left', width: '100%',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span style={{ fontSize: 14 }}>🌊</span>
                    <div>
                      <div style={{ fontWeight: 800 }}>Report Flood</div>
                      <div style={{ fontSize: 10, opacity: 0.65 }}>Submit citizen depth observation</div>
                    </div>
                  </button>

                  <button
                    id="btn-observation-history"
                    data-testid="btn-observation-history"
                    data-legacy-id="btn-citizen-obs-history"
                    onClick={() => {
                      setShowCitizenObsHistory(s => !s);
                      setShowReportsMenu(false);
                    }}
                    style={{
                      background: showCitizenObsHistory
                        ? 'linear-gradient(135deg, rgba(167,139,250,0.35) 0%, rgba(124,58,237,0.25) 100%)'
                        : 'rgba(255,255,255,0.06)',
                      border: showCitizenObsHistory
                        ? '1px solid rgba(167,139,250,0.7)'
                        : '1px solid rgba(255,255,255,0.1)',
                      color: showCitizenObsHistory ? '#a78bfa' : 'rgba(220,235,250,0.9)',
                      padding: '9px 14px', borderRadius: 10, cursor: 'pointer',
                      fontSize: 12, fontWeight: 700,
                      display: 'flex', alignItems: 'center', gap: 9,
                      textAlign: 'left', width: '100%',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span style={{ fontSize: 14 }}>📋</span>
                    <div>
                      <div style={{ fontWeight: 800 }}>Observation History</div>
                      <div style={{ fontSize: 10, opacity: 0.65 }}>View verified community reports</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* Compound Cascade */}
            <button
              id="btn-compound-cascade-toggle"
              data-testid="btn-compound-cascade-toggle"
              className="topbar-nav-btn" aria-pressed={showCompoundCascadePanel}
              onClick={() => setShowCompoundCascadePanel(s => !s)}
              style={{
                background: showCompoundCascadePanel
                  ? 'linear-gradient(135deg, rgba(0,212,255,0.3) 0%, rgba(168,85,247,0.2) 100%)'
                  : 'rgba(255,255,255,0.07)',
                border: showCompoundCascadePanel
                  ? '1px solid rgba(0,212,255,0.7)'
                  : '1px solid rgba(255,255,255,0.14)',
                color: showCompoundCascadePanel ? '#00d4ff' : 'rgba(220,235,250,0.85)',
                padding: '7px 15px', borderRadius: 12, cursor: 'pointer',
                fontSize: 12, fontWeight: 800, transition: 'all 0.2s',
                display: 'flex', alignItems: 'center', gap: 7,
                boxShadow: showCompoundCascadePanel ? '0 0 18px rgba(0,212,255,0.3)' : 'none',
                whiteSpace: 'nowrap', flexShrink: 0
              }}
            >
              Compound Cascade
            </button>

            {/* Adaptation Simulator */}
            <button
              id="btn-adaptation-interventions-toggle"
              data-testid="btn-adaptation-interventions-toggle"
              className="topbar-nav-btn" aria-pressed={showAdaptationPanel}
              onClick={() => setShowAdaptationPanel(s => !s)}
              style={{
                background: showAdaptationPanel
                  ? 'linear-gradient(135deg, rgba(16,185,129,0.35) 0%, rgba(59,130,246,0.25) 100%)'
                  : 'rgba(255,255,255,0.07)',
                border: showAdaptationPanel
                  ? '1px solid rgba(16,185,129,0.8)'
                  : '1px solid rgba(255,255,255,0.14)',
                color: showAdaptationPanel ? '#10b981' : 'rgba(220,235,250,0.85)',
                padding: '7px 15px', borderRadius: 12, cursor: 'pointer',
                fontSize: 12, fontWeight: 800, transition: 'all 0.2s',
                display: 'flex', alignItems: 'center', gap: 7,
                boxShadow: showAdaptationPanel ? '0 0 18px rgba(16,185,129,0.3)' : 'none',
                whiteSpace: 'nowrap', flexShrink: 0
              }}
            >
              Adaptation Simulator
            </button>

            {/* Counterfactual Scenarios */}
            <button
              id="btn-adaptation-scenarios-toggle"
              data-testid="btn-adaptation-scenarios-toggle"
              className="topbar-nav-btn" aria-pressed={showAdaptationScenarioPanel}
              onClick={() => setShowAdaptationScenarioPanel(s => !s)}
              style={{
                background: showAdaptationScenarioPanel
                  ? 'linear-gradient(135deg, rgba(59,130,246,0.35) 0%, rgba(168,85,247,0.25) 100%)'
                  : 'rgba(255,255,255,0.07)',
                border: showAdaptationScenarioPanel
                  ? '1px solid rgba(59,130,246,0.8)'
                  : '1px solid rgba(255,255,255,0.14)',
                color: showAdaptationScenarioPanel ? '#60a5fa' : 'rgba(220,235,250,0.85)',
                padding: '7px 15px', borderRadius: 12, cursor: 'pointer',
                fontSize: 12, fontWeight: 800, transition: 'all 0.2s',
                display: 'flex', alignItems: 'center', gap: 7,
                boxShadow: showAdaptationScenarioPanel ? '0 0 18px rgba(59,130,246,0.3)' : 'none',
                whiteSpace: 'nowrap', flexShrink: 0
              }}
            >
              Counterfactual Scenarios
            </button>

            {/* Model Validation */}
            <button
              id="btn-validation-dashboard-toggle"
              data-testid="btn-validation-dashboard-toggle"
              className="topbar-nav-btn" aria-pressed={showValidationDashboard}
              onClick={() => setShowValidationDashboard(s => !s)}
              style={{
                background: showValidationDashboard
                  ? 'linear-gradient(135deg, rgba(139,92,246,0.35) 0%, rgba(236,72,153,0.25) 100%)'
                  : 'rgba(255,255,255,0.07)',
                border: showValidationDashboard
                  ? '1px solid rgba(139,92,246,0.8)'
                  : '1px solid rgba(255,255,255,0.14)',
                color: showValidationDashboard ? '#c084fc' : 'rgba(220,235,250,0.85)',
                padding: '7px 15px', borderRadius: 12, cursor: 'pointer',
                fontSize: 12, fontWeight: 800, transition: 'all 0.2s',
                display: 'flex', alignItems: 'center', gap: 7,
                boxShadow: showValidationDashboard ? '0 0 18px rgba(139,92,246,0.3)' : 'none',
                whiteSpace: 'nowrap', flexShrink: 0
              }}
            >
              Model Validation
            </button>

            {/* Municipal Data */}
            <button
              id="btn-municipal-data-sources-toggle"
              data-testid="btn-municipal-data-sources-toggle"
              className="topbar-nav-btn" aria-pressed={showMunicipalDataPanel}
              onClick={() => setShowMunicipalDataPanel(s => !s)}
              style={{
                background: showMunicipalDataPanel
                  ? 'linear-gradient(135deg, rgba(56,189,248,0.35) 0%, rgba(59,130,246,0.25) 100%)'
                  : 'rgba(255,255,255,0.07)',
                border: showMunicipalDataPanel
                  ? '1px solid rgba(56,189,248,0.8)'
                  : '1px solid rgba(255,255,255,0.14)',
                color: showMunicipalDataPanel ? '#38bdf8' : 'rgba(220,235,250,0.85)',
                padding: '7px 15px', borderRadius: 12, cursor: 'pointer',
                fontSize: 12, fontWeight: 800, transition: 'all 0.2s',
                display: 'flex', alignItems: 'center', gap: 7,
                boxShadow: showMunicipalDataPanel ? '0 0 18px rgba(56,189,248,0.35)' : 'none',
                whiteSpace: 'nowrap', flexShrink: 0
              }}
            >
              Municipal Data
            </button>

            {/* Live Monitoring (R13) */}
            <button
              id="btn-live-monitoring-toggle"
              data-testid="btn-live-monitoring-toggle"
              className="topbar-nav-btn" aria-pressed={showLiveMonitoringDashboard}
              onClick={() => setShowLiveMonitoringDashboard(s => !s)}
              style={{
                background: showLiveMonitoringDashboard
                  ? 'linear-gradient(135deg, rgba(239,68,68,0.35) 0%, rgba(245,158,11,0.25) 100%)'
                  : 'rgba(255,255,255,0.07)',
                border: showLiveMonitoringDashboard
                  ? '1px solid rgba(239,68,68,0.8)'
                  : '1px solid rgba(255,255,255,0.14)',
                color: showLiveMonitoringDashboard ? '#f87171' : 'rgba(220,235,250,0.85)',
                padding: '7px 15px', borderRadius: 12, cursor: 'pointer',
                fontSize: 12, fontWeight: 800, transition: 'all 0.2s',
                display: 'flex', alignItems: 'center', gap: 7,
                boxShadow: showLiveMonitoringDashboard ? '0 0 18px rgba(239,68,68,0.35)' : 'none',
                whiteSpace: 'nowrap', flexShrink: 0
              }}
            >
              Monitoring
            </button>

            {/* Pothole Layer */}
            <button
              id="btn-pothole-layer-toggle"
              data-testid="btn-pothole-layer-toggle"
              className="topbar-nav-btn" aria-pressed={showPotholeLayer}
              onClick={() => setShowPotholeLayer(prev => !prev)}
              style={{
                background: showPotholeLayer
                  ? 'linear-gradient(135deg, rgba(147, 51, 234, 0.4), rgba(168, 85, 247, 0.5))'
                  : 'rgba(255, 255, 255, 0.06)',
                border: `1px solid ${showPotholeLayer ? '#a855f7' : 'rgba(255, 255, 255, 0.12)'}`,
                color: showPotholeLayer ? '#ffffff' : 'rgba(160, 200, 230, 0.7)',
                padding: '6px 14px',
                borderRadius: 10,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 700,
                transition: 'all 0.2s',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: showPotholeLayer ? '0 0 12px rgba(168, 85, 247, 0.4)' : 'none',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              <span></span>
              <span id="pothole-toggle-label">Pothole Roads: {showPotholeLayer ? 'ON' : 'OFF'}</span>
              {showPotholeLayer && (
                <span
                  id="pothole-count-badge"
                  style={{
                    fontSize: 10,
                    padding: '1px 6px',
                    borderRadius: 4,
                    background: cityCorridor.filter((c: any) => c.has_pothole_observation || c.render_state === 'PURPLE').length > 0
                      ? 'rgba(147, 51, 234, 0.8)'
                      : 'rgba(255, 255, 255, 0.15)',
                    color: '#ffffff',
                    border: '1px solid rgba(255, 255, 255, 0.3)',
                  }}
                >
                  {cityCorridor.filter((c: any) => c.has_pothole_observation || c.render_state === 'PURPLE').length > 0
                    ? `${cityCorridor.filter((c: any) => c.has_pothole_observation || c.render_state === 'PURPLE').length}`
                    : '0'}
                </span>
              )}
            </button>

            {/* Multi-Hazard Analysis */}
            <button
              id="btn-multihazard-toggle"
              data-testid="btn-multihazard-toggle"
              className="topbar-nav-btn" aria-pressed={showMultiHazardPanel}
              onClick={() => setShowMultiHazardPanel(true)}
              style={{
                background: 'linear-gradient(135deg, rgba(0,212,255,0.2) 0%, rgba(189,147,249,0.2) 100%)',
                border: '1px solid rgba(0,212,255,0.45)',
                color: '#00d4ff',
                padding: '6px 14px',
                borderRadius: 10,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 800,
                transition: 'all 0.2s',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 0 12px rgba(0,212,255,0.2)',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              Multi-Hazard Analysis
            </button>

            {/* Show Services */}
            <button
              id="btn-services-toggle"
              data-testid="btn-services-toggle"
              className="topbar-nav-btn" aria-pressed={showServices}
              onClick={() => setShowServices(s => !s)}
              style={{
                background: showServices ? 'rgba(255,59,107,0.15)' : 'rgba(255,255,255,0.06)',
                border: `1px solid ${showServices ? 'rgba(255,59,107,0.4)' : 'rgba(255,255,255,0.12)'}`,
                color: showServices ? '#ff3b6b' : 'rgba(160,200,230,0.7)',
                padding: '6px 14px',
                borderRadius: 10,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 600,
                transition: 'all 0.2s',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              {showServices ? 'Hide' : 'Show'} Services
            </button>

            {/* Stats pills */}
            {[
              { l: 'Roads',    v: edges.length || '–',                c: '#00d4ff' },
              { l: 'Avg RCI',  v: health.average != null ? avgRci.toFixed(1) + '%':'–', c: avgRci>65?'#00ff9d':avgRci>45?'#ffd93d':'#ff3b6b' },
              { l: 'Critical', v: edges.length ? failingCount : '–',                c: failingCount > 0 ? '#ff3b6b' : '#00ff9d' },
              { l: 'Crit Idx', v: analysis?.average_criticality != null ? avgCrit.toFixed(2):'–',   c: '#ffd93d' },
            ].map(s => (
              <div key={s.l} style={{ textAlign: 'center', minWidth: 66, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, padding: '4px 10px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                <div style={{ fontSize: 9, color: 'rgba(160,200,230,0.5)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 1 }}>{s.l}</div>
                <div style={{ fontSize: 16, fontWeight: 800, fontFamily: 'Space Grotesk', color: s.c, lineHeight: 1 }}>{s.v}</div>
              </div>
            ))}

            <span className="model-label">Scenario estimates</span>
          </div>

          {/* Scroll Right Button */}
          <button
            id="btn-topbar-scroll-right"
            data-testid="btn-topbar-scroll-right"
            onClick={handleScrollTopbarRight}
            aria-label="Scroll navigation right"
            title="Scroll toolbar right"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 34,
              borderRadius: 8,
              border: `1px solid ${canScrollRight ? 'rgba(0, 212, 255, 0.6)' : 'rgba(255, 255, 255, 0.08)'}`,
              background: canScrollRight ? 'rgba(0, 212, 255, 0.22)' : 'rgba(255, 255, 255, 0.03)',
              color: canScrollRight ? '#00d4ff' : 'rgba(160, 200, 230, 0.25)',
              cursor: canScrollRight ? 'pointer' : 'default',
              fontSize: 12,
              fontWeight: 700,
              flexShrink: 0,
              transition: 'all 0.2s ease',
              boxShadow: canScrollRight ? '0 0 12px rgba(0, 212, 255, 0.4)' : 'none',
              animation: canScrollRight ? 'pulseGlow 2.5s infinite' : 'none'
            }}
          >
            ▶
          </button>
        </div>
      </div>

      {/* ── MAIN CONTENT ── */}
      <div className="map-layout">

        {/* ─ LEFT CONTROLS ─ */}
        <div className="drawer inputs" inert={!controlsOpen} data-open={controlsOpen}>

          {/* Scenario settings */}
          <div style={{ padding: '16px', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              Scenario settings
            </div>

            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 11, color: 'rgba(160,200,230,0.6)', fontWeight: 600, display: 'block', marginBottom: 6 }}>Hazard Type</label>
              <select
                aria-label="Hazard type" value={hazard} disabled={study.state==='calculating'||simRunning}
                onChange={e => setHazard(e.target.value)}
                style={{
                  width: '100%', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(0,212,255,0.25)',
                  color: '#dceeff', borderRadius: 10, padding: '8px 12px', fontSize: 13,
                  fontFamily: 'Space Grotesk', fontWeight: 600, cursor: 'pointer', outline: 'none',
                }}
              >
                {['Flood','Earthquake','Cyclone','Landslide','Wildfire','Heatwave'].map(h => (
                  <option key={h} value={h}>{HAZARD_EMOJIS[h]} {h}</option>
                ))}
              </select>
            </div>

            <select className="model-choice" aria-label="Simulation method" disabled={study.state==='calculating'||simRunning} value={study.legacy?'legacy':'ground'}
              onChange={e=>{
                study.setLegacy(e.target.value==='legacy');
                setWildfireSimResult(null);
                setTimeline3DState('BASELINE');
                setRenderMode('ALL');
              }}>
              <option value="ground">Terrain &amp; exposure</option>
              <option value="legacy">Legacy models / experimental</option>
            </select>
            {!study.legacy?<GroundControls study={study} center={[viewState.longitude,viewState.latitude]} disabled={loading||!edges.length||autoScan||checking}
              onRun={()=>{setSelectedRoad(null);setShowPotholeLayer(false);setShowDamageFusionLayer(false);setShowRoadConditionLayer(false);setTimeline3DState('BASELINE');setRenderMode('ALL');setResultsOpen(true);if(innerWidth<960)setControlsOpen(false);}}/>:<>


            <p className="ground-disclaimer">Experimental scenarios may use default terrain, regional assumptions and seeded draws. No verified damage or live conditions. Use terrain mode for elevation-based results.</p>
            {/* Intensity Slider — premium styled */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label style={{ fontSize: 11, color: 'rgba(160,200,230,0.6)', fontWeight: 600 }}>Intensity</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: intensityColor, boxShadow: `0 0 8px ${intensityColor}` }} />
                  <span style={{ fontSize: 12, fontWeight: 800, color: intensityColor, fontFamily: 'Space Grotesk' }}>{(intensity*100).toFixed(0)}%</span>
                  <span style={{ fontSize: 10, fontWeight: 700, color: intensityColor, background: `${intensityColor}20`, border: `1px solid ${intensityColor}40`, borderRadius: 6, padding: '1px 6px' }}>{intensityLabel}</span>
                </div>
              </div>
              <div style={{ position: 'relative', height: 24, display: 'flex', alignItems: 'center', marginBottom: 4 }}>
                <div style={{ position: 'absolute', width: '100%', height: 8, background: 'rgba(255,255,255,0.08)', borderRadius: 6, pointerEvents: 'none' }}>
                  <div style={{ width: `${intensity * 100}%`, height: '100%', background: `linear-gradient(90deg, #00ff9d, ${intensityColor})`, borderRadius: 6, transition: 'width 0.1s', boxShadow: `0 0 8px ${intensityColor}` }} />
                </div>
                <input
                  type="range" min="0" max="1" step="0.01" value={intensity}
                  onChange={e => setIntensity(parseFloat(e.target.value))}
                  style={{ width: '100%', margin: 0, opacity: 0, cursor: 'pointer', position: 'relative', zIndex: 5, height: 24 }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'rgba(160,200,230,0.35)', marginTop: 4 }}>
                <span>Low Risk</span><span>Catastrophic</span>
              </div>
            </div>

            {/* Stage 1 Earthquake Model Controls & Provenance */}
            {hazard === 'Earthquake' && (
              <div style={{ marginBottom: 14, background: 'rgba(255,59,107,0.06)', border: '1px solid rgba(255,59,107,0.25)', borderRadius: 10, padding: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 10, color: '#ff3b6b', fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1 }}>
                    🏚️ Seismic Core Engine
                  </span>
                  <span style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', background: 'rgba(0,0,0,0.3)', padding: '1px 5px', borderRadius: 4 }}>
                    v2.1 Scientific
                  </span>
                </div>
                <div style={{ fontSize: 9.5, color: 'rgba(160,200,230,0.7)', marginBottom: 8, lineHeight: 1.35 }}>
                  Point-Source Attenuation Proxy + Building Debris Blockage
                </div>

                {/* Stage R7.1 Epicenter & Focal Depth Controls */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Epicenter Lat (°)</label>
                    <input
                      type="number"
                      step="0.001"
                      value={earthquakeLat}
                      onChange={e => setEarthquakeLat(parseFloat(e.target.value) || 0)}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,59,107,0.3)',
                        color: '#ff3b6b', fontWeight: 700, borderRadius: 5, padding: '4px 6px', fontSize: 11
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Epicenter Lon (°)</label>
                    <input
                      type="number"
                      step="0.001"
                      value={earthquakeLon}
                      onChange={e => setEarthquakeLon(parseFloat(e.target.value) || 0)}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,59,107,0.3)',
                        color: '#ff3b6b', fontWeight: 700, borderRadius: 5, padding: '4px 6px', fontSize: 11
                      }}
                    />
                  </div>
                </div>
                <div style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)' }}>Focal Depth h: <span style={{ color: '#ff3b6b', fontWeight: 700 }}>{earthquakeDepthKm} km</span></label>
                    <span style={{ fontSize: 8.5, color: 'rgba(160,200,230,0.45)' }}>Rhyp = √(Repi² + h²)</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="60"
                    step="1"
                    value={earthquakeDepthKm}
                    onChange={e => setEarthquakeDepthKm(parseInt(e.target.value) || 10)}
                    style={{ width: '100%', accentColor: '#ff3b6b' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 8.5, color: 'rgba(160,200,230,0.4)' }}>
                    <span>1 km (Shallow)</span><span>60 km (Deep)</span>
                  </div>
                </div>

                {/* Mode Selector */}
                <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                  <button
                    type="button"
                    onClick={() => setSimMode('deterministic')}
                    style={{
                      flex: 1, padding: '5px 0', fontSize: 10, fontWeight: 700, borderRadius: 6,
                      background: simMode === 'deterministic' ? 'rgba(0,212,255,0.25)' : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${simMode === 'deterministic' ? '#00d4ff' : 'rgba(255,255,255,0.1)'}`,
                      color: simMode === 'deterministic' ? '#fff' : 'rgba(160,200,230,0.6)',
                      cursor: 'pointer'
                    }}
                  >
                    Deterministic
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimMode('monte_carlo')}
                    style={{
                      flex: 1, padding: '5px 0', fontSize: 10, fontWeight: 700, borderRadius: 6,
                      background: simMode === 'monte_carlo' ? 'rgba(255,59,107,0.25)' : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${simMode === 'monte_carlo' ? '#ff3b6b' : 'rgba(255,255,255,0.1)'}`,
                      color: simMode === 'monte_carlo' ? '#fff' : 'rgba(160,200,230,0.6)',
                      cursor: 'pointer'
                    }}
                  >
                    Monte Carlo
                  </button>
                </div>

                {simMode === 'monte_carlo' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10 }}>
                    <span style={{ color: 'rgba(160,200,230,0.7)' }}>PRNG Seed:</span>
                    <input
                      type="number"
                      value={simSeed}
                      onChange={e => setSimSeed(parseInt(e.target.value) || 42)}
                      style={{
                        width: 60, background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)',
                        color: '#ff3b6b', fontWeight: 800, textAlign: 'center', borderRadius: 4, padding: '2px 4px', fontSize: 11
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Stage 2 Flood Model Controls & Provenance */}
            {hazard === 'Flood' && (
              <div
                id="flood-model-panel"
                data-testid="flood-model-panel"
                aria-label="Hydrodynamic Flood Engine"
                style={{
                  marginBottom: 14,
                  background: 'rgba(0,212,255,0.06)',
                  border: '1px solid rgba(0,212,255,0.35)',
                  borderRadius: 12,
                  padding: '12px 14px',
                  boxShadow: '0 4px 20px rgba(0,0,0,0.35)',
                  boxSizing: 'border-box',
                  overflow: 'hidden'
                }}
              >
                {/* Header Row: Title on Left, FlowsDT Badge on Right */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span style={{ fontSize: 13, lineHeight: 1 }}>🌊</span>
                    <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
                      <span style={{ fontSize: 11, color: '#00d4ff', fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.6 }}>
                        HYDRODYNAMIC
                      </span>
                      <span style={{ fontSize: 11, color: '#00d4ff', fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.6 }}>
                        FLOOD ENGINE
                      </span>
                    </div>
                  </div>
                  <div
                    title="FlowsDT 2026 Aligned"
                    aria-label="FlowsDT 2026 Aligned"
                    style={{
                      border: '1px solid rgba(0, 212, 255, 0.4)',
                      borderRadius: 6,
                      padding: '2px 7px',
                      textAlign: 'center',
                      lineHeight: 1.15,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      alignItems: 'center'
                    }}
                  >
                    <span style={{ fontSize: 9.5, color: '#00d4ff', fontWeight: 600 }}>FlowsDT</span>
                    <span style={{ fontSize: 9.5, color: '#00d4ff', fontWeight: 600 }}>2026 Aligned</span>
                  </div>
                </div>

                {/* Scientific Literature Subtitle */}
                <div style={{ fontSize: 10, color: 'rgba(160,200,230,0.65)', marginBottom: 12, lineHeight: 1.4, wordBreak: 'break-word' }}>
                  Pregnolato (2017) Speed Degradation +<br />
                  Shand (2011) d·v Vehicle Hazard +<br />
                  Temporal Recession
                </div>

                {/* Rainfall and Duration inputs */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                  <div>
                    <label style={{ fontSize: 10, color: 'rgba(160,200,230,0.65)', display: 'block', marginBottom: 4, fontWeight: 500 }}>Rainfall (mm)</label>
                    <input
                      id="flood-rainfall-input"
                      data-testid="flood-rainfall-input"
                      type="number"
                      min="10"
                      max="600"
                      step="5"
                      value={floodRainfallMm}
                      onChange={e => setFloodRainfallMm(Math.max(10, parseInt(e.target.value) || 175))}
                      style={{
                        width: '100%', boxSizing: 'border-box', background: '#04101d', border: '1px solid rgba(0,212,255,0.3)',
                        color: '#00d4ff', fontWeight: 800, borderRadius: 6, padding: '6px 10px', fontSize: 13, outline: 'none'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 10, color: 'rgba(160,200,230,0.65)', display: 'block', marginBottom: 4, fontWeight: 500 }}>Duration (hrs)</label>
                    <input
                      id="flood-duration-input"
                      data-testid="flood-duration-input"
                      type="number"
                      min="1"
                      max="48"
                      value={floodDurationHrs}
                      onChange={e => setFloodDurationHrs(Math.max(1, parseInt(e.target.value) || 6))}
                      style={{
                        width: '100%', boxSizing: 'border-box', background: '#04101d', border: '1px solid rgba(0,212,255,0.3)',
                        color: '#00d4ff', fontWeight: 800, borderRadius: 6, padding: '6px 10px', fontSize: 13, outline: 'none'
                      }}
                    />
                  </div>
                </div>

                {/* Mode Selector */}
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <button
                    id="btn-flood-mode-deterministic"
                    data-testid="btn-flood-mode-deterministic"
                    type="button"
                    onClick={() => setSimMode('deterministic')}
                    style={{
                      flex: 1, padding: '7px 0', fontSize: 11, fontWeight: 700, borderRadius: 6,
                      background: simMode === 'deterministic' ? '#04202e' : 'rgba(255,255,255,0.03)',
                      border: simMode === 'deterministic' ? '1.5px solid #00d4ff' : '1px solid rgba(255,255,255,0.08)',
                      color: simMode === 'deterministic' ? '#ffffff' : 'rgba(160,200,230,0.45)',
                      cursor: 'pointer',
                      transition: 'all 0.15s'
                    }}
                  >
                    Deterministic
                  </button>
                  <button
                    id="btn-flood-mode-monte-carlo"
                    data-testid="btn-flood-mode-monte-carlo"
                    type="button"
                    onClick={() => setSimMode('monte_carlo')}
                    style={{
                      flex: 1, padding: '7px 0', fontSize: 11, fontWeight: 700, borderRadius: 6,
                      background: simMode === 'monte_carlo' ? '#04202e' : 'rgba(255,255,255,0.03)',
                      border: simMode === 'monte_carlo' ? '1.5px solid #00d4ff' : '1px solid rgba(255,255,255,0.08)',
                      color: simMode === 'monte_carlo' ? '#ffffff' : 'rgba(160,200,230,0.45)',
                      cursor: 'pointer',
                      transition: 'all 0.15s'
                    }}
                  >
                    Monte Carlo
                  </button>
                </div>

                {simMode === 'monte_carlo' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, marginTop: 6, background: '#04101d', padding: '5px 8px', borderRadius: 6, border: '1px solid rgba(0,212,255,0.2)' }}>
                    <span style={{ color: 'rgba(160,200,230,0.75)', fontWeight: 600 }}>PRNG Seed:</span>
                    <input
                      id="flood-sim-seed-input"
                      data-testid="flood-sim-seed-input"
                      type="number"
                      value={simSeed}
                      onChange={e => setSimSeed(parseInt(e.target.value) || 42)}
                      style={{
                        width: 60, boxSizing: 'border-box', background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(0,212,255,0.3)',
                        color: '#00d4ff', fontWeight: 800, textAlign: 'center', borderRadius: 4, padding: '2px 4px', fontSize: 11, outline: 'none'
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Stage 3 Cyclone / Extreme-Wind Model Controls & Provenance */}
            {hazard === 'Cyclone' && (
              <div style={{ marginBottom: 14, background: 'rgba(0,255,221,0.06)', border: '1px solid rgba(0,255,221,0.25)', borderRadius: 10, padding: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 10, color: '#00ffdd', fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1 }}>
                    🌪️ Cyclone Wind & Surge Engine
                  </span>
                  <span style={{ fontSize: 9, color: 'rgba(0,255,221,0.9)', background: 'rgba(0,0,0,0.35)', padding: '1px 5px', borderRadius: 4, border: '1px solid rgba(0,255,221,0.3)' }}>
                    Resilio Hybrid 2026
                  </span>
                </div>
                <div style={{ fontSize: 9.5, color: 'rgba(160,200,230,0.7)', marginBottom: 8, lineHeight: 1.35 }}>
                  Takyi (2026) RCII/RVI + Ni & Koliou (2026) Bridge Surge Fragility + Holland (1980) Wind Field
                </div>

                {/* Stage R7.1 Storm Center Eye Coordinates */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Storm Eye Lat (°)</label>
                    <input
                      type="number"
                      step="0.001"
                      value={cycloneCenterLat}
                      onChange={e => setCycloneCenterLat(parseFloat(e.target.value) || 0)}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,255,221,0.3)',
                        color: '#00ffdd', fontWeight: 700, borderRadius: 5, padding: '4px 6px', fontSize: 11
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Storm Eye Lon (°)</label>
                    <input
                      type="number"
                      step="0.001"
                      value={cycloneCenterLon}
                      onChange={e => setCycloneCenterLon(parseFloat(e.target.value) || 0)}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,255,221,0.3)',
                        color: '#00ffdd', fontWeight: 700, borderRadius: 5, padding: '4px 6px', fontSize: 11
                      }}
                    />
                  </div>
                </div>

                {/* Wind Speed and Direction inputs */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Max Wind (km/h)</label>
                    <input
                      type="number"
                      min="40"
                      max="300"
                      step="5"
                      value={cycloneWindSpeedKmh}
                      onChange={e => setCycloneWindSpeedKmh(Math.max(40, parseInt(e.target.value) || 120))}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,255,221,0.3)',
                        color: '#00ffdd', fontWeight: 700, borderRadius: 5, padding: '4px 6px', fontSize: 11
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Direction (deg)</label>
                    <input
                      type="number"
                      min="0"
                      max="360"
                      step="5"
                      value={cycloneWindDirectionDeg}
                      onChange={e => setCycloneWindDirectionDeg((parseInt(e.target.value) || 0) % 360)}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,255,221,0.3)',
                        color: '#00ffdd', fontWeight: 700, borderRadius: 5, padding: '4px 6px', fontSize: 11
                      }}
                    />
                  </div>
                </div>

                {/* Surge and Rainfall inputs */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Storm Surge (m)</label>
                    <input
                      type="number"
                      min="0"
                      max="6"
                      step="0.1"
                      value={cycloneSurgeM}
                      onChange={e => setCycloneSurgeM(Math.max(0, parseFloat(e.target.value) || 0))}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,255,221,0.3)',
                        color: '#00ffdd', fontWeight: 700, borderRadius: 5, padding: '4px 6px', fontSize: 11
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Rainfall (mm)</label>
                    <input
                      type="number"
                      min="10"
                      max="500"
                      step="10"
                      value={cycloneRainfallMm}
                      onChange={e => setCycloneRainfallMm(Math.max(10, parseInt(e.target.value) || 100))}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,255,221,0.3)',
                        color: '#00ffdd', fontWeight: 700, borderRadius: 5, padding: '4px 6px', fontSize: 11
                      }}
                    />
                  </div>
                </div>

                {/* Mode Selector */}
                <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                  <button
                    type="button"
                    onClick={() => setSimMode('deterministic')}
                    style={{
                      flex: 1, padding: '5px 0', fontSize: 10, fontWeight: 700, borderRadius: 6,
                      background: simMode === 'deterministic' ? 'rgba(0,255,221,0.25)' : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${simMode === 'deterministic' ? '#00ffdd' : 'rgba(255,255,255,0.1)'}`,
                      color: simMode === 'deterministic' ? '#fff' : 'rgba(160,200,230,0.6)',
                      cursor: 'pointer'
                    }}
                  >
                    Deterministic
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimMode('monte_carlo')}
                    style={{
                      flex: 1, padding: '5px 0', fontSize: 10, fontWeight: 700, borderRadius: 6,
                      background: simMode === 'monte_carlo' ? 'rgba(0,255,221,0.25)' : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${simMode === 'monte_carlo' ? '#00ffdd' : 'rgba(255,255,255,0.1)'}`,
                      color: simMode === 'monte_carlo' ? '#fff' : 'rgba(160,200,230,0.6)',
                      cursor: 'pointer'
                    }}
                  >
                    Monte Carlo
                  </button>
                </div>

                {simMode === 'monte_carlo' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, marginBottom: 6 }}>
                    <span style={{ color: 'rgba(160,200,230,0.7)' }}>PRNG Seed:</span>
                    <input
                      type="number"
                      value={simSeed}
                      onChange={e => setSimSeed(parseInt(e.target.value) || 42)}
                      style={{
                        width: 60, background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)',
                        color: '#00ffdd', fontWeight: 800, textAlign: 'center', borderRadius: 4, padding: '2px 4px', fontSize: 11
                      }}
                    />
                  </div>
                )}

                {/* ML Status Badge */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.3)', padding: '4px 6px', borderRadius: 4, fontSize: 9 }}>
                  <span style={{ color: 'rgba(160,200,230,0.6)' }}>Aerial ML Evidence:</span>
                  <span style={{ color: '#ffd93d', fontWeight: 700 }}>UNAVAILABLE (Physical Mode)</span>
                </div>
              </div>
            )}

            {/* Stage 5C Indian Adapted Wildfire Hybrid Physics Controls & Provenance */}
            {hazard === 'Wildfire' && (
              <div style={{ marginBottom: 14, background: 'rgba(255,87,34,0.06)', border: '1px solid rgba(255,87,34,0.3)', borderRadius: 10, padding: '10px' }}>
                {/* Model Header & Status Banner */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 10, color: '#ff5722', fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1 }}>
                    🔥 Wildfire Physics Core
                  </span>
                  <span style={{ fontSize: 9, color: '#00ff9d', background: 'rgba(0,255,157,0.15)', border: '1px solid rgba(0,255,157,0.4)', padding: '1px 5px', borderRadius: 4, fontWeight: 700 }}>
                    SCENARIO MODEL
                  </span>
                </div>

                {/* Stage 6 Live Data Mode Selector */}
                <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                  <button
                    type="button"
                    onClick={() => setWildfireDataMode('NEAR_REAL_TIME')}
                    style={{
                      flex: 1, padding: '4px 0', fontSize: 9.5, fontWeight: 700, borderRadius: 5,
                      background: wildfireDataMode === 'NEAR_REAL_TIME' ? 'rgba(0,212,255,0.25)' : 'rgba(0,0,0,0.3)',
                      border: `1px solid ${wildfireDataMode === 'NEAR_REAL_TIME' ? '#00d4ff' : 'rgba(255,255,255,0.1)'}`,
                      color: wildfireDataMode === 'NEAR_REAL_TIME' ? '#00d4ff' : 'rgba(160,200,230,0.6)',
                      cursor: 'pointer'
                    }}
                  >
                    📡 Near-Real-Time
                  </button>
                  <button
                    type="button"
                    onClick={() => setWildfireDataMode('OFFLINE_SCENARIO')}
                    style={{
                      flex: 1, padding: '4px 0', fontSize: 9.5, fontWeight: 700, borderRadius: 5,
                      background: wildfireDataMode === 'OFFLINE_SCENARIO' ? 'rgba(255,171,145,0.25)' : 'rgba(0,0,0,0.3)',
                      border: `1px solid ${wildfireDataMode === 'OFFLINE_SCENARIO' ? '#ff7043' : 'rgba(255,255,255,0.1)'}`,
                      color: wildfireDataMode === 'OFFLINE_SCENARIO' ? '#ff7043' : 'rgba(160,200,230,0.6)',
                      cursor: 'pointer'
                    }}
                  >
                    💾 Offline Scenario
                  </button>
                </div>

                <div style={{ fontSize: 9, color: 'rgba(160,200,230,0.85)', background: 'rgba(0,0,0,0.35)', borderRadius: 6, padding: '6px 8px', marginBottom: 8, lineHeight: 1.4 }}>
                  <div><b>MODEL:</b> Indian Adapted Wildfire Hybrid Physics Model</div>
                  <div><b>STATUS:</b> Scenario model</div>
                  <div><b>INPUT:</b> {wildfireDataMode==='OFFLINE_SCENARIO'?'Offline scenario':wildfireDataQuality?'Observation response received':'Observation quality unavailable'}</div>
                  <div><b>OBSERVATION AGE:</b> <span style={{ color: wildfireDataQuality?.staleness === 'STALE' ? '#ff7043' : '#00d4ff', fontWeight: 700 }}>
                    {wildfireDataMode==='OFFLINE_SCENARIO'?'Offline':Number.isFinite(wildfireDataQuality?.age_minutes)?wildfireDataQuality.age_minutes+' min · '+(wildfireDataQuality.staleness??'freshness unknown'):'Unavailable'}
                  </span></div>
                  <div><b>HOTSPOTS:</b> {wildfireDataQuality || wildfireObservedHotspots.length ? wildfireObservedHotspots.length : 'Unavailable'}</div>
                  <div><b>GRID RESOLUTION:</b> <span style={{ color: '#00d4ff', fontWeight: 700 }}>375m Native Model Grid</span></div>
                </div>

                {/* Status Badges: OBSERVED vs MODELED vs SCENARIO */}
                <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                  <span style={{ flex: 1, textAlign: 'center', fontSize: 8.5, padding: '3px 0', borderRadius: 4, background: wildfireDataMode === 'NEAR_REAL_TIME' ? 'rgba(0,255,157,0.15)' : 'rgba(255,255,255,0.05)', color: wildfireDataMode === 'NEAR_REAL_TIME' ? '#00ff9d' : 'rgba(160,200,230,0.5)', border: '1px solid rgba(0,255,157,0.3)', fontWeight: 700 }}>
                  {wildfireDataMode==='OFFLINE_SCENARIO'?'OFFLINE':wildfireDataQuality?'FEED RESPONSE':'FEED UNKNOWN'}
                  </span>
                  <span style={{ flex: 1, textAlign: 'center', fontSize: 8.5, padding: '3px 0', borderRadius: 4, background: 'rgba(0,212,255,0.15)', color: '#00d4ff', border: '1px solid rgba(0,212,255,0.3)', fontWeight: 700 }}>
                    MODELED: 375m
                  </span>
                  <span style={{ flex: 1, textAlign: 'center', fontSize: 8.5, padding: '3px 0', borderRadius: 4, background: 'rgba(255,87,34,0.15)', color: '#ff7043', border: '1px solid rgba(255,87,34,0.3)', fontWeight: 700 }}>
                    SCENARIO: {wildfireForecastHours}h
                  </span>
                </div>

                {/* Ignition / Initial Fire Intensity [SCENARIO] */}
                <div style={{ marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.7)', fontWeight: 600 }}>Initial Intensity</label>
                    <span style={{ fontSize: 8, color: '#ff7043', background: 'rgba(255,87,34,0.15)', padding: '0 4px', borderRadius: 3 }}>SCENARIO</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
                    {(['moderate', 'high', 'extreme'] as const).map(lvl => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setWildfireIntensityLevel(lvl)}
                        style={{
                          padding: '4px 0', fontSize: 9.5, fontWeight: 700, borderRadius: 5,
                          background: wildfireIntensityLevel === lvl ? 'rgba(255,87,34,0.3)' : 'rgba(0,0,0,0.3)',
                          border: `1px solid ${wildfireIntensityLevel === lvl ? '#ff5722' : 'rgba(255,255,255,0.1)'}`,
                          color: wildfireIntensityLevel === lvl ? '#fff' : 'rgba(160,200,230,0.6)',
                          cursor: 'pointer', textTransform: 'capitalize'
                        }}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Forecast Horizon [SCENARIO] */}
                <div style={{ marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.7)', fontWeight: 600 }}>Forecast Horizon</label>
                    <span style={{ fontSize: 9, color: '#ffab91', fontWeight: 700 }}>{wildfireForecastHours}h</span>
                  </div>
                  <input
                    type="range"
                    min="6"
                    max="48"
                    step="6"
                    value={wildfireForecastHours}
                    onChange={e => setWildfireForecastHours(parseInt(e.target.value) || 24)}
                    style={{ width: '100%', cursor: 'pointer', accentColor: '#ff5722' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 8, color: 'rgba(160,200,230,0.4)' }}>
                    <span>6h</span><span>12h</span><span>24h</span><span>48h</span>
                  </div>
                </div>

                {/* Wind Scenario [SCENARIO] */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Wind (km/h)</label>
                    <input
                      type="number"
                      min="5"
                      max="100"
                      step="5"
                      value={wildfireWindSpeedKmh}
                      onChange={e => setWildfireWindSpeedKmh(Math.max(5, parseInt(e.target.value) || 35))}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,87,34,0.3)',
                        color: '#ff7043', fontWeight: 700, borderRadius: 5, padding: '3px 6px', fontSize: 11
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Direction (deg)</label>
                    <input
                      type="number"
                      min="0"
                      max="360"
                      step="15"
                      value={wildfireWindDirectionDeg}
                      onChange={e => setWildfireWindDirectionDeg((parseInt(e.target.value) || 0) % 360)}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,87,34,0.3)',
                        color: '#ff7043', fontWeight: 700, borderRadius: 5, padding: '3px 6px', fontSize: 11
                      }}
                    />
                  </div>
                </div>

                {/* Weather Scenario: Temp & RH [SCENARIO] */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Temp (°C)</label>
                    <input
                      type="number"
                      min="15"
                      max="52"
                      step="1"
                      value={wildfireTempC}
                      onChange={e => setWildfireTempC(Math.max(15, parseInt(e.target.value) || 38))}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,87,34,0.3)',
                        color: '#ffab91', fontWeight: 700, borderRadius: 5, padding: '3px 6px', fontSize: 11
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Humidity (%)</label>
                    <input
                      type="number"
                      min="5"
                      max="90"
                      step="5"
                      value={wildfireRhPct}
                      onChange={e => setWildfireRhPct(Math.max(5, parseInt(e.target.value) || 20))}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,87,34,0.3)',
                        color: '#ffab91', fontWeight: 700, borderRadius: 5, padding: '3px 6px', fontSize: 11
                      }}
                    />
                  </div>
                </div>

                {/* Model Confidence & Mode [MODELED] */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)' }}>Confidence Cutoff: <b>{(wildfireConfidenceThreshold * 100).toFixed(0)}%</b></label>
                  <label style={{ fontSize: 8.5, color: '#00d4ff', display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={showWildfireGrid}
                      onChange={e => setShowWildfireGrid(e.target.checked)}
                      style={{ accentColor: '#ff5722' }}
                    />
                    375m Grid
                  </label>
                </div>

                <div style={{ fontSize: 8.5, color: 'rgba(255,170,140,0.7)', borderTop: '1px dashed rgba(255,87,34,0.2)', paddingTop: 4, fontStyle: 'italic' }}>
                  * SCENARIO_THRESHOLD: Radiant Heat Flux &gt; 4.5 kW/m² or burn prob &gt; 0.60 triggers emergency corridor closure.
                </div>
              </div>
            )}

            {/* Stage 7D Heatwave Reduced-Morphology Controls & Scientific Disclaimers */}
            {hazard === 'Heatwave' && (
              <div style={{ marginBottom: 14, background: 'rgba(255,152,0,0.06)', border: '1px solid rgba(255,152,0,0.3)', borderRadius: 10, padding: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 10, color: '#ff9800', fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1 }}>
                    ☀️ Heatwave Physics-ML Core
                  </span>
                  <span style={{ fontSize: 9, color: '#00ff9d', background: 'rgba(0,255,157,0.15)', border: '1px solid rgba(0,255,157,0.4)', padding: '1px 5px', borderRadius: 4, fontWeight: 700 }}>
                    SCENARIO MODEL
                  </span>
                </div>

                <div style={{ fontSize: 9, color: 'rgba(160,200,230,0.85)', background: 'rgba(0,0,0,0.35)', borderRadius: 6, padding: '6px 8px', marginBottom: 8, lineHeight: 1.4 }}>
                  <div><b>MODEL SCOPE:</b> <span style={{ color: '#00d4ff', fontWeight: 700 }}>REDUCED_MORPHOLOGY_HEAT_MODEL</span></div>
                  <div><b>GRID RESOLUTION:</b> <span style={{ color: '#00ff9d', fontWeight: 700 }}>50m Common Urban Grid</span></div>
                  <div><b>MODEL ID:</b> resilio-heat-surrogate-v1 (v1.0.0-stage7c)</div>
                  <div><b>DATA SOURCES:</b> Landsat 8/9 TIRS + MODIS MOD11A1 + ERA5 + OSM</div>
                  <div style={{ marginTop: 3, color: '#ffb74d', fontWeight: 600 }}>
                    ⚠️ NON-CONFLATION: LST ≠ MRT ≠ UTCI ≠ T_air
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                  <span style={{ flex: 1, textAlign: 'center', fontSize: 8.5, padding: '3px 0', borderRadius: 4, background: 'rgba(0,212,255,0.15)', color: '#00d4ff', border: '1px solid rgba(0,212,255,0.3)', fontWeight: 700 }}>
                    GRID: 50m
                  </span>
                  <span style={{ flex: 1, textAlign: 'center', fontSize: 8.5, padding: '3px 0', borderRadius: 4, background: 'rgba(255,152,0,0.15)', color: '#ff9800', border: '1px solid rgba(255,152,0,0.3)', fontWeight: 700 }}>
                    SCOPE: REDUCED
                  </span>
                  <span style={{ flex: 1, textAlign: 'center', fontSize: 8.5, padding: '3px 0', borderRadius: 4, background: 'rgba(0,255,157,0.15)', color: '#00ff9d', border: '1px solid rgba(0,255,157,0.3)', fontWeight: 700 }}>
                    CLOSURES: 0
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Ambient Air (°C)</label>
                    <input
                      type="number"
                      min="25"
                      max="55"
                      step="0.5"
                      value={heatwaveTempC}
                      onChange={e => setHeatwaveTempC(Math.max(25, parseFloat(e.target.value) || 43.5))}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,152,0,0.3)',
                        color: '#ffb74d', fontWeight: 700, borderRadius: 5, padding: '3px 6px', fontSize: 11
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Relative Humidity (%)</label>
                    <input
                      type="number"
                      min="10"
                      max="95"
                      step="1"
                      value={heatwaveRhPct}
                      onChange={e => setHeatwaveRhPct(Math.max(10, parseInt(e.target.value) || 35))}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,152,0,0.3)',
                        color: '#ffb74d', fontWeight: 700, borderRadius: 5, padding: '3px 6px', fontSize: 11
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Wind Speed (km/h)</label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      step="1"
                      value={heatwaveWindSpeedKmh}
                      onChange={e => setHeatwaveWindSpeedKmh(Math.max(1, parseFloat(e.target.value) || 12.6))}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,152,0,0.3)',
                        color: '#ffb74d', fontWeight: 700, borderRadius: 5, padding: '3px 6px', fontSize: 11
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)', display: 'block', marginBottom: 2 }}>Solar GHI (W/m²)</label>
                    <input
                      type="number"
                      min="200"
                      max="1200"
                      step="50"
                      value={heatwaveGhi}
                      onChange={e => setHeatwaveGhi(Math.max(200, parseInt(e.target.value) || 850))}
                      style={{
                        width: '100%', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,152,0,0.3)',
                        color: '#ffb74d', fontWeight: 700, borderRadius: 5, padding: '3px 6px', fontSize: 11
                      }}
                    />
                  </div>
                </div>

                <div style={{ fontSize: 8.5, color: 'rgba(255,183,77,0.8)', borderTop: '1px dashed rgba(255,152,0,0.3)', paddingTop: 4, fontStyle: 'italic' }}>
                  * Scientific Disclaimer: This is a reduced-morphology 50m neighborhood model and is not a full 3D SOLWEIG replacement. Pavement softening threshold: 55°C (IRC:37).
                </div>
              </div>
            )}

            <button className="run-scenario"
              onClick={()=>{if(innerWidth<960)setControlsOpen(false);handleSimulate()}}
              disabled={simRunning || optimizing || !geoData || loading}
              style={{
                width: '100%', padding: '11px 0',
                background: simRunning ? 'rgba(255,59,107,0.2)' : 'linear-gradient(135deg, rgba(255,59,107,0.9) 0%, rgba(180,20,60,0.9) 100%)',
                border: '1px solid rgba(255,59,107,0.5)', color: '#fff',
                borderRadius: 12, fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 14,
                cursor: simRunning ? 'not-allowed' : 'pointer', transition: 'all 0.2s',
                boxShadow: simRunning ? 'none' : '0 4px 16px rgba(255,59,107,0.3)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              }}
            >
              {simRunning ? 'Simulating…' : 'Run simulation →'}
            </button></>}
          </div>



          <section className="repair-control" aria-labelledby="repair-heading">
            <h3 id="repair-heading">Repair planning</h3>
            <p>Choose a budget to model which roads could be repaired.</p>
            <label>Budget · ₹ crore
              <input type="number" min={0} max={100} step="any" value={budgetInputCr}
                onChange={e=>handleBudgetInputChange(e.target.value)} aria-invalid={!validBudget}/>
            </label>
            <input aria-label="Budget in crore rupees" type="range" min="0" max="100" step="0.1"
              value={budget/1e7} onChange={e=>handleBudgetSliderChange(Number(e.target.value)*1e7)}/>
            {!validBudget&&<p role="alert">Enter a budget from 0 to 100 crore.</p>}
            <details>
              <summary>Budget suggestions</summary>
              <select value={selectedBudgetTier} aria-label="Repair priority" onChange={e=>setSelectedBudgetTier(e.target.value as typeof selectedBudgetTier)}>
                <option value="MINIMUM_RISK_REDUCTION">Minimum risk reduction</option>
                <option value="BALANCED_RESILIENCE">Balanced resilience</option>
                <option value="MAXIMUM_PRACTICAL_RESILIENCE">Maximum resilience</option>
              </select>
              {budgetLoading||r3BudgetLoading ? <p>Checking estimates…</p> :
                Number.isFinite(tierBudget) && tierBudget>=0 && tierBudget<=1e9 ?
                <button onClick={handleUseRecommendedBudget}>Use ₹{(tierBudget/1e7).toFixed(2)} Cr</button>:
                <p>{r3BudgetError?'Estimate unavailable. Enter a budget above.':'No suggestion within the budget range.'}</p>}
            </details>
            <button className="plan-action" disabled={!validBudget||optimizing||simRunning||!geoData||loading} onClick={handleOptimize}>
              {optimizing?'Calculating repairs…':'Plan repairs →'}
            </button>
          </section>
          {/* Emergency legend */}
          {showServices && (
            <div style={{ padding: '14px', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#ff3b6b', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 10 }}>🚨 Emergency Services</div>
              {[
                { type: 'hospital',     icon: '🏥', label: 'Hospital / Ambulance', col: '#ff3232' },
                { type: 'fire_station', icon: '🚒', label: 'Fire Station',          col: '#ff8c00' },
                { type: 'police',       icon: '🚔', label: 'Police Station',        col: '#3c78ff' },
              ].map(s => (
                <div key={s.type} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7, fontSize: 12 }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: s.col, boxShadow: `0 0 8px ${s.col}`, flexShrink: 0 }} />
                  <span style={{ color: 'rgba(160,200,230,0.75)', flex: 1 }}>{s.icon} {s.label}</span>
                  <span style={{ color: 'rgba(160,200,230,0.5)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                    {servicePins.filter(sv => sv.type === s.type).length}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Road Legend */}
          <div style={{ padding: '14px', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'rgba(160,200,230,0.7)', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 10 }}>🗺 Road Condition Legend</div>
            {[
              { col: '#00ff9d', label: 'Excellent (RCI > 85)' },
              { col: '#78ff50', label: 'Good (RCI 71–85)' },
              { col: '#ffd200', label: 'Moderate / Medium (RCI 51–70)' },
              { col: '#ff641e', label: 'Poor (RCI 31–50)' },
              { col: '#ff2850', label: 'Critical Failure Risk (≤30)' },
              { col: '#dc143c', label: '⛔ Impassable / Blocked Corridor' },
              { col: '#00d4ff', label: '── Mapped boundary' },
              { col: '#00e5ff', label: '● Selected Road' },
            ].map(l => (
              <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 7, fontSize: 12 }}>
                <div style={{ width: 26, height: 4, background: l.col, borderRadius: 2, boxShadow: `0 0 6px ${l.col}50`, flexShrink: 0 }} />
                <span style={{ color: 'rgba(160,200,230,0.65)' }}>{l.label}</span>
              </div>
            ))}
            <div style={{ marginTop: 10, fontSize: 11, color: 'rgba(160,200,230,0.45)', lineHeight: 1.6, borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 8 }}>
              Inspect a road for more detail. Scores are scenario estimates, not field surveys.
            </div>

            {/* 🌐 Geo Debug Toggle — Dev-only containment integrity overlay */}
            <button
              onClick={() => setShowGeoDebugOverlay(s => !s)}
              title="Dev-Only Geographic Integrity & Containment Overlay"
              style={{
                marginTop: 10, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                background: showGeoDebugOverlay ? 'rgba(0,220,255,0.12)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${showGeoDebugOverlay ? 'rgba(0,220,255,0.4)' : 'rgba(255,255,255,0.1)'}`,
                color: showGeoDebugOverlay ? '#00f0ff' : 'rgba(160,200,230,0.55)',
                borderRadius: 8, padding: '5px 10px', cursor: 'pointer', fontSize: 10, fontWeight: 600, transition: 'all 0.2s'
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span>🌐</span> Geo Debug</span>
              <span style={{ fontSize: 9, background: showGeoDebugOverlay ? 'rgba(0,220,255,0.2)' : 'rgba(255,255,255,0.06)', padding: '1px 5px', borderRadius: 4 }}>
                {showGeoDebugOverlay ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>


          {/* Event Log */}
          <div style={{ padding: '14px', flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: 'rgba(160,200,230,0.7)', textTransform: 'uppercase', letterSpacing: 1.2 }}>📋 Simulation Log</div>
              {simHistory.length > 0 && (
                <button
                  onClick={() => {
                    setActiveEventIdx(null);
                    setRepairReport(null);
                    load();
                    showToast('Restoring the model baseline', 'info');
                  }}
                  style={{
                    background: 'rgba(0, 212, 255, 0.12)',
                    border: '1px solid rgba(0, 212, 255, 0.35)',
                    color: '#00d4ff',
                    borderRadius: 6,
                    padding: '3px 8px',
                    fontSize: 10,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  🔄 Reset Baseline
                </button>
              )}
            </div>
            {simHistory.length === 0 ? (
              <div style={{ fontSize: 12, color: 'rgba(160,200,230,0.4)', lineHeight: 1.7, padding: '12px', background: 'rgba(255,255,255,0.03)', borderRadius: 10, border: '1px dashed rgba(255,255,255,0.08)' }}>
                No simulations yet.<br/>Choose a hazard and run!
              </div>
            ) : [...simHistory].reverse().map((s, i) => {
              const realIdx = simHistory.length - 1 - i;
              const isActive = activeEventIdx === realIdx;
              const col = s.is_optimize ? '#00ff9d' : s.GCC > 70 ? '#00ff9d' : s.GCC > 40 ? '#ffd93d' : '#ff3b6b';
              return (
                <div key={i} onClick={() => handleEventClick(realIdx, s)} style={{
                  background: isActive ? `${col}18` : 'rgba(255,255,255,0.03)',
                  border: `1px solid ${isActive ? col : 'rgba(255,255,255,0.08)'}`,
                  borderRadius: 10, padding: '10px 12px', marginBottom: 8, fontSize: 12,
                  cursor: 'pointer', transition: 'all 0.2s',
                  boxShadow: isActive ? `0 0 16px ${col}30` : 'none',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ color: s.is_optimize ? '#00ff9d' : '#ff3b6b', fontWeight: 700 }}>
                      {s.is_optimize ? '🛠️' : (HAZARD_EMOJIS[s.hazard] || '⚡')} {s.hazard}
                    </span>
                    <span style={{ color: 'rgba(160,200,230,0.5)', fontSize: 11 }}>{s.t}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                    <span>GCC: <b style={{ color: '#00d4ff' }}>{Number.isFinite(s.GCC)?s.GCC+'%':'—'}</b></span>
                    <span>Reach: <b style={{ color: '#00ff9d' }}>{Number.isFinite(s.Reach)?s.Reach+'%':'—'}</b></span>
                    {s.probabilistic_connectivity && (
                      <span>E[C_loss]: <b style={{ color: '#ffd93d', fontFamily: 'monospace' }}>{(s.probabilistic_connectivity.expected_connectivity_loss * 100).toFixed(1)}%</b></span>
                    )}
                  </div>
                  <div style={{ marginTop: 5 }}>
                    <div style={{ fontSize: 10, color: 'rgba(160,200,230,0.4)', marginBottom: 3 }}>
                      Intensity: {(s.intensity * 100).toFixed(0)}%
                    </div>
                    <div style={{ height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 4 }}>
                      <div style={{ width: (s.GCC ?? 0)+'%', height: '100%', background: col, borderRadius: 4 }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ─ MAP CENTER ─ */}
        <div ref={mapStage} className="map-stage" data-running={simRunning}>
          <div aria-hidden="true" className="map-sweep" key={baseMapMode+'/'+hazard+'/'+simHistory.length}/>
          {simRunning&&<div className="sim-lane" aria-hidden="true"><i/></div>}
          {/* Three.js GIS Validation & Projection Canvas */}
          <canvas ref={threeCanvasRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2, opacity: 0 }} />

          {/* STEP 6 & 13: Elegant Diagnostic Error Fallback Screen (No More Black Screens!) */}
          {mapError && !loading && (
            <div style={{
              position: 'absolute', inset: 0, zIndex: 500,
              background: 'linear-gradient(135deg, rgba(7,13,24,0.96), rgba(16,8,18,0.96))',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontFamily: 'Space Grotesk', padding: 40, textAlign: 'center', backdropFilter: 'blur(20px)'
            }}>
              <div style={{ fontSize: 64, marginBottom: 20 }}>🛰️ ⚠</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#ff3b6b', marginBottom: 12, letterSpacing: 1 }}>
                {mapError}
              </div>
              <p style={{ maxWidth: 520, color: 'rgba(200,220,240,0.7)', fontSize: 14, lineHeight: 1.6, marginBottom: 28 }}>
                The road geometry for <strong>{cityName}</strong> could not be loaded or validated.
              </p>
              <div style={{ display: 'flex', gap: 16 }}>
                <button
                  onClick={() => load()}
                  style={{
                    padding: '12px 28px', background: 'var(--cyan)', color: '#000', fontWeight: 800,
                    border: 'none', borderRadius: 10, cursor: 'pointer', boxShadow: '0 0 20px rgba(0,212,255,0.4)'
                  }}
                >
                  🔄 RETRY GEOMETRY INGESTION
                </button>
                <button
                  onClick={onBack}
                  style={{
                    padding: '12px 28px', background: 'rgba(255,255,255,0.08)', color: '#fff', fontWeight: 700,
                    border: '1px solid rgba(255,255,255,0.2)', borderRadius: 10, cursor: 'pointer'
                  }}
                >
                  ← RETURN TO REGIONAL HUB
                </button>
              </div>
            </div>
          )}

          {/* ── GIS TELEMETRY STATUS PILL & EXPANDABLE DRAWER ── */}
          {pipelineStats && !loading && !mapError && (
            <>
              {showTelemetry && (
                <div style={{
                  position: 'absolute', right: 20, bottom: 60, zIndex: 100,
                  background: 'rgba(2,6,16,0.95)',
                  backdropFilter: 'blur(20px)',
                  border: '1px solid rgba(0,212,255,0.3)',
                  borderRadius: 14, padding: '14px 16px',
                  fontFamily: 'Space Grotesk', fontSize: 11,
                  color: '#c8dff0', width: 300,
                  boxShadow: '0 12px 48px rgba(0,0,0,0.8), 0 0 24px rgba(0,212,255,0.12)',
                  pointerEvents: 'auto',
                }}>
                  {/* Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingBottom: 8, borderBottom: '1px solid rgba(0,212,255,0.2)' }}>
                    <span style={{ fontWeight: 900, fontSize: 11, color: '#00d4ff', letterSpacing: 1.5, textTransform: 'uppercase' }}>⬡ GIS TELEMETRY</span>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#00ff9d', boxShadow: '0 0 8px #00ff9d', animation: 'pulseGlow 1.5s infinite' }} />
                      <span style={{ color: fps >= 50 ? '#00ff9d' : fps >= 30 ? '#ffd93d' : '#ff3b6b', fontWeight: 900, fontSize: 12 }}>{fps} FPS</span>
                      <button
                        onClick={() => setShowTelemetry(false)}
                        title="Close telemetry drawer"
                        style={{ background: 'rgba(255,255,255,0.08)', border: 'none', color: 'rgba(160,200,230,0.8)', cursor: 'pointer', fontSize: 12, marginLeft: 4, borderRadius: 4, padding: '1px 5px', lineHeight: 1 }}
                      >✕</button>
                    </div>
                  </div>
                  {/* Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px 8px' }}>
                    {[
                      { label: 'Projection', value: 'EPSG:4326 → WebMerc', col: '#bd93f9' },
                      { label: 'Renderer', value: 'DeckGL PathLayer', col: '#bd93f9' },
                      { label: 'Base Map', value: baseMapMode === 'satellite' ? 'ESRI World Imagery' : baseMapMode === 'street' ? 'CartoDB Dark' : 'Dark (No Tiles)', col: '#4fc3f7' },
                      { label: 'Zoom', value: (viewState as any).zoom?.toFixed(2) ?? '–', col: '#ffd93d' },
                      { label: 'Roads Loaded', value: pipelineStats.roadCount.toLocaleString(), col: '#00ff9d' },
                      { label: 'Junctions', value: pipelineStats.nodeCount.toLocaleString(), col: '#00ff9d' },
                      { label: 'City', value: cityName.split('(')[0].trim(), col: '#fff' },
                      { label: 'Source', value: pipelineStats.source ? (pipelineStats.source.includes('Overture') ? 'Overture Transportation' : pipelineStats.source.includes('Overpass') ? 'OSM Overpass' : pipelineStats.source) : 'Source unavailable', col: '#fff' },
                      { label: 'Lon', value: (viewState as any).longitude?.toFixed(5) ?? '–', col: '#ffd93d' },
                      { label: 'Lat', value: (viewState as any).latitude?.toFixed(5) ?? '–', col: '#ffd93d' },
                      { label: 'Pitch', value: ((viewState as any).pitch?.toFixed(0) ?? '55') + '°', col: '#aaa' },
                      { label: 'Bearing', value: ((viewState as any).bearing?.toFixed(0) ?? '-12') + '°', col: '#aaa' },
                    ].map(item => (
                      <div key={item.label} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        <span style={{ fontSize: 9, color: 'rgba(160,200,230,0.45)', letterSpacing: 0.8, textTransform: 'uppercase' }}>{item.label}</span>
                        <span style={{ fontWeight: 700, color: item.col, fontSize: 11 }}>{item.value}</span>
                      </div>
                    ))}
                  </div>
                  {/* Status bar */}
                  <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.07)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'rgba(160,200,230,0.45)', fontSize: 10 }}>Geometry</span>
                      <span style={{ color: '#00ff9d', fontWeight: 700, fontSize: 10 }}>{pipelineStats.geometryStatus}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'rgba(160,200,230,0.45)', fontSize: 10 }}>Backend</span>
                      <span style={{ color: '#4fc3f7', fontWeight: 700, fontSize: 10 }}>{pipelineStats.backendStatus}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'rgba(160,200,230,0.45)', fontSize: 10 }}>Road Render</span>
                      <span style={{ color: '#00d4ff', fontWeight: 700, fontSize: 10 }}>PathLayer (Full Polyline)</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'rgba(160,200,230,0.45)', fontSize: 10 }}>Alignment</span>
                      <span style={{ color: '#00ff9d', fontWeight: 700, fontSize: 10 }}>OSM EPSG:4326 Exact</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Minimal collapsible trigger pill */}
              <button
                id="btn-gis-telemetry-toggle"
                onClick={() => setShowTelemetry(s => !s)}
                style={{
                  position: 'absolute', right: 20, bottom: 20, zIndex: 100,
                  background: 'rgba(2,6,16,0.92)',
                  backdropFilter: 'blur(16px)',
                  border: '1px solid rgba(0,212,255,0.3)',
                  borderRadius: 20, padding: '5px 12px',
                  fontFamily: 'Space Grotesk', fontSize: 11,
                  color: '#c8dff0',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.6)',
                  cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 7,
                  transition: 'all 0.2s ease',
                }}
              >
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#00ff9d', boxShadow: '0 0 6px #00ff9d' }} />
                <span style={{ color: '#00d4ff', fontWeight: 700 }}>GIS</span>
                <span style={{ color: fps >= 50 ? '#00ff9d' : fps >= 30 ? '#ffd93d' : '#ff3b6b', fontWeight: 800 }}>{fps} FPS</span>
                <span style={{ fontSize: 9, color: 'rgba(160,200,230,0.6)' }}>{showTelemetry ? '▼ HIDE' : '▲ TELEMETRY'}</span>
              </button>
            </>
          )}

          {/* ── RESILIO OPERATION STATUS (Unified professional operation status system) ── */}
          {opStatus.state !== 'IDLE' && (
            <ResilioOperationStatus
              type={
                opStatus.operation === 'SIMULATION' ? 'SIMULATION' :
                opStatus.operation === 'OPTIMIZATION' ? 'OPTIMIZATION' :
                opStatus.operation === 'EMERGENCY_ANALYSIS' ? 'EMERGENCY_ANALYSIS' :
                'CITY_LOADING'
              }
              state={opStatus.state}
              details={{
                cityId,
                cityName,
                hazard: opStatus.hazard || hazard,
                intensity: opStatus.intensity || intensity,
                completedBatches: opStatus.completedBatches,
                totalBatches: opStatus.totalBatches,
                activeWorkers: opStatus.activeWorkers,
                maxWorkers: undefined,
                networkCascadeStatus: opStatus.networkCascadeStatus,
                emergencyStatus: opStatus.emergencyStatus,
                gcc: opStatus.gcc,
                reach: opStatus.reach,
                affectedRoadsCount: opStatus.affectedRoadsCount,
                affectedFacilitiesCount: opStatus.affectedFacilitiesCount,
                budget: opStatus.budget || budget,
                candidateEvaluationStatus: opStatus.candidateEvaluationStatus,
                budgetUtilized: opStatus.budgetUtilized,
                roadsUpgraded: opStatus.roadsUpgraded,
                facilitiesDiscovered: emergencySvcs.length,
                routeAnalysisStatus: opStatus.routeAnalysisStatus,
                roadCount: opStatus.totalRoads ?? geoData?.features?.length ?? 0,
                snapshotVersion: opStatus.snapshotVersion,
                bestResponder: opStatus.bestResponder,
                bestResponderEta: opStatus.bestResponderEta,
                isCached: opStatus.isCached,
                errorMessage: opStatus.errorMessage,
                retryAvailable: opStatus.retryAvailable !== false
              }}
              onRetry={() => {
                if (opStatus.operation === 'SIMULATION') handleSimulate();
                else if (opStatus.operation === 'OPTIMIZATION') handleOptimize();
                else load();
              }}
              onDismiss={() => setOpStatus(p => ({ ...p, state: 'IDLE' }))}
            />
          )}


          {activeEventIdx !== null && (
            <div style={{ position: 'absolute', top: 14, left: '50%', transform: 'translateX(-50%)', zIndex: 15, background: 'rgba(255,59,107,0.15)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,59,107,0.4)', borderRadius: 12, padding: '8px 20px', fontSize: 13, color: '#ff3b6b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10 }}>
              <span>⚡</span>
              <span>{simHistory[activeEventIdx]?.hazard} Impact — Roads colored by failure probability</span>
              <button onClick={() => setActiveEventIdx(null)} style={{ background: 'none', border: 'none', color: 'rgba(160,200,230,0.5)', cursor: 'pointer', fontSize: 16 }}>✕</button>
            </div>
          )}

          {/* Stage R8.7: Network Probabilistic Impact HUD (Wu et al. 2026 + Cao et al. 2026) */}
          {showProbabilisticHUD && (activeEventIdx !== null || simHistory.length > 0) && (() => {
            const activeSim = activeEventIdx !== null ? simHistory[activeEventIdx] : (simHistory.length ? simHistory[simHistory.length - 1] : null);
            if (!activeSim) return null;
            const isFlood = String(activeSim.hazard).toLowerCase().includes('flood');
            const conn = activeSim.probabilistic_connectivity;
            if (!isFlood && !conn) return null;

            return (
              <div style={{ position: 'absolute', top: activeEventIdx !== null ? 64 : 14, left: '50%', transform: 'translateX(-50%)', zIndex: 15 }}>
                <ProbabilisticConnectivityHUD
                  connectivity={conn}
                  hazardName={activeSim.hazard}
                  onClose={() => setShowProbabilisticHUD(false)}
                />
              </div>
            );
          })()}

          {stationFocus&&showServices&&!selectedRoad&&<div className="station-focus">
            <strong>{stationFocus.facility.name}</strong>
            <span>{stationFocus.facility.km.toFixed(2)} km from the selected road</span>
            <button onClick={()=>{
              const point=roadOrigin(stationFocus.road);
              if(point)flyTo(point,15);
              if(screening)setResultsOpen(true);else setSelectedRoad(stationFocus.road);
              focusStation(null);
            }}>Back to road</button>
            <button aria-label="Close station" onClick={()=>focusStation(null)}>&times;</button>
          </div>}
          {(extraStreets.length>0 || visionLines.length>0 || baseMapMode!=='dark'||study.dem) && (
            <div className="map-attribution">
              {study.dem&&<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noreferrer">Mapzen terrain / AWS</a>}
              {visionLines.length>0&&!screening&&<button onClick={()=>setVisionLines([])}>Clear {visionLines.length} purple candidates</button>}
              {extraStreets.length>0 && <button onClick={()=>{study.clear();setExtraStreets([]);void streetCache(streetKey,[]).catch(()=>{});}} disabled={checking||autoScan||study.state==='calculating'}>Clear {extraStreets.length.toLocaleString()} OSM additions</button>}
              {(stationCache||extraStreets.length>0||baseMapMode==='street')&&<a target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">&copy; OpenStreetMap contributors</a>}
              {baseMapMode==='street'&&<a href="https://carto.com/attributions" target="_blank" rel="noreferrer">&copy; CARTO</a>}
              {baseMapMode==='satellite'&&<span>Imagery &copy; Esri &amp; contributors</span>}
            </div>
          )}
          {geoData && !loading && <DeckGL
            viewState={viewState.transitionDuration ? {...viewState,transitionInterpolator:cityFlight} : viewState}
            onViewStateChange={({viewState:vs,interactionState}:any)=>{
              if(interactionState?.isDragging||interactionState?.isZooming||interactionState?.isRotating)
                manualCamera.current=true;
              setViewState(vs);
            }}
            controller={true}
            layers={layers}
            style={{ width: '100%', height: '100%' }}
            parameters={{ clearColor: [6/255, 26/255, 22/255, 1] } as any}
            getCursor={({ isDragging, isHovering }: any) => isDragging ? 'grabbing' : isHovering ? 'pointer' : 'grab'}
            onClick={({ coordinate }: any) => {
              if (coordinate && coordinate.length >= 2) {
                setEmergencyRoad(undefined);
                  setEmergencyRoutingOrigin({ lon: coordinate[0], lat: coordinate[1] });
              }
            }}
          />}

          {/* ── STAGE 8A: 2D / 3D GEOMETRIC PERSPECTIVE TOGGLE ── */}
          <div style={{ position: 'absolute', top: 14, right: 14, zIndex: 25, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
            <button
              id="btn-3d-toggle"
              disabled={!study.dem}
              data-testid="btn-3d-toggle"
              onClick={() => {
                if(!is3DMode&&baseMapMode==='street')setBaseMapMode('satellite');
                manualCamera.current=true;
                const next = !is3DMode;
                setIs3DMode(next);
                  setViewState((v: any) => ({
                    ...v,
                    pitch: next ? 45 : 0,
                    bearing: next ? 30 : 0,
                    transitionDuration: matchMedia('(prefers-reduced-motion: reduce)').matches?0:800,
                  }));
                  showToast(next ? '📐 3D terrain enabled (Pitch 45° · Bearing 30°)' : '🗺️ 2D Planimetric View Engaged', 'info');
              }}
              style={{
                background: is3DMode
                  ? 'linear-gradient(135deg, rgba(0, 212, 255, 0.25), rgba(147, 51, 234, 0.35))'
                  : 'rgba(5, 12, 24, 0.9)',
                border: `1px solid ${is3DMode ? '#00d4ff' : 'rgba(255, 255, 255, 0.2)'}`,
                borderRadius: '12px',
                padding: '10px 16px',
                color: is3DMode ? '#ffffff' : 'rgba(255, 255, 255, 0.8)',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 800,
                fontFamily: 'Space Grotesk',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                boxShadow: is3DMode ? '0 0 20px rgba(0, 212, 255, 0.35), 0 8px 24px rgba(0,0,0,0.6)' : '0 4px 16px rgba(0,0,0,0.5)',
                backdropFilter: 'blur(16px)',
                transition: 'all 0.25s ease',
              }}
            >
              <span style={{ fontSize: 15 }}>{is3DMode ? '🏛️' : '📐'}</span>
              <span>{is3DMode ? 'Return to 2D' : '3D terrain'}</span>
              <span style={{
                fontSize: 9,
                padding: '2px 6px',
                borderRadius: 4,
                background: is3DMode ? 'rgba(0, 255, 157, 0.25)' : 'rgba(255, 255, 255, 0.1)',
                color: is3DMode ? '#00ff9d' : 'rgba(255, 255, 255, 0.5)',
                fontWeight: 700,
                letterSpacing: '0.05em'
              }}>
                {is3DMode ? '45° TILT' : '0° FLAT'}
              </span>
            </button>
            {is3DMode && (
              <div style={{
                background: 'rgba(5, 12, 24, 0.85)',
                border: '1px solid rgba(0, 212, 255, 0.2)',
                borderRadius: 6,
                padding: '4px 8px',
                fontSize: 9,
                color: 'rgba(0, 212, 255, 0.8)',
                letterSpacing: '0.03em',
                fontFamily: 'JetBrains Mono, monospace',
                backdropFilter: 'blur(8px)',
                pointerEvents: 'none'
              }}>
                Elevation mesh
              </div>
            )}

            {/* STAGE 8I: 3D Timeline Switcher & Section 22 3D HUD (Active in 3D Mode) */}
            {is3DMode && (
              <>
                <div
                  id="timeline-3d-switcher"
                  data-testid="timeline-3d-switcher"
                  style={{
                    background: 'rgba(5, 12, 24, 0.95)',
                    border: '1px solid rgba(0, 212, 255, 0.3)',
                    borderRadius: '12px',
                    padding: '8px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
                    backdropFilter: 'blur(16px)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 10, fontWeight: 800, color: '#00e5ff', textTransform: 'uppercase', letterSpacing: 1 }}>
                      ⏱️ 3D Timeline State
                    </span>
                    <span style={{
                      fontSize: 9, padding: '1px 6px', borderRadius: 4, fontWeight: 700,
                      background: 'rgba(0, 229, 255, 0.15)', color: '#00e5ff', border: '1px solid rgba(0, 229, 255, 0.3)'
                    }}>
                      {timeline3DState}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {[
                      { id: 'timeline-btn-baseline', state: 'BASELINE', label: '1. BASELINE' },
                      { id: 'timeline-btn-disaster', state: 'DISASTER', label: '2. DISASTER' },
                      { id: 'timeline-btn-observed', state: 'POST_EVENT', label: '3. OBSERVED' },
                      { id: 'timeline-btn-repair', state: 'REPAIR', label: '4. REPAIR' },
                    ].map(b => (
                      <button
                        key={b.id}
                        id={b.id}
                        data-testid={b.id}
                        onClick={() => {
                          setTimeline3DState(b.state as any);
                          showToast(`3D Timeline: ${b.state}`, 'info');
                        }}
                        style={{
                          background: timeline3DState === b.state
                            ? (b.state === 'REPAIR' ? 'rgba(0, 255, 157, 0.3)' : b.state === 'DISASTER' ? 'rgba(255, 59, 107, 0.3)' : b.state === 'POST_EVENT' ? 'rgba(147, 51, 234, 0.4)' : 'rgba(0, 212, 255, 0.3)')
                            : 'rgba(255, 255, 255, 0.05)',
                          border: `1px solid ${timeline3DState === b.state
                            ? (b.state === 'REPAIR' ? '#00ff9d' : b.state === 'DISASTER' ? '#ff3b6b' : b.state === 'POST_EVENT' ? '#c084fc' : '#00e5ff')
                            : 'rgba(255, 255, 255, 0.15)'}`,
                          color: timeline3DState === b.state ? '#fff' : 'rgba(160, 200, 230, 0.7)',
                          padding: '5px 8px',
                          borderRadius: '6px',
                          fontSize: 10,
                          fontWeight: 700,
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                        }}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* STAGE 8I: Section 22 3D HUD */}
                <div
                  id="hud-3d-section-22"
                  data-testid="hud-3d-section-22"
                  style={{
                    background: 'rgba(4, 8, 20, 0.95)',
                    border: '1px solid rgba(0, 229, 255, 0.35)',
                    borderRadius: '14px',
                    padding: '12px 16px',
                    width: 320,
                    boxShadow: '0 10px 40px rgba(0,0,0,0.7)',
                    backdropFilter: 'blur(20px)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(0, 229, 255, 0.2)', paddingBottom: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 13 }}>🏙️</span>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#fff', textTransform: 'uppercase', letterSpacing: 1 }}>
                        Section 22: 3D Corridor HUD
                      </span>
                    </div>
                    <span style={{
                      fontSize: 9, padding: '2px 6px', borderRadius: 4, fontWeight: 800,
                      background: 'rgba(0, 229, 255, 0.2)', color: '#00e5ff', border: '1px solid rgba(0, 229, 255, 0.4)'
                    }}>
                      {timeline3DState}
                    </span>
                  </div>

                  {(() => {
                    const targetRoad = selectedRoad?.properties || (cityCorridor.length > 0 ? cityCorridor[0] : null);
                    const roadName = targetRoad?.road_name || (selectedRoad ? 'Selected Corridor' : `${cityName.split('(')[0].trim()} Primary Corridor`);
                    const baselineRci = targetRoad?.rci_before ?? targetRoad?.rci;
                    const latestSim = simHistory.length ? simHistory[simHistory.length - 1] : null;
                    const simHazard = latestSim?.hazard || 'No scenario selected';
                    const simFailProb = targetRoad?.failure_probability;
                    const physMetric = targetRoad?.water_depth_m !== undefined
                      ? `Depth: ${Number(targetRoad.water_depth_m).toFixed(2)} m`
                      : 'Depth unavailable';
                    const repairCost = Number.isFinite(targetRoad?.repair_cost)?'₹'+targetRoad.repair_cost.toLocaleString('en-IN'):'—';
                    const rciGain = Number.isFinite(targetRoad?.rci_before) && Number.isFinite(targetRoad?.rci_after)?(targetRoad.rci_after-targetRoad.rci_before).toFixed(1)+' points':'—';

                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>ROAD</span>
                          <span style={{ fontWeight: 700, color: '#fff', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {roadName}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>ROAD RCI</span>
                          <span style={{ fontWeight: 700, color: '#ffd93d', fontFamily: 'monospace' }}>
                            {Number.isFinite(baselineRci)?baselineRci.toFixed(1):'—'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>DISASTER</span>
                          <span style={{ fontWeight: 700, color: '#ff3b6b' }}>
                            {simHazard}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>DAMAGE</span>
                          <span style={{ fontWeight: 700, color: '#ff7b35' }}>
                            {targetRoad?.damage_type || '—'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>PHYSICAL METRIC</span>
                          <span style={{ fontWeight: 700, color: '#00e5ff', fontFamily: 'monospace' }}>
                            {physMetric}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>PROBABILITY</span>
                          <span style={{ fontWeight: 700, color: '#f87171', fontFamily: 'monospace' }}>
                            {riskText(simFailProb)}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>REPAIR COST</span>
                          <span style={{ fontWeight: 700, color: '#34d399', fontFamily: 'monospace' }}>
                            {repairCost}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>EXPECTED RCI GAIN</span>
                          <span style={{ fontWeight: 700, color: '#a78bfa', fontFamily: 'monospace' }}>
                            {rciGain}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed rgba(255,255,255,0.1)', paddingTop: 4, marginTop: 2 }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>EVIDENCE</span>
                          <span style={{ fontWeight: 800, color: '#c084fc', fontSize: 10 }}>
                            Observed ≠ Modelled
                          </span>
                        </div>

                        <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                          <button
                            id="btn-hud-emergency-routing"
                            data-testid="btn-hud-emergency-routing"
                            onClick={() => {
                              const roadId = targetRoad?.id || targetRoad?.road_id;
                              setEmergencyRoutingOrigin(null);
                              setEmergencyRoad(roadId == null ? undefined : String(roadId));
                              setShowEmergencyRouting(true);
                            }}
                            style={{
                              width: '100%',
                              padding: '7px 10px',
                              background: 'linear-gradient(135deg, rgba(244,63,94,0.3) 0%, rgba(245,158,11,0.2) 100%)',
                              border: '1px solid rgba(244,63,94,0.6)',
                              borderRadius: 6,
                              color: '#fda4af',
                              fontSize: 10,
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6,
                              transition: 'all 0.2s',
                              boxShadow: '0 2px 8px rgba(244,63,94,0.25)'
                            }}
                          >
                            <span>🚑</span> Route Emergency Services from this Road
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </>
            )}
          </div>

          {/* Explicit feedback banner when Potholes ON and 0 observations exist */}
          {showPotholeLayer && !corridorLoading && cityCorridor.filter((c: any) => c.has_pothole_observation || c.render_state === 'PURPLE').length === 0 && (
            <div
              id="pothole-zero-obs-banner"
              style={{
                position: 'absolute',
                top: 14,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 25,
                background: 'rgba(20, 10, 30, 0.94)',
                border: '1px solid rgba(168, 85, 247, 0.5)',
                borderRadius: 10,
                padding: '8px 16px',
                fontSize: 11,
                fontWeight: 700,
                color: '#e9d5ff',
                backdropFilter: 'blur(16px)',
                boxShadow: '0 8px 24px rgba(0,0,0,0.6), 0 0 16px rgba(168,85,247,0.2)',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <span style={{ fontSize: 13 }}></span>
              <span>No current pothole observations for {cityName.split('(')[0].trim()}</span>
            </div>
          )}

          {/* ── FLOATING MULTI-MODAL DISASTER NAVIGATION DASHBOARD ── */}
          {(navStart || navEnd) && (
            <div style={{ position: 'absolute', top: 14, left: '50%', transform: 'translateX(-50%)', width: '580px', maxWidth: '90%', zIndex: 30, background: 'rgba(5, 12, 24, 0.95)', border: '1px solid var(--cyan)', borderRadius: '14px', padding: '14px 18px', boxShadow: '0 8px 32px rgba(0,0,0,0.8), 0 0 20px rgba(0,212,255,0.2)', backdropFilter: 'blur(16px)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--cyan)', textTransform: 'uppercase', letterSpacing: 1 }}>🛡️ Disaster Resilient Multi-Modal Routing</span>
                <button onClick={() => { setNavStart(null); setNavEnd(null); setRouteData(null); }} style={{ background: 'rgba(255,59,107,0.2)', border: '1px solid var(--red)', color: 'var(--red)', padding: '3px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>✕ Clear Route</button>
              </div>
              <div style={{ display: 'flex', gap: '12px', fontSize: 12, color: '#fff', marginBottom: 12, alignItems: 'center', background: 'rgba(255,255,255,0.04)', padding: '8px 12px', borderRadius: '8px' }}>
                <div style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><strong>Origin:</strong> {navStart?.name || 'Not selected'}</div>
                <div style={{ color: 'var(--cyan)' }}>→</div>
                <div style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><strong>Dest:</strong> {navEnd?.name || 'Not selected'}</div>
              </div>
              <div style={{ display: 'flex', gap: '6px', marginBottom: 10 }}>
                {[
                  { m: 'shortest', l: 'Shortest' },
                  { m: 'fastest', l: 'Fastest' },
                  { m: 'safest', l: '🛡️ Safest (RCI)' },
                  { m: 'flood_avoidance', l: '🌊 Flood-Proof' },
                  { m: 'earthquake_safe', l: '🏚️ Quake-Safe' },
                ].map(mode => (
                  <button
                    key={mode.m}
                    onClick={() => setRouteMode(mode.m as any)}
                    style={{ flex: 1, padding: '7px 4px', borderRadius: '8px', background: routeMode === mode.m ? 'linear-gradient(135deg, rgba(0,212,255,0.3), rgba(0,150,255,0.5))' : 'rgba(255,255,255,0.05)', border: `1px solid ${routeMode === mode.m ? 'var(--cyan)' : 'rgba(255,255,255,0.1)'}`, color: routeMode === mode.m ? '#ffffff' : 'var(--text-dim)', fontSize: 11, fontWeight: routeMode === mode.m ? 700 : 500, cursor: 'pointer', transition: 'all 0.2s' }}
                  >
                    {mode.l}
                  </button>
                ))}
              </div>
              {routing && <div style={{ fontSize: 12, color: 'var(--yellow)', textAlign: 'center', fontWeight: 700 }}>⌛ Calculating multi-modal disaster matrix...</div>}
              {routeData && routeData.status === 'SUCCESS' && (
                <div style={{ display: 'flex', justifyContent: 'space-around', paddingTop: '8px', borderTop: '1px solid rgba(255,255,255,0.08)', fontSize: 11 }}>
                  <div><strong>Distance:</strong> {(routeData.total_distance_meters / 1000).toFixed(2)} km</div>
                  <div><strong>Est. Time:</strong> {Math.round(routeData.estimated_travel_time_seconds / 60)} min</div>
                  <div><strong>Avg RCI:</strong> <span style={{ color: 'rgb('+rciColor(routeData.average_rci,0).slice(0,3).join(',')+')' }}>{routeData.average_rci}</span></div>
                  <div><strong>Max Risk:</strong> {(routeData.max_failure_probability * 100).toFixed(0)}%</div>
                  <div><strong>Hazard Score:</strong> <span style={{ color: 'var(--yellow)' }}>{routeData.hazard_score} / 100</span></div>
                </div>
              )}
            </div>
          )}

          {/* ── DIGITAL TWIN STATUS & GEO-INTELLIGENCE PANEL ── */}
          {showTwinStatus && (
            <div style={{ position: 'absolute', top: 14, left: 14, zIndex: 20, background: 'rgba(5, 12, 24, 0.92)', border: '1px solid rgba(0, 212, 255, 0.35)', borderRadius: '14px', padding: '14px 18px', backdropFilter: 'blur(20px)', width: 275, boxShadow: '0 8px 32px rgba(0,0,0,0.65)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontSize: 11, fontWeight: 900, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1.2, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>🛡️</span> Network status
                </span>
                <button onClick={() => setShowTwinStatus(false)} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', fontSize: 14 }}>✕</button>
              </div>
              <div style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 7, color: '#fff' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Network</span>
                  <span style={{ color: '#00ff9d', fontWeight: 800 }}>{geoData ? 'Snapshot loaded' : 'Pending'}</span>
                </div>
                <div className="network-note">
                  <strong>{edges.length.toLocaleString()} saved segments</strong>
                  {geoData?.municipal && <span>{geoContainmentStats.crossing.toLocaleString()} clipped to the boundary. {geoContainmentStats.outside.toLocaleString()} outside roads excluded.</span>}
                  <span>Street coverage may be incomplete. Centre the map on a gap and choose Find nearby streets. Blue lines are for reference only.</span>
                </div>
                {geoProfile && (
                  <div style={{ padding: '8px 0', borderTop: '1px solid rgba(255,255,255,0.08)', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 6, margin: '2px 0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'rgba(160,200,230,0.6)' }}>Terrain Profile</span>
                      <span style={{ color: '#00e5ff', fontWeight: 700, textTransform: 'capitalize', textAlign: 'right' }}>{geoProfile.terrain_type} ({geoProfile.elevation_category})</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'rgba(160,200,230,0.6)' }}>Climate Zone</span>
                      <span style={{ color: '#ffd93d', fontWeight: 700, textTransform: 'capitalize' }}>{geoProfile.climate_zone}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'rgba(160,200,230,0.6)' }}>Seismic Risk</span>
                      <span style={{ color: geoProfile.seismic_zone === 'IV' || geoProfile.seismic_zone === 'V' ? '#ff3b6b' : '#00ff9d', fontWeight: 800 }}>BIS Zone {geoProfile.seismic_zone}</span>
                    </div>
                    {geoProfile.major_rivers && geoProfile.major_rivers.length > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ color: 'rgba(160,200,230,0.6)' }}>Water Basin</span>
                        <span style={{ color: '#00d4ff', fontWeight: 700, fontSize: 10, maxWidth: 140, textAlign: 'right', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{geoProfile.major_rivers[0]}</span>
                      </div>
                    )}
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'rgba(160,200,230,0.6)' }}>Road Corridors</span>
                  <span style={{ fontFamily: 'Space Grotesk', fontWeight: 800, color: '#fff' }}>{(geoData?.features?.length || 0).toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Road data</span>
                  <span>{preloadedData?.isCached?'Cached snapshot':'Scenario snapshot'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'rgba(160,200,230,0.6)' }}>Data Integrity</span>
                  <span style={{ color: verifiedObservations.length > 0 ? '#00ff9d' : '#f59e0b', fontWeight: 700 }}>
                    {verifiedObservations.length > 0 ? `Observation Grounded (${verifiedObservations.length} Obs)` : 'Unobserved Prior (0 Observations)'}
                  </span>
                </div>
                <div style={{ marginTop: 6, background: 'rgba(0, 212, 255, 0.1)', border: '1px solid rgba(0, 212, 255, 0.35)', padding: '7px', borderRadius: '8px', fontSize: 10, textAlign: 'center', color: '#00e5ff', fontWeight: 700, letterSpacing: 0.5 }}>
                  {geoProfile?.data_sources?.length ? geoProfile.data_sources.length+' profile sources listed' : 'Profile sources unavailable'}
                </div>
                {/* ── Scientific Telemetry Quick-View ── */}
                {geoProfile?.scientific_telemetry && (
                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                    <div style={{ fontSize: 9.5, fontWeight: 800, color: '#bd93f9', textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 6 }}>🔬 21-Param Scientific Telemetry</div>
                    {(['elevation','seismic_zone','rainfall','soil','geology','groundwater'] as string[]).map(k => {
                      const t = geoProfile.scientific_telemetry[k];
                      if (!t) return null;
                      return (
                        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 5, gap: 6 }}>
                          <span style={{ color: 'rgba(160,200,230,0.5)', fontSize: 9.5, flexShrink: 0, maxWidth: 90, lineHeight: 1.3 }}>{t.name}</span>
                          <span style={{ color: '#dceeff', fontSize: 9.5, fontWeight: 700, textAlign: 'right', lineHeight: 1.3 }}>{t.value}</span>
                        </div>
                      );
                    })}
                    <div style={{ marginTop: 5, fontSize: 9, color: 'rgba(100,150,200,0.4)', fontStyle: 'italic' }}>Source: {geoProfile.scientific_telemetry['seismic_zone']?.source || 'BIS IS:1893'}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── MAP LEGEND PANEL ── */}
          {showLegend && (
            <div style={{ position: 'absolute', bottom: 24, right: 14, zIndex: 20, background: 'rgba(5, 12, 24, 0.92)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '12px', padding: '12px 16px', backdropFilter: 'blur(16px)', width: 220, boxShadow: '0 6px 24px rgba(0,0,0,0.6)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#fff', textTransform: 'uppercase', letterSpacing: 1 }}>📖 Map Legend</span>
                <button onClick={() => setShowLegend(false)} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', fontSize: 13 }}>✕</button>
              </div>
              <div style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 7 }}>
                {['#00ff9d','#78ff50','#ffd200','#ff641e','#ff2850','#dc143c'].map((color,i)=>
                  <div key={color} style={{display:'flex',gap:8,alignItems:'center'}}>
                    <i style={{background:color,width:16,height:4}}/>
                    {['RCI above 85','RCI above 70 to 85','RCI above 50 to 70','RCI above 30 to 50','RCI up to 30','Closed or blocked'][i]}
                  </div>)}
                <p>Failure probability raises risk at 25%, 45% and 65%.</p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 14, height: 4, background: '#00d4ff', borderBottom: '2px dashed #00d4ff' }} />
                  <span style={{ color: 'var(--text-dim)' }}>Resilient Route Alignment</span>
                </div>
                {(hazard === 'Wildfire' || wildfireSimResult) && (
                  <>
                    <div style={{ margin: '4px 0', borderTop: '1px solid rgba(255,87,34,0.3)', paddingTop: 4, fontSize: 9.5, fontWeight: 700, color: '#ff7043' }}>
                      🔥 Wildfire Pipeline Separation
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#ff1e00', border: '2px solid #fff' }} />
                      <span style={{ color: '#ff8a80' }}>Observed Fire (VIIRS 375m)</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#ff5722', border: '1px solid #ffd93d' }} />
                      <span style={{ color: '#ffab91' }}>Predicted Fire (375m Grid)</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 14, height: 4, background: '#ff0033', borderRadius: 2 }} />
                      <span style={{ color: '#ff6b8b' }}>Closed Corridor (&gt;4.5 kW/m²)</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 14, height: 4, background: '#ff9800', borderRadius: 2 }} />
                      <span style={{ color: '#ffb74d' }}>At-Risk Corridor (&lt;250m)</span>
                    </div>
                    <div style={{ fontSize: 8.5, color: '#00d4ff', background: 'rgba(0,212,255,0.1)', padding: '2px 4px', borderRadius: 3, marginTop: 3 }}>
                      MODEL GRID = 375m Native (No 30m Interp)
                    </div>
                  </>
                )}
                {(hazard === 'Heatwave' || heatwaveSimResult) && (
                  <>
                    <div style={{ margin: '4px 0', borderTop: '1px solid rgba(255,152,0,0.3)', paddingTop: 4, fontSize: 9.5, fontWeight: 700, color: '#ff9800' }}>
                      ☀️ Heatwave Thermal Legend
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 14, height: 4, background: '#ff3b30', borderRadius: 2 }} />
                      <span style={{ color: '#ff6b8b' }}>Pavement Hazard (&gt;55°C)</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 14, height: 4, background: '#ff9500', borderRadius: 2 }} />
                      <span style={{ color: '#ffb74d' }}>High Thermal Risk (&gt;45°C)</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 14, height: 4, background: '#00d4ff', borderRadius: 2 }} />
                      <span style={{ color: '#80e5ff' }}>Heat Exposed (&gt;35°C)</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 14, height: 4, background: '#00ff9d', borderRadius: 2 }} />
                      <span style={{ color: '#00ff9d' }}>Roads Closed: 0 (100% Open)</span>
                    </div>
                    <div style={{ fontSize: 8.5, color: '#00d4ff', background: 'rgba(0,212,255,0.1)', padding: '2px 4px', borderRadius: 3, marginTop: 3 }}>
                      GRID = 50m · REDUCED_MORPHOLOGY_HEAT_MODEL
                    </div>
                  </>
                )}
                {showPotholeLayer && (
                  <div id="legend-pothole-decoupled" data-testid="legend-pothole-decoupled">
                    <div style={{ margin: '4px 0', borderTop: '1px solid rgba(147, 51, 234, 0.3)', paddingTop: 4, fontSize: 9.5, fontWeight: 700, color: '#c084fc' }}>
                       POTHOLE ROADS & 3D MARKERS (Stage 8I)
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#9333ea', border: '2px solid #ffffff' }} />
                      <span style={{ color: '#c084fc', fontWeight: 600 }}> 3D POTHOLE MARKER <span style={{ fontSize: 9, opacity: 0.8 }}>(Observed GPS point in 2D & 3D)</span></span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 14, height: 4, background: '#9333ea', borderRadius: 2 }} />
                      <span style={{ color: '#c084fc', fontWeight: 600 }}> POTHOLE CORRIDOR <span style={{ fontSize: 9, opacity: 0.8 }}>(Verified current distress)</span></span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 14, height: 4, background: '#00ff9d', borderRadius: 2 }} />
                      <span style={{ color: '#00ff9d', fontWeight: 600 }}>🟢 REPAIRED CORRIDOR <span style={{ fontSize: 9, opacity: 0.8 }}>(Simulated Restoration)</span></span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#64748b', border: '1px solid #94a3b8' }} />
                      <span style={{ color: '#94a3b8', fontWeight: 600 }}>NO POTHOLE OBSERVATION <span style={{ fontSize: 9, opacity: 0.8 }}>(No Field Record)</span></span>
                    </div>
                    <div style={{ fontSize: 8.5, color: '#c084fc', background: 'rgba(147,51,234,0.15)', padding: '3px 5px', borderRadius: 3, marginTop: 4, borderLeft: '2px solid #a855f7' }}>
                      ⚡ <b>OBSERVED ≠ MODELLED:</b> Pavement distress reflects field observations, decoupled from acute disaster scenario simulations.
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {screening && <span className="ground-map-key">{screening.flagged.toLocaleString()} flagged / {screening.count.toLocaleString()} roads</span>}
          {geoData && !screening && !selectedRoad && !navStart && !navEnd && (
            <span className="road-help">Select a road to inspect it</span>
          )}
        </div>

        {/* ─ RIGHT ANALYTICS ─ */}
        <div className="drawer results" inert={!resultsOpen} data-open={resultsOpen}>
          <div className="results-title">Scenario results <small>{study.legacy?'Experimental':'Terrain screen'}</small></div>
          {study.state==='calculating'&&<p className="ground-disclaimer" role="status">Sampling {studyRoads.length.toLocaleString()} segments against the terrain grid...</p>}
          {screening&&study.inspect!=null&&!selectedRoad&&<NearbyPanel key={study.inspect} compact lookup={lookup} onLocate={locateFacility}/>}
          <GroundResults study={study} roads={studyRoads} onFocus={i=>{
            pickStudy(i);manualCamera.current=true;
            const path=studyRoads[i].geometry.coordinates;
            flyTo(path[Math.floor(path.length/2)],15);
          }}/>

          {!screening&&<>
          {/* ─ 🔥 WILDFIRE ROAD-IMPACT & MITIGATION REPORT (Stage 5C) ─ */}
          {wildfireSimResult && (
            <div style={{ padding: '14px', borderBottom: '1px solid rgba(255, 87, 34, 0.3)', background: 'linear-gradient(180deg, rgba(255, 87, 34, 0.12) 0%, rgba(4, 8, 18, 0.95) 100%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#ff7043', textTransform: 'uppercase', letterSpacing: 1.2 }}>
                  🔥 WILDFIRE ROAD RESILIENCE
                </div>
                <button onClick={() => setWildfireSimResult(null)} style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', fontSize: 13, padding: 0 }}>✕</button>
              </div>

              {/* Status Header */}
              <div style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,87,34,0.25)', borderRadius: 8, padding: '8px 10px', marginBottom: 10, fontSize: 9.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ color: 'rgba(160,200,230,0.6)' }}>Model Engine:</span>
                  <span style={{ color: '#00ff9d', fontWeight: 700 }}>SCENARIO MODEL (375m)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ color: 'rgba(160,200,230,0.6)' }}>Traffic Data:</span>
                  <span style={{ color: '#ffd93d', fontWeight: 700 }}>UNAVAILABLE (Topological)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'rgba(160,200,230,0.6)' }}>Forecast:</span>
                  <span style={{ color: '#fff', fontWeight: 700 }}>{wildfireSimResult.scenario_parameters?.forecast_hours || 24}h Horizon</span>
                </div>
              </div>

              {/* Disruption & Metrics Summary */}
              <div style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255, 87, 34, 0.2)', borderRadius: 8, padding: '10px', marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Affected Corridors:</span>
                  <b style={{ color: '#ff7043' }}>{wildfireSimResult.summary?.affected_roads_count ?? 0}</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Closed Roads:</span>
                  <b style={{ color: '#ff3b6b' }}>{wildfireSimResult.summary?.closed_roads_count ?? 0}</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>At-Risk Roads:</span>
                  <b style={{ color: '#ffd93d' }}>{wildfireSimResult.summary?.at_risk_roads_count ?? 0}</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Travel Time Change:</span>
                  <b style={{ color: '#ff9800' }}>+{(wildfireSimResult.summary?.travel_time_increase_pct ?? 0).toFixed(1)}%</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Isolated Facilities:</span>
                  <b style={{ color: (wildfireSimResult.summary?.isolated_facilities_count ?? 0) > 0 ? '#ff3b6b' : '#00ff9d' }}>
                    {wildfireSimResult.summary?.isolated_facilities_count ?? 0} Emergency Units
                  </b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Network Resilience:</span>
                  <span>
                    {wildfireSimResult.summary?.network_resilience_change?.baseline_score ?? 100} ➔{' '}
                    <b style={{ color: '#ff7043', fontSize: 12 }}>
                      {wildfireSimResult.summary?.network_resilience_change?.scenario_score ?? 100}/100
                    </b>
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <span>Mitigation Budget:</span>
                  <b style={{ color: '#00ff9d' }}>
                    ₹{((wildfireSimResult.summary?.recommended_mitigation_budget_inr ?? 0) / 1e7).toFixed(2)} Cr
                  </b>
                </div>
              </div>

              {/* Mitigation Breakdown (Vegetation vs Thermal Barriers vs Asphalt) */}
              {wildfireSimResult.mitigation_budget_recommendation?.mitigation_breakdown && (
                <div style={{ background: 'rgba(0,255,157,0.05)', border: '1px solid rgba(0,255,157,0.2)', borderRadius: 8, padding: '8px 10px', marginBottom: 10, fontSize: 9.5 }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: '#00ff9d', textTransform: 'uppercase', marginBottom: 4 }}>
                    Multi-Tier Wildfire Mitigation Breakdown
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ccc', marginBottom: 2 }}>
                    <span>Fuel/Vegetation Clearance:</span>
                    <b style={{ color: '#fff' }}>₹{(wildfireSimResult.mitigation_budget_recommendation.mitigation_breakdown.roadside_vegetation_clearance_inr / 1e7).toFixed(2)} Cr</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ccc', marginBottom: 2 }}>
                    <span>Firebreak Thermal Retardant:</span>
                    <b style={{ color: '#fff' }}>₹{(wildfireSimResult.mitigation_budget_recommendation.mitigation_breakdown.thermal_firebreak_barriers_inr / 1e7).toFixed(2)} Cr</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ccc' }}>
                    <span>Structural Pavement Repairs:</span>
                    <b style={{ color: '#fff' }}>₹{(wildfireSimResult.mitigation_budget_recommendation.mitigation_breakdown.structural_pavement_repairs_inr / 1e7).toFixed(2)} Cr</b>
                  </div>
                </div>
              )}

              {/* AFFECTED ROAD SEGMENTS (Clickable Cards) */}
              <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(160,200,230,0.85)', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
                <span>Affected Corridors (Inspect):</span>
                <span style={{ color: '#ff7043' }}>{wildfireSimResult.affected_roads?.length || 0}</span>
              </div>

              <div style={{ maxHeight: 260, overflowY: 'auto', paddingRight: 4 }}>
                {wildfireSimResult.affected_roads && wildfireSimResult.affected_roads.length > 0 ? (
                  wildfireSimResult.affected_roads.map((item: any, i: number) => {
                    const roadId = item.road_id;
                    const roadName = item.road_name || 'Unnamed Road';
                    const roadClass = String(item.road_class || 'residential').toLowerCase();
                    const isClosed = item.is_closed || item.exposure_level === 'CLOSED';
                    const badgeColor = isClosed ? '#ff3b6b' : item.exposure_level === 'PARTIALLY_AFFECTED' ? '#ff7043' : '#ffd93d';

                    return (
                      <div
                        key={roadId || i}
                        onClick={() => {
                          const feats = geoData?.features ?? [];
                          let target = feats.find((f: any) =>
                            f.id === roadId ||
                            f.properties?.id === roadId ||
                            f.properties?.osm_id === roadId
                          );

                          let lon: number | undefined;
                          let lat: number | undefined;
                          if (target?.geometry?.coordinates) {
                            const coords = target.geometry.coordinates;
                            if (Array.isArray(coords) && coords.length > 0) {
                              if (Array.isArray(coords[0]) && typeof coords[0][0] === 'number') {
                                const mid = Math.floor(coords.length / 2);
                                lon = coords[mid][0];
                                lat = coords[mid][1];
                              }
                            }
                          }

                          if (lat && lon) {
                            setViewState((v: any) => ({
                              ...v,
                              latitude: lat,
                              longitude: lon,
                              zoom: 16.5,
                              pitch: 55,
                              bearing: -8,
                              transitionDuration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1200
                            }));
                          }

                          // Guarantee RoadModal receives identical canonical road name, id, and wildfire exposure
                          const enrichedTarget = target ? {
                            ...target,
                            properties: {
                              ...target.properties,
                              id: roadId,
                              road_id: roadId,
                              name: roadName,
                              road_name: roadName,
                              road_class: roadClass,
                              highway: roadClass,
                              is_closed: isClosed,
                              capacity_multiplier: item.capacity_multiplier,
                              speed_multiplier: item.speed_multiplier,
                              wildfire_exposure: item,
                              exposure_level: item.exposure_level,
                              fire_overlap_length_m: item.fire_overlap_length_m,
                              fire_overlap_ratio: item.fire_overlap_ratio,
                              maximum_fire_probability: item.maximum_fire_probability,
                              nearest_fire_distance_m: item.nearest_fire_distance_m,
                              estimated_fire_arrival_time_hrs: item.estimated_fire_arrival_time_hrs,
                              mitigation_cost: item.mitigation_cost_inr,
                              priority_score: item.priority_score
                            }
                          } : {
                            type: 'Feature',
                            id: roadId,
                            geometry: {
                              type: 'Point',
                              coordinates: Number.isFinite(lat) && Number.isFinite(lon) ? [lon,lat] : []
                            },
                            properties: {
                              id: roadId,
                              road_id: roadId,
                              name: roadName,
                              road_name: roadName,
                              road_class: roadClass,
                              highway: roadClass,
                              is_closed: isClosed,
                              capacity_multiplier: item.capacity_multiplier,
                              speed_multiplier: item.speed_multiplier,
                              wildfire_exposure: item,
                              exposure_level: item.exposure_level,
                              fire_overlap_length_m: item.fire_overlap_length_m,
                              fire_overlap_ratio: item.fire_overlap_ratio,
                              maximum_fire_probability: item.maximum_fire_probability,
                              nearest_fire_distance_m: item.nearest_fire_distance_m,
                              estimated_fire_arrival_time_hrs: item.estimated_fire_arrival_time_hrs,
                              mitigation_cost: item.mitigation_cost_inr,
                              priority_score: item.priority_score
                            }
                          };

                          setSelectedRoad(enrichedTarget);
                          showToast(`🔥 Inspecting Wildfire-Exposed Road: ${roadName}`, 'info');
                        }}
                        style={{
                          background: isClosed ? 'rgba(255,59,107,0.08)' : 'rgba(255,87,34,0.06)',
                          border: `1px solid ${isClosed ? 'rgba(255,59,107,0.35)' : 'rgba(255,87,34,0.25)'}`,
                          borderRadius: 6,
                          padding: '8px 10px',
                          marginBottom: 6,
                          cursor: 'pointer',
                          transition: 'all 0.2s'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 150 }}>
                            {roadName}
                          </span>
                          <span style={{ fontSize: 8.5, fontWeight: 800, color: badgeColor, background: `${badgeColor}20`, border: `1px solid ${badgeColor}40`, padding: '1px 5px', borderRadius: 4 }}>
                            {item.exposure_level}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'rgba(160,200,230,0.6)', marginBottom: 2 }}>
                          <span>Class: <b style={{ color: '#ccc' }}>{roadClass}</b></span>
                          <span>Prob: <b style={{ color: '#ff7043' }}>{((item.maximum_fire_probability || 0) * 100).toFixed(0)}%</b></span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'rgba(160,200,230,0.6)', marginBottom: 2 }}>
                          <span>Overlap: <b style={{ color: '#ccc' }}>{Math.round(item.fire_overlap_length_m || 0)}m</b></span>
                          <span>Nearest Fire: <b style={{ color: '#ccc' }}>{Math.round(item.nearest_fire_distance_m || 0)}m</b></span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'rgba(160,200,230,0.6)' }}>
                          <span>Mitigation: <b style={{ color: '#00ff9d' }}>₹{Math.round((item.mitigation_cost_inr || 0) / 1000)}k</b></span>
                          <span>Priority: <b style={{ color: '#00d4ff' }}>{(item.priority_score || 0).toFixed(1)}</b></span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div style={{ fontSize: 10, color: 'rgba(160,200,230,0.5)', fontStyle: 'italic', padding: 8 }}>
                    No road corridors intercepted by active flame front.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─ ☀️ HEATWAVE ROAD-IMPACT & MITIGATION REPORT (Stage 7D) ─ */}
          {heatwaveSimResult && (
            <div style={{ padding: '14px', borderBottom: '1px solid rgba(255, 152, 0, 0.3)', background: 'linear-gradient(180deg, rgba(255, 152, 0, 0.12) 0%, rgba(4, 8, 18, 0.95) 100%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#ff9800', textTransform: 'uppercase', letterSpacing: 1.2 }}>
                  ☀️ HEATWAVE ROAD RESILIENCE
                </div>
                <button onClick={() => setHeatwaveSimResult(null)} style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', fontSize: 13, padding: 0 }}>✕</button>
              </div>

              {/* Status Header */}
              <div style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,152,0,0.25)', borderRadius: 8, padding: '8px 10px', marginBottom: 10, fontSize: 9.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ color: 'rgba(160,200,230,0.6)' }}>Model Scope:</span>
                  <span style={{ color: '#00d4ff', fontWeight: 700 }}>REDUCED_MORPHOLOGY_HEAT_MODEL</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ color: 'rgba(160,200,230,0.6)' }}>Grid Resolution:</span>
                  <span style={{ color: '#00ff9d', fontWeight: 700 }}>50m Common Urban Grid</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ color: 'rgba(160,200,230,0.6)' }}>Validation:</span>
                  <span style={{ color: '#00ff9d', fontWeight: 700 }}>SCENARIO MODEL</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'rgba(160,200,230,0.6)' }}>Non-Conflation:</span>
                  <span style={{ color: '#ffb74d', fontWeight: 700 }}>LST ≠ MRT ≠ UTCI ≠ T_air</span>
                </div>
              </div>

              {/* Metrics Summary */}
              <div style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255, 152, 0, 0.2)', borderRadius: 8, padding: '10px', marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Affected Corridors:</span>
                  <b style={{ color: '#ff9800' }}>{heatwaveSimResult.affected_roads_count ?? 0}</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Pavement Softening Hazard:</span>
                  <b style={{ color: '#ff3b6b' }}>{heatwaveSimResult.pavement_hazard_roads_count ?? 0} (&gt;55°C)</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>High Thermal Risk:</span>
                  <b style={{ color: '#ffd93d' }}>{heatwaveSimResult.high_risk_roads_count ?? 0}</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Roads Closed:</span>
                  <b style={{ color: '#00ff9d' }}>0 (Heat does not close roads)</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Giant Component (GCC):</span>
                  <b style={{ color: '#00ff9d' }}>{heatwaveSimResult.network_consequence?.network_connectivity_pct ?? 100}%</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Emergency Facility Access:</span>
                  <b style={{ color: '#00ff9d' }}>{heatwaveSimResult.network_consequence?.emergency_facility_accessibility_pct ?? 100}%</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Max Surface Temp (T_surf):</span>
                  <b style={{ color: '#ff3b6b' }}>{heatwaveSimResult.thermal_summary?.max_surface_temp_c ?? 46.9}°C</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Max UTCI (Human Stress):</span>
                  <b style={{ color: '#ff7043' }}>{heatwaveSimResult.thermal_summary?.max_utci_c ?? 40.2}°C</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Travel Time Change:</span>
                  <b style={{ color: '#ff9800' }}>+{(heatwaveSimResult.network_consequence?.travel_time_increase_pct ?? 0).toFixed(1)}%</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <span>Recommended Budget:</span>
                  <b style={{ color: '#00ff9d' }}>
                    ₹{heatwaveSimResult.mitigation_budget?.recommended_budget_cr ?? 0} Cr
                  </b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'rgba(160,200,230,0.6)', paddingTop: 2 }}>
                  <span>Complete Program:</span>
                  <span>₹{heatwaveSimResult.mitigation_budget?.complete_mitigation_budget_cr ?? 0} Cr</span>
                </div>
              </div>

              {/* Target-Risk Budget Tiers */}
              {heatwaveSimResult.mitigation_budget?.tiers && (
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(160,200,230,0.8)', marginBottom: 6, textTransform: 'uppercase' }}>
                    🎯 Target-Risk Budget Tiers
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {heatwaveSimResult.mitigation_budget.tiers.map((tier: any, idx: number) => (
                      <div key={idx} style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,152,0,0.15)', borderRadius: 6, padding: '6px 8px', fontSize: 9.5 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#fff' }}>
                          <span>{tier.tier_name}</span>
                          <span style={{ color: '#00ff9d' }}>₹{tier.budget_cr} Cr</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(160,200,230,0.6)', marginTop: 2, fontSize: 8.5 }}>
                          <span>Mitigated: {tier.roads_mitigated} roads</span>
                          <span>Gain: +{tier.expected_resilience_gain_pct}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Top Heat Corridors */}
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(160,200,230,0.8)', marginBottom: 6, textTransform: 'uppercase' }}>
                  🛣️ Priority Thermal Corridors
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 180, overflowY: 'auto' }}>
                  {(heatwaveSimResult.road_impacts || []).slice(0, 10).map((r: any, idx: number) => (
                    <div key={idx} style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 6, padding: '6px 8px', fontSize: 9 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#fff', fontWeight: 600 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 140 }}>{r.road_name || r.road_id}</span>
                        <span style={{ color: r.pavement_hazard ? '#ff3b6b' : '#ffd93d' }}>{r.max_surface_temperature}°C</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(160,200,230,0.6)', marginTop: 2 }}>
                        <span>Adv: {r.advisory_speed_kmh} km/h</span>
                        <span style={{ color: '#00ff9d' }}>₹{Math.round((r.mitigation_cost_inr || 0) / 1000)}k</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Scientific Disclaimer Banner */}
              <div style={{ fontSize: 8.5, color: 'rgba(255,183,77,0.7)', background: 'rgba(0,0,0,0.3)', padding: '6px 8px', borderRadius: 6, fontStyle: 'italic', border: '1px dashed rgba(255,152,0,0.2)' }}>
                * Reduced-morphology 50m neighborhood surrogate model. Evaluated against AASHTO / IRC:37 asphalt binder guidelines. Not a 3D SOLWEIG replacement.
              </div>
            </div>
          )}

          {/* ─ 🛠️ REPAIRED ROADS REPORT (Interactive & Granular even to 1%) ─ */}
          {repairReport && (
            <div style={{ padding: '14px', borderBottom: '1px solid rgba(0, 255, 157, 0.25)', background: 'linear-gradient(180deg, rgba(0, 255, 157, 0.1) 0%, rgba(4, 8, 18, 0.95) 100%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#00ff9d', textTransform: 'uppercase', letterSpacing: 1.2 }}>
                  🛠️ REPAIR & OPTIMIZE REPORT
                </div>
                <button onClick={() => setRepairReport(null)} style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', fontSize: 13, padding: 0 }}>✕</button>
              </div>
              
              <div style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(0, 255, 157, 0.2)', borderRadius: 8, padding: '10px', marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Budget Allocated:</span>
                  <b style={{ color: '#fff' }}>₹{((repairReport.budget_allocated_inr ?? budget) / 1e7).toFixed(2)} Cr</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Budget Utilized:</span>
                  <b style={{ color: '#00ff9d' }}>₹{((repairReport.total_spent_inr ?? repairReport.cost_spent ?? repairReport.total_cost ?? 0) / 1e7).toFixed(2)} Cr</b>
                </div>
                {repairReport.budget_allocated_inr !== undefined && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                    <span>Surplus Capital:</span>
                    <b style={{ color: '#ffd93d' }}>₹{((repairReport.surplus_inr ?? Math.max(0, (repairReport.budget_allocated_inr ?? budget) - (repairReport.total_spent_inr ?? repairReport.cost_spent ?? 0))) / 1e7).toFixed(2)} Cr</b>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd', marginBottom: 5 }}>
                  <span>Roads Restored:</span>
                  <b style={{ color: '#fff' }}>{repairReport.repaired_roads_count || 0} Corridors</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#ddd' }}>
                  <span>Network Resilience:</span>
                  <span>{repairReport.old_resilience_score ?? '—'} ➔ <b style={{ color: '#00ff9d', fontSize: 12 }}>{repairReport.new_resilience_score}/100</b></span>
                </div>
                <button className="export-plan" onClick={handleExportRepairPlan}>Export model results · JSON ↓</button>
                {repairReport.summary && (
                  <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.06)', fontSize: 9.5, color: 'rgba(160,200,230,0.8)', fontStyle: 'italic' }}>
                    {repairReport.summary}
                  </div>
                )}
              </div>

              <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(160,200,230,0.85)', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>
                Repaired Segments (Click to Inspect):
              </div>
              
              <div style={{ maxHeight: 240, overflowY: 'auto', paddingRight: 4 }}>
                {repairReport.repair_report && repairReport.repair_report.length > 0 ? (
                  repairReport.repair_report.map((item: any, i: number) => (
                    <div
                      key={item.road_id || item.id || i}
                      onClick={() => {
                        const roadId = item.road_id ?? item.id;
                        const roadName = item.road_name || item.name || 'Unnamed Road';
                        const roadClass = String(item.road_class || 'residential').toLowerCase();
                        const feats = geoData?.features ?? [];

                        let target = feats.find((f: any) =>
                          f.id === roadId ||
                          f.properties?.id === roadId ||
                          f.properties?.osm_id === roadId ||
                          (item.osm_id && (f.properties?.osm_id === item.osm_id || f.properties?.id === item.osm_id))
                        );

                        // Resolve coordinates & fly camera
                        let lon: number | undefined;
                        let lat: number | undefined;
                        if (target?.geometry?.coordinates) {
                          const coords = target.geometry.coordinates;
                          if (Array.isArray(coords) && coords.length > 0) {
                            if (Array.isArray(coords[0]) && typeof coords[0][0] === 'number') {
                              const mid = Math.floor(coords.length / 2);
                              lon = coords[mid][0];
                              lat = coords[mid][1];
                            }
                          }
                        }
                        if (!lat || !lon) {
                          lat = item.lat;
                          lon = item.lon;
                        }

                        if (lat && lon) {
                          setViewState((v: any) => ({
                            ...v,
                            latitude: lat,
                            longitude: lon,
                            zoom: 16.5,
                            pitch: 55,
                            bearing: -8,
                            transitionDuration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1200
                          }));
                        }

                        if (!target?.geometry?.coordinates?.length) {
                          showToast('No mapped geometry is available for this repair.', 'info');
                          return;
                        }
                        const enrichedTarget = {...target,properties:{
                          ...target.properties,id:roadId,road_id:roadId,name:roadName,road_name:roadName,road_class:roadClass,
                          rci:item.rci_after ?? item.new_rci ?? target.properties?.rci,
                          rci_before:item.rci_before ?? item.old_rci,
                          rci_after:item.rci_after ?? item.new_rci,
                          risk_before:item.risk_before ?? item.old_fail,
                          risk_after:item.risk_after ?? item.new_fail,
                          failure_probability:item.risk_after ?? item.new_fail ?? target.properties?.failure_probability,
                          repair_cost:item.repair_cost ?? item.cost,
                          priority_score:item.priority_score
                        }};

                        setSelectedRoad(enrichedTarget);
                        showToast(`📍 Inspecting Repaired Road: ${roadName}`, 'success');
                      }}
                      style={{
                        background: 'rgba(0,255,157,0.06)',
                        border: '1px solid rgba(0,255,157,0.22)',
                        borderRadius: 6,
                        padding: '8px 10px',
                        marginBottom: 6,
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 170 }}>
                          {item.road_name || item.name || 'Unnamed Road'}
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#00ff9d', flexShrink: 0 }}>
                          {item.expected_resilience_gain != null ? '+'+item.expected_resilience_gain+' RCI points' : item.pct_improved!=null ? '+'+item.pct_improved+'% RCI' : 'Change unavailable'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: 9,
                          fontWeight: 800,
                          padding: '1px 5px',
                          borderRadius: 3,
                          background: 'rgba(255,170,0,0.18)',
                          color: '#ffb830',
                          border: '1px solid rgba(255,170,0,0.35)',
                          textTransform: 'uppercase'
                        }}>
                          {String(item.road_class || 'residential').toUpperCase()}
                        </span>
                        <span style={{ fontSize: 9.5, color: 'rgba(160,200,230,0.6)', fontFamily: 'monospace' }}>
                          ID: {String(item.road_id || item.id || '').slice(0, 18)}
                        </span>
                        {item.name_source && item.name_source !== 'NONE' && (
                          <span style={{ fontSize: 8.5, color: 'rgba(0,255,157,0.7)' }}>
                            [{item.name_source}]
                          </span>
                        )}
                      </div>
                      {/* Condition & Repair Type Badges (Stage 8) */}
                      {(item.current_condition || item.repair_type) && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                          {item.current_condition && (
                            <span style={{
                              fontSize: 9,
                              fontWeight: 800,
                              padding: '1px 5px',
                              borderRadius: 3,
                              background: item.current_condition === 'GOOD' ? 'rgba(0,255,157,0.15)' : (item.current_condition === 'FAIR' ? 'rgba(255,217,61,0.15)' : (item.current_condition === 'POOR' ? 'rgba(255,123,53,0.15)' : (item.current_condition === 'CRITICAL' ? 'rgba(255,59,107,0.15)' : 'rgba(255,255,255,0.08)'))),
                              color: item.current_condition === 'GOOD' ? '#00ff9d' : (item.current_condition === 'FAIR' ? '#ffd93d' : (item.current_condition === 'POOR' ? '#ff7b35' : (item.current_condition === 'CRITICAL' ? '#ff3b6b' : 'rgba(255,255,255,0.5)'))),
                              border: `1px solid ${item.current_condition === 'GOOD' ? 'rgba(0,255,157,0.3)' : (item.current_condition === 'FAIR' ? 'rgba(255,217,61,0.3)' : (item.current_condition === 'POOR' ? 'rgba(255,123,53,0.3)' : (item.current_condition === 'CRITICAL' ? 'rgba(255,59,107,0.3)' : 'rgba(255,255,255,0.15)')))}`,
                              textTransform: 'uppercase'
                            }}>
                              Condition: {item.current_condition}
                            </span>
                          )}
                          {item.repair_type && (
                            <span style={{
                              fontSize: 9,
                              fontWeight: 700,
                              padding: '1px 5px',
                              borderRadius: 3,
                              background: 'rgba(0,212,255,0.15)',
                              color: '#00d4ff',
                              border: '1px solid rgba(0,212,255,0.3)',
                            }}>
                              {item.repair_type}
                            </span>
                          )}
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: 'rgba(160,200,230,0.7)', marginBottom: 2 }}>
                        <span>RCI {item.rci_before ?? item.old_rci ?? '—'} → {item.rci_after ?? item.new_rci ?? '—'}</span>
                        <span>Risk {riskText(item.risk_before ?? item.old_fail)} → {riskText(item.risk_after ?? item.new_fail)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'rgba(160,200,230,0.5)' }}>
                        <span>Cost {Number.isFinite(item.repair_cost ?? item.cost)?'₹'+((item.repair_cost ?? item.cost)/100000).toFixed(2)+' L':'unavailable'}</span>
                        {item.priority_score !== undefined && (
                          <span>Priority: <b style={{ color: '#ffd93d' }}>{item.priority_score}</b></span>
                        )}
                      </div>
                      {item.why_ranked && (
                        <div style={{ fontSize: 8.5, color: 'rgba(200,220,240,0.65)', marginTop: 4, fontStyle: 'italic', lineHeight: 1.3 }}>
                          ℹ️ {item.why_ranked}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', fontStyle: 'italic', textAlign: 'center', padding: '12px 0' }}>
                    All corridors optimal for selected constraints.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─ ⚡ CASCADE CHAIN IMPACT TIMELINE ─ */}
          {showCascade && cascadeAnalysis && (
            <div style={{ padding: '14px', borderBottom: '1px solid rgba(255,59,107,0.25)', background: 'linear-gradient(180deg, rgba(255,59,107,0.08) 0%, rgba(4,8,18,0.95) 100%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#ff3b6b', textTransform: 'uppercase', letterSpacing: 1.2, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>⚡</span> Cascade Impact Chain
                </div>
                <button onClick={() => setShowCascade(false)} style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.4)', cursor: 'pointer', fontSize: 13, padding: 0 }}>✕</button>
              </div>
              {/* Hospital isolation report */}
              {cascadeAnalysis.hospital_isolation_report && (
                <div style={{ background: 'rgba(255,59,107,0.12)', border: '1px solid rgba(255,59,107,0.3)', borderRadius: 8, padding: '8px 10px', marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, marginBottom: 4 }}>
                    <span style={{ color: 'rgba(160,200,230,0.7)' }}>Isolated Hospitals</span>
                    <span style={{ color: '#ff3b6b', fontWeight: 800 }}>{cascadeAnalysis.hospital_isolation_report.isolated_hospitals} / {cascadeAnalysis.hospital_isolation_report.total_hospitals}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                    <span style={{ color: 'rgba(160,200,230,0.7)' }}>Response Delay</span>
                    <span style={{ color: '#ffd93d', fontWeight: 800 }}>+{cascadeAnalysis.hospital_isolation_report.response_delay_minutes} min</span>
                  </div>
                </div>
              )}
              {/* Chain steps */}
              <div style={{ maxHeight: 220, overflowY: 'auto', paddingRight: 2 }}>
                {cascadeAnalysis.cascade_chain?.map((step: any, i: number) => {
                  const sevColor = step.severity === 'CRITICAL' ? '#ff3b6b' : step.severity === 'SEVERE' ? '#ffd93d' : '#00d4ff';
                  return (
                    <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
                        <div style={{ width: 20, height: 20, borderRadius: '50%', background: sevColor, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 900, color: '#000', flexShrink: 0 }}>{step.step_order}</div>
                        {i < cascadeAnalysis.cascade_chain.length - 1 && <div style={{ width: 2, flex: 1, minHeight: 12, background: `${sevColor}40`, marginTop: 3 }} />}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 10.5, fontWeight: 800, color: sevColor, marginBottom: 2, lineHeight: 1.3 }}>{step.stage_name}</div>
                        <div style={{ fontSize: 9.5, color: 'rgba(160,200,230,0.6)', lineHeight: 1.4, marginBottom: 3 }}>{step.impact_description}</div>
                        <div style={{ fontSize: 9, color: '#bd93f9', fontWeight: 700 }}>{step.affected_metric}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {/* AI geodetic explanation */}
              {cascadeAnalysis.ai_scientific_explanation && (
                <div style={{ marginTop: 8, background: 'rgba(189,147,249,0.08)', border: '1px solid rgba(189,147,249,0.2)', borderRadius: 7, padding: '8px 9px', fontSize: 9.5, color: 'rgba(200,180,255,0.8)', lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 800, color: '#bd93f9', marginBottom: 4, fontSize: 10 }}>🧠 AI GeoAI Explanation</div>
                  {cascadeAnalysis.ai_scientific_explanation}
                </div>
              )}
              {/* Recovery priority */}
              {cascadeAnalysis.recovery_priority_explanation && (
                <div style={{ marginTop: 6, background: 'rgba(0,255,157,0.06)', border: '1px solid rgba(0,255,157,0.2)', borderRadius: 7, padding: '7px 9px', fontSize: 9.5, color: 'rgba(160,230,190,0.8)', lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 800, color: '#00ff9d', marginBottom: 3, fontSize: 10 }}>🛠️ Recovery Priority</div>
                  {cascadeAnalysis.recovery_priority_explanation}
                </div>
              )}
            </div>
          )}

          <div style={{ padding: '14px', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 12 }}>
              {verifiedObservations.length > 0 ? '📊 EMPIRICAL RCI DISTRIBUTION' : '📊 UNOBSERVED DEFAULT RCI DISTRIBUTION (Regional Prior)'}
            </div>
            <div style={{ height: 130 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={rciHist} margin={{ top: 4, right: 0, bottom: 0, left: -28 }}>
                  <defs>
                    <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#00d4ff" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#00d4ff" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />
                  <XAxis dataKey="range" stroke="rgba(160,200,230,0.25)" tick={{ fontSize: 8 }} />
                  <YAxis stroke="rgba(160,200,230,0.25)" tick={{ fontSize: 8 }} />
                  <Tooltip contentStyle={{ background:'rgba(4,8,18,0.95)', border:'1px solid rgba(0,212,255,0.3)', borderRadius:8, fontSize:11 }} labelStyle={{ color:'#00d4ff' }} itemStyle={{ color:'#ddd' }} />
                  <Area type="monotone" dataKey="count" stroke="#00d4ff" strokeWidth={2} fill="url(#ag)" dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div style={{ padding: '14px', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 12 }}>📈 Connectivity timeline</div>
            <div style={{ height: 130 }}>
              {!simChart.some((s:any)=>Number.isFinite(s.GCC) || Number.isFinite(s.Reach)) ? <p style={{color:'#bccad2'}}>No connectivity metrics reported.</p> :
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={simChart} margin={{ top: 4, right: 0, bottom: 0, left: -28 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" />
                  <XAxis dataKey="t" stroke="rgba(160,200,230,0.25)" tick={{ fontSize: 8 }} />
                  <YAxis domain={[0, 100]} stroke="rgba(160,200,230,0.25)" tick={{ fontSize: 8 }} />
                  <Tooltip contentStyle={{ background:'rgba(4,8,18,0.95)', border:'1px solid rgba(0,212,255,0.3)', borderRadius:8, fontSize:11 }} labelStyle={{ color:'#00d4ff' }} itemStyle={{ color:'#ddd' }} />
                  <Line type="monotone" dataKey="GCC"   stroke="#00d4ff" strokeWidth={2.5} dot={{ fill:'#00d4ff', r:3 }} name="GCC %" />
                  <Line type="monotone" dataKey="Reach" stroke="#00ff9d" strokeWidth={2.5} dot={{ fill:'#00ff9d', r:3 }} name="Reach %" />
                </LineChart>
              </ResponsiveContainer>}
            </div>
            <div style={{ display: 'flex', gap: 14, marginTop: 6 }}>
              {[['#00d4ff','Giant Component'], ['#00ff9d','Reachability']].map(([c, l]) => (
                <div key={l} style={{ display:'flex', alignItems:'center', gap:5, fontSize:9, color:'rgba(160,200,230,0.5)' }}>
                  <div style={{ width:14, height:3, background: c, borderRadius:1 }} /><span>{l}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Stage R8.7: Probabilistic Network Connectivity Loss (Wu et al. 2026) */}
          {simHistory.length > 0 && (() => {
            const activeSim = activeEventIdx !== null ? simHistory[activeEventIdx] : simHistory[simHistory.length - 1];
            const conn = activeSim?.probabilistic_connectivity;
            const isFlood = String(activeSim?.hazard).toLowerCase().includes('flood');
            if (!isFlood && !conn) return null;

            return (
              <div style={{ padding: '14px', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>🌐 Probabilistic Connectivity</span>
                  <span style={{ fontSize: 9, fontFamily: 'monospace', color: conn ? '#00ff9d' : '#ffd93d', padding: '1px 5px', borderRadius: 3, background: 'rgba(255,255,255,0.06)' }}>
                    {conn ? 'S=100 ENSEMBLE' : 'UNAVAILABLE'}
                  </span>
                </div>
                {conn ? (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                      <span style={{ color: 'rgba(160,200,230,0.7)' }}>Expected Loss E[C_loss]:</span>
                      <b style={{ fontFamily: 'monospace', color: conn.expected_connectivity_loss > 0.2 ? '#ff3b6b' : conn.expected_connectivity_loss > 0.05 ? '#ffd93d' : '#00ff9d' }}>
                        {(conn.expected_connectivity_loss * 100).toFixed(1)}%
                      </b>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 6 }}>
                      <span style={{ color: 'rgba(160,200,230,0.6)' }}>90% Confidence Band:</span>
                      <span style={{ fontFamily: 'monospace', color: '#00d4ff' }}>
                        {(conn.connectivity_loss_p05 * 100).toFixed(1)}% – {(conn.connectivity_loss_p95 * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div style={{ fontSize: 9.5, color: 'rgba(160,200,230,0.5)', lineHeight: 1.4 }}>
                      Wu et al. (2026) global network efficiency expectation over 100 Bernoulli graph realizations.
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: 10.5, color: 'rgba(160,200,230,0.5)', fontStyle: 'italic' }}>
                    Probabilistic impact data unavailable for this simulation.
                  </div>
                )}
              </div>
            );
          })()}

          <div style={{ padding: '14px' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 12 }}>Road conditions</div>
            {health.buckets.map(row => (
              <div key={row.l} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                  <span style={{ color: 'rgba(160,200,230,0.65)' }}>{row.l} Roads</span>
                  <span style={{ fontWeight: 800, color: row.col, fontFamily: 'Space Grotesk' }}>{row.v}</span>
                </div>
                <div style={{ height: 6, background: 'rgba(255,255,255,0.07)', borderRadius: 6, overflow: 'hidden' }}>
                  <div style={{ width: edges.length ? `${(row.v / edges.length) * 100}%` : '0%', height: '100%', background: row.col, boxShadow: `0 0 8px ${row.col}60`, borderRadius: 6, transition: 'width 1s ease' }} />
                </div>
              </div>
            ))}
          </div>
          </>}
        </div>
      </div>

      {/* ── RESILIENT ROUTE / GREEN CORRIDOR HUD ── */}
      {resilientCorridor && (() => {
        const hasPolyline = Boolean(resilientCorridor.polyline || (resilientCorridor.decodedCoordinates && resilientCorridor.decodedCoordinates.length >= 2));
        const hudTitle = hasPolyline ? '3D GREEN CORRIDOR ENGAGED' : 'ANALYTICAL ROUTE SELECTED';
        const hudIcon = hasPolyline ? '🚑' : '📊';
        const hudBorder = hasPolyline ? 'rgba(0, 255, 157, 0.4)' : 'rgba(255, 217, 61, 0.4)';
        const hudLeftBorder = hasPolyline ? '#00ff9d' : '#ffd93d';
        const hudGlow = hasPolyline ? 'rgba(0, 255, 157, 0.2)' : 'rgba(255, 217, 61, 0.15)';
        const clearLabel = hasPolyline ? 'Clear Corridor' : 'Clear Route';

        return (
          <div style={{
            position: 'fixed',
            top: 76,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 100,
            background: 'rgba(4, 10, 22, 0.94)',
            backdropFilter: 'blur(20px)',
            border: `1px solid ${hudBorder}`,
            borderLeft: `5px solid ${hudLeftBorder}`,
            borderRadius: 14,
            padding: '12px 20px',
            boxShadow: `0 8px 32px rgba(0, 0, 0, 0.7), 0 0 25px ${hudGlow}`,
            display: 'flex',
            alignItems: 'center',
            gap: 18,
            color: '#fff',
            maxWidth: '92vw'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 24 }}>{hudIcon}</div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 10, fontWeight: 900, color: hudLeftBorder, letterSpacing: 1.2, textTransform: 'uppercase' }}>
                    {hudTitle}
                  </span>
                  <span style={{
                    fontSize: 9,
                    fontWeight: 800,
                    padding: '1px 6px',
                    borderRadius: 4,
                    background: resilientCorridor.is_live ? 'rgba(66,133,244,0.2)' : resilientCorridor.is_cached ? 'rgba(0,212,255,0.2)' : 'rgba(255,217,61,0.2)',
                    border: `1px solid ${resilientCorridor.is_live ? '#4285f4' : resilientCorridor.is_cached ? '#00d4ff' : '#ffd93d'}`,
                    color: resilientCorridor.is_live ? '#4285f4' : resilientCorridor.is_cached ? '#00d4ff' : '#ffd93d'
                  }}>
                    {resilientCorridor.is_live ? 'LIVE GOOGLE ROUTE' : resilientCorridor.is_cached ? 'CACHED GOOGLE ROUTE' : 'RESILIO MODELED FALLBACK'}
                  </span>
                </div>
                <div style={{ fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 15, color: '#fff' }}>
                  {resilientCorridor.facilityName}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 16, borderLeft: '1px solid rgba(255,255,255,0.1)', paddingLeft: 16, fontSize: 12 }}>
              <div>
                <div style={{ color: 'var(--text-dim)', fontSize: 10 }}>VIABILITY</div>
                <div style={{ fontWeight: 800, color: resilientCorridor.routeStatus === 'BLOCKED' ? 'var(--red)' : resilientCorridor.routeStatus === 'MATCHING_UNCERTAIN' ? '#bd93f9' : '#00ff9d' }}>
                  {resilientCorridor.routeStatus}
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--text-dim)', fontSize: 10 }}>DISTANCE</div>
                <div style={{ fontWeight: 800, color: '#fff' }}>{resilientCorridor.distanceKm}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-dim)', fontSize: 10 }}>DURATION</div>
                <div style={{ fontWeight: 800, color: 'var(--cyan)' }}>{resilientCorridor.estimatedDuration}</div>
              </div>
            </div>

            <button
              onClick={() => { setResilientCorridor(null); setCorridorNotice(null); }}
              style={{
                background: 'rgba(255,59,107,0.15)',
                border: '1px solid var(--red)',
                color: 'var(--red)',
                borderRadius: 8,
                padding: '6px 12px',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              {clearLabel}
            </button>
          </div>
        );
      })()}

      {/* ── CORRIDOR NOTICE BANNER ── */}
      {corridorNotice && (
        <div style={{
          position: 'fixed',
          bottom: 70,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 100,
          background: 'rgba(8, 14, 28, 0.95)',
          backdropFilter: 'blur(20px)',
          border: '1px solid rgba(255, 217, 61, 0.5)',
          borderLeft: '4px solid #ffd93d',
          borderRadius: 12,
          padding: '10px 20px',
          boxShadow: '0 8px 30px rgba(0,0,0,0.6)',
          color: '#ffd93d',
          fontSize: 12,
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          maxWidth: '85vw'
        }}>
          <span>ℹ️</span>
          <span>{corridorNotice}</span>
          <button
            onClick={() => setCorridorNotice(null)}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'rgba(255,255,255,0.7)',
              cursor: 'pointer',
              fontWeight: 800,
              padding: '0 4px',
              fontSize: 14
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ── STAGE 9 MULTI-HAZARD ANALYSIS PANEL ── */}
      <MultiHazardAnalysisPanel
        cityId={cityId}
        cityName={cityName}
        snapshotVersion={opStatus.snapshotVersion || '4.0.0-snapshot'}
        boundaryHash={boundaryMetadata?.sha256 || boundaryMetadata?.boundary_hash}
        isOpen={showMultiHazardPanel}
        onClose={() => setShowMultiHazardPanel(false)}
        onSelectRoad={(roadId) => {
          const r = edges.find((e: any) => e.id === roadId || e.properties?.id === roadId);
          if (r) {
            setSelectedRoad(r);
            setShowMultiHazardPanel(false);
            showToast(`📍 Selected Corridor: ${r.road_name || r.name || roadId}`, 'info');
          }
        }}
        onApplyMapLayer={handleApplyMultiHazardLayer}
        activeMapLayer={multiHazardMapLayer}
      />

      {/* ── STAGE 9.2 DEV-ONLY GEOGRAPHIC DEBUG OVERLAY ── */}
      {showGeoDebugOverlay && (
        <div
          style={{
            position: 'fixed',
            top: 72,
            right: 20,
            width: 440,
            maxHeight: 'calc(100vh - 100px)',
            overflowY: 'auto',
            background: 'rgba(6, 12, 24, 0.95)',
            backdropFilter: 'blur(24px)',
            border: '1px solid rgba(0, 220, 255, 0.35)',
            boxShadow: '0 16px 48px rgba(0, 0, 0, 0.85), 0 0 32px rgba(0, 220, 255, 0.15)',
            borderRadius: 14,
            zIndex: 350,
            padding: '18px 20px',
            fontFamily: 'Inter, system-ui, sans-serif',
            color: '#e2f1ff',
            scrollbarWidth: 'thin',
            scrollbarColor: 'rgba(0, 220, 255, 0.3) transparent'
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 16 }}>🌐</span>
                <span style={{ fontSize: 13, fontWeight: 800, letterSpacing: '0.08em', color: '#00f0ff', textTransform: 'uppercase' }}>
                  Geo Conformance & Boundary Audit
                </span>
              </div>
              <div style={{ fontSize: 10, color: 'rgba(160, 200, 230, 0.6)', marginTop: 2 }}>
                DEV-ONLY DIAGNOSTIC OVERLAY • STAGE 9.2
              </div>
            </div>
            <button
              onClick={() => setShowGeoDebugOverlay(false)}
              style={{
                background: 'rgba(255, 255, 255, 0.07)',
                border: 'none',
                color: 'rgba(200, 225, 255, 0.8)',
                width: 26,
                height: 26,
                borderRadius: '50%',
                cursor: 'pointer',
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'background 0.2s'
              }}
              title="Close overlay"
            >
              ✕
            </button>
          </div>

          {/* Section: Render Mode Selector (Stage 9.2D) */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(0, 220, 255, 0.25)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#00f0ff', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Display Render Mode</span>
              <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 4, background: 'rgba(0, 240, 255, 0.15)', color: '#00f0ff', border: '1px solid rgba(0, 240, 255, 0.3)' }}>
                {renderMode}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {[
                { id: 'ALL', label: '🌐 All (Default)' },
                { id: 'BOUNDARY_ONLY', label: '🏛️ Boundary Only' },
                { id: 'ROADS_ONLY', label: '🛣️ Roads Only' },
                { id: 'OVERLAY', label: '⚡ Overlay (Emphasized)' },
              ].map(m => (
                <button
                  key={m.id}
                  onClick={() => {
                    setRenderMode(m.id as any);
                    showToast(`Render Mode: ${m.label}`, 'info');
                  }}
                  style={{
                    background: renderMode === m.id ? 'rgba(0, 240, 255, 0.25)' : 'rgba(255, 255, 255, 0.04)',
                    border: `1px solid ${renderMode === m.id ? '#00f0ff' : 'rgba(255, 255, 255, 0.1)'}`,
                    borderRadius: 7,
                    color: renderMode === m.id ? '#fff' : 'rgba(160, 200, 230, 0.7)',
                    padding: '6px 8px',
                    fontSize: 10.5,
                    fontWeight: renderMode === m.id ? 800 : 500,
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                    textAlign: 'center'
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Section: Diagnostic Containment Coloring Toggle (Section 8) */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(0, 255, 157, 0.2)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#00ff9d', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Spatial Containment Colors
                </div>
                <div style={{ fontSize: 9.5, color: 'rgba(160, 200, 230, 0.6)', marginTop: 1 }}>
                  Color roads by municipal boundary relationship
                </div>
              </div>
              <button
                onClick={() => {
                  setDebugContainmentColors(prev => !prev);
                  showToast(debugContainmentColors ? 'Containment colors disabled' : 'Containment colors active (Green=Inside, Yellow=Crossing, Red=Outside)', 'info');
                }}
                style={{
                  background: debugContainmentColors ? 'rgba(0, 255, 157, 0.2)' : 'rgba(255, 255, 255, 0.06)',
                  border: `1px solid ${debugContainmentColors ? '#00ff9d' : 'rgba(255, 255, 255, 0.15)'}`,
                  color: debugContainmentColors ? '#00ff9d' : 'rgba(160, 200, 230, 0.7)',
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '5px 10px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                {debugContainmentColors ? 'ACTIVE' : 'OFF'}
              </button>
            </div>
            {debugContainmentColors && (
              <div style={{ display: 'flex', gap: 10, marginTop: 6, padding: '6px 8px', background: 'rgba(0,0,0,0.3)', borderRadius: 6, fontSize: 9.5 }}>
                <span style={{ color: '#00ff9d', fontWeight: 700 }}>■ Inside</span>
                <span style={{ color: '#ffd93d', fontWeight: 700 }}>■ Crossing</span>
                <span style={{ color: '#ff3b6b', fontWeight: 700 }}>■ Outside</span>
              </div>
            )}
          </div>

          {/* Section 1: Municipal Wireframe Toggle */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(0, 220, 255, 0.15)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>Municipal Wireframe Layer</div>
                <div style={{ fontSize: 10, color: 'rgba(160, 200, 230, 0.6)', marginTop: 2 }}>
                  Official administrative boundary (Cyan PathLayer glow)
                </div>
              </div>
              <button
                onClick={() => setShowBoundaryPolygon(prev => !prev)}
                style={{
                  background: showBoundaryPolygon ? 'rgba(0, 255, 157, 0.2)' : 'rgba(255, 59, 107, 0.2)',
                  border: `1px solid ${showBoundaryPolygon ? 'rgba(0, 255, 157, 0.5)' : 'rgba(255, 59, 107, 0.5)'}`,
                  color: showBoundaryPolygon ? '#00ff9d' : '#ff6b8b',
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '5px 12px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                {showBoundaryPolygon ? 'VISIBLE' : 'HIDDEN'}
              </button>
            </div>
            <div style={{ marginTop: 8, fontSize: 10, color: 'rgba(160, 200, 230, 0.5)', display: 'flex', justifyContent: 'space-between' }}>
              <span>Boundary vertices {boundaryPaths.reduce((sum,d)=>sum+d.path.length,0).toLocaleString()}</span>
              <span>Layer: PathLayer (3-Tier Glow)</span>
            </div>
          </div>

          {/* Section 1B: Real Road Condition Layer Toggle (Stage 8) */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 184, 48, 0.25)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>🛣️ Real Road Condition Layer</span>
                  <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 4, background: 'rgba(255, 184, 48, 0.2)', color: '#ffb830', border: '1px solid rgba(255, 184, 48, 0.4)' }}>
                    STAGE 8
                  </span>
                </div>
                <div style={{ fontSize: 10, color: 'rgba(160, 200, 230, 0.6)', marginTop: 2 }}>
                  Physical pavement surveys, pothole logs, & grievance records
                </div>
              </div>
              <button
                onClick={() => setShowRoadConditionLayer(prev => !prev)}
                style={{
                  background: showRoadConditionLayer ? 'rgba(255, 184, 48, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                  border: `1px solid ${showRoadConditionLayer ? '#ffb830' : 'rgba(255, 255, 255, 0.2)'}`,
                  color: showRoadConditionLayer ? '#ffb830' : 'rgba(255, 255, 255, 0.5)',
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '5px 12px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                {showRoadConditionLayer ? 'ACTIVE' : 'OFF'}
              </button>
            </div>
            {showRoadConditionLayer && (
              <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'rgba(160, 200, 230, 0.8)', marginBottom: 6 }}>
                  <span>Observations: <b style={{ color: '#fff' }}>{roadConditionLoading ? 'Loading...' : cityRoadConditions.length}</b></span>
                  <span>Coverage: <b style={{ color: '#00ff9d' }}>{roadConditionCoverage?.coverage_percentage ? roadConditionCoverage.coverage_percentage.toFixed(2) + '%' : (cityRoadConditions.length > 0 ? 'Active' : 'Unsurveyed')}</b></span>
                </div>
                <div style={{ display: 'flex', gap: 8, padding: '4px 6px', background: 'rgba(0,0,0,0.3)', borderRadius: 6, fontSize: 9 }}>
                  <span style={{ color: '#00ff9d', fontWeight: 700 }}>■ Good</span>
                  <span style={{ color: '#ffd93d', fontWeight: 700 }}>■ Fair</span>
                  <span style={{ color: '#ffb830', fontWeight: 700 }}>■ Poor</span>
                  <span style={{ color: '#ff3b6b', fontWeight: 700 }}>■ Critical</span>
                  <span style={{ color: '#888', fontWeight: 700 }}>■ Unknown</span>
                </div>
              </div>
            )}
          </div>

          {/* Section 1C: Stage 8A Pothole Discovery & Continuous Corridors */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(147, 51, 234, 0.35)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span> Pothole Corridors</span>
                  <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 4, background: 'rgba(147, 51, 234, 0.25)', color: '#c084fc', border: '1px solid rgba(147, 51, 234, 0.5)' }}>
                    STAGE 8A
                  </span>
                </div>
                <div style={{ fontSize: 10, color: 'rgba(160, 200, 230, 0.6)', marginTop: 2 }}>
                  Reported potholes and damage corridors
                </div>
              </div>
              <button
                id="btn-pothole-layer-toggle-debug"
                onClick={() => setShowPotholeLayer(prev => !prev)}
                style={{
                  background: showPotholeLayer ? 'rgba(147, 51, 234, 0.3)' : 'rgba(255, 255, 255, 0.05)',
                  border: `1px solid ${showPotholeLayer ? '#a855f7' : 'rgba(255, 255, 255, 0.2)'}`,
                  color: showPotholeLayer ? '#c084fc' : 'rgba(255, 255, 255, 0.5)',
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '5px 12px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                {showPotholeLayer ? 'ACTIVE' : 'OFF'}
              </button>
            </div>

            {showPotholeLayer && (
              <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'rgba(160, 200, 230, 0.8)', marginBottom: 6 }}>
                  <span>Pothole Corridors: <b style={{ color: '#fff' }}>{corridorLoading ? 'Loading...' : cityCorridor.filter((c: any) => c.has_pothole_observation).length}</b></span>
                  <span>Stale Obs: <b style={{ color: '#ffd93d' }}>{corridorLoading ? '...' : cityCorridor.filter((c: any) => c.pothole_observation_stale).length}</b></span>
                </div>

                {/* Filter Pills */}
                <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                  {(['ALL', 'POTHOLE', 'CRITICAL', 'POOR'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setConditionFilter(f)}
                      style={{
                        flex: 1,
                        padding: '4px 2px',
                        borderRadius: 6,
                        fontSize: 9,
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: conditionFilter === f ? 'rgba(147, 51, 234, 0.35)' : 'rgba(255, 255, 255, 0.05)',
                        border: `1px solid ${conditionFilter === f ? '#a855f7' : 'rgba(255, 255, 255, 0.1)'}`,
                        color: conditionFilter === f ? '#fff' : 'rgba(160, 200, 230, 0.6)',
                        transition: 'all 0.15s'
                      }}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                {/* Legend */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '6px 8px', background: 'rgba(0,0,0,0.3)', borderRadius: 6, fontSize: 9 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#9333ea', border: '1px solid #c084fc' }}></span>
                    <span style={{ color: '#c084fc', fontWeight: 600 }}>Observed Pothole (Current/Recent &le;180d)</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#eab308', border: '1px solid #fde047' }}></span>
                    <span style={{ color: '#fde047', fontWeight: 600 }}>Stale Observation (&gt;180d)</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#4b5563', border: '1px solid #6b7280' }}></span>
                    <span style={{ color: '#9ca3af', fontWeight: 500 }}>Unobserved (Zero Fabrication)</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 1D: Stage 8B Evidence-Conditioned Road Damage Fusion */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(0, 229, 255, 0.35)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>🧬 Damage Fusion Engine</span>
                  <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 4, background: 'rgba(0, 229, 255, 0.25)', color: '#00e5ff', border: '1px solid rgba(0, 229, 255, 0.5)' }}>
                    STAGE 8B
                  </span>
                </div>
                <div style={{ fontSize: 10, color: 'rgba(160, 200, 230, 0.6)', marginTop: 2 }}>
                  Bayesian multi-stream posterior & causal decoupling
                </div>
              </div>
              <button
                id="btn-damage-fusion-toggle"
                onClick={() => setShowDamageFusionLayer(prev => !prev)}
                style={{
                  background: showDamageFusionLayer ? 'rgba(0, 229, 255, 0.3)' : 'rgba(255, 255, 255, 0.05)',
                  border: `1px solid ${showDamageFusionLayer ? '#00e5ff' : 'rgba(255, 255, 255, 0.2)'}`,
                  color: showDamageFusionLayer ? '#00e5ff' : 'rgba(255, 255, 255, 0.5)',
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '5px 12px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                {showDamageFusionLayer ? 'ACTIVE' : 'OFF'}
              </button>
            </div>

            {showDamageFusionLayer && (
              <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'rgba(160, 200, 230, 0.8)', marginBottom: 6 }}>
                  <span>Fused Corridors: <b style={{ color: '#fff' }}>{fusionLoading ? 'Loading...' : fusionCorridors.length}</b></span>
                  <span>Active Hazard: <b style={{ color: '#ff7043' }}>{analysis?.hazard || 'Ambient'}</b></span>
                </div>

                {/* Temporal Switcher */}
                <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                  {(['BEFORE', 'DURING', 'AFTER'] as const).map(t => (
                    <button
                      key={t}
                      onClick={() => setFusionTemporalState(t)}
                      style={{
                        flex: 1,
                        padding: '4px 2px',
                        borderRadius: 6,
                        fontSize: 9,
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: fusionTemporalState === t ? 'rgba(0, 229, 255, 0.35)' : 'rgba(255, 255, 255, 0.05)',
                        border: `1px solid ${fusionTemporalState === t ? '#00e5ff' : 'rgba(255, 255, 255, 0.1)'}`,
                        color: fusionTemporalState === t ? '#fff' : 'rgba(160, 200, 230, 0.6)',
                        transition: 'all 0.15s'
                      }}
                    >
                      {t === 'BEFORE' ? 'PRE-DISASTER' : t === 'DURING' ? 'HAZARD PHYSICS' : 'FUSED POSTERIOR'}
                    </button>
                  ))}
                </div>

                {/* Damage State Legend */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '6px 8px', background: 'rgba(0,0,0,0.3)', borderRadius: 6, fontSize: 9 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#8e44ad', border: '1px solid #c084fc' }}></span>
                    <span style={{ color: '#c084fc', fontWeight: 600 }}>[CRITICAL] P(Critical | E)</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#e74c3c', border: '1px solid #f87171' }}></span>
                    <span style={{ color: '#f87171', fontWeight: 600 }}>[SEVERE] P(Severe | E)</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#e67e22', border: '1px solid #fbbf24' }}></span>
                    <span style={{ color: '#fbbf24', fontWeight: 600 }}>[MODERATE] P(Moderate | E)</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#f1c40f', border: '1px solid #fef08a' }}></span>
                    <span style={{ color: '#fef08a', fontWeight: 600 }}>[MINOR] P(Minor | E)</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#2ecc71', border: '1px solid #4ade80' }}></span>
                    <span style={{ color: '#4ade80', fontWeight: 600 }}>[NONE] Intact / Undamaged</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Dual Bounding Box Comparison */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(0, 220, 255, 0.15)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#ffd93d', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>Bounding Box Dual Inspector</span>
              <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 4, background: 'rgba(0, 255, 157, 0.15)', color: '#00ff9d', border: '1px solid rgba(0, 255, 157, 0.3)' }}>
                COORDINATES (WGS84)
              </span>
            </div>

            {/* Municipal BBox */}
            {(() => {
              const muniBbox = boundaryMetadata?.bbox || geoProfile?.bbox;
              return (
                <div style={{ marginBottom: 10, padding: '8px 10px', background: 'rgba(0, 220, 255, 0.05)', borderRadius: 8, border: '1px solid rgba(0, 220, 255, 0.12)' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#00d4ff', marginBottom: 4 }}>
                    🏛️ Municipal boundary extent
                  </div>
                  {muniBbox && Array.isArray(muniBbox) && muniBbox.length >= 4 ? (
                    <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#bfe7ff', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 8px' }}>
                      <div>Min: [{muniBbox[0].toFixed(4)}, {muniBbox[1].toFixed(4)}]</div>
                      <div>Max: [{muniBbox[2].toFixed(4)}, {muniBbox[3].toFixed(4)}]</div>
                      <div>ΔLon: {(muniBbox[2] - muniBbox[0]).toFixed(4)}°</div>
                      <div>ΔLat: {(muniBbox[3] - muniBbox[1]).toFixed(4)}°</div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 10, color: 'rgba(160, 200, 230, 0.5)' }}>Pending boundary metadata...</div>
                  )}
                </div>
              );
            })()}

            {/* Road Geometry BBox */}
            <div style={{ padding: '8px 10px', background: 'rgba(255, 217, 61, 0.05)', borderRadius: 8, border: '1px solid rgba(255, 217, 61, 0.15)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#ffd93d', marginBottom: 4 }}>
                🛣️ Road Network Geometry BBox (Ingested Graph)
              </div>
              {roadBbox ? (
                <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#fff0bd', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 8px' }}>
                  <div>Min: [{roadBbox[0].toFixed(4)}, {roadBbox[1].toFixed(4)}]</div>
                  <div>Max: [{roadBbox[2].toFixed(4)}, {roadBbox[3].toFixed(4)}]</div>
                  <div>ΔLon: {(roadBbox[2] - roadBbox[0]).toFixed(4)}°</div>
                  <div>ΔLat: {(roadBbox[3] - roadBbox[1]).toFixed(4)}°</div>
                </div>
              ) : (
                <div style={{ fontSize: 10, color: 'rgba(160, 200, 230, 0.5)' }}>Extracting road extents...</div>
              )}
            </div>
          </div>

          {/* Section 3: Spatial Containment & Integrity Breakdown */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(0, 220, 255, 0.15)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#00ff9d', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Municipal road segments
              </div>
              <strong>{edges.length.toLocaleString()} shown</strong>
            </div>
            {/* 3 Metric Badges */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, textAlign: 'center' }}>
              <div style={{ background: 'rgba(0, 255, 157, 0.06)', border: '1px solid rgba(0, 255, 157, 0.2)', borderRadius: 8, padding: '8px 4px' }}>
                <div style={{ fontSize: 9, color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase' }}>Inside</div>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#00ff9d', fontFamily: 'Space Grotesk' }}>
                  {geoContainmentStats.inside.toLocaleString()}
                </div>
              </div>
              <div style={{ background: 'rgba(255, 217, 61, 0.06)', border: '1px solid rgba(255, 217, 61, 0.2)', borderRadius: 8, padding: '8px 4px' }}>
                <div style={{ fontSize: 9, color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase' }}>Clipped</div>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#ffd93d', fontFamily: 'Space Grotesk' }}>
                  {geoContainmentStats.crossing.toLocaleString()}
                </div>
              </div>
              <div style={{ background: 'rgba(255, 59, 107, 0.06)', border: '1px solid rgba(255, 59, 107, 0.2)', borderRadius: 8, padding: '8px 4px' }}>
                <div style={{ fontSize: 9, color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase' }}>Excluded</div>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#ff6b8b', fontFamily: 'Space Grotesk' }}>
                  {geoContainmentStats.outside.toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Provenance & Topology Metadata */}
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(0, 220, 255, 0.15)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
              Provenance & Graph Architecture
            </div>
            <div style={{ fontSize: 11, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 12px', color: 'rgba(180, 215, 245, 0.85)' }}>
              <span style={{ color: 'rgba(160, 200, 230, 0.6)' }}>City Target:</span>
              <span style={{ fontWeight: 600, color: '#fff' }}>{cityName} ({cityId})</span>

              <span style={{ color: 'rgba(160, 200, 230, 0.6)' }}>Source Ingestion:</span>
              <span style={{ fontWeight: 600, color: '#00ff9d' }}>{pipelineStats?.source || 'Overture Transportation'}</span>

              <span style={{ color: 'rgba(160, 200, 230, 0.6)' }}>Snapshot Version:</span>
              <span style={{ fontFamily: 'monospace', color: '#ffd93d' }}>{opStatus.snapshotVersion || '4.0.0-snapshot'}</span>

              <span style={{ color: 'rgba(160, 200, 230, 0.6)' }}>Total Corridors:</span>
              <span style={{ fontWeight: 700 }}>{(pipelineStats?.roadCount || edges.length).toLocaleString()}</span>

              <span style={{ color: 'rgba(160, 200, 230, 0.6)' }}>Intersection Nodes:</span>
              <span style={{ fontWeight: 700 }}>{(pipelineStats?.nodeCount || 0).toLocaleString()}</span>

              <span style={{ color: 'rgba(160, 200, 230, 0.6)' }}>Simulation Jobs:</span>
              <span style={{ fontWeight: 600, color: '#00d4ff' }}>Sequential Worker Pool v2 (Cancellable)</span>
            </div>
          </div>

          {/* Section 5: Viewport Quick Actions */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              onClick={() => {
                const b = fitMunicipalBoundary(
                  boundaryMetadata || cityBoundary || geoProfile?.boundary_metadata,
                  mapWidth(),
                  mapHeight()
                ) || fitMunicipalCamera(
                  boundaryMetadata || geoProfile?.boundary_metadata,
                  boundaryMetadata?.bbox || geoProfile?.bbox,
                  roadBbox ? { minLon: roadBbox[0], minLat: roadBbox[1], maxLon: roadBbox[2], maxLat: roadBbox[3], centerLon: (roadBbox[0] + roadBbox[2]) / 2, centerLat: (roadBbox[1] + roadBbox[3]) / 2 } : undefined,
                  mapWidth(),
                  mapHeight()
                );
                if (!b) { showToast('No boundary available for this map.', 'warning'); return; }
                setViewState(v => ({
                  ...v,
                  longitude: b.longitude,
                  latitude: b.latitude,
                  zoom: b.zoom,
                  pitch: b.pitch,
                  bearing: b.bearing,
                  transitionDuration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1200
                } as any));
                showToast(`🎯 Viewport aligned to Municipal Boundary (Zoom ${b.zoom.toFixed(2)})`, 'info');
              }}
              style={{
                background: 'rgba(0, 212, 255, 0.12)',
                border: '1px solid rgba(0, 212, 255, 0.35)',
                borderRadius: 8,
                color: '#00d4ff',
                padding: '8px 10px',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              🎯 Refit Boundary
            </button>

            <button
              onClick={() => {
                if (roadBbox) {
                  const b = fitBounds(roadBbox[0], roadBbox[1], roadBbox[2], roadBbox[3], mapWidth(), mapHeight());
                  setViewState(v => ({
                    ...v,
                    longitude: b.longitude,
                    latitude: b.latitude,
                    zoom: b.zoom,
                    pitch: b.pitch,
                    bearing: b.bearing,
                    transitionDuration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1200
                  } as any));
                  showToast('🛣️ Viewport aligned to Road Network', 'info');
                }
              }}
              style={{
                background: 'rgba(255, 217, 61, 0.12)',
                border: '1px solid rgba(255, 217, 61, 0.35)',
                borderRadius: 8,
                color: '#ffd93d',
                padding: '8px 10px',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              🛣️ Refit Roads
            </button>
          </div>
        </div>
      )}
      {/* ── ROAD INSPECTION MODAL (Section 5 Telemetry & Potholes) ── */}
      {coverageOpen&&mask&&<RoadCoverage key={streetKey} city={boundaryMetadata?.city_id??cityId} cacheKey={streetKey}
        paths={boundaryPaths} mask={mask} roads={edges} extra={extraStreets}
        onStreets={(roads,places)=>{saveStations({places,time:Date.now()});study.clear();setExtraStreets(roads);setRenderMode('ALL');}}
        onVision={paths=>{study.clear();setVisionLines(paths);setRenderMode('ALL');}}
        close={()=>setCoverageOpen(false)} quick={findStreets}/>}
      {selectedRoad && (
        <RoadModal key={cityId+'-'+selectedRoad.properties?.id} nearby={lookup} locate={locateFacility}
          road={selectedRoad}
          cityId={cityId}
          onClose={() => setSelectedRoad(null)}
          onNavigateFrom={(id, lat, lon, name) => {
            setNavStart({ id, lat, lon, name });
            showToast(`🚩 Route Origin set: ${name}`, 'info');
          }}
          onNavigateTo={(id, lat, lon, name) => {
            setNavEnd({ id, lat, lon, name });
            showToast(`🎯 Route Destination set: ${name}`, 'info');
          }}
          onSelectResilientRoute={(route) => {
            setRouteData(route);
            showToast('🛡️ Resilient route loaded onto municipal map', 'success');
          }}
          latestSimulation={simHistory.length ? simHistory[simHistory.length - 1] : null}
        />
      )}

      {/* ── STAGE 9: MUNICIPAL RESILIENCE DASHBOARD MODAL ── */}
      {showResilienceDashboard && (
        <MunicipalResilienceDashboard
          cityId={cityId}
          cityName={cityName}
          backendUrl={API}
          onClose={() => setShowResilienceDashboard(false)}
          onCorridorSelect={(corridorId) => {
            setShowResilienceDashboard(false);
            const match = edges.find((e: any) => e.id === corridorId || e.name === corridorId);
            if (match) setSelectedRoad({ properties: match });
          }}
        />
      )}

      {/* ── STAGE 9 & R4: EMERGENCY ROUTING FLOATING PANEL ── */}
      {showEmergencyRouting && (
        <div style={{ position: 'fixed', top: 80, right: 24, zIndex: 1200 }}>
          <EmergencyRoutingPanel
            cityId={cityId}
            backendUrl={API}
            mapClickedCoordinate={emergencyRoutingOrigin}
            initialRoadId={emergencyRoad}
            onClose={() => setShowEmergencyRouting(false)}
            onRouteSelect={(route: any) => {
              setSelectedEmergencyRoute(route);
              const label = route.label || route.criteria || route.routeType || 'Emergency Route';
              const dist = route.distance_km ?? route.totalDistanceKm ?? 0;
              const dur = route.hazard_travel_time_minutes ?? route.estimatedDurationMinutes ?? 0;
              showToast(`🚨 ${label}: ${typeof dist === 'number' ? dist.toFixed(2) : dist}km (${typeof dur === 'number' ? dur.toFixed(1) : dur}m)`, 'info');
            }}
          />
        </div>
      )}

      {/* ── STAGE R3 / BUDGET OPTIMIZER MODAL (ACCESSED VIA TOP NAV BUTTON) ── */}
      {showRecommendedBudget && (
        <RecommendedBudgetPanel
          cityId={cityId}
          cityName={cityName}
          backendUrl={API}
          scenarioId={'scenario_'+hazard.toLowerCase()+'_2026'}
          onClose={() => setShowRecommendedBudget(false)}
          onSelectRoad={(roadId) => {
            const match = edges.find((e:any)=>String(e.properties?.id??e.id)===String(roadId)||e.properties?.name===roadId);
            if (!match) {showToast('Road unavailable in this snapshot.', 'warning');return;}
            setShowRecommendedBudget(false);
            setSelectedRoad(match);
            showToast(`🎯 Prioritized road selected: ${roadId}`, 'info');
          }}
          onViewExplanation={(roadId) => {
            setSelectedExplanationRoadId(roadId);
            setShowExplainabilityPanel(true);
          }}
        />
      )}

      {/* ── STAGE R3: REUSABLE EXPLAINABILITY MODAL ── */}
      {showExplainabilityPanel && selectedExplanationRoadId && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1500, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <ExplainabilityPanel
            roadId={selectedExplanationRoadId}
            roadName={selectedExplanationRoadName || undefined}
            cityId={cityId}
            backendUrl={API}
            onClose={() => {
              setShowExplainabilityPanel(false);
              setSelectedExplanationRoadId(null);
            }}
          />
        </div>
      )}

      {/* ── STAGE R8.9: CITIZEN INUNDATION TELEMETRY FORENSIC HISTORY DRAWER ── */}
      {showCitizenObsHistory && (
        <CitizenObservationHistoryPanel
          cityId={cityId}
          backendUrl={API}
          onClose={() => setShowCitizenObsHistory(false)}
          onSelectObservation={(obs) => {
            setFocusedCitizenObs(obs);
            setShowCitizenObsHistory(false);
            showToast(`📍 Citizen observation focused: ${obs.condition} at ${obs.latitude.toFixed(4)},${obs.longitude.toFixed(4)}`, 'info');
          }}
        />
      )}

      {/* ── STAGE R8.9: CITIZEN INUNDATION FORM MODAL ── */}
      {showCitizenInundationForm && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1700, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ width: '100%', maxWidth: 580, background: 'linear-gradient(180deg, rgba(6,10,25,0.99) 0%, rgba(4,7,18,0.99) 100%)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 20, overflow: 'hidden', boxShadow: '0 24px 80px rgba(0,0,0,0.7)', maxHeight: '90vh', overflowY: 'auto' }}>
            {/* Modal header */}
            <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid rgba(0,212,255,0.1)', background: 'linear-gradient(135deg, rgba(0,212,255,0.06), rgba(0,80,160,0.04))', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 24 }}>🌊</span>
                <div>
                  <div style={{ fontWeight: 900, fontSize: 16, color: '#00d4ff', fontFamily: 'Space Grotesk, sans-serif' }}>Report Flood / Inundation Observation</div>
                  <div style={{ fontSize: 11, color: 'rgba(0,180,220,0.5)', marginTop: 2 }}>Citizen Telemetry → Bayesian MRF Update Pipeline (R8.9)</div>
                </div>
              </div>
              <button onClick={() => setShowCitizenInundationForm(false)} id="citizen-form-close-btn" style={{ background: 'none', border: 'none', color: 'rgba(100,150,200,0.7)', cursor: 'pointer', fontSize: 22, padding: 4 }}>✕</button>
            </div>
            {/* Modal body */}
            <div style={{ padding: '20px 24px 28px', fontFamily: 'Space Grotesk, sans-serif' }}>
              <CitizenInundationForm
                cityId={cityId}
                backendUrl={API}
                prefilledLat={focusedCitizenObs?.latitude}
                prefilledLon={focusedCitizenObs?.longitude}
                onSuccess={(result) => {
                  showToast(`🌊 Observation submitted: ${result.observation.validation_status}`, result.observation.validation_status === 'PUBLISHED' ? 'success' : 'info');
                  // Refresh observation markers
                  fetch(`${API}/api/cities/${cityId}/inundation-observations`)
                    .then(r => r.json())
                    .then(d => { if (d.success) setCitizenObsMarkers(d.observations || []); })
                    .catch(() => {});
                  setShowCitizenInundationForm(false);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── STAGE R9.1: COMPOUND & CASCADING DISASTER FORENSIC DRAWER ── */}
      {showCompoundCascadePanel && (
        <CompoundCascadeForensicPanel
          cityId={cityId}
          backendUrl={API}
          onClose={() => setShowCompoundCascadePanel(false)}
          onTimeChange={(hour) => {
            setCompoundCascadeHour(hour);
          }}
        />
      )}

      {/* ── STAGE R10: INFRASTRUCTURE ADAPTATION & POLICY INTERVENTION DRAWER ── */}
      {showAdaptationPanel && (
        <AdaptationInterventionPanel
          cityId={cityId}
          backendUrl={API}
          onClose={() => setShowAdaptationPanel(false)}
        />
      )}

      {/* ── STAGE R10.1: ADAPTATION SCENARIO TIMELINE & COUNTERFACTUAL DRAWER ── */}
      {showAdaptationScenarioPanel && (
        <AdaptationScenarioForensicPanel
          cityId={cityId}
          backendUrl={API}
          onClose={() => setShowAdaptationScenarioPanel(false)}
          onTimeChange={(year) => {
            setAdaptationScenarioYear(year);
          }}
        />
      )}

      {/* ── STAGE R11: MODEL VALIDATION & HISTORICAL BACKTESTING DRAWER ── */}
      {showValidationDashboard && (
        <ValidationDashboard
          isOpen={showValidationDashboard}
          onClose={() => setShowValidationDashboard(false)}
          activeCityId={cityId}
          onSelectCity={(newCityId) => {
            if (onSwitchCity) {
              onSwitchCity(newCityId, newCityId);
            }
          }}
        />
      )}

      {/* ── STAGE R12: MUNICIPAL DATA INTEGRATION & LIVE EVIDENCE INGESTION DRAWER ── */}
      {showMunicipalDataPanel && (
        <MunicipalDataSourcesPanel
          onClose={() => setShowMunicipalDataPanel(false)}
          apiBaseUrl={API}
        />
      )}

      {/* ── STAGE R13: ALL-HAZARD LIVE MONITORING & EARLY WARNING MODAL ── */}
      {showLiveMonitoringDashboard && (
        <LiveMonitoringDashboard
          onClose={() => setShowLiveMonitoringDashboard(false)}
          apiBaseUrl={API}
          activeCityId={cityId}
        />
      )}

      {/* ── TOAST ── */}
      {toast.msg && (() => {
        const toastColors: Record<string, string> = {
          info: '#00d4ff', success: '#00ff9d', warning: '#ffd93d', error: '#ff3b6b'
        };
        const col = toastColors[toast.type] || '#00d4ff';
        return (
          <div style={{ position: 'fixed', bottom: 28, left: '50%', transform: 'translateX(-50%)', background: 'rgba(4,8,18,0.95)', backdropFilter: 'blur(20px)', border: `1px solid ${col}40`, borderLeft: `4px solid ${col}`, borderRadius: 12, padding: '11px 24px', fontSize: 13, color: col, fontWeight: 700, zIndex: 500, boxShadow: `0 8px 32px rgba(0,0,0,0.6), 0 0 20px ${col}15`, whiteSpace: 'nowrap', maxWidth: '80vw' }}>
            {toast.msg}
          </div>
        );
      })()}

      <style>{`
        @keyframes pulseGlow { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
        #topbar-nav-scroll-container::-webkit-scrollbar {
          display: none;
        }
        #topbar-nav-scroll-container:focus-visible {
          outline: 1px dashed rgba(0, 212, 255, 0.6);
          outline-offset: 1px;
        }
        .topbar-nav-btn:focus-visible {
          outline: 2px solid #00d4ff !important;
          outline-offset: 2px !important;
        }
      `}</style>
    </div>
  );
}
