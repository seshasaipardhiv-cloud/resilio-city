import { municipalRoads } from '../../../backend-ts/engine/municipal_geometry';
import { useState, useEffect, useRef } from 'react';
import { Sheet, Arrow } from './Atlas';
import axios from 'axios';
import { validateAndProcessGISGraph, normalizeBbox, fitMunicipalCamera } from '../utils/gis_pipeline';
import { setCachedCity } from '../utils/cityCache';
import { API } from '../utils/api';

export type TransitionPhaseId = 1 | 2 | 3 | 4 | 5;

export interface TransitionPhase {
  id: TransitionPhaseId;
  label: string;
  description: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETE' | 'FAILED';
  telemetry?: string;
}

export interface CityTransitionReadyPayload {
  cityId: string;
  cityName: string;
  snapshotVersion: string;
  geoData: any;
  validated: any;
  analysis: any;
  emergencyServices: any[];
  boundary: any;
  boundaryMetadata: any;
  center: [number, number];
  bbox: [number, number, number, number];
  isCached: boolean;
  roadSource?: string;
}

interface Props {
  cityId: string;
  cityName: string;
  onReady: (data: CityTransitionReadyPayload) => void;
  onCancel: () => void;
}

export default function CityTransition({ cityId, cityName, onReady, onCancel }: Props) {
  const generationTokenRef = useRef<number>(Date.now());
  const abortControllerRef = useRef<AbortController | null>(null);

  const [phases, setPhases] = useState<TransitionPhase[]>([
    { id: 1, label: 'City Identity', description: 'Resolving administrative authority, state, and geographic anchor', status: 'PENDING' },
    { id: 2, label: 'Municipal Boundary', description: 'Loading administrative boundary polygon & CRS', status: 'PENDING' },
    { id: 3, label: 'Road Network', description: 'Ingesting corridor segments & physical telemetry', status: 'PENDING' },
    { id: 4, label: 'Infrastructure Graph', description: 'Validating intersection topology, nodes, and emergency hubs', status: 'PENDING' },
    { id: 5, label: 'Map view', description: 'Verifying baseline RCI, hazard models, and spatial viewport', status: 'PENDING' },
  ]);

  const [currentMessage, setCurrentMessage] = useState<string>('Opening the road atlas…');
  const [errorState, setErrorState] = useState<{ phase: string; reason: string } | null>(null);
  const phaseRef = useRef<TransitionPhaseId>(1);
  const updatePhase = (id: TransitionPhaseId, status: 'RUNNING' | 'COMPLETE' | 'FAILED', telemetry?: string) => {
    if (status === 'RUNNING') phaseRef.current = id;
    setPhases(prev => prev.map(p => {
      if (p.id === id) {
        return { ...p, status, telemetry: telemetry || p.telemetry };
      }
      return p;
    }));
  };

  const runPreparationPipeline = async () => {
    const currentToken = generationTokenRef.current + 1;
    setPhases(prev=>prev.map(p=>({...p,status:'PENDING',telemetry:undefined})));
    generationTokenRef.current = currentToken;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setErrorState(null);

    // The server selects its scenario on load. A browser cache hit cannot activate it.
    try {
      // ── City Identity ───────────────────────────────────────────
      updatePhase(1, 'RUNNING', 'Contacting City Snapshot Service...');
      setCurrentMessage(`Opening the network for '${cityName}'...`);

      const loadResp = await axios.get(`${API}/cities/${cityId}/load?name=${encodeURIComponent(cityName)}`, {
        signal: abortController.signal,
        headers: { 'X-Request-Generation': String(currentToken) },
        timeout: 45000,
      });

      if (generationTokenRef.current !== currentToken) return;

      const loadData = loadResp.data;
      const snapshotVersion = loadData.snapshot_version || 'unknown';
      const resolvedName = loadData.city_name || cityName;

      updatePhase(1, 'COMPLETE', resolvedName);

      // ── Municipal Boundary ──────────────────────────────────────
      updatePhase(2, 'RUNNING', 'Loading administrative polygon...');
      setCurrentMessage(`Fetching municipal boundary...`);

      let boundaryMetadata = loadData.boundary_metadata;
      if (!boundaryMetadata) {
        const boundResp = await axios.get(`${API}/api/cities/${cityId}/boundary`, {
          signal: abortController.signal,
          headers: { 'X-Request-Generation': String(currentToken) },
          timeout: 20000,
        }).catch(() => null);
        boundaryMetadata = boundResp?.data || null;
      }

      if (generationTokenRef.current !== currentToken) return;

      const source = boundaryMetadata?.boundary_source || 'Source unavailable';
      const confidence = boundaryMetadata?.boundary_confidence;
      updatePhase(2,'COMPLETE',source + (Number.isFinite(confidence) ? ' · '+Math.round(confidence*100)+'% confidence' : ''));

      // ── Road Network ────────────────────────────────────────────
      updatePhase(3, 'RUNNING', 'Ingesting network GeoJSON with boundary classification...');
      setCurrentMessage(`Reading road geometry...`);

      let geoResp;
      try {
        geoResp = await axios.get(`${API}/api/cities/${cityId}/geojson?clipped=true&geometry=municipal-v1`, {
          signal: abortController.signal,
          headers: { 'X-Request-Generation': String(currentToken) },
          timeout: 60000,
        });
      } catch (geoErr: any) {
        if (axios.isCancel(geoErr) || geoErr.name === 'CanceledError' || geoErr.name === 'AbortError') {
          return;
        }
        const reason = geoErr?.response?.data?.reason || geoErr?.response?.data?.detail || geoErr?.message || 'Snapshot streaming error';
        updatePhase(3, 'FAILED', 'ROAD NETWORK PREPARATION FAILED');
        setErrorState({
          phase: 'Road Network',
          reason: `ROAD NETWORK PREPARATION FAILED — ${reason}`
        });
        setCurrentMessage('Road network preparation failed — please retry.');
        return;
      }

      if (generationTokenRef.current !== currentToken) return;

      // A previously launched API may still stream legacy, untrimmed geometry.
      if (!geoResp.data?.municipal && geoResp.data?.features) {
        geoResp.data=municipalRoads(geoResp.data.features,boundaryMetadata?.boundary_geometry??boundaryMetadata);
      }
      const rawFeatures = geoResp.data?.features || [];
      if (rawFeatures.length === 0) {
        throw new Error('No road geometry features returned by snapshot service.');
      }

      updatePhase(3, 'COMPLETE', `${rawFeatures.length.toLocaleString()} segments ingested`);

      // ── Infrastructure Graph ────────────────────────────────────
      updatePhase(4, 'RUNNING', 'Checking coordinates and road segments…');
      const validated = await validateAndProcessGISGraph(rawFeatures, cityId, (processed, total) => {
        if (generationTokenRef.current === currentToken) {
          setCurrentMessage(`Validating topology: ${processed.toLocaleString()} / ${total.toLocaleString()} corridors...`);
        }
      });

      if (generationTokenRef.current !== currentToken) return;
      if (!validated.isValid || validated.validRoads.length === 0) {
        throw new Error('Graph topological validation failed: zero navigable corridors.');
      }

      // Fetch emergency facilities
      const facResp = await axios.get(`${API}/emergency/facilities?city_id=${encodeURIComponent(loadData.resolved_city_id || cityId)}`, {
        signal: abortController.signal,
        headers: { 'X-Request-Generation': String(currentToken) },
        timeout: 15000,
      }).catch(() => ({ data: [] }));

      if (generationTokenRef.current !== currentToken) return;

      const emergencyServices = Array.isArray(facResp.data) && facResp.data.length > 0
        ? facResp.data
        : (loadData.emergency_services || []);

      updatePhase(4, 'COMPLETE', `${validated.validRoads.length.toLocaleString()} roads · ${validated.nodeCount.toLocaleString()} nodes · ${emergencyServices.length} facilities`);

      // ── Simulation Readiness ────────────────────────────────────
      updatePhase(5, 'RUNNING', 'Loading baseline metrics...');
      setCurrentMessage(`Fitting the map to the city...`);

      const analysisResp = await axios.get(`${API}/city/analysis?city_id=${encodeURIComponent(loadData.resolved_city_id || cityId)}`, {
        signal: abortController.signal,
        headers: { 'X-Request-Generation': String(currentToken) },
        timeout: 15000,
      }).catch(() => null);

      if (generationTokenRef.current !== currentToken) return;

      const analysis = analysisResp && analysisResp.data?.city_id === (loadData.resolved_city_id || cityId) ? analysisResp.data : {
        average_rci: loadData.baseline_metrics?.mean_rci ?? null,
        total_roads: validated.validRoads.length,
        critical_roads: loadData.baseline_metrics?.critical_corridors_count ?? null,
        sim_history: [],
      };

      const cameraBounds = fitMunicipalCamera(boundaryMetadata, loadData.bbox);
      if (!cameraBounds) throw new Error('This snapshot has no usable boundary or geographic extent.');
      const muniBbox: [number,number,number,number] = normalizeBbox(boundaryMetadata?.bbox)
        ?? normalizeBbox(loadData.bbox) ?? [validated.minLon,validated.minLat,validated.maxLon,validated.maxLat];
      const { longitude:muniCenterLon, latitude:muniCenterLat } = cameraBounds;

      const detectedRoadSource = loadData.road_source || loadData.source || 'Source unavailable';
      const boundaryGeom = boundaryMetadata?.boundary_geometry || boundaryMetadata;

      // Cache the complete validated city state
      setCachedCity(
        cityId,
        resolvedName,
        { type: 'FeatureCollection', municipal: geoResp.data.municipal, features: validated.validRoads },
        validated,
        analysis,
        emergencyServices,
        loadData.geographic_profile,
        boundaryGeom,
        snapshotVersion,
        boundaryMetadata,
        {
          longitude: muniCenterLon,
          latitude: muniCenterLat,
          zoom: cameraBounds.zoom,
          pitch: cameraBounds.pitch,
          bearing: cameraBounds.bearing,
          bbox: muniBbox,
        },
        detectedRoadSource,
        boundaryMetadata?.sha256 || boundaryMetadata?.boundary_hash
      );

      updatePhase(5, 'COMPLETE', Number.isFinite(analysis.average_rci) ? 'Model RCI · '+Math.round(analysis.average_rci)+'%' : 'Baseline score unavailable');
      setCurrentMessage(`Digital Twin Ready — Entering ${resolvedName.toUpperCase()}...`);

      // Smooth handoff to MapView
      setTimeout(() => {
        if (generationTokenRef.current !== currentToken) return;
        onReady({
          cityId,
          cityName: resolvedName,
          snapshotVersion,
          geoData: { type: 'FeatureCollection', municipal: geoResp.data.municipal, features: validated.validRoads },
          validated,
          analysis,
          emergencyServices,
          boundary: boundaryGeom,
          boundaryMetadata,
          center: [muniCenterLon, muniCenterLat],
          bbox: muniBbox,
          isCached: false,
          roadSource: detectedRoadSource,
        });
      }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350);

    } catch (err: any) {
      if (generationTokenRef.current !== currentToken) return;
      if (axios.isCancel(err) || err.name === 'CanceledError' || err.name === 'AbortError') {
        // Request was aborted by subsequent city selection
        return;
      }
      console.error(`[CityTransition] Pipeline failed for ${cityId}:`, err);
      const activePhase = phases.find(p=>p.id===phaseRef.current)?.label || 'City preparation';
      let errorReason = err?.response?.data?.detail || err?.response?.data?.error || err?.message || 'City preparation encountered an unexpected error.';
      if (err?.response?.status === 404) {
        const reason = err?.response?.data?.reason || err?.response?.data?.detail || 'snapshot unavailable';
        errorReason = `CITY PREPARATION FAILED — Reason: ${reason}`;
      }
      setErrorState({
        phase: activePhase,
        reason: errorReason
      });
      setPhases(prev => prev.map(p => p.status === 'RUNNING' ? {
        ...p,
        status: 'FAILED',
        telemetry: err?.response?.status === 404 ? 'ROAD NETWORK PREPARATION REQUIRED' : (p.telemetry || 'Pipeline halted')
      } : p));
    }
  };

  useEffect(() => {
    runPreparationPipeline();
    return () => {
      generationTokenRef.current++;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [cityId]);

  return <Sheet title={cityName} cityId={cityId} back={onCancel} caption="Preparing the map">
    <div className="load-mileage" aria-label="Map preparation" role="progressbar" aria-valuemin={0} aria-valuemax={5} aria-valuenow={phases.filter(p=>p.status==='COMPLETE').length}>
      <div style={{width:(phases.filter(p=>p.status==='COMPLETE').length*20)+'%'}}><i/></div>
    </div>
    <div className="journey">
      {phases.map(phase=><div key={phase.id} data-step={phase.status}>
        <small>0{phase.id}</small>
        <div><strong>{phase.label}</strong><p>{phase.telemetry || phase.status.toLowerCase()}</p></div>
      </div>)}
    </div>
    {errorState ? <>
      <div className="alert" role="alert"><strong>{errorState.phase}</strong><p>{errorState.reason}</p></div>
      <button className="primary" onClick={runPreparationPipeline}>Retry <Arrow/></button>
    </> : <p role="status">{currentMessage}</p>}
    <button onClick={onCancel}>Cancel and return</button>
  </Sheet>;
}
