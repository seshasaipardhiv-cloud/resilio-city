import { MemoryBudgetManager } from './memory_budget_manager.js';
import { DisplaySnapshotService } from './display_snapshot_service.js';

/**
 * Stage 1D: Heavy Job Resource Queue & Concurrency Arbiter
 *
 * Guarantees that heavy simulations (Earthquake, Flood, Cyclone, Multi-Hazard)
 * operate safely within container memory boundaries (e.g. Render 512MB-2GB).
 *
 * Enforces:
 * - MAX_LARGE_CITY_CONCURRENCY = 1 (or configured via MAX_LARGE_CITY_CONCURRENCY)
 * - Returns controlled QUEUED / WAITING_FOR_RESOURCES state when resource lock is unavailable
 * - Prevents dual concurrent heavy simulations from causing OOM crashes
 */

export interface SimulationResourceLease {
  acquired: boolean;
  state: 'ACTIVE' | 'WAITING_FOR_RESOURCES' | 'TIMED_OUT' | 'CANCELLED';
  message?: string;
  release: () => void;
}

interface QueuedSimulationRequest {
  id: string;
  cityId: string;
  isLarge: boolean;
  enqueuedAt: number;
  resolve: (lease: SimulationResourceLease) => void;
  timer: NodeJS.Timeout;
}

export class HeavySimulationResourceManager {
  public static readonly MAX_LARGE_CITY_CONCURRENCY = Math.max(
    1,
    Number(process.env.MAX_LARGE_CITY_CONCURRENCY) || 1
  );

  public static readonly LARGE_ROAD_COUNT_THRESHOLD = 25000;

  private static activeLargeCitySimulations = 0;
  private static activeSimulationCityId: string | null = null;
  private static activeLeases = new Set<string>();
  private static queue: QueuedSimulationRequest[] = [];
  private static leaseCounter = 1;

  /**
   * Determine if a simulation qualifies as "large" (consuming significant container memory)
   */
  public static isLargeSimulation(cityId: string, roadCount?: number): boolean {
    if (typeof roadCount === 'number' && roadCount >= HeavySimulationResourceManager.LARGE_ROAD_COUNT_THRESHOLD) {
      return true;
    }
    return DisplaySnapshotService.isLargeCity(cityId);
  }

  /**
   * Check if resource can be acquired immediately without waiting
   */
  public static canAcquireImmediately(cityId: string, isLarge: boolean): boolean {
    if (MemoryBudgetManager.isMemoryUnderPressure()) {
      return false;
    }
    if (isLarge && HeavySimulationResourceManager.activeLargeCitySimulations >= HeavySimulationResourceManager.MAX_LARGE_CITY_CONCURRENCY) {
      return false;
    }
    return true;
  }

  /**
   * Acquire execution lease for a simulation.
   * If large concurrency limit is reached, either waits in queue or returns WAITING_FOR_RESOURCES.
   */
  public static async acquireResource(
    cityId: string,
    isLarge: boolean,
    options: { waitForResource?: boolean; timeoutMs?: number } = {}
  ): Promise<SimulationResourceLease> {
    const leaseId = `lease_${cityId}_${Date.now()}_${HeavySimulationResourceManager.leaseCounter++}`;
    const waitForResource = options.waitForResource ?? true;
    const timeoutMs = options.timeoutMs ?? 120000; // 2 minute default queue timeout

    // Immediate acquisition path
    if (HeavySimulationResourceManager.canAcquireImmediately(cityId, isLarge)) {
      HeavySimulationResourceManager.grantLease(leaseId, cityId, isLarge);
      return {
        acquired: true,
        state: 'ACTIVE',
        message: 'Resource lock acquired immediately.',
        release: () => HeavySimulationResourceManager.releaseLease(leaseId, cityId, isLarge)
      };
    }

    // Controlled non-blocking rejection if caller does not wish to wait
    if (!waitForResource) {
      return {
        acquired: false,
        state: 'WAITING_FOR_RESOURCES',
        message: `Heavy simulation resources currently locked by active simulation for city '${HeavySimulationResourceManager.activeSimulationCityId}'. Max large concurrency: ${HeavySimulationResourceManager.MAX_LARGE_CITY_CONCURRENCY}.`,
        release: () => {}
      };
    }

    // Queued waiting path
    return new Promise<SimulationResourceLease>((resolve) => {
      console.log(`[HeavySimulationResourceManager] Simulation for city '${cityId}' entering queue (WAITING_FOR_RESOURCES). Queue depth: ${HeavySimulationResourceManager.queue.length + 1}.`);

      const timer = setTimeout(() => {
        // Remove from queue on timeout
        HeavySimulationResourceManager.queue = HeavySimulationResourceManager.queue.filter(q => q.id !== leaseId);
        resolve({
          acquired: false,
          state: 'TIMED_OUT',
          message: `Resource allocation timed out after ${timeoutMs}ms waiting for active simulation to release.`,
          release: () => {}
        });
      }, timeoutMs);

      HeavySimulationResourceManager.queue.push({
        id: leaseId,
        cityId,
        isLarge,
        enqueuedAt: Date.now(),
        resolve,
        timer
      });
    });
  }

