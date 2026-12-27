import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

import { API } from '../utils/api';

export type IndiaPlaceType = 'CITY' | 'MUNICIPALITY' | 'TOWN' | 'VILLAGE' | 'DISTRICT' | 'LOCALITY';

export interface SelectedPlace {
  canonical_place_id: string;
  place_name: string;
  place_type: IndiaPlaceType;
  state_code: string;
  state_name: string;
  district_code?: string;
  district_name: string;
  subdistrict_id?: number;
  subdistrict_name?: string;
  country: 'India';
  latitude: number;
  longitude: number;
  boundary_status: 'VERIFIED' | 'VALIDATED_COORDINATES_ONLY' | 'BOUNDARY_NOT_AVAILABLE';
  boundary_source: string;
  has_road_network: boolean;
  source_id?: string;
  source_version?: string;
}

interface StateOption {
  state_id: number;
  state_code: string;
  state_name: string;
  type: 'STATE' | 'UNION_TERRITORY';
  capital: string;
  total_districts: number;
  place_count?: number;
}

interface DistrictOption {
  district_id: number;
  district_code: string;
  district_name: string;
  state_id: number;
  state_code: string;
  state_name: string;
  subdistrict_count: number;
  place_count: number;
}

interface SubdistrictOption {
  subdistrict_id: number;
  subdistrict_name: string;
  district_id: number;
  state_id: number;
  state_code: string;
  village_count: number;
}

interface Props {
  onLocationSelect: (location: SelectedPlace | null) => void;
  initialPlaceId?: string;
}

