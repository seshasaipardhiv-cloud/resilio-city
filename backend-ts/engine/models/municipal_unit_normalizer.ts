/**
 * Resilio City Resilience Engine — Stage R12
 * Physical Unit Normalization Engine
 *
 * Implements strict, explicit physical unit conversions.
 * Guarantees:
 * - No silent assumptions; unknown units are strictly flagged as UNKNOWN_UNIT and rejected.
 * - Explicit SI & Indian statutory municipal standard conversion matrices.
 */

export interface UnitNormalizationResult {
  success: boolean;
  normalized_value: number | string | boolean;
  normalized_unit: string;
  original_value: any;
  original_unit: string;
  conversion_factor?: number;
  conversion_formula?: string;
  error?: string;
}

export class MunicipalUnitNormalizer {
  /**
   * Normalize an incoming observation value and unit based on its physical variable domain.
   */
  public static normalize(variable: string, rawValue: any, rawUnit: string): UnitNormalizationResult {
    if (rawValue === null || rawValue === undefined) {
      return {
        success: false,
        normalized_value: null as any,
        normalized_unit: 'UNKNOWN_UNIT',
        original_value: rawValue,
        original_unit: rawUnit,
        error: 'VALUE_IS_NULL_OR_UNDEFINED'
      };
    }

    const cleanUnit = (rawUnit || '').trim().toLowerCase();
    const cleanVar = (variable || '').trim().toUpperCase();

    // 1. Categorical / Boolean / State variables
    if (typeof rawValue === 'boolean' || cleanVar.includes('PASSABILITY') || cleanVar.includes('CLOSURE_STATE') || cleanVar.includes('STATUS') || cleanVar.includes('STATE') || cleanVar.includes('WATERLOGGING') || cleanVar.includes('CITIZEN')) {
      return this.normalizeCategorical(rawValue, rawUnit);
    }

    const numVal = typeof rawValue === 'number' ? rawValue : parseFloat(rawValue);
    if (isNaN(numVal)) {
      return {
        success: false,
        normalized_value: rawValue,
        normalized_unit: 'UNKNOWN_UNIT',
        original_value: rawValue,
        original_unit: rawUnit,
        error: 'VALUE_IS_NOT_A_VALID_NUMBER'
      };
    }

    // 2. Rainfall & Precipitation Accumulation (Normalized to mm)
    if (cleanVar.includes('RAIN') || cleanVar.includes('PRECIPITATION')) {
      return this.normalizeRainfall(numVal, cleanUnit, rawUnit);
    }

    // 3. Water Depth & Inundation Elevation (Normalized to m)
    if (cleanVar.includes('DEPTH') || cleanVar.includes('WATER_LEVEL') || cleanVar.includes('ELEVATION') || cleanVar.includes('SURGE')) {
      return this.normalizeWaterDepth(numVal, cleanUnit, rawUnit);
    }

    // 4. Traffic Speeds (Normalized to km/h)
    if (cleanVar.includes('SPEED') || cleanVar.includes('VELOCITY')) {
      return this.normalizeVelocity(numVal, cleanUnit, rawUnit);
    }

    // 5. Drainage Flow & Pumping Discharge (Normalized to m3/s)
    if (cleanVar.includes('DISCHARGE') || cleanVar.includes('FLOW') || cleanVar.includes('PUMP')) {
      return this.normalizeDischarge(numVal, cleanUnit, rawUnit);
    }

    // 6. Temperature (Normalized to °C)
    if (cleanVar.includes('TEMP') || cleanVar.includes('TEMPERATURE') || cleanVar.includes('HEAT')) {
      return this.normalizeTemperature(numVal, cleanUnit, rawUnit);
    }

    // 7. Standard generic counts / percentages / ratios
    if (cleanUnit === '%' || cleanUnit === 'percent' || cleanUnit === 'percentage') {
      return {
        success: true,
        normalized_value: numVal,
        normalized_unit: '%',
        original_value: rawValue,
        original_unit: rawUnit,
        conversion_factor: 1.0,
        conversion_formula: 'identity'
      };
    }

    if (cleanUnit === 'count' || cleanUnit === 'veh' || cleanUnit === 'vehicles' || cleanUnit === 'vph') {
      return {
        success: true,
        normalized_value: numVal,
        normalized_unit: 'vph',
        original_value: rawValue,
        original_unit: rawUnit,
        conversion_factor: 1.0,
        conversion_formula: 'identity'
      };
    }

    // Unrecognized physical unit
    return {
      success: false,
      normalized_value: numVal,
      normalized_unit: 'UNKNOWN_UNIT',
      original_value: rawValue,
      original_unit: rawUnit,
      error: `UNKNOWN_UNIT: The unit "${rawUnit}" is not registered in the physical normalization matrix.`
    };
  }

