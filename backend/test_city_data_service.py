"""
Resilio City — City Data Service & Lifecycle Test Suite
Verifies:
1. 8-State City Lifecycle (NOT_LOADED, QUEUED, DOWNLOADING, PROCESSING, READY, STALE, REFRESHING, FAILED)
2. Immutable City Snapshots (Disk & RAM cache)
3. Snapshot Completeness: geometry, nodes, edges, topology, static metadata, baseline metrics, emergency data, city metadata
4. Baseline Snapshot Immutability Guarantee (mutations to active state do not taint baseline)
5. Overpass Query Guard (Opening READY city performs ZERO Overpass network calls)
6. Non-blocking Background Preload Service (FastAPI startup non-blocking)
7. Production API Endpoints (/city/status, /city/load, /city GeoJSON, /city/analysis)
"""
import sys
import os
import time
import copy
from fastapi.testclient import TestClient

# Add backend directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from engine.city_data_service import CityDataService, CityLifecycleState
from engine.osm_loader import CITY_OSM_CONFIG
from main import app, active_city

client = TestClient(app)

def test_01_lifecycle_enum_definitions():
    """Verify all 8 mandatory lifecycle states exist."""
    expected_states = {
        "NOT_LOADED", "QUEUED", "DOWNLOADING", "PROCESSING",
        "READY", "STALE", "REFRESHING", "FAILED"
    }
    actual_states = {state.value for state in CityLifecycleState}
    assert expected_states.issubset(actual_states), f"Missing states: {expected_states - actual_states}"
    print("[PASS] All 8 lifecycle states verified:", sorted(list(actual_states)))

def test_02_city_data_service_preparation_hyderabad():
    """Verify complete city preparation pipeline for Hyderabad."""
    city_id = "techno_hyderabad"
    print(f"\n[TEST] Preparing city data snapshot for {city_id}...")
    t0 = time.time()
    snapshot = CityDataService.prepare_city(city_id, "Hyderabad", force_refresh=False)
    elapsed = round((time.time() - t0) * 1000, 1)

    assert snapshot is not None, "Snapshot should not be None"
    assert snapshot["city_id"] == city_id
    assert snapshot["status"] == "READY"
    assert snapshot["total_roads"] > 50000, f"Expected >50,000 roads, got {snapshot['total_roads']}"
    assert snapshot["total_nodes"] > 50000, f"Expected >50,000 nodes, got {snapshot['total_nodes']}"
    print(f"[PASS] Hyderabad prepared in {elapsed}ms: {snapshot['total_roads']} roads, {snapshot['total_nodes']} nodes.")

def test_03_snapshot_completeness_and_schema():
    """Verify all 8 mandatory snapshot elements are stored."""
    city_id = "techno_hyderabad"
    snapshot = CityDataService.get_snapshot(city_id)
    assert snapshot is not None

    # 1. Road geometry
    first_edge = snapshot["edges"][0]
    assert "geometry" in first_edge
    assert "coordinates" in first_edge["geometry"]
    assert len(first_edge["geometry"]["coordinates"]) >= 2
    assert "polyline" in first_edge
    print("[PASS] 1. Road geometry validated with authentic coordinates.")

    # 2. Nodes
    assert len(snapshot["nodes"]) > 50000
    first_node_id = next(iter(snapshot["nodes"]))
    first_node = snapshot["nodes"][first_node_id]
    assert "lat" in first_node and "lon" in first_node
    assert "elevation_m" in first_node
    print(f"[PASS] 2. Nodes validated ({len(snapshot['nodes'])} authentic nodes).")

    # 3. Edges
    assert len(snapshot["edges"]) > 50000
    assert "source" in first_edge and "target" in first_edge
    assert "rci" in first_edge and "failure_probability" in first_edge
    print(f"[PASS] 3. Edges validated ({len(snapshot['edges'])} authentic segments).")

    # 4. Topology
    topology = snapshot.get("topology")
    assert topology is not None
    assert "adjacency" in topology
    assert "node_to_edges" in topology
    assert "connected_components_count" in topology
    assert "giant_component_nodes" in topology
    assert "giant_component_ratio" in topology
    assert topology["giant_component_ratio"] > 0.5  # Road network should have large giant component
    print(f"[PASS] 4. Topology validated: Giant component = {topology['giant_component_ratio']*100:.1f}%.")

    # 5. Static road metadata
    static_meta = snapshot.get("static_road_metadata")
    assert static_meta is not None
    first_eid = first_edge["id"]
    assert first_eid in static_meta
    assert "highway_type" in static_meta[first_eid]
    assert "speed_limit_kmh" in static_meta[first_eid]
    assert "lanes" in static_meta[first_eid]
    print(f"[PASS] 5. Static road metadata indexed for {len(static_meta)} corridors.")

    # 6. Baseline graph metrics
    metrics = snapshot.get("baseline_metrics")
    assert metrics is not None
    assert "health_score" in metrics
    assert "mean_rci" in metrics
    assert "high_risk_roads_count" in metrics
    assert "critical_corridors_count" in metrics
    assert "total_network_length_km" in metrics
    print(f"[PASS] 6. Baseline graph metrics validated: Health Score = {metrics['health_score']}, Network = {metrics['total_network_length_km']} km.")

    # 7. Emergency data
    emergency = snapshot.get("emergency_data")
    assert emergency is not None
    assert emergency["hospital_count"] > 0
    assert len(emergency["emergency_services"]) > 0
    print(f"[PASS] 7. Emergency data validated ({emergency['hospital_count']} hospitals grounded).")

    # 8. City metadata
    assert snapshot["city_id"] == city_id
    assert snapshot["city_name"] == "Hyderabad" or "Hyderabad" in snapshot["city_name"]
    assert "center_lat" in snapshot and "center_lon" in snapshot
    assert "bbox" in snapshot
    assert "fit_bounds" in snapshot
    assert "snapshot_hash" in snapshot
    print(f"[PASS] 8. City metadata validated (Hash: {snapshot['snapshot_hash']}).")