  private static grantLease(leaseId: string, cityId: string, isLarge: boolean): void {
    HeavySimulationResourceManager.activeLeases.add(leaseId);
    if (isLarge) {
      HeavySimulationResourceManager.activeLargeCitySimulations++;
      HeavySimulationResourceManager.activeSimulationCityId = cityId;
    }
  }

  public static releaseLease(leaseId: string, cityId: string, isLarge: boolean): void {
    if (!HeavySimulationResourceManager.activeLeases.has(leaseId)) {
      return;
    }
    HeavySimulationResourceManager.activeLeases.delete(leaseId);

    if (isLarge) {
      HeavySimulationResourceManager.activeLargeCitySimulations = Math.max(
        0,
        HeavySimulationResourceManager.activeLargeCitySimulations - 1
      );
      if (HeavySimulationResourceManager.activeLargeCitySimulations === 0) {
        HeavySimulationResourceManager.activeSimulationCityId = null;
      }
    }

    // Trigger explicit GC after heavy simulation if available
    MemoryBudgetManager.triggerGarbageCollection();

    // Drain next queued request if any
    HeavySimulationResourceManager.processNextInQueue();
  }

  private static processNextInQueue(): void {
    if (HeavySimulationResourceManager.queue.length === 0) {
      return;
    }

    // Find next request that can be satisfied
    const nextIdx = HeavySimulationResourceManager.queue.findIndex(req =>
      HeavySimulationResourceManager.canAcquireImmediately(req.cityId, req.isLarge)
    );

    if (nextIdx >= 0) {
      const nextReq = HeavySimulationResourceManager.queue.splice(nextIdx, 1)[0]!;
      clearTimeout(nextReq.timer);

      HeavySimulationResourceManager.grantLease(nextReq.id, nextReq.cityId, nextReq.isLarge);
      console.log(`[HeavySimulationResourceManager] Dequeued simulation for '${nextReq.cityId}' after ${Date.now() - nextReq.enqueuedAt}ms wait.`);

      nextReq.resolve({
        acquired: true,
        state: 'ACTIVE',
        message: `Resource acquired after queuing for ${Date.now() - nextReq.enqueuedAt}ms.`,
        release: () => HeavySimulationResourceManager.releaseLease(nextReq.id, nextReq.cityId, nextReq.isLarge)
      });
    }
  }

  /**
   * Cancel and purge any queued simulations for a specific city on city switch
   */
  public static cancelCitySimulations(cityId: string): number {
    let cancelled = 0;
    const remaining: QueuedSimulationRequest[] = [];

    for (const req of HeavySimulationResourceManager.queue) {
      if (req.cityId === cityId) {
        clearTimeout(req.timer);
        req.resolve({
          acquired: false,
          state: 'CANCELLED',
          message: `Simulation cancelled due to city transition away from '${cityId}'.`,
          release: () => {}
        });
        cancelled++;
      } else {
        remaining.push(req);
      }
    }

    HeavySimulationResourceManager.queue = remaining;
    return cancelled;
  }

  /**
   * Get current resource telemetry
   */
  public static getTelemetry(): {
    active_large_simulations: number;
    max_large_concurrency: number;
    active_city: string | null;
    active_leases_count: number;
    queue_depth: number;
    memory_pressure: boolean;
  } {
    return {
      active_large_simulations: HeavySimulationResourceManager.activeLargeCitySimulations,
      max_large_concurrency: HeavySimulationResourceManager.MAX_LARGE_CITY_CONCURRENCY,
      active_city: HeavySimulationResourceManager.activeSimulationCityId,
      active_leases_count: HeavySimulationResourceManager.activeLeases.size,
      queue_depth: HeavySimulationResourceManager.queue.length,
      memory_pressure: MemoryBudgetManager.isMemoryUnderPressure()
    };
  }

  /**
   * Reset all locks (for testing and initialization)
   */
  public static reset(): void {
    for (const req of HeavySimulationResourceManager.queue) {
      clearTimeout(req.timer);
    }
    HeavySimulationResourceManager.queue = [];
    HeavySimulationResourceManager.activeLargeCitySimulations = 0;
    HeavySimulationResourceManager.activeSimulationCityId = null;
    HeavySimulationResourceManager.activeLeases.clear();
  }
}
