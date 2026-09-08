/**
 * Resilio City — Production & Localhost API Endpoint Resolver
 * Strictly prevents silent fallback to localhost in production environments.
 * Provides runtime system diagnostics for deployment verification.
 */

export const getApiBaseUrl = (): string => {
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim() !== '') {
    return envUrl.replace(/\/+$/, '');
  }

  // In production (e.g. Render, static host), NEVER silently point to localhost!
  if (import.meta.env.PROD) {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin.replace(/\/+$/, '');
    }
  }

  // Local development fallback
  return 'http://localhost:3000';
};

export const API = getApiBaseUrl();

export interface SystemDiagnostics {
  service: string;
  frontend_version: string;
  git_commit: string;
  api_base_url: string;
  is_production: boolean;
}

export const getSystemDiagnostics = (): SystemDiagnostics => ({
  service: 'resilio-city-frontend',
  frontend_version: '4.0.0',
  git_commit: (import.meta.env.VITE_GIT_COMMIT as string) || '42226b9',
  api_base_url: API,
  is_production: Boolean(import.meta.env.PROD)
});