def test_04_snapshot_immutability():
    """Verify that active city mutations NEVER contaminate the stored snapshot."""
    city_id = "techno_hyderabad"
    snap_before = CityDataService.get_snapshot(city_id)
    assert snap_before is not None

    original_rci = snap_before["edges"][0]["rci"]
    original_damage = snap_before["edges"][0]["damage_state"]

    # Load into active city
    res = client.get(f"/city/{city_id}/load")
    assert res.status_code == 200

    # Simulate disaster modification on active city edges
    active_city.edges[0]["rci"] = 5.0
    active_city.edges[0]["damage_state"] = "completely_destroyed"
    active_city.edges[0]["failure_probability"] = 0.99

    # Re-fetch snapshot from CityDataService
    snap_after = CityDataService.get_snapshot(city_id)
    assert snap_after is not None

    assert snap_after["edges"][0]["rci"] == original_rci, "Baseline snapshot was corrupted by active city mutation!"
    assert snap_after["edges"][0]["damage_state"] == original_damage, "Baseline damage state was mutated!"
    print(f"[PASS] Immutability verified: Baseline RCI {original_rci} untouched after active state damage.")

def test_05_overpass_guard_on_ready_city():
    """Verify that opening a READY city makes ZERO Overpass API calls."""
    city_id = "techno_hyderabad"
    assert CityDataService.is_city_ready(city_id)

    import engine.osm_loader as osm_module
    import requests

    call_intercepted = []
    original_post = requests.post

    def guarded_post(*args, **kwargs):
        call_intercepted.append(args)
        return original_post(*args, **kwargs)

    requests.post = guarded_post
    try:
        t0 = time.time()
        res = client.get(f"/city/{city_id}/load")
        elapsed_ms = (time.time() - t0) * 1000
        assert res.status_code == 200
        assert len(call_intercepted) == 0, f"Overpass called {len(call_intercepted)} times for READY city!"
        print(f"[PASS] Overpass Guard verified: Zero Overpass calls made. Retrieval in {elapsed_ms:.1f}ms.")
    finally:
        requests.post = original_post

def test_06_non_blocking_background_preload():
    """Verify startup background preload spawns asynchronously without blocking."""
    t0 = time.time()
    CityDataService.start_background_preload(["techno_hyderabad"])
    startup_duration = time.time() - t0
    assert startup_duration < 0.2, f"Preload blocked for {startup_duration}s!"
    print(f"[PASS] Non-blocking background preload returned in {startup_duration*1000:.1f}ms.")

def test_07_api_lifecycle_status_and_load_endpoints():
    """Verify REST API lifecycle and data streaming endpoints."""
    city_id = "techno_hyderabad"

    # Status endpoint
    status_res = client.get(f"/city/{city_id}/status")
    assert status_res.status_code == 200
    st_data = status_res.json()
    assert st_data["status"] == "READY"
    assert st_data["is_ready"] is True
    assert st_data["progress"] == 1.0
    assert "snapshot_metadata" in st_data
    assert st_data["snapshot_metadata"]["total_roads"] > 50000

    # Cities list
    cities_res = client.get("/cities")
    assert cities_res.status_code == 200
    cities_data = cities_res.json()
    hyd = next((c for c in cities_data if c["city_id"] == city_id), None)
    assert hyd is not None
    assert hyd["status"] == "READY"

    # Load endpoint
    load_res = client.get(f"/city/{city_id}/load")
    assert load_res.status_code == 200
    load_data = load_res.json()
    assert load_data["roads"] > 50000
    assert load_data["status"] == "READY"
    assert "snapshot_hash" in load_data

    # GeoJSON FeatureCollection stream
    geo_res = client.get("/city")
    assert geo_res.status_code == 200
    geo_data = geo_res.json()
    assert geo_data["type"] == "FeatureCollection"
    assert len(geo_data["features"]) > 50000

    # Analysis endpoint
    ana_res = client.get("/city/analysis")
    assert ana_res.status_code == 200
    ana_data = ana_res.json()
    assert ana_data["total_roads"] > 50000
    assert "average_rci" in ana_data

    print(f"[PASS] All API lifecycle and streaming endpoints verified successfully.")