  private static normalizeCategorical(rawValue: any, rawUnit: string): UnitNormalizationResult {
    if (typeof rawValue === 'boolean') {
      return {
        success: true,
        normalized_value: rawValue,
        normalized_unit: 'boolean',
        original_value: rawValue,
        original_unit: rawUnit || 'boolean',
        conversion_factor: 1.0,
        conversion_formula: 'identity'
      };
    }

    if (typeof rawValue === 'number') {
      return {
        success: true,
        normalized_value: rawValue,
        normalized_unit: rawUnit || 'LEVEL',
        original_value: rawValue,
        original_unit: rawUnit || 'LEVEL',
        conversion_factor: 1.0,
        conversion_formula: 'identity'
      };
    }

    const strVal = String(rawValue).trim().toUpperCase();
    return {
      success: true,
      normalized_value: strVal,
      normalized_unit: 'ENUM_STATE',
      original_value: rawValue,
      original_unit: rawUnit || 'ENUM_STATE',
      conversion_factor: 1.0,
      conversion_formula: 'uppercase_string'
    };
  }

  private static normalizeRainfall(val: number, cleanUnit: string, rawUnit: string): UnitNormalizationResult {
    switch (cleanUnit) {
      case 'mm':
      case 'millimeter':
      case 'millimeters':
      case 'mm/h':
      case 'mm/hr':
        return {
          success: true,
          normalized_value: Math.round(val * 100) / 100,
          normalized_unit: 'mm',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 1.0,
          conversion_formula: 'val * 1.0'
        };
      case 'cm':
      case 'centimeter':
      case 'centimeters':
        return {
          success: true,
          normalized_value: Math.round(val * 10 * 100) / 100,
          normalized_unit: 'mm',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 10.0,
          conversion_formula: 'val * 10.0'
        };
      case 'm':
      case 'meter':
      case 'meters':
        return {
          success: true,
          normalized_value: Math.round(val * 1000 * 100) / 100,
          normalized_unit: 'mm',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 1000.0,
          conversion_formula: 'val * 1000.0'
        };
      case 'in':
      case 'inch':
      case 'inches':
        return {
          success: true,
          normalized_value: Math.round(val * 25.4 * 100) / 100,
          normalized_unit: 'mm',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 25.4,
          conversion_formula: 'val * 25.4'
        };
      default:
        return {
          success: false,
          normalized_value: val,
          normalized_unit: 'UNKNOWN_UNIT',
          original_value: val,
          original_unit: rawUnit,
          error: `UNKNOWN_UNIT: Cannot normalize rainfall with unit "${rawUnit}".`
        };
    }
  }

  private static normalizeWaterDepth(val: number, cleanUnit: string, rawUnit: string): UnitNormalizationResult {
    switch (cleanUnit) {
      case 'm':
      case 'meter':
      case 'meters':
        return {
          success: true,
          normalized_value: Math.round(val * 1000) / 1000,
          normalized_unit: 'm',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 1.0,
          conversion_formula: 'val * 1.0'
        };
      case 'cm':
      case 'centimeter':
      case 'centimeters':
        return {
          success: true,
          normalized_value: Math.round((val / 100) * 1000) / 1000,
          normalized_unit: 'm',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 0.01,
          conversion_formula: 'val / 100.0'
        };
      case 'mm':
      case 'millimeter':
      case 'millimeters':
        return {
          success: true,
          normalized_value: Math.round((val / 1000) * 1000) / 1000,
          normalized_unit: 'm',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 0.001,
          conversion_formula: 'val / 1000.0'
        };
      case 'ft':
      case 'feet':
      case 'foot':
        return {
          success: true,
          normalized_value: Math.round(val * 0.3048 * 1000) / 1000,
          normalized_unit: 'm',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 0.3048,
          conversion_formula: 'val * 0.3048'
        };
      case 'in':
      case 'inch':
      case 'inches':
        return {
          success: true,
          normalized_value: Math.round(val * 0.0254 * 1000) / 1000,
          normalized_unit: 'm',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 0.0254,
          conversion_formula: 'val * 0.0254'
        };
      default:
        return {
          success: false,
          normalized_value: val,
          normalized_unit: 'UNKNOWN_UNIT',
          original_value: val,
          original_unit: rawUnit,
          error: `UNKNOWN_UNIT: Cannot normalize water depth with unit "${rawUnit}".`
        };
    }
  }

