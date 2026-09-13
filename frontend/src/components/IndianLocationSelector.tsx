import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export type IndiaPlaceType = 'CITY' | 'MUNICIPALITY' | 'TOWN' | 'VILLAGE' | 'DISTRICT' | 'LOCALITY';

export interface SelectedPlace {
  canonical_place_id: string;
  place_name: string;
  place_type: IndiaPlaceType;
  state_code: string;
  state_name: string;
  district_code?: string;
  district_name: string;
  country: 'India';
  latitude: number;
  longitude: number;
  boundary_status: 'VERIFIED' | 'VALIDATED_COORDINATES_ONLY' | 'BOUNDARY_NOT_AVAILABLE';
  boundary_source: string;
  has_road_network: boolean;
}

interface StateOption {
  state_code: string;
  state_name: string;
  type: 'STATE' | 'UNION_TERRITORY';
  capital: string;
  total_districts: number;
}

interface DistrictOption {
  district_code: string;
  district_name: string;
  state_code: string;
  state_name: string;
}

interface Props {
  onLocationSelect: (location: SelectedPlace | null) => void;
  initialPlaceId?: string;
}

export default function IndianLocationSelector({ onLocationSelect, initialPlaceId }: Props) {
  // Catalogs
  const [states, setStates] = useState<StateOption[]>([]);
  const [districts, setDistricts] = useState<DistrictOption[]>([]);
  const [filteredDistricts, setFilteredDistricts] = useState<DistrictOption[]>([]);

  // Selected hierarchy
  const [selectedState, setSelectedState] = useState<string>('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);

  // Autocomplete search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SelectedPlace[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load States on mount
  useEffect(() => {
    async function fetchStates() {
      try {
        const { data } = await axios.get(`${API}/api/india/states`);
        if (data.success && data.states) {
          setStates(data.states);
        }
      } catch (err) {
        console.warn('Failed to load Indian states:', err);
      }
    }
    fetchStates();
  }, []);

  // Load Districts when state changes
  useEffect(() => {
    if (!selectedState) {
      setFilteredDistricts([]);
      return;
    }
    async function fetchDistricts() {
      try {
        const { data } = await axios.get(`${API}/api/india/districts?state=${encodeURIComponent(selectedState)}`);
        if (data.success && data.districts) {
          setFilteredDistricts(data.districts);
        }
      } catch (err) {
        console.warn('Failed to load districts for state:', selectedState, err);
      }
    }
    fetchDistricts();
  }, [selectedState]);

  // Initial place resolution if provided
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
        if (selectedState) url += `&state=${encodeURIComponent(selectedState)}`;
        if (selectedDistrict) url += `&district=${encodeURIComponent(selectedDistrict)}`;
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
    setSelectedState(place.state_name);
    setSelectedDistrict(place.district_name);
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 1. Country: Fixed Sovereign India */}
      <div>
        <label style={labelStyle}>1. Sovereign Territory (Fixed)</label>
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
                ISO 3166-2:IN · SOVEREIGN TERRITORY ONLY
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

      {/* 2. State and District Selection */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelStyle}>2. State / UT *</label>
          <select
            id="state-selector"
            value={selectedState}
            onChange={(e) => {
              setSelectedState(e.target.value);
              setSelectedDistrict('');
              setSelectedPlace(null);
              onLocationSelect(null);
            }}
            style={{
              ...inputStyle,
              cursor: 'pointer',
              color: selectedState ? '#fff' : 'rgba(180,200,220,0.6)'
            }}
          >
            <option value="" style={{ background: '#080c1a', color: '#999' }}>-- Select Indian State / UT --</option>
            {states.map(s => (
              <option key={s.state_code} value={s.state_name} style={{ background: '#080c1a', color: '#fff' }}>
                {s.state_name} ({s.state_code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={labelStyle}>3. District {selectedState ? '*' : '(Select State First)'}</label>
          <select
            id="district-selector"
            value={selectedDistrict}
            disabled={!selectedState}
            onChange={(e) => {
              setSelectedDistrict(e.target.value);
              setSelectedPlace(null);
              onLocationSelect(null);
            }}
            style={{
              ...inputStyle,
              cursor: selectedState ? 'pointer' : 'not-allowed',
              opacity: selectedState ? 1 : 0.5,
              color: selectedDistrict ? '#fff' : 'rgba(180,200,220,0.6)'
            }}
          >
            <option value="" style={{ background: '#080c1a', color: '#999' }}>-- Filter by District --</option>
            {filteredDistricts.map(d => (
              <option key={d.district_code} value={d.district_name} style={{ background: '#080c1a', color: '#fff' }}>
                {d.district_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. Searchable Place Autocomplete */}
      <div ref={dropdownRef} style={{ position: 'relative' }}>
        <label style={labelStyle}>
          4. Search & Select City / Municipality / Town / Village *
        </label>
        <div style={{ position: 'relative' }}>
          <input
            id="place-search-input"
            type="text"
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder={
              selectedDistrict
                ? `Search places in ${selectedDistrict}, ${selectedState}...`
                : selectedState
                ? `Search places in ${selectedState}...`
                : "Type city, town, municipality or village name (e.g. Hyderabad, Pune, Ghatkesar)..."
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
                    📍 {item.district_name}, {item.state_name} · <span style={{ fontFamily: 'monospace', color: '#00d4ff' }}>{item.canonical_place_id}</span>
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
                {selectedPlace.district_name}, {selectedPlace.state_name}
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
                {selectedPlace.latitude.toFixed(3)}°N, {selectedPlace.longitude.toFixed(3)}°E
              </div>
            </div>
          </div>

          <div style={{
            fontSize: 11, color: 'rgba(180,210,240,0.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: 8
          }}>
            <span>Boundary Source: <strong>{selectedPlace.boundary_source}</strong></span>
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
