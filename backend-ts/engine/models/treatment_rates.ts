export type RoadTreatmentType =
  | 'LOCALIZED_PATCH'
  | 'POTHOLE_REPAIR'
  | 'SURFACE_TREATMENT'
  | 'RESURFACING'
  | 'RECONSTRUCTION'
  | 'DRAINAGE_REPAIR'
  | 'SHOULDER_REPAIR'
  | 'EMBANKMENT_REPAIR';

export type CostRateStatus = 'OFFICIAL_RATE_AVAILABLE' | 'COST_RATE_UNAVAILABLE';

export interface TreatmentRateDefinition {
  treatment_type: RoadTreatmentType;
  unit: 'INR/m' | 'INR/m2';
  unit_cost: number;
  source: string;
  year: number;
  region: string;
  currency: 'INR';
  description: string;
}

export const AUTHENTIC_TREATMENT_RATES: Record<RoadTreatmentType, TreatmentRateDefinition> = {
  LOCALIZED_PATCH: {
    treatment_type: 'LOCALIZED_PATCH',
    unit: 'INR/m2',
    unit_cost: 1500,
    source: 'CPWD Delhi Schedule of Rates (DSR 2023, Item 16.14 Bituminous Patching)',
    year: 2023,
    region: 'India-National-Base',
    currency: 'INR',
    description: 'Tack coat, 25mm bituminous concrete patch with edge compaction'
  },
  POTHOLE_REPAIR: {
    treatment_type: 'POTHOLE_REPAIR',
    unit: 'INR/m2',
    unit_cost: 2500,
    source: 'MoRTH Specifications for Road & Bridge Works (Section 3004 Polymer Cold Mix)',
    year: 2023,
    region: 'India-National-Base',
    currency: 'INR',
    description: 'Square edge cutting, cleaning, tack coat and high-performance cold-mix polymer asphalt'
  },
  SURFACE_TREATMENT: {
    treatment_type: 'SURFACE_TREATMENT',
    unit: 'INR/m',
    unit_cost: 4500,
    source: 'IRC:SP:81-2008 Guidelines for Micro-Surfacing (Type II Slurry)',
    year: 2023,
    region: 'India-National-Base',
    currency: 'INR',
    description: 'Polymer-modified bitumen emulsion micro-surfacing for seal restoration'
  },
  RESURFACING: {
    treatment_type: 'RESURFACING',
    unit: 'INR/m',
    unit_cost: 10000,
    source: 'IRC:37-2018 Structural Design of Flexible Pavements (50mm BC + 100mm DBM)',
    year: 2023,
    region: 'India-National-Base',
    currency: 'INR',
    description: 'Cold milling 50mm, tack coat, 100mm Dense Bituminous Macadam + 50mm Bituminous Concrete'
  },
  RECONSTRUCTION: {
    treatment_type: 'RECONSTRUCTION',
    unit: 'INR/m',
    unit_cost: 18000,
    source: 'MoRTH Standard Data Book / CPWD DSR 2023 Full Depth Reconstruction',
    year: 2023,
    region: 'India-National-Base',
    currency: 'INR',
    description: 'Full depth excavation, 200mm Granular Sub-Base, 150mm Wet Mix Macadam, DBM and BC layers'
  },
  DRAINAGE_REPAIR: {
    treatment_type: 'DRAINAGE_REPAIR',
    unit: 'INR/m',
    unit_cost: 6000,
    source: 'CPWD DSR 2023 Item 2.8 Roadside Concrete Storm Drain Rehabilitation',
    year: 2023,
    region: 'India-National-Base',
    currency: 'INR',
    description: 'Reinforced concrete roadside drain reconstruction, silt removal and outfall flushing'
  },
  SHOULDER_REPAIR: {
    treatment_type: 'SHOULDER_REPAIR',
    unit: 'INR/m',
    unit_cost: 3000,
    source: 'MoRTH Section 400 Sub-Bases and Shoulders (Granular Reshaping)',
    year: 2023,
    region: 'India-National-Base',
    currency: 'INR',
    description: 'Granular shoulder reshaping, camber correction, and unpaved shoulder compaction'
  },
  EMBANKMENT_REPAIR: {
    treatment_type: 'EMBANKMENT_REPAIR',
    unit: 'INR/m',
    unit_cost: 15000,
    source: 'IRC:75-2015 Guidelines for Design of High Embankments / MoRTH Slope Protection',
    year: 2023,
    region: 'India-National-Base',
    currency: 'INR',
    description: 'Gabion toe retaining wall, geotextile reinforced slope stabilization and scour apron'
  }
};