  private static normalizeVelocity(val: number, cleanUnit: string, rawUnit: string): UnitNormalizationResult {
    switch (cleanUnit) {
      case 'km/h':
      case 'kmph':
      case 'km/hr':
        return {
          success: true,
          normalized_value: Math.round(val * 100) / 100,
          normalized_unit: 'km/h',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 1.0,
          conversion_formula: 'val * 1.0'
        };
      case 'm/s':
      case 'mps':
        return {
          success: true,
          normalized_value: Math.round(val * 3.6 * 100) / 100,
          normalized_unit: 'km/h',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 3.6,
          conversion_formula: 'val * 3.6'
        };
      case 'mph':
        return {
          success: true,
          normalized_value: Math.round(val * 1.60934 * 100) / 100,
          normalized_unit: 'km/h',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 1.60934,
          conversion_formula: 'val * 1.60934'
        };
      case 'knot':
      case 'knots':
        return {
          success: true,
          normalized_value: Math.round(val * 1.852 * 100) / 100,
          normalized_unit: 'km/h',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 1.852,
          conversion_formula: 'val * 1.852'
        };
      default:
        return {
          success: false,
          normalized_value: val,
          normalized_unit: 'UNKNOWN_UNIT',
          original_value: val,
          original_unit: rawUnit,
          error: `UNKNOWN_UNIT: Cannot normalize velocity with unit "${rawUnit}".`
        };
    }
  }

  private static normalizeDischarge(val: number, cleanUnit: string, rawUnit: string): UnitNormalizationResult {
    switch (cleanUnit) {
      case 'm3/s':
      case 'm^3/s':
      case 'cumec':
      case 'cumecs':
        return {
          success: true,
          normalized_value: Math.round(val * 1000) / 1000,
          normalized_unit: 'm3/s',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 1.0,
          conversion_formula: 'val * 1.0'
        };
      case 'l/s':
      case 'lps':
      case 'liters/s':
        return {
          success: true,
          normalized_value: Math.round((val / 1000) * 1000) / 1000,
          normalized_unit: 'm3/s',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 0.001,
          conversion_formula: 'val / 1000.0'
        };
      case 'cusec':
      case 'cusecs':
      case 'ft3/s':
        return {
          success: true,
          normalized_value: Math.round(val * 0.0283168 * 1000) / 1000,
          normalized_unit: 'm3/s',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 0.0283168,
          conversion_formula: 'val * 0.0283168'
        };
      default:
        return {
          success: false,
          normalized_value: val,
          normalized_unit: 'UNKNOWN_UNIT',
          original_value: val,
          original_unit: rawUnit,
          error: `UNKNOWN_UNIT: Cannot normalize volumetric discharge with unit "${rawUnit}".`
        };
    }
  }

  private static normalizeTemperature(val: number, cleanUnit: string, rawUnit: string): UnitNormalizationResult {
    switch (cleanUnit) {
      case 'c':
      case 'celsius':
      case '°c':
      case 'degc':
      case 'deg_c':
      case 'deg-c':
        return {
          success: true,
          normalized_value: Math.round(val * 10) / 10,
          normalized_unit: 'C',
          original_value: val,
          original_unit: rawUnit,
          conversion_factor: 1.0,
          conversion_formula: 'val'
        };
      case 'f':
      case 'fahrenheit':
      case '°f':
      case 'degf':
      case 'deg_f':
      case 'deg-f':
        return {
          success: true,
          normalized_value: Math.round(((val - 32) * (5 / 9)) * 10) / 10,
          normalized_unit: 'C',
          original_value: val,
          original_unit: rawUnit,
          conversion_formula: '(val - 32) * 5/9'
        };
      case 'k':
      case 'kelvin':
        return {
          success: true,
          normalized_value: Math.round((val - 273.15) * 10) / 10,
          normalized_unit: 'C',
          original_value: val,
          original_unit: rawUnit,
          conversion_formula: 'val - 273.15'
        };
      default:
        return {
          success: false,
          normalized_value: val,
          normalized_unit: 'UNKNOWN_UNIT',
          original_value: val,
          original_unit: rawUnit,
          error: `UNKNOWN_UNIT: Cannot normalize temperature with unit "${rawUnit}".`
        };
    }
  }
}
