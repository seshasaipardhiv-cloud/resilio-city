import os from 'os';
import v8 from 'v8';

/**
 * Stage 1C: Runtime Memory Budget Manager
 * 
 * Provides centralized, environment-aware memory controls for containerized
 * environments (e.g. Render 512MB-2GB instances) and local development.
 */
export class MemoryBudgetManager {
  // Configurable limits via environment variables with safe defaults
  public static readonly MAX_ACTIVE_LARGE_CITY_GRAPHS = Math.max(
    1,
    Number(process.env.MAX_ACTIVE_LARGE_CITY_GRAPHS) || 1
  );

  public static readonly MAX_SIMULATION_CACHE_MB = Math.max(
    32,
    Number(process.env.MAX_SIMULATION_CACHE_MB) || 64
  );

  public static readonly MAX_RESULT_CACHE_ENTRIES = Math.max(
    1,
    Number(process.env.MAX_RESULT_CACHE_ENTRIES) || 2
  );

  public static readonly MAX_CONCURRENT_LARGE_SIMULATIONS = Math.max(
    1,
    Number(process.env.MAX_SIMULATION_CONCURRENCY) || 1
  );

  public static readonly MAX_JOB_HISTORY = Math.max(
    3,
    Number(process.env.MAX_JOB_HISTORY) || 5
  );

  /**
   * Derive safe worker concurrency from available memory budget rather than CPU count alone.
   * On Render's 512MB starter tier, prevents worker explosion.
   */
  public static getSafeWorkerConcurrency(totalRoads?: number): number {
    const configuredWorkers = Number(process.env.MAX_SIMULATION_WORKERS);
    if (configuredWorkers && configuredWorkers > 0) {
      return Math.min(16, configuredWorkers);
    }

    const freeMemMb = os.freemem() / (1024 * 1024);
    const heapStats = v8.getHeapStatistics();
    const heapAvailableMb = (heapStats.heap_size_limit - heapStats.used_heap_size) / (1024 * 1024);

    const limitingMb = Math.min(freeMemMb, heapAvailableMb);

    // Each worker batch operates on up to 10 roads, consuming transient object allocations
    if (limitingMb < 256) {
      return 2;
    } else if (limitingMb < 512) {
      return 4;
    } else if (limitingMb < 1024) {
      return 6;
    } else {
      return Math.min(8, os.cpus().length || 4);
    }
  }

  /**
   * Detects if runtime memory pressure exceeds 80% of current V8 heap limit.
   */
  public static isMemoryUnderPressure(): boolean {
    const heapStats = v8.getHeapStatistics();
    const usageRatio = heapStats.used_heap_size / heapStats.heap_size_limit;
    return usageRatio > 0.80;
  }

  /**
   * Safe garbage collection invocation if node was started with --expose-gc.
   */
  public static triggerGarbageCollection(): boolean {
    if (typeof (global as any).gc === 'function') {
      try {
        (global as any).gc();
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  /**
   * Comprehensive memory telemetry snapshot.
   */
  public static getRuntimeMemoryProfile(): {
    rss_mb: number;
    heap_used_mb: number;
    heap_total_mb: number;
    heap_limit_mb: number;
    external_mb: number;
    array_buffers_mb: number;
    os_free_mb: number;
    os_total_mb: number;
    pressure_detected: boolean;
    safe_workers: number;
  } {
    const mem = process.memoryUsage();
    const heap = v8.getHeapStatistics();
    return {
      rss_mb: Math.round((mem.rss / 1024 / 1024) * 100) / 100,
      heap_used_mb: Math.round((mem.heapUsed / 1024 / 1024) * 100) / 100,
      heap_total_mb: Math.round((mem.heapTotal / 1024 / 1024) * 100) / 100,
      heap_limit_mb: Math.round((heap.heap_size_limit / 1024 / 1024) * 100) / 100,
      external_mb: Math.round((mem.external / 1024 / 1024) * 100) / 100,
      array_buffers_mb: Math.round((mem.arrayBuffers / 1024 / 1024) * 100) / 100,
      os_free_mb: Math.round((os.freemem() / 1024 / 1024) * 100) / 100,
      os_total_mb: Math.round((os.totalmem() / 1024 / 1024) * 100) / 100,
      pressure_detected: MemoryBudgetManager.isMemoryUnderPressure(),
      safe_workers: MemoryBudgetManager.getSafeWorkerConcurrency()
    };
  }
}
