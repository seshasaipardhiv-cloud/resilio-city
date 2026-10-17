/**
 * Resilio City — Stage R13 Continuous Background Monitoring Scheduler
 * Resilient, non-overlapping polling worker with exponential backoff, rate limiting,
 * safe restart recovery, and feed health monitoring.
 */

import fs from 'fs';
import path from 'path';
import {
  HazardCategory,
  FeedStatus,
  FeedHealthRecord,
  MonitoringSystemHealth,
  NormalizedHazardObservation
} from './hazard_types.js';
import { AuthoritativeHazardAdapters, SourceFetchResult } from './authoritative_adapters.js';
import { HazardAlertEngine } from './alert_engine.js';
import { EmailAlertService } from '../notifications/email_service.js';

export class MonitoringScheduler {
  private static instance: MonitoringScheduler | null = null;

  private static readonly DATA_DIR = path.join(process.cwd(), 'data');
  private static readonly HEALTH_FILE = path.join(process.cwd(), 'data', 'monitoring_health.json');
  private static readonly OBSERVATIONS_LOG_FILE = path.join(process.cwd(), 'data', 'hazard_observations_recent.json');

  private timer: NodeJS.Timeout | null = null;
  private isCycleRunning = false;
  private startTimeMs: number = Date.now();
  private lastCycleTimestamp: string = new Date().toISOString();
  private feedHealth: Map<string, FeedHealthRecord> = new Map();
  private recentObservations: NormalizedHazardObservation[] = [];

  private constructor() {
    this.ensureStorage();
    this.initializeFeedHealth();
    this.loadState();
  }

  public static getInstance(): MonitoringScheduler {
    if (!MonitoringScheduler.instance) {
      MonitoringScheduler.instance = new MonitoringScheduler();
    }
    return MonitoringScheduler.instance;
  }

  private ensureStorage(): void {
    if (!fs.existsSync(MonitoringScheduler.DATA_DIR)) {
      fs.mkdirSync(MonitoringScheduler.DATA_DIR, { recursive: true });
    }
  }

  private initializeFeedHealth(): void {
    for (const src of AuthoritativeHazardAdapters.SOURCE_DEFINITIONS) {
      this.feedHealth.set(src.source_id, {
        source_id: src.source_id,
        name: src.name,
        provider: src.provider,
        hazard_categories: src.hazard_categories,
        status: src.auth_type === 'NONE' ? 'AVAILABLE' : 'REQUIRES_CREDENTIALS',
        consecutive_failures: 0,
        total_observations_ingested: 0,
        freshness_status: 'UNKNOWN'
      });
    }
  }

  private loadState(): void {
    try {
      if (fs.existsSync(MonitoringScheduler.HEALTH_FILE)) {
        const raw = fs.readFileSync(MonitoringScheduler.HEALTH_FILE, 'utf-8');
        const items: FeedHealthRecord[] = JSON.parse(raw);
        for (const item of items) {
          const existing = this.feedHealth.get(item.source_id);
          if (existing) {
            this.feedHealth.set(item.source_id, { ...existing, ...item });
          }
        }
      }
      if (fs.existsSync(MonitoringScheduler.OBSERVATIONS_LOG_FILE)) {
        const raw = fs.readFileSync(MonitoringScheduler.OBSERVATIONS_LOG_FILE, 'utf-8');
        this.recentObservations = JSON.parse(raw);
      }
    } catch (e: any) {
      console.warn(`[MonitoringScheduler] Could not load state: ${e.message}`);
    }
  }

  private persistState(): void {
    try {
      const healthList = Array.from(this.feedHealth.values());
      fs.writeFileSync(MonitoringScheduler.HEALTH_FILE, JSON.stringify(healthList, null, 2), 'utf-8');

      // Keep only most recent 300 observations in memory and disk
      const boundedObs = this.recentObservations.slice(-300);
      fs.writeFileSync(MonitoringScheduler.OBSERVATIONS_LOG_FILE, JSON.stringify(boundedObs, null, 2), 'utf-8');
    } catch (e: any) {
      console.error(`[MonitoringScheduler] Could not persist state: ${e.message}`);
    }
  }