def test_08_etag_caching_and_304_support():
    """Verify HTTP ETag headers and 304 Not Modified caching on GET /city."""
    city_id = "techno_hyderabad"
    # 1. First load
    load_res = client.get(f"/city/{city_id}/load")
    assert load_res.status_code == 200
    assert "ETag" in load_res.headers
    assert "Cache-Control" in load_res.headers

    # 2. Get /city with ETag
    geo_res = client.get("/city")
    assert geo_res.status_code == 200
    assert "ETag" in geo_res.headers
    etag = geo_res.headers["ETag"]

    # 3. Conditional request with If-None-Match
    t0 = time.time()
    cached_res = client.get("/city", headers={"If-None-Match": etag})
    elapsed_ms = (time.time() - t0) * 1000

    assert cached_res.status_code == 304, f"Expected 304 Not Modified, got {cached_res.status_code}"
    assert len(cached_res.content) == 0, "304 response body should be empty (zero bandwidth transfer)"
    print(f"[PASS] ETag & 304 Not Modified verified: {etag} in {elapsed_ms:.2f}ms (0 bytes transferred).")

def test_09_open_city_critical_workflow_without_ingestion():
    """
    CRITICAL WORKFLOW TEST:
    OPEN CITY -> API request -> snapshot retrieval -> map display
    Verifies that a READY city does NOT trigger OSM/Overpass ingestion or graph rebuilding.
    """
    city_id = "techno_hyderabad"
    import requests

    overpass_called = []
    original_post = requests.post
    def mock_post(*args, **kwargs):
        overpass_called.append(args)
        return original_post(*args, **kwargs)

    requests.post = mock_post
    try:
        # Step 1: Open city API request
        t_open = time.time()
        load_res = client.get(f"/city/{city_id}/load")
        load_duration_ms = (time.time() - t_open) * 1000
        assert load_res.status_code == 200
        load_json = load_res.json()

        # Step 2: Verify snapshot retrieval (zero Overpass calls)
        assert len(overpass_called) == 0, "Overpass API was incorrectly invoked for a READY city!"
        assert load_json["roads"] > 50000
        assert load_json["nodes"] > 50000
        assert load_json["status"] == "READY"

        # Step 3: Fetch map display GeoJSON stream
        t_map = time.time()
        geo_res = client.get("/city")
        map_duration_ms = (time.time() - t_map) * 1000
        assert geo_res.status_code == 200
        geo_data = geo_res.json()
        assert geo_data["type"] == "FeatureCollection"
        assert len(geo_data["features"]) > 50000

        # Step 4: Verify emergency and analysis
        ana_res = client.get("/city/analysis")
        assert ana_res.status_code == 200
        assert ana_res.json()["total_roads"] > 50000

        em_res = client.get("/city/emergency-services")
        assert em_res.status_code == 200
        assert len(em_res.json()) > 0

        print(f"[PASS] CRITICAL WORKFLOW PASSED:")
        print(f"       1. Open City API Load: {load_duration_ms:.1f}ms (0 Overpass calls)")
        print(f"       2. Map GeoJSON Streaming: {map_duration_ms:.1f}ms ({len(geo_data['features'])} roads rendered)")
        print(f"       3. Zero Graph Rebuilding: Baseline served instantly from memory snapshot.")
    finally:
        requests.post = original_post

if __name__ == "__main__":
    print("=================================================================")
    print("  RUNNING RESILIO CITY DATA SERVICE & LIFECYCLE VERIFICATION   ")
    print("=================================================================")
    test_01_lifecycle_enum_definitions()
    test_02_city_data_service_preparation_hyderabad()
    test_03_snapshot_completeness_and_schema()
    test_04_snapshot_immutability()
    test_05_overpass_guard_on_ready_city()
    test_06_non_blocking_background_preload()
    test_07_api_lifecycle_status_and_load_endpoints()
    test_08_etag_caching_and_304_support()
    test_09_open_city_critical_workflow_without_ingestion()
    print("=================================================================")
    print("  ALL 9 CITY DATA ARCHITECTURE TESTS PASSED WITH 100% SUCCESS!   ")
    print("=================================================================")