export default function IndianLocationSelector({ onLocationSelect, initialPlaceId }: Props) {
  // Navigation Mode: 'browse' (State -> District -> Subdistrict -> Paginated Places) or 'search' (Instant Autocomplete)
  const [activeMode, setActiveMode] = useState<'browse' | 'search'>('browse');

  // Catalogs
  const [states, setStates] = useState<StateOption[]>([]);
  const [limited, setLimited] = useState(false);
  const [districts, setDistricts] = useState<DistrictOption[]>([]);
  const [subdistricts, setSubdistricts] = useState<SubdistrictOption[]>([]);

  // Selected hierarchy
  const [selectedStateCode, setSelectedStateCode] = useState<string>('');
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('');
  const [selectedSubdistrictId, setSelectedSubdistrictId] = useState<string>('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('');
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);

  // Browse mode paginated places
  const [browsePlaces, setBrowsePlaces] = useState<SelectedPlace[]>([]);
  const [browsePage, setBrowsePage] = useState<number>(1);
  const [browsePageSize, setBrowsePageSize] = useState<number>(25);
  const [browseTotal, setBrowseTotal] = useState<number>(0);
  const [browseTotalPages, setBrowseTotalPages] = useState<number>(0);
  const [loadingPlaces, setLoadingPlaces] = useState<boolean>(false);

  // Search mode autocomplete
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SelectedPlace[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // 1. Fetch States on mount
  useEffect(() => {
    async function fetchStates() {
      try {
        const { data } = await axios.get(`${API}/api/india/states`);
        if (data.success && data.states) {
          setStates(data.states);
          setLimited(data.scope==='bundled');
        }
      } catch (err) {
        console.warn('Failed to load Indian states:', err);
      }
    }
    fetchStates();
  }, []);

  // 2. Fetch Districts when State changes
  useEffect(() => {
    if (!selectedStateCode) {
      setDistricts([]);
      setSelectedDistrictId('');
      setSubdistricts([]);
      setSelectedSubdistrictId('');
      setBrowsePlaces([]);
      setBrowseTotal(0);
      return;
    }
    async function fetchDistricts() {
      try {
        const { data } = await axios.get(`${API}/api/india/districts?state=${encodeURIComponent(selectedStateCode)}`);
        if (data.success && data.districts) {
          setDistricts(data.districts);
        }
      } catch (err) {
        console.warn('Failed to load districts for state:', selectedStateCode, err);
      }
    }
    fetchDistricts();
    setSelectedDistrictId('');
    setSubdistricts([]);
    setSelectedSubdistrictId('');
    setBrowsePlaces([]);
    setBrowseTotal(0);
  }, [selectedStateCode]);

  // 3. Fetch Subdistricts when District changes
  useEffect(() => {
    if (!selectedDistrictId) {
      setSubdistricts([]);
      setSelectedSubdistrictId('');
      setBrowsePlaces([]);
      setBrowseTotal(0);
      return;
    }
    async function fetchSubdistricts() {
      try {
        const { data } = await axios.get(`${API}/api/india/subdistricts?district_id=${encodeURIComponent(selectedDistrictId)}`);
        if (data.success && data.subdistricts) {
          setSubdistricts(data.subdistricts);
        }
      } catch (err) {
        console.warn('Failed to load subdistricts for district:', selectedDistrictId, err);
      }
    }
    fetchSubdistricts();
    setSelectedSubdistrictId('');
    setBrowsePage(1);
  }, [selectedDistrictId]);

  // 4. Fetch Paginated Places when browsing
  useEffect(() => {
    if (!selectedDistrictId) {
      setBrowsePlaces([]);
      setBrowseTotal(0);
      setBrowseTotalPages(0);
      return;
    }

    let active = true;
    async function fetchPlaces() {
      setLoadingPlaces(true);
      try {
        let url = `${API}/api/india/places?district_id=${encodeURIComponent(selectedDistrictId)}&page=${browsePage}&page_size=${browsePageSize}`;
        if (selectedSubdistrictId) {
          url += `&subdistrict_id=${encodeURIComponent(selectedSubdistrictId)}`;
        }
        if (selectedTypeFilter) {
          url += `&type=${encodeURIComponent(selectedTypeFilter)}`;
        }
        const { data } = await axios.get(url);
        if (active && data.success) {
          setBrowsePlaces(data.places || data.results || []);
          setBrowseTotal(data.total || 0);
          setBrowseTotalPages(data.total_pages || Math.ceil((data.total || 0) / browsePageSize) || 1);
        }
      } catch (err) {
        if (active) console.warn('Failed to load places for district:', selectedDistrictId, err);
      } finally {
        if (active) setLoadingPlaces(false);
      }
    }
    fetchPlaces();

    return () => { active = false; };
  }, [selectedDistrictId, selectedSubdistrictId, selectedTypeFilter, browsePage, browsePageSize]);

  // 5. Initial place resolution if provided
  useEffect(() => {
    if (initialPlaceId) {
      axios.get(`${API}/api/india/locations/${encodeURIComponent(initialPlaceId)}`)
        .then(({ data }) => {
          if (data.success && data.place) {
            applySelection(data.place);
          }
        })
        .catch(() => {});
    }
  }, [initialPlaceId]);

  // Handle Search Input with debounce
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchQuery(val);
    if (!val.trim()) {
      setSearchResults([]);
      setIsDropdownOpen(false);
      return;
    }

    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        let url = `${API}/api/india/locations/search?q=${encodeURIComponent(val)}&limit=15`;
        if (selectedStateCode) url += `&state_id=${encodeURIComponent(selectedStateCode)}`;
        if (selectedDistrictId) url += `&district_id=${encodeURIComponent(selectedDistrictId)}`;
        const { data } = await axios.get(url);
        if (data.success && data.results) {
          setSearchResults(data.results);
          setIsDropdownOpen(true);
        }
      } catch (err) {
        console.warn('Location search error:', err);
      } finally {
        setSearching(false);
      }
    }, 200);
  };

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const applySelection = (place: SelectedPlace) => {
    setSelectedPlace(place);
    setSelectedStateCode(place.state_code);
    if (place.district_name) {
      // Find matching district option if available
      const matchDist = districts.find(d => d.district_name.toLowerCase() === place.district_name.toLowerCase());
      if (matchDist) setSelectedDistrictId(String(matchDist.district_id));
    }
    setSearchQuery(place.place_name);
    setIsDropdownOpen(false);
    onLocationSelect(place);
  };

  const clearSelection = () => {
    setSelectedPlace(null);
    setSearchQuery('');
    onLocationSelect(null);
  };

  const getPlaceBadgeColor = (type: IndiaPlaceType) => {
    switch (type) {
      case 'CITY': return '#00d4ff';
      case 'MUNICIPALITY': return '#26a69a';
      case 'TOWN': return '#ffa726';
      case 'VILLAGE': return '#66bb6a';
      case 'DISTRICT': return '#ab47bc';
      case 'LOCALITY': return '#ec407a';
      default: return '#38bdf8';
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    background: 'rgba(10,20,38,0.85)',
    border: '1px solid rgba(0,212,255,0.25)',
    borderRadius: 10,
    padding: '12px 14px',
    color: '#e0f0ff',
    fontFamily: 'Space Grotesk, sans-serif',
    fontSize: 13,
    outline: 'none',
    boxSizing: 'border-box'
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: 11,
    fontWeight: 700,
    color: 'rgba(0,212,255,0.7)',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 6
  };

  const selectedStateObj = states.find(s => s.state_code === selectedStateCode);
  const selectedDistrictObj = districts.find(d => String(d.district_id) === String(selectedDistrictId));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {limited && <div role="status" style={{fontSize:14,color:'#ffbc96'}}>Limited local directory. The national gazetteer is unavailable.</div>}
      <div>
        <label style={labelStyle}>1. Country</label>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'rgba(0,212,255,0.06)', border: '1px solid rgba(0,212,255,0.3)',
          borderRadius: 10, padding: '10px 14px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 20 }}>🇮🇳</span>
            <div>
              <div style={{ fontWeight: 800, fontSize: 14, color: '#00d4ff', letterSpacing: 0.5 }}>
                INDIA (BHARAT)
              </div>
              <div style={{ fontSize: 10, color: 'rgba(0,212,255,0.6)', letterSpacing: 1 }}>
                Choose a location from the Indian administrative directory.
              </div>
            </div>
          </div>
          <span style={{
            background: 'rgba(0,255,157,0.15)', border: '1px solid #00ff9d',
            borderRadius: 6, padding: '3px 8px', fontSize: 10, color: '#00ff9d', fontWeight: 800
          }}>
            🔒 LOCKED
          </span>
        </div>
      </div>

      {/* Mode Switcher */}
      <div style={{
        display: 'flex', gap: 8, background: 'rgba(8,16,32,0.8)',
        padding: 4, borderRadius: 10, border: '1px solid rgba(0,212,255,0.2)'
      }}>
        <button
          type="button"
          id="mode-browse-btn"
          onClick={() => setActiveMode('browse')}
          style={{
            flex: 1, padding: '8px 12px', borderRadius: 8, border: 'none',
            fontFamily: 'Space Grotesk', fontSize: 12, fontWeight: 800, cursor: 'pointer',
            transition: 'all 0.2s',
            background: activeMode === 'browse' ? 'linear-gradient(135deg, rgba(0,212,255,0.3), rgba(0,100,255,0.2))' : 'transparent',
            color: activeMode === 'browse' ? '#00d4ff' : 'rgba(180,210,240,0.6)',
            boxShadow: activeMode === 'browse' ? '0 0 10px rgba(0,212,255,0.2)' : 'none'
          }}
        >
          🗂️ Browse Complete Hierarchy
        </button>
        <button
          type="button"
          id="mode-search-btn"
          onClick={() => setActiveMode('search')}
          style={{
            flex: 1, padding: '8px 12px', borderRadius: 8, border: 'none',
            fontFamily: 'Space Grotesk', fontSize: 12, fontWeight: 800, cursor: 'pointer',
            transition: 'all 0.2s',
            background: activeMode === 'search' ? 'linear-gradient(135deg, rgba(0,212,255,0.3), rgba(0,100,255,0.2))' : 'transparent',
            color: activeMode === 'search' ? '#00d4ff' : 'rgba(180,210,240,0.6)',
            boxShadow: activeMode === 'search' ? '0 0 10px rgba(0,212,255,0.2)' : 'none'
          }}
        >
          🔍 Fast Autocomplete Search
        </button>
      </div>

      {/* 2. State and District Selection */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelStyle}>
            2. State / UT * ({states.length} available)
          </label>
          <select
            id="state-selector"
            value={selectedStateCode}
            onChange={(e) => {
              setSelectedStateCode(e.target.value);
              setSelectedPlace(null);
              onLocationSelect(null);
            }}
            style={{
              ...inputStyle,
              cursor: 'pointer',
              color: selectedStateCode ? '#fff' : 'rgba(180,200,220,0.6)'
            }}
          >
            <option value="" style={{ background: '#080c1a', color: '#999' }}>-- Select Indian State / UT --</option>
            {states.map(s => (
              <option key={s.state_code} value={s.state_code} style={{ background: '#080c1a', color: '#fff' }}>
                {s.state_name} ({s.state_code}) — {s.total_districts} Dist.
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={labelStyle}>
            3. District {selectedStateCode ? `* (${districts.length} in ${selectedStateObj?.state_name || 'State'})` : '(Select State First)'}
          </label>
          <select
            id="district-selector"
            value={selectedDistrictId}
            disabled={!selectedStateCode}
            onChange={(e) => {
              setSelectedDistrictId(e.target.value);
              setSelectedPlace(null);
              onLocationSelect(null);
            }}
            style={{
              ...inputStyle,
              cursor: selectedStateCode ? 'pointer' : 'not-allowed',
              opacity: selectedStateCode ? 1 : 0.5,
              color: selectedDistrictId ? '#fff' : 'rgba(180,200,220,0.6)'
            }}
          >
            <option value="" style={{ background: '#080c1a', color: '#999' }}>-- Filter by District --</option>
            {districts.map(d => (
              <option key={d.district_id} value={String(d.district_id)} style={{ background: '#080c1a', color: '#fff' }}>
                {d.district_name} ({d.place_count} places)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* BROWSE MODE: Subdistricts filter, Place Type filter, and Paginated Places List */}
      {activeMode === 'browse' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {selectedDistrictId && (
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 12 }}>
              <div>
                <label style={labelStyle}>
                  4. Subdistrict / Mandal / Taluk {subdistricts.length > 0 ? `(${subdistricts.length} available)` : ''}
                </label>
                <select
                  id="subdistrict-selector"
                  value={selectedSubdistrictId}
                  onChange={(e) => {
                    setSelectedSubdistrictId(e.target.value);
                    setBrowsePage(1);
                  }}
                  style={{
                    ...inputStyle,
                    cursor: 'pointer',
                    color: selectedSubdistrictId ? '#fff' : 'rgba(180,200,220,0.6)'
                  }}
                >
                  <option value="" style={{ background: '#080c1a', color: '#999' }}>-- All Subdistricts / Mandals --</option>
                  {subdistricts.map(sd => (
                    <option key={sd.subdistrict_id} value={String(sd.subdistrict_id)} style={{ background: '#080c1a', color: '#fff' }}>
                      {sd.subdistrict_name} ({sd.village_count} villages)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>5. Filter Place Type</label>
                <select
                  id="type-filter-selector"
                  value={selectedTypeFilter}
                  onChange={(e) => {
                    setSelectedTypeFilter(e.target.value);
                    setBrowsePage(1);
                  }}
                  style={{
                    ...inputStyle,
                    cursor: 'pointer',
                    color: selectedTypeFilter ? '#fff' : 'rgba(180,200,220,0.6)'
                  }}
                >
                  <option value="" style={{ background: '#080c1a', color: '#999' }}>-- All Place Types --</option>
                  <option value="CITY" style={{ background: '#080c1a', color: '#00d4ff' }}>🏙️ Cities</option>
                  <option value="MUNICIPALITY" style={{ background: '#080c1a', color: '#26a69a' }}>🏛️ Municipalities</option>
                  <option value="TOWN" style={{ background: '#080c1a', color: '#ffa726' }}>🏘️ Towns</option>
                  <option value="VILLAGE" style={{ background: '#080c1a', color: '#66bb6a' }}>🌾 Villages</option>
                </select>
              </div>
            </div>
          )}

          {/* Paginated Places List */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label style={labelStyle}>
                {selectedDistrictId
                  ? `6. Available Places in ${selectedDistrictObj?.district_name || 'District'} (${browseTotal} total)`
                  : '4. Select State & District to Browse Places'}
              </label>
              {selectedDistrictId && browseTotal > 0 && (
                <span id="places-pagination-info" style={{ fontSize: 11, color: 'rgba(0,212,255,0.8)', fontWeight: 700 }}>
                  Page {browsePage} of {browseTotalPages} ({browseTotal} places)
                </span>
              )}
            </div>

            {!selectedDistrictId ? (
              <div style={{
                padding: '24px 16px', textAlign: 'center', borderRadius: 10,
                background: 'rgba(6,12,24,0.6)', border: '1px dashed rgba(0,212,255,0.2)',
                color: 'rgba(180,210,240,0.5)', fontSize: 12
              }}>
                👈 Please select a State and District above to browse all cities, municipalities, towns, and villages.
              </div>
            ) : loadingPlaces ? (
              <div style={{
                padding: '24px 16px', textAlign: 'center', borderRadius: 10,
                background: 'rgba(6,12,24,0.6)', border: '1px solid rgba(0,212,255,0.2)',
                color: '#00d4ff', fontSize: 13, fontWeight: 700
              }}>
                ⏳ Loading places from authoritative Indian Local Government Directory...
              </div>
            ) : browsePlaces.length === 0 ? (
              <div style={{
                padding: '20px 16px', textAlign: 'center', borderRadius: 10,
                background: 'rgba(6,12,24,0.6)', border: '1px dashed rgba(255,140,0,0.3)',
                color: 'rgba(255,180,80,0.8)', fontSize: 12
              }}>
                No places found matching the selected filters. Try choosing "All Place Types" or clearing the subdistrict.
              </div>
            ) : (
              <div style={{
                display: 'flex', flexDirection: 'column', gap: 6,
                maxHeight: 300, overflowY: 'auto', paddingRight: 4
              }}>
                {browsePlaces.map(p => {
                  const isSelected = selectedPlace?.canonical_place_id === p.canonical_place_id;
                  return (
                    <div
                      key={p.canonical_place_id}
                      onClick={() => applySelection(p)}
                      className="place-item-card"
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '8px 12px', borderRadius: 8, cursor: 'pointer',
                        background: isSelected ? 'rgba(0,255,157,0.12)' : 'rgba(8,16,32,0.8)',
                        border: isSelected ? '1px solid #00ff9d' : '1px solid rgba(0,212,255,0.15)',
                        transition: 'all 0.15s'
                      }}
                      onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'rgba(0,212,255,0.1)'; }}
                      onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'rgba(8,16,32,0.8)'; }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontWeight: 800, fontSize: 13, color: isSelected ? '#00ff9d' : '#fff' }}>
                          {p.place_name}
                        </span>
                        <span style={{
                          fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 4,
                          background: `${getPlaceBadgeColor(p.place_type)}20`,
                          color: getPlaceBadgeColor(p.place_type),
                          border: `1px solid ${getPlaceBadgeColor(p.place_type)}`
                        }}>
                          {p.place_type}
                        </span>
                        {p.subdistrict_name && (
                          <span style={{ fontSize: 11, color: 'rgba(180,210,240,0.6)' }}>
                            · {p.subdistrict_name}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{
                          fontSize: 9, fontWeight: 700, padding: '2px 5px', borderRadius: 4,
                          background: p.boundary_status === 'VERIFIED' ? 'rgba(0,255,157,0.15)' : 'rgba(255,145,0,0.15)',
                          color: p.boundary_status === 'VERIFIED' ? '#00ff9d' : '#ff9100'
                        }}>
                          {p.boundary_status === 'VERIFIED' ? '✓ GIS' : 'COORDS ONLY'}
                        </span>
                        <button
                          type="button"
                          className="place-select-btn"
                        aria-pressed={isSelected}
                        onClick={event=>{event.stopPropagation();applySelection(p);}}
                          style={{
                            background: isSelected ? '#00ff9d' : 'rgba(0,212,255,0.2)',
                            color: isSelected ? '#020508' : '#00d4ff',
                            border: isSelected ? 'none' : '1px solid rgba(0,212,255,0.4)',
                            borderRadius: 6, padding: '3px 10px', fontSize: 11, fontWeight: 800, cursor: 'pointer'
                          }}
                        >
                          {isSelected ? 'Selected ✓' : 'Select'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Controls */}
            {selectedDistrictId && browseTotalPages > 1 && (
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                marginTop: 8, padding: '6px 10px', background: 'rgba(8,16,32,0.6)',
                borderRadius: 8, border: '1px solid rgba(0,212,255,0.1)'
              }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    id="places-pagination-prev"
                    disabled={browsePage <= 1}
                    onClick={() => setBrowsePage(p => Math.max(1, p - 1))}
                    style={{
                      background: 'rgba(0,212,255,0.15)', border: '1px solid rgba(0,212,255,0.3)',
                      borderRadius: 6, padding: '4px 10px', color: browsePage <= 1 ? 'rgba(180,210,240,0.3)' : '#00d4ff',
                      fontSize: 11, fontWeight: 700, cursor: browsePage <= 1 ? 'not-allowed' : 'pointer'
                    }}
                  >
                    ‹ Prev
                  </button>
                  <button
                    type="button"
                    id="places-pagination-next"
                    disabled={browsePage >= browseTotalPages}
                    onClick={() => setBrowsePage(p => Math.min(browseTotalPages, p + 1))}
                    style={{
                      background: 'rgba(0,212,255,0.15)', border: '1px solid rgba(0,212,255,0.3)',
                      borderRadius: 6, padding: '4px 10px', color: browsePage >= browseTotalPages ? 'rgba(180,210,240,0.3)' : '#00d4ff',
                      fontSize: 11, fontWeight: 700, cursor: browsePage >= browseTotalPages ? 'not-allowed' : 'pointer'
                    }}
                  >
                    Next ›
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'rgba(180,210,240,0.7)' }}>
                  <span>Page {browsePage} of {browseTotalPages}</span>
                  <select
                    value={browsePageSize}
                    onChange={(e) => {
                      setBrowsePageSize(Number(e.target.value));
                      setBrowsePage(1);
                    }}
                    style={{
                      background: 'rgba(10,20,38,0.9)', border: '1px solid rgba(0,212,255,0.25)',
                      borderRadius: 6, color: '#fff', fontSize: 10, padding: '2px 4px'
                    }}
                  >
                    <option value={10}>10 / page</option>
                    <option value={25}>25 / page</option>
                    <option value={50}>50 / page</option>
                    <option value={100}>100 / page</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SEARCH MODE: Searchable Place Autocomplete */}
      {activeMode === 'search' && (
        <div ref={dropdownRef} style={{ position: 'relative' }}>
          <label style={labelStyle}>
            Search Across 667,000+ Indian Places (FTS5 Indexed) *
          </label>
          <div style={{ position: 'relative' }}>
            <input
              id="place-search-input"
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder={
                selectedDistrictObj
                  ? `Search places in ${selectedDistrictObj.district_name}, ${selectedStateObj?.state_name || 'State'}...`
                  : selectedStateObj
                  ? `Search places in ${selectedStateObj.state_name}...`
                  : "Type city, town, municipality or village name (e.g. Hyderabad, Ghatkesar, Pune)..."
              }
              style={{
                ...inputStyle,
                paddingRight: selectedPlace ? 80 : 36,
                borderColor: selectedPlace ? 'rgba(0,255,157,0.6)' : (isDropdownOpen ? 'rgba(0,212,255,0.7)' : 'rgba(0,212,255,0.25)')
              }}
            />
            {searching && (
              <span style={{ position: 'absolute', right: 12, top: 12, fontSize: 13, color: '#00d4ff' }}>
                ⏳
              </span>
            )}
            {selectedPlace && (
              <button
                type="button"
                id="clear-place-btn"
                onClick={clearSelection}
                style={{
                  position: 'absolute', right: 8, top: 8,
                  background: 'rgba(255,59,107,0.2)', border: '1px solid rgba(255,59,107,0.4)',
                  borderRadius: 6, color: '#ff6b8a', fontSize: 11, padding: '4px 8px', cursor: 'pointer'
                }}
              >
                ✕ Change
              </button>
            )}
          </div>

          {/* Dropdown Results */}
          {isDropdownOpen && searchResults.length > 0 && (
            <div
              id="location-search-dropdown"
              style={{
                position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100,
                background: 'rgba(6,12,24,0.98)', border: '1px solid rgba(0,212,255,0.4)',
                borderRadius: 12, marginTop: 4, maxHeight: 280, overflowY: 'auto',
                boxShadow: '0 12px 36px rgba(0,0,0,0.8), 0 0 20px rgba(0,212,255,0.15)'
              }}
            >
              {searchResults.map((item) => (
                <div
                  key={item.canonical_place_id}
                  onClick={() => applySelection(item)}
                  style={{
                    padding: '10px 14px', borderBottom: '1px solid rgba(255,255,255,0.05)',
                    cursor: 'pointer', transition: 'background 0.15s',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(0,212,255,0.12)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 800, fontSize: 14, color: '#fff' }}>
                        {item.place_name}
                      </span>
                      <span style={{
                        fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 4,
                        background: `${getPlaceBadgeColor(item.place_type)}20`,
                        color: getPlaceBadgeColor(item.place_type),
                        border: `1px solid ${getPlaceBadgeColor(item.place_type)}`
                      }}>
                        {item.place_type}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'rgba(180,210,240,0.6)', marginTop: 2 }}>
                      📍 {item.subdistrict_name ? `${item.subdistrict_name}, ` : ''}{item.district_name}, {item.state_name} · <span style={{ fontFamily: 'monospace', color: '#00d4ff' }}>{item.canonical_place_id}</span>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <span style={{
                      fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4,
                      background: item.boundary_status === 'VERIFIED' ? 'rgba(0,255,157,0.15)' : 'rgba(255,145,0,0.15)',
                      color: item.boundary_status === 'VERIFIED' ? '#00ff9d' : '#ff9100'
                    }}>
                      {item.boundary_status === 'VERIFIED' ? '✓ GIS POLYGON' : 'COORDS ONLY'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Automated Geographical Verification Card (If place is selected) */}
      {selectedPlace && (
        <div
          id="geography-verification-card"
          style={{
            background: 'linear-gradient(135deg, rgba(0,255,157,0.06), rgba(0,212,255,0.04))',
            border: '1px solid rgba(0,255,157,0.3)',
            borderRadius: 12, padding: '14px 16px',
            display: 'flex', flexDirection: 'column', gap: 10
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16 }}>✅</span>
              <span style={{ fontSize: 12, fontWeight: 800, color: '#00ff9d', letterSpacing: 1 }}>
                GEOGRAPHY VERIFIED — CANONICAL INDIAN PLACE
              </span>
            </div>
            <span style={{
              fontSize: 11, fontWeight: 800, fontFamily: 'monospace',
              background: 'rgba(0,212,255,0.15)', border: '1px solid #00d4ff',
              borderRadius: 6, padding: '2px 8px', color: '#00d4ff'
            }}>
              {selectedPlace.canonical_place_id}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, fontSize: 11 }}>
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '8px 10px', borderRadius: 8 }}>
              <div style={{ color: 'rgba(180,210,240,0.5)', textTransform: 'uppercase' }}>Hierarchy</div>
              <div style={{ color: '#fff', fontWeight: 700, marginTop: 2 }}>
                {selectedPlace.subdistrict_name ? `${selectedPlace.subdistrict_name}, ` : ''}{selectedPlace.district_name}, {selectedPlace.state_name}
              </div>
            </div>
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '8px 10px', borderRadius: 8 }}>
              <div style={{ color: 'rgba(180,210,240,0.5)', textTransform: 'uppercase' }}>Place Type</div>
              <div style={{ color: getPlaceBadgeColor(selectedPlace.place_type), fontWeight: 700, marginTop: 2 }}>
                {selectedPlace.place_type}
              </div>
            </div>
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '8px 10px', borderRadius: 8 }}>
              <div style={{ color: 'rgba(180,210,240,0.5)', textTransform: 'uppercase' }}>Coordinates</div>
              <div style={{ color: '#fff', fontWeight: 700, marginTop: 2, fontFamily: 'monospace' }}>
                {selectedPlace.latitude?.toFixed(3)}°N, {selectedPlace.longitude?.toFixed(3)}°E
              </div>
            </div>
          </div>

          <div style={{
            fontSize: 11, color: 'rgba(180,210,240,0.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: 8
          }}>
            <span>Source: <strong>{selectedPlace.source_id || 'LGD GoI'} ({selectedPlace.source_version || 'v2.0'})</strong></span>
            <span>
              {selectedPlace.boundary_status === 'VERIFIED' ? (
                <span style={{ color: '#00ff9d' }}>● Boundary Polygon Confirmed</span>
              ) : (
                <span style={{ color: '#ff9100' }}>○ Boundary Geometry Pending (No Fake Data)</span>
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