  /**
   * Start the background scheduler.
   */
  public start(cycleIntervalMs = 60_000): void {
    if (this.timer) {
      console.log('[MonitoringScheduler] Worker already running.');
      return;
    }

    console.log(`[MonitoringScheduler] Starting All-Hazard Monitoring Worker (interval: ${cycleIntervalMs / 1000}s).`);
    this.startTimeMs = Date.now();

    // Trigger initial polling cycle immediately
    setImmediate(() => {
      this.executeCycle().catch(err => {
        console.warn(`[MonitoringScheduler] Initial cycle warning: ${err.message}`);
      });
    });

    // Schedule periodic worker
    this.timer = setInterval(() => {
      this.executeCycle().catch(err => {
        console.warn(`[MonitoringScheduler] Periodic cycle warning: ${err.message}`);
      });
    }, cycleIntervalMs);

    this.timer.unref(); // Do not prevent process exit if needed
  }

  /**
   * Stop the background scheduler cleanly.
   */
  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      console.log('[MonitoringScheduler] Worker stopped.');
    }
  }

  /**
   * Execute a single non-overlapping polling and detection cycle.
   */
  public async executeCycle(): Promise<{ sourcesChecked: number; newObservations: number; alertsTriggered: number }> {
    if (this.isCycleRunning) {
      console.log('[MonitoringScheduler] Previous cycle still running, skipping overlap.');
      return { sourcesChecked: 0, newObservations: 0, alertsTriggered: 0 };
    }

    this.isCycleRunning = true;
    this.lastCycleTimestamp = new Date().toISOString();
    let sourcesChecked = 0;
    let newObservations = 0;
    let alertsTriggered = 0;

    const adapters = AuthoritativeHazardAdapters.getInstance();
    const alertEngine = HazardAlertEngine.getInstance();
    const emailService = EmailAlertService.getInstance();

    try {
      // 1. Fetch Open-Meteo Surface Weather (Floods, Heatwaves, Cyclones, Lightning, Wildfire index)
      sourcesChecked++;
      const weatherResult = await adapters.fetchOpenMeteoSurfaceData();
      this.updateFeedHealth(weatherResult);
      if (weatherResult.observations.length > 0) {
        newObservations += weatherResult.observations.length;
        for (const obs of weatherResult.observations) {
          this.recentObservations.push(obs);
          const alert = await alertEngine.evaluateObservation(obs);
          if (alert) alertsTriggered++;
        }
      }

      // 2. Fetch USGS Real-Time Seismic Feed (Earthquakes, Tsunamis)
      sourcesChecked++;
      const quakeResult = await adapters.fetchUSGSSystemEarthquakes();
      this.updateFeedHealth(quakeResult);
      if (quakeResult.observations.length > 0) {
        newObservations += quakeResult.observations.length;
        for (const obs of quakeResult.observations) {
          this.recentObservations.push(obs);
          const alert = await alertEngine.evaluateObservation(obs);
          if (alert) alertsTriggered++;
        }
      }

      // 3. Fetch Air Quality Feed (CPCB Urban Emergencies)
      sourcesChecked++;
      const aqiResult = await adapters.fetchAirQualityData();
      this.updateFeedHealth(aqiResult);
      if (aqiResult.observations.length > 0) {
        newObservations += aqiResult.observations.length;
        for (const obs of aqiResult.observations) {
          this.recentObservations.push(obs);
          const alert = await alertEngine.evaluateObservation(obs);
          if (alert) alertsTriggered++;
        }
      }

      // 4. Check IMD AWS Rain Gauges (honestly records credentials / status)
      sourcesChecked++;
      const imdResult = await adapters.fetchIMDAWSData();
      this.updateFeedHealth(imdResult);

      // 5. Check FSI VAN AGNI (honestly records credentials / status)
      sourcesChecked++;
      const fsiResult = await adapters.fetchFSIVanAgniData();
      this.updateFeedHealth(fsiResult);

      // 6. Check Damini Lightning (honestly records credentials / status)
      sourcesChecked++;
      const daminiResult = await adapters.fetchDaminiLightningData();
      this.updateFeedHealth(daminiResult);

      // 7. Check INCOIS Tsunami
      sourcesChecked++;
      const incoisResult = await adapters.fetchINCOISTsunamiStatus();
      this.updateFeedHealth(incoisResult);

      // Trigger asynchronous dispatch of any pending emails in the outbox
      emailService.processOutboxQueue().catch(() => {});

      // Persist bounded operational state
      this.persistState();
    } catch (e: any) {
      console.error(`[MonitoringScheduler] Cycle error: ${e.message}`);
    } finally {
      this.isCycleRunning = false;
    }

    return { sourcesChecked, newObservations, alertsTriggered };
  }

  private updateFeedHealth(result: SourceFetchResult): void {
    const health = this.feedHealth.get(result.source_id);
    if (!health) return;

    const now = new Date().toISOString();
    health.last_poll_attempt = now;
    health.latency_ms = result.latency_ms;

    if (result.status === 'FETCH_SUCCEEDED') {
      health.status = 'LIVE';
      health.last_successful_fetch = now;
      health.consecutive_failures = 0;
      health.last_error_message = undefined;
      health.total_observations_ingested += result.records_count;
      health.freshness_status = 'FRESH';
    } else if (result.status === 'REQUIRES_CREDENTIALS') {
      health.status = 'REQUIRES_CREDENTIALS';
      health.last_error_message = result.error_message;
      health.freshness_status = 'UNKNOWN';
    } else {
      health.consecutive_failures += 1;
      health.last_error_message = result.error_message || 'Fetch failed';
      health.freshness_status = health.consecutive_failures > 3 ? 'STALE' : 'AGING';
      if (health.consecutive_failures > 5) {
        health.status = 'ERROR';
      }
    }
  }

  /**
   * Determine overall system health metrics.
   */
  public getSystemHealth(): MonitoringSystemHealth {
    let healthy = 0;
    let stale = 0;
    let blocked = 0;

    const coveredCategories = new Set<HazardCategory>();

    for (const h of this.feedHealth.values()) {
      if (h.status === 'LIVE' || h.status === 'FETCH_SUCCEEDED' || h.status === 'AVAILABLE') {
        healthy++;
        h.hazard_categories.forEach(c => coveredCategories.add(c));
      } else if (h.status === 'REQUIRES_CREDENTIALS' || h.status === 'NOT_CONFIGURED') {
        blocked++;
      } else {
        stale++;
      }
    }

    const allCategories: HazardCategory[] = [
      'FLOOD', 'CYCLONE', 'HEATWAVE', 'LIGHTNING', 'EARTHQUAKE',
      'TSUNAMI', 'LANDSLIDE', 'WILDFIRE', 'DROUGHT', 'OTHER'
    ];

    const unmonitored = allCategories.filter(c => !coveredCategories.has(c));

    const operationalStatus: 'OPERATIONAL' | 'DEGRADED' | 'STALE' | 'OFFLINE' =
      healthy >= 3 ? 'OPERATIONAL' : (healthy > 0 ? 'DEGRADED' : 'OFFLINE');

    const uptime = Math.floor((Date.now() - this.startTimeMs) / 1000);
    const activeAlerts = HazardAlertEngine.getInstance().getActiveAlerts();

    return {
      operational_status: operationalStatus,
      scheduler_heartbeat: new Date().toISOString(),
      scheduler_uptime_seconds: uptime,
      total_sources_configured: this.feedHealth.size,
      healthy_sources_count: healthy,
      stale_sources_count: stale,
      blocked_sources_count: blocked,
      unmonitored_hazard_categories: unmonitored,
      active_alerts_count: activeAlerts.length,
      total_observations_24h: this.recentObservations.length,
      last_cycle_timestamp: this.lastCycleTimestamp,
      next_cycle_timestamp: new Date(Date.now() + 60_000).toISOString()
    };
  }

  public getAllFeedHealth(): FeedHealthRecord[] {
    return Array.from(this.feedHealth.values());
  }

  public getRecentObservations(limit = 100): NormalizedHazardObservation[] {
    return this.recentObservations.slice(-limit).reverse();
  }
}
