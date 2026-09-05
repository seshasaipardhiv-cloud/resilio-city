import time
from engine.simulation_job_manager import SimulationJobManager, ROAD_BATCH_SIZE, MAX_SIMULATION_WORKERS

def run_tests():
    print("=================================================================")
    print("  STAGE 3: PYTHON SIMULATION JOB MANAGER UNIT TEST SUITE         ")
    print("=================================================================")

    # Test 1: Partition 100 roads
    fake_100 = [{"id": f"e_{i}"} for i in range(100)]
    batches = SimulationJobManager.partition_edges(fake_100)
    assert len(batches) == 10, f"Expected 10 batches, got {len(batches)}"
    assert all(len(b) == 10 for b in batches)
    print("[PASS] Python 100 roads partitioned into 10 batches of 10.")

    # Test 2: Partition 500 roads
    fake_500 = [{"id": f"e_{i}"} for i in range(500)]
    batches_500 = SimulationJobManager.partition_edges(fake_500)
    assert len(batches_500) == 50
    assert all(len(b) == 10 for b in batches_500)
    print("[PASS] Python 500 roads partitioned into 50 batches of 10.")

    # Test 3: Partition 1000 roads
    fake_1000 = [{"id": f"e_{i}"} for i in range(1000)]
    batches_1000 = SimulationJobManager.partition_edges(fake_1000)
    assert len(batches_1000) == 100
    assert all(len(b) == 10 for b in batches_1000)
    print("[PASS] Python 1000 roads partitioned into 100 batches of 10.")

    # Test 4: Partition 2543 roads
    fake_2543 = [{"id": f"e_{i}"} for i in range(2543)]
    batches_2543 = SimulationJobManager.partition_edges(fake_2543)
    assert len(batches_2543) == 255
    assert all(len(b) == 10 for b in batches_2543[:254])
    assert len(batches_2543[254]) == 3
    print("[PASS] Python 2543 roads partitioned into 254 batches of 10 + 1 batch of 3.")

    # Test 5: End-to-end async job execution on Hyderabad
    print("\n[TEST 5] Enqueuing Python async simulation job on Hyderabad...")
    job = SimulationJobManager.create_and_enqueue_job(
        city_id="techno_hyderabad",
        hazard="Flood",
        intensity="medium",
        intensity_value=0.7,
        simulation_seed=42
    )
    assert job["job_id"].startswith("sim_techno_hyderabad_")
    print(f"  -> Job created: {job['job_id']} (Batches: {job['total_batches']}, Workers: {MAX_SIMULATION_WORKERS})")

    t0 = time.time()
    while job["status"] not in ("COMPLETED", "FAILED"):
        time.sleep(0.05)

    duration_ms = round((time.time() - t0) * 1000)
    assert job["status"] == "COMPLETED", f"Job failed: {job.get('error')}"
    assert job["result"] is not None
    print(f"  -> PASS: Job COMPLETED in {duration_ms}ms across {job['total_batches']} batches!")
    print(f"     Giant Component (GCC): {job['result']['giant_component_pct']}%")
    print(f"     Reachability: {job['result']['reachability_pct']}%")
    print(f"     Impacted: {job['result']['affected_edges']}/{job['result']['structural_stats']['total_edges_assessed']}")

    print("\n=================================================================")
    print("  ALL PYTHON STAGE 3 TESTS PASSED WITH 100% SUCCESS!             ")
    print("=================================================================")

if __name__ == "__main__":
    run_tests()
