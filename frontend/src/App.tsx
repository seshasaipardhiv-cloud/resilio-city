import { useState, useEffect } from 'react';
import EntryPage from './pages/EntryPage';
import AuthPage from './pages/AuthPage';
import PetitionPage from './pages/PetitionPage';
import AdminDashboard from './pages/AdminDashboard';
import Landing from './pages/Landing';
import MapView from './pages/MapView';
import CityTransition, { type CityTransitionReadyPayload } from './components/CityTransition';
import ResilioErrorBoundary from './components/ResilioErrorBoundary';
import { initProductionPrewarm } from './utils/prewarm';
import './index.css';

export type Page =
  | 'entry'
  | 'auth'
  | 'petition'
  | 'admin'
  | 'landing'
  | 'transition'
  | 'map';

interface AuthState {
  token: string;
  user: any;
  role: 'user' | 'admin';
}

export default function App() {
  const [page, setPage] = useState<Page>('entry');
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [activeCityId, setActiveCityId] = useState<string | null>(null);
  const [activeCityName, setActiveCityName] = useState<string>('');
  const [transitionCity, setTransitionCity] = useState<{ id: string; name: string } | null>(null);
  const [preloadedCityData, setPreloadedCityData] = useState<CityTransitionReadyPayload | null>(null);

  // Pre-warm backend and restore session on load
  useEffect(() => {
    const cleanupPrewarm = initProductionPrewarm();

    const adminToken = localStorage.getItem('resilio_admin_token');
    const userToken = localStorage.getItem('resilio_token');
    const userStr = localStorage.getItem('resilio_user');

    const handleLocationChange = () => {
      const params = new URLSearchParams(window.location.search);
      const pageParam = params.get('page');
      if (pageParam === 'petition') {
        setPage('petition');
      } else if (pageParam === 'admin') {
        setPage('admin');
      }
      const cityParam = params.get('city');
      if (cityParam) {
        const cleanName = cityParam.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        setActiveCityId(cityParam);
        setActiveCityName(cleanName);
        setPage('map');
      }
    };

    handleLocationChange();
    window.addEventListener('popstate', handleLocationChange);

    if (adminToken) {
      setAuth({ token: adminToken, user: { username: 'Pardhiv', role: 'admin' }, role: 'admin' });
      // Don't auto-redirect to admin — stay on entry for clean UX
    } else if (userToken && userStr) {
      try {
        const user = JSON.parse(userStr);
        setAuth({ token: userToken, user, role: 'user' });
        // Don't auto-redirect — let them choose from entry
      } catch { /* ignore */ }
    }

    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      cleanupPrewarm();
    };
  }, []);

  const handleAuthSuccess = (token: string, user: any, role: 'user' | 'admin') => {
    setAuth({ token, user, role });
    if (role === 'admin') {
      setPage('admin');
    } else {
      setPage('landing');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('resilio_token');
    localStorage.removeItem('resilio_user');
    localStorage.removeItem('resilio_admin_token');
    setAuth(null);
    setPage('entry');
  };

  const handleSelectCity = (cityId: string, cityName: string) => {
    setTransitionCity({ id: cityId, name: cityName });
    setPage('transition');
  };

  const handleTransitionReady = (payload: CityTransitionReadyPayload) => {
    setActiveCityId(payload.cityId);
    setActiveCityName(payload.cityName);
    setPreloadedCityData(payload);
    setPage('map');
  };

  const handleTransitionCancel = () => {
    setTransitionCity(null);
    setPage('landing');
  };

  // ─── Entry page: Visit Website → Auth → Landing, Petition → Petition form ──
  if (page === 'entry') {
    return (
      <>
        <div className="app-bg" />
        <div className="app-bg-reflection" />
        <div className="scanlines" />
        <EntryPage
          onVisitWebsite={() => {
            if (auth) {
              if (auth.role === 'admin') setPage('admin');
              else setPage('landing');
            } else {
              setPage('auth');
            }
          }}
          onFilePetition={() => setPage('petition')}
        />
      </>
    );
  }

  if (page === 'auth') {
    return (
      <>
        <div className="app-bg" />
        <div className="scanlines" />
        <AuthPage
          onSuccess={handleAuthSuccess}
          onBack={() => setPage('entry')}
        />
      </>
    );
  }

  if (page === 'petition') {
    return (
      <>
        <div className="app-bg" />
        <div className="scanlines" />
        <PetitionPage
          onBack={() => setPage('entry')}
          prefilledFromUser={auth?.role === 'user' ? auth.user : null}
        />
      </>
    );
  }

  if (page === 'admin') {
    const adminToken = (auth?.role === 'admin' ? auth.token : '') || localStorage.getItem('resilio_admin_token') || '';
    if (adminToken) {
      return (
        <AdminDashboard
          token={adminToken}
          onLogout={handleLogout}
          onGoToCity={handleSelectCity}
        />
      );
    }
    return (
      <AuthPage
        onSuccess={handleAuthSuccess}
        onBack={() => setPage('entry')}
      />
    );
  }

  if (page === 'transition' && transitionCity) {
    return (
      <CityTransition
        cityId={transitionCity.id}
        cityName={transitionCity.name}
        onReady={handleTransitionReady}
        onCancel={handleTransitionCancel}
      />
    );
  }

  if (page === 'landing') {
    return (
      <>
        <div className="app-bg" />
        <div className="app-bg-reflection" />
        <div className="scanlines" />
        {/* User navbar */}
        {auth && (
          <div style={{
            position: 'fixed', top: 0, right: 0, zIndex: 999,
            padding: '12px 24px', display: 'flex', alignItems: 'center', gap: 12,
            background: 'rgba(3,8,18,0.85)', backdropFilter: 'blur(20px)',
            borderBottom: '1px solid rgba(0,212,255,0.1)',
            borderLeft: '1px solid rgba(0,212,255,0.1)',
            borderBottomLeftRadius: 16
          }}>
            <span style={{ fontSize: 13, color: 'rgba(0,212,255,0.8)', fontFamily: 'Space Grotesk', fontWeight: 700 }}>
              👤 {auth.user?.name || auth.user?.email || 'User'}
            </span>
            <button
              onClick={() => setPage('petition')}
              style={{
                background: 'rgba(255,140,0,0.1)', border: '1px solid rgba(255,140,0,0.4)',
                borderRadius: 8, padding: '6px 14px', color: '#ffa040',
                fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 12, cursor: 'pointer'
              }}
            >📋 File Petition</button>
            <button
              onClick={handleLogout}
              style={{
                background: 'rgba(255,59,107,0.08)', border: '1px solid rgba(255,59,107,0.3)',
                borderRadius: 8, padding: '6px 14px', color: '#ff6b8a',
                fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 12, cursor: 'pointer'
              }}
            >Logout</button>
          </div>
        )}
        <Landing onSelectCity={handleSelectCity} />
      </>
    );
  }

  if (page === 'map' && activeCityId) {
    return (
      <ResilioErrorBoundary
        scope="MAP_VIEW"
        cityName={activeCityName}
        onRetry={() => {
          handleSelectCity(activeCityId, activeCityName);
        }}
        onReturnToCities={() => setPage('landing')}
      >
        <div className="app-bg" />
        <div className="scanlines" />
        <MapView
          cityId={activeCityId}
          cityName={activeCityName}
          preloadedData={preloadedCityData}
          onSwitchCity={handleSelectCity}
          onBack={() => setPage('landing')}
        />
      </ResilioErrorBoundary>
    );
  }

  // Fallback
  return (
    <>
      <div className="app-bg" />
      <div className="app-bg-reflection" />
      <div className="scanlines" />
      <EntryPage
        onVisitWebsite={() => setPage('auth')}
        onFilePetition={() => setPage('petition')}
      />
    </>
  );
}
