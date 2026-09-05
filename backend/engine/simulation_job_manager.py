import os
import time
import math
import logging
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Dict, Any, List, Optional, Set

from engine.disaster_physics import DisasterPhysicsEngine
from engine.graph_algorithms import GraphAnalyticsEngine
from engine.cascade_engine import CascadeSimulationEngine
from engine.recovery_engine import RecoveryRecommendationEngine
from engine.geographic_intelligence import GeographicIntelligenceEngine
from engine.municipal_boundaries import MUNICIPAL_BOUNDARIES
from engine.city_snapshot_service import CitySnapshotService

log = logging.getLogger("simulation_job_manager")

ROAD_BATCH_SIZE = 10
MAX_SIMULATION_WORKERS = max(2, min(16, int(os.getenv("MAX_SIMULATION_WORKERS", 8))))
MAX_BATCH_RETRIES = 3

class SimulationJobManager:
    _jobs: Dict[str, Dict[str, Any]] = {}
    _job_counter = 1

    @classmethod
    def get_job(cls, job_id: str) -> Optional[Dict[str, Any]]:
        return cls._jobs.get(job_id)

    @classmethod
    def get_all_jobs(cls) -> List[Dict[str, Any]]:
        return list(cls._jobs.values())

    @classmethod
    def partition_edges(cls, edges: List[Dict[str, Any]]) -> List[List[Dict[str, Any]]]:
        batches: List[List[Dict[str, Any]]] = []
        for i in range(0, len(edges), ROAD_BATCH_SIZE):
            batches.append(edges[i : i + ROAD_BATCH_SIZE])
        return batches

    @classmethod
    def process_batch_phase_a(
        cls,
        batch_index: int,
        batch_edges: List[Dict[str, Any]],
        nodes: Dict[str, Any],
        hazard_key: str,
        norm_intensity: float,
        env_telemetry: Dict[str, Any],
        target_set: Optional[Set[str]]
    ) -> Dict[str, Any]:
        pga_ground_motion = round((norm_intensity * 0.65 + 0.05) * 100.0) / 100.0
        affected_road_ids: List[str] = []
        simulated_edges: List[Dict[str, Any]] = []
        updates: List[Dict[str, Any]] = []

        stats = {
            "bridgesDamaged": 0,
            "arterialsFlooded": 0,
            "collapsesDetected": 0,
            "totalRciDrop": 0
        }

        for edge in batch_edges:
            edge_id = str(edge.get("id", ""))
            edge_name = str(edge.get("road_name") or edge.get("name") or "")

            if target_set and (edge_id not in target_set) and (edge_name not in target_set):
                sim_edge = dict(edge)
                simulated_edges.append(sim_edge)
                updates.append({
                    "id": edge_id,
                    "failure_probability": edge.get("failure_probability", 0.04),
                    "damage_type": "none",
                    "damage_state": "none",
                    "rci": edge.get("rci", 85),
                    "current_speed_kmh": edge.get("speed_limit", 50),
                    "is_affected": False
                })
                continue

            u = nodes.get(str(edge.get("source", "")))
            v = nodes.get(str(edge.get("target", "")))
            lat_u = u.get("lat", 28.6139) if u else 28.6139
            lon_u = u.get("lon", 77.2090) if u else 77.2090
            el_u = u.get("elevation_m", 210.0) if u else 210.0
            el_v = v.get("elevation_m", 210.0) if v else 210.0
            mean_elevation = (el_u + el_v) / 2.0

            river_check = DisasterPhysicsEngine.calculateRiverProximityMeters(lat_u, lon_u)
            is_bridge = bool(
                edge.get("is_bridge") or
                edge.get("type") in ("bridge_deck", "flyover") or
                edge.get("highway_type") == "bridge"
            )

            hazard_triggered = False
            damage_state = "none"
            damage_type = "none"
            current_speed = edge.get("speed_limit", 50)

            # 1. Hydrological Hazards (Flood, Rain, Water)
            if any(k in hazard_key for k in ("flood", "rain", "water")):
                river_bonus = (1.0 - (river_check["minDistanceMeters"] / 3500.0)) * 0.35 if river_check["minDistanceMeters"] < 3500 else 0.0
                terrain_dep = max(0.0, min(1.0, (300.0 - mean_elevation) / 180.0))
                lanes = edge.get("lanes", 2)
                lane_bonus = 0.08 if lanes >= 4 else 0.0
                vulnerability = norm_intensity * 0.70 + river_bonus * 0.20 + terrain_dep * 0.15 - lane_bonus

                if vulnerability >= (0.42 + (1.0 - norm_intensity) * 0.35) and not is_bridge:
                    hazard_triggered = True
                    damage_state = "flooded"
                    damage_type = "water_intrusion"
                    stats["arterialsFlooded"] += 1
                    current_speed = max(5, round(current_speed * 0.2))

            # 2. Seismic Hazards
            elif any(k in hazard_key for k in ("earthquake", "seismic")):
                road_age = max(1, 2026 - edge.get("construction_year", 2012))
                fatigue = min(0.25, road_age * 0.01)
                bridge_amp = 0.25 if is_bridge else 0.0
                vulnerability = norm_intensity * 0.70 + fatigue * 0.20 + bridge_amp + (pga_ground_motion * 0.1)

                if vulnerability >= (0.40 + (1.0 - norm_intensity) * 0.35):
                    hazard_triggered = True
                    damage_state = "collapsed" if is_bridge else "subsided"
                    damage_type = "structural_collapse" if is_bridge else "cracking"
                    if is_bridge:
                        stats["bridgesDamaged"] += 1
                    if damage_state == "collapsed":
                        stats["collapsesDetected"] += 1
                    current_speed = 5

            # 3. Cyclone
            elif any(k in hazard_key for k in ("cyclon", "wind", "storm")):
                wind_vuln = norm_intensity * 0.8 + (0.2 if is_bridge else 0.0)
                if wind_vuln >= (0.50 + (1.0 - norm_intensity) * 0.3):
                    hazard_triggered = True
                    damage_state = "collapsed" if is_bridge else "obstructed"
                    damage_type = "wind_shear"
                    if is_bridge:
                        stats["bridgesDamaged"] += 1
                    current_speed = 10

            # 4. Landslide
            elif "landslide" in hazard_key:
                length_m = max(15.0, edge.get("length_meters", 100.0))
                slope_pct = abs(el_u - el_v) / length_m * 100.0
                vulnerability = norm_intensity * 0.75 + (slope_pct / 30.0) * 0.25
                if vulnerability >= (0.45 + (1.0 - norm_intensity) * 0.35):
                    hazard_triggered = True
                    damage_state = "obstructed"
                    damage_type = "debris_flow"
                    current_speed = 5

            # 5. Heatwave
            else:
                vulnerability = norm_intensity * 0.75
                if vulnerability >= (0.48 + (1.0 - norm_intensity) * 0.3):
                    hazard_triggered = True
                    damage_state = "obstructed"
                    damage_type = "thermal_rutting"
                    current_speed = 15

            new_rci = edge.get("rci", 85)
            new_fail_prob = edge.get("failure_probability", 0.04)

            if hazard_triggered:
                affected_road_ids.append(edge_id)
                rci_drop = round(new_rci * (0.35 + 0.4 * norm_intensity))
                new_rci = max(5, new_rci - rci_drop)
                new_fail_prob = min(0.99, round(0.45 + norm_intensity * 0.54, 2))
                stats["totalRciDrop"] += rci_drop
            else:
                new_fail_prob = min(0.08, new_fail_prob)
                new_rci = max(82, new_rci)

            sim_edge = dict(edge)
            sim_edge["rci"] = new_rci
            sim_edge["failure_probability"] = new_fail_prob
            sim_edge["damage_state"] = damage_state
            sim_edge["damage_type"] = damage_type
            sim_edge["current_speed_kmh"] = current_speed
            simulated_edges.append(sim_edge)

            updates.append({
                "id": edge_id,
                "failure_probability": new_fail_prob,
                "damage_type": damage_type,
                "damage_state": damage_state,
                "rci": new_rci,
                "current_speed_kmh": current_speed,
                "is_affected": hazard_triggered
            })

        return {
            "batchIndex": batch_index,
            "simulatedEdges": simulated_edges,
            "updates": updates,
            "affectedRoadIds": affected_road_ids,
            "batchStats": stats
        }

    @classmethod
    def create_and_enqueue_job(
        cls,
        city_id: str,
        hazard: str,
        intensity: str,
        intensity_value: float,
        target_road_ids: Optional[List[str]] = None,
        simulation_seed: int = 42
    ) -> Dict[str, Any]:
        snapshot = CitySnapshotService.get_snapshot(city_id)
        if not snapshot:
            snapshot = CitySnapshotService.build_and_persist_snapshot(city_id)

        pad_seq = f"{cls._job_counter:04d}"
        cls._job_counter += 1
        job_id = f"sim_{city_id}_{int(time.time()*1000)}_{pad_seq}"

        edges = snapshot["edges"]
        edge_batches = cls.partition_edges(edges)
        total_batches = len(edge_batches)

        child_tasks = [
            {
                "task_id": f"{job_id}_batch_{idx+1:04d}",
                "job_id": job_id,
                "batch_index": idx,
                "road_ids": [str(e.get("id")) for e in batch],
                "status": "QUEUED",
                "retry_count": 0
            }
            for idx, batch in enumerate(edge_batches)
        ]

        job = {
            "job_id": job_id,
            "city_id": city_id,
            "city_name": snapshot.get("city_name", city_id),
            "city_snapshot_version": snapshot.get("version", "4.0.0-snapshot"),
            "model_version": "v3.0-goated-parallel",
            "hazard": hazard,
            "intensity": intensity,
            "intensity_value": intensity_value,
            "simulation_seed": simulation_seed,
            "status": "QUEUED",
            "total_batches": total_batches,
            "completed_batches": 0,
            "failed_batches": 0,
            "retry_count": 0,
            "active_workers": 0,
            "start_time": int(time.time() * 1000),
            "tasks": child_tasks,
            "result": None,
            "error": None
        }

        cls._jobs[job_id] = job

        # Execute in background thread pool executor
        import threading
        t = threading.Thread(
            target=cls._process_job_queue,
            args=(job, edge_batches, snapshot, target_road_ids),
            daemon=True
        )
        t.start()

        return job

    @classmethod
    def _process_job_queue(
        cls,
        job: Dict[str, Any],
        batches: List[List[Dict[str, Any]]],
        snapshot: Dict[str, Any],
        target_road_ids: Optional[List[str]] = None
    ) -> None:
        pipeline_start_time = time.time()
        job["status"] = "PROCESSING"
        total_batches = len(batches)
        batch_results: List[Optional[Dict[str, Any]]] = [None] * total_batches

        hazard_key = str(job["hazard"]).lower().replace(" ", "").replace("_", "")
        norm_intensity = job["intensity_value"] / 10.0 if job["intensity_value"] > 1.0 else job["intensity_value"]
        target_set = set(target_road_ids) if target_road_ids else None

        env_telemetry = {
            "rainfall_mm": 45.0 + norm_intensity * 60 if "flood" in hazard_key else 0.0,
            "temperature_celsius": 31.0,
            "pressure_hpa": 1009.5,
            "wind_speed_kmh": 80.0 + norm_intensity * 120 if "cyclon" in hazard_key else 18.0,
            "humidity_percent": 65,
            "soil_moisture_index": 0.35,
            "ground_subsidence_mm_yr": -2.5,
            "ndvi_index": 0.42,
            "flood_extent_sq_m": 125000 * norm_intensity if "flood" in hazard_key else 0,
            "source_verification": "SIMULATION_WORKER_POOL_PHASED_PIPELINE",
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        }

        geo_intel = DisasterPhysicsEngine.assessHazardApplicability(job["city_id"], hazard_key)
        if not geo_intel.get("applicable", True):
            elapsed_ms = round((time.time() - pipeline_start_time) * 1000)
            job["status"] = "COMPLETED"
            job["completion_time"] = int(time.time() * 1000)
            job["result"] = {
                "disaster_type": hazard_key,
                "hazard": str(job["hazard"]),
                "intensity": job["intensity"],
                "intensity_value": job["intensity_value"],
                "affected_nodes": 0,
                "affected_edges": 0,
                "percentage_network_lost": 0.0,
                "resilience_score": 100.0,
                "estimated_recovery_time": 0,
                "giant_component_pct": 100.0,
                "reachability_pct": 100.0,
                "sim_entry": {"hazard": str(job["hazard"]), "intensity": job["intensity_value"], "gcc": 100, "reach": 100, "ts": int(time.time()*1000)},
                "recovery_plan": None,
                "structural_stats": {
                    "total_edges_assessed": len(snapshot["edges"]),
                    "bridges_damaged": 0,
                    "arterials_flooded": 0,
                    "collapses_detected": 0,
                    "average_network_rci_drop": 0
                },
                "geo_intelligence": geo_intel,
                "cascade_analysis": {
                    "hazard": str(job["hazard"]),
                    "cascade_chain": [],
                    "ai_scientific_explanation": geo_intel.get("reasoning", ""),
                    "hazard_applicability_explanation": geo_intel.get("reasoning", ""),
                    "hospital_isolation_report": {
                        "total_hospitals": 0,
                        "isolated_hospitals": 0,
                        "response_delay_minutes": 0,
                        "explanation": "Hazard is not physically applicable to this municipality."
                    },
                    "recovery_priority_explanation": "No recovery action required.",
                    "source_attribution": ["DisasterPhysicsEngine Geodetic Assessment"]
                },
                "edge_updates": [],
                "summary": f"⚠️ HAZARD NOT APPLICABLE: {geo_intel.get('reasoning')}",
                "execution_meta": {
                    "batch_size": ROAD_BATCH_SIZE,
                    "total_batches": 0,
                    "worker_count": MAX_SIMULATION_WORKERS,
                    "total_roads": len(snapshot["edges"]),
                    "phase_timings_ms": {
                        "phase_a_hazard_batches": 0,
                        "phase_b_merge": 0,
                        "phase_c_cascade": 0,
                        "phase_d_metrics": 0,
                        "total_pipeline": elapsed_ms
                    }
                }
            }
            return

        # Phase A: Parallel Execution across worker pool
        phase_a_start = time.time()
        worker_count = min(MAX_SIMULATION_WORKERS, total_batches)
        job["active_workers"] = worker_count

        with ThreadPoolExecutor(max_workers=worker_count) as executor:
            future_to_idx = {
                executor.submit(
                    cls.process_batch_phase_a,
                    idx,
                    batch_edges,
                    snapshot["nodes"],
                    hazard_key,
                    norm_intensity,
                    env_telemetry,
                    target_set
                ): idx
                for idx, batch_edges in enumerate(batches)
            }
            for future in as_completed(future_to_idx):
                idx = future_to_idx[future]
                child_task = job["tasks"][idx]
                try:
                    res = future.result()
                    batch_results[idx] = res
                    child_task["status"] = "COMPLETED"
                    job["completed_batches"] += 1
                except Exception as e:
                    child_task["retry_count"] += 1
                    job["retry_count"] += 1
                    try:
                        res = cls.process_batch_phase_a(
                            idx, batches[idx], snapshot["nodes"], hazard_key, norm_intensity, env_telemetry, target_set
                        )
                        batch_results[idx] = res
                        child_task["status"] = "COMPLETED"
                        job["completed_batches"] += 1
                    except Exception as fatal_e:
                        child_task["status"] = "FAILED"
                        child_task["error"] = str(fatal_e)
                        job["failed_batches"] += 1

        job["active_workers"] = 0
        phase_a_time_ms = round((time.time() - phase_a_start) * 1000)

        # Phase B: Deterministic Merge
        job["status"] = "AGGREGATING"
        phase_b_start = time.time()
        simulated_edges: List[Dict[str, Any]] = []
        edge_updates: List[Dict[str, Any]] = []
        all_affected_road_ids: List[str] = []

        total_bridges_damaged = 0
        total_arterials_flooded = 0
        total_collapses_detected = 0
        sum_rci_drop = 0

        for res in batch_results:
            if not res: continue
            simulated_edges.extend(res["simulatedEdges"])
            for upd in res["updates"]:
                edge_updates.append({
                    "id": upd["id"],
                    "failure_probability": upd["failure_probability"],
                    "damage_type": upd["damage_type"],
                    "rci": upd["rci"],
                    "damage_state": upd["damage_state"]
                })
            all_affected_road_ids.extend(res["affectedRoadIds"])
            stats = res["batchStats"]
            total_bridges_damaged += stats["bridgesDamaged"]
            total_arterials_flooded += stats["arterialsFlooded"]
            total_collapses_detected += stats["collapsesDetected"]
            sum_rci_drop += stats["totalRciDrop"]

        affected_count = len(all_affected_road_ids)
        avg_rci_drop = round(sum_rci_drop / affected_count) if affected_count > 0 else 0
        phase_b_time_ms = round((time.time() - phase_b_start) * 1000)

        # Phase C: Graph-Level Cascade
        phase_c_start = time.time()
        connectivity = GraphAnalyticsEngine.analyzeConnectivity(snapshot["nodes"], simulated_edges)

        total_nodes = max(1, len(snapshot["nodes"]))
        total_edges = max(1, len(snapshot["edges"]))
        pct_lost = round((affected_count / total_edges * 100.0), 1)
        affected_nodes = round(total_nodes * (affected_count / total_edges) * 0.85)

        gcc = max(5.0, min(100.0, round(100.0 - connectivity["fragmentationRatio"])))
        reach = max(5.0, min(100.0, round(100.0 - pct_lost * 1.4)))

        city_geo_profile = None
        muni = MUNICIPAL_BOUNDARIES.get(job["city_id"])
        if muni:
            try:
                city_geo_profile = GeographicIntelligenceEngine.buildGeographicProfile(
                    job["city_id"], muni.name, muni.center_lat, muni.center_lon,
                    muni.average_elevation_meters or 50.0, muni.state or "India",
                    muni.major_rivers or [], muni.area_sq_km or 200.0
                )
            except Exception:
                city_geo_profile = None

        cascade_analysis = CascadeSimulationEngine.generateCascadeAnalysis(
            str(job["hazard"]),
            norm_intensity,
            job["city_name"],
            total_edges,
            total_nodes,
            city_geo_profile
        )
        phase_c_time_ms = round((time.time() - phase_c_start) * 1000)

        # Phase D: Metrics & Recovery (baseline untouched)
        phase_d_start = time.time()
        res_score = round(max(5.0, min(100.0, 100.0 - pct_lost * 1.35)), 1)
        recovery_plan = RecoveryRecommendationEngine.generateRecoveryPlan(snapshot["nodes"], simulated_edges, all_affected_road_ids)
        recovery_time = round(recovery_plan["summary"]["estimated_completion_days"] * 24)

        sim_entry = {
            "hazard": str(job["hazard"]),
            "intensity": job["intensity_value"],
            "gcc": gcc,
            "reach": reach,
            "ts": int(time.time() * 1000)
        }

        phase_d_time_ms = round((time.time() - phase_d_start) * 1000)
        total_pipeline_time_ms = round((time.time() - pipeline_start_time) * 1000)

        summary = (
            f"{job['hazard']} ({job['intensity']} / {norm_intensity*100:.0f}%) on {job['city_name']}: "
            f"Simulation Worker Pool processed {total_batches} batches (batch size: {ROAD_BATCH_SIZE}) "
            f"across {worker_count} workers in {total_pipeline_time_ms}ms. "
            f"Impacted {affected_count}/{total_edges} corridors ({pct_lost}% capacity drop). "
            f"Giant Component: {gcc}%. Resilience: {res_score}/100. Recovery: ~{recovery_time}h. "
            f"Est. Budget: ₹{recovery_plan['summary']['total_estimated_cost_inr'] / 1e7:.2f} Cr."
        )

        job["result"] = {
            "job_id": job["job_id"],
            "city_id": job["city_id"],
            "city_name": job["city_name"],
            "disaster_type": hazard_key,
            "hazard": str(job["hazard"]),
            "intensity": job["intensity"],
            "intensity_value": job["intensity_value"],
            "affected_nodes": affected_nodes,
            "affected_edges": affected_count,
            "percentage_network_lost": pct_lost,
            "resilience_score": res_score,
            "estimated_recovery_time": recovery_time,
            "giant_component_pct": gcc,
            "reachability_pct": reach,
            "sim_entry": sim_entry,
            "recovery_plan": recovery_plan,
            "structural_stats": {
                "total_edges_assessed": total_edges,
                "bridges_damaged": total_bridges_damaged,
                "arterials_flooded": total_arterials_flooded,
                "collapses_detected": total_collapses_detected,
                "average_network_rci_drop": avg_rci_drop
            },
            "geo_intelligence": geo_intel,
            "cascade_analysis": cascade_analysis,
            "edge_updates": edge_updates,
            "summary": summary,
            "execution_meta": {
                "batch_size": ROAD_BATCH_SIZE,
                "total_batches": total_batches,
                "worker_count": worker_count,
                "total_roads": total_edges,
                "retry_count": job["retry_count"],
                "phase_timings_ms": {
                    "phase_a_hazard_batches": phase_a_time_ms,
                    "phase_b_merge": phase_b_time_ms,
                    "phase_c_cascade": phase_c_time_ms,
                    "phase_d_metrics": phase_d_time_ms,
                    "total_pipeline": total_pipeline_time_ms
                }
            }
        }

        job["status"] = "COMPLETED"
        job["completion_time"] = int(time.time() * 1000)
        log.info(f"[SimulationJobManager] Job {job['job_id']} COMPLETED: {summary}")
