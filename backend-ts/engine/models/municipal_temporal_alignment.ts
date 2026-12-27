/**
 * Resilio City Resilience Engine — Stage R12
 * Temporal Normalization & Alignment Engine
 *
 * Enforces:
 * - Canonical conversion of heterogeneous timestamp formats into normalized UTC ISO-8601.
 * - Explicit preservation of original timezone, source timestamp, and resolution.
 * - Rejection of invalid, unparseable, or impossible future observations.
 */

export interface TemporalAlignmentResult {
  success: boolean;
  normalized_utc_timestamp: string;
  original_timestamp: string;
  timezone: string;
  temporal_resolution: string;
  epoch_ms: number;
  temporal_validity: 'TEMPORALLY_VALID' | 'TEMPORAL_OUT_OF_BOUNDS_FUTURE' | 'INVALID_FORMAT' | 'HISTORICAL_UNDERFLOW';
  error?: string;
}

export interface TemporalAlignmentOptions {
  reference_now_ms?: number;
  future_tolerance_seconds?: number;
  allow_future?: boolean;
  default_resolution?: string;
}

export class MunicipalTemporalAlignment {
  /**
   * Normalize an incoming timestamp to canonical UTC ISO-8601.
   */
  public static align(rawTimestamp: string | number | Date, options: TemporalAlignmentOptions = {}): TemporalAlignmentResult {
    const rawStr = String(rawTimestamp || '').trim();
    if (!rawStr && typeof rawTimestamp !== 'number') {
      return {
        success: false,
        normalized_utc_timestamp: '',
        original_timestamp: rawStr,
        timezone: 'UNKNOWN',
        temporal_resolution: 'UNKNOWN',
        epoch_ms: 0,
        temporal_validity: 'INVALID_FORMAT',
        error: 'TIMESTAMP_IS_EMPTY'
      };
    }

    let parsedDate: Date;
    let detectedTimezone = 'UTC';

    // 1. Numeric Unix Epoch (milliseconds or seconds)
    if (typeof rawTimestamp === 'number' || /^\d{10,13}$/.test(rawStr)) {
      const num = typeof rawTimestamp === 'number' ? rawTimestamp : parseInt(rawStr, 10);
      const ms = num < 10000000000 ? num * 1000 : num;
      parsedDate = new Date(ms);
      detectedTimezone = 'UNIX_EPOCH_UTC';
    } else {
      // 2. String timestamp parsing
      // Detect explicit timezone offsets
      if (rawStr.includes('+05:30') || rawStr.includes('+0530') || rawStr.toUpperCase().includes('IST')) {
        detectedTimezone = 'Asia/Kolkata (IST +05:30)';
      } else if (rawStr.endsWith('Z')) {
        detectedTimezone = 'UTC (Zulu)';
      } else {
        const offsetMatch = rawStr.match(/([+-]\d{2}:?\d{2})$/);
        if (offsetMatch) {
          detectedTimezone = `OFFSET_${offsetMatch[1]}`;
        } else {
          detectedTimezone = 'UNSPECIFIED_ASSUMED_UTC';
        }
      }

      parsedDate = new Date(rawStr);
    }

    if (isNaN(parsedDate.getTime())) {
      return {
        success: false,
        normalized_utc_timestamp: '',
        original_timestamp: rawStr,
        timezone: detectedTimezone,
        temporal_resolution: options.default_resolution || 'UNKNOWN',
        epoch_ms: 0,
        temporal_validity: 'INVALID_FORMAT',
        error: `INVALID_TIMESTAMP_FORMAT: Unable to parse "${rawStr}" as valid date.`
      };
    }

    const epochMs = parsedDate.getTime();

    // Check bounds: ancient dates (before 1970)
    if (epochMs < 0) {
      return {
        success: false,
        normalized_utc_timestamp: '',
        original_timestamp: rawStr,
        timezone: detectedTimezone,
        temporal_resolution: options.default_resolution || 'UNKNOWN',
        epoch_ms: epochMs,
        temporal_validity: 'HISTORICAL_UNDERFLOW',
        error: `HISTORICAL_UNDERFLOW: Timestamp "${rawStr}" precedes Unix epoch (1970).`
      };
    }

    // Check future bounds (unless explicitly permitted for forecasts)
    const nowMs = options.reference_now_ms ?? Date.now();
    const toleranceMs = (options.future_tolerance_seconds ?? 600) * 1000; // 10 min clock drift tolerance

    if (!options.allow_future && epochMs > nowMs + toleranceMs) {
      return {
        success: false,
        normalized_utc_timestamp: parsedDate.toISOString(),
        original_timestamp: rawStr,
        timezone: detectedTimezone,
        temporal_resolution: options.default_resolution || 'INSTANTANEOUS',
        epoch_ms: epochMs,
        temporal_validity: 'TEMPORAL_OUT_OF_BOUNDS_FUTURE',
        error: `TEMPORAL_OUT_OF_BOUNDS_FUTURE: Observation timestamp ${parsedDate.toISOString()} is in the future relative to system clock.`
      };
    }

    // Deduce temporal resolution if not provided
    let resolution = options.default_resolution || 'EVENT_TIMESTAMP';
    if (!options.default_resolution) {
      if (rawStr.length <= 10) {
        resolution = 'DAILY_AGGREGATE';
      } else if (rawStr.includes(':00:00')) {
        resolution = 'HOURLY_INSTANTANEOUS';
      } else {
        resolution = 'DISCRETE_EVENT';
      }
    }

    return {
      success: true,
      normalized_utc_timestamp: parsedDate.toISOString(),
      original_timestamp: rawStr,
      timezone: detectedTimezone,
      temporal_resolution: resolution,
      epoch_ms: epochMs,
      temporal_validity: 'TEMPORALLY_VALID'
    };
  }
}
