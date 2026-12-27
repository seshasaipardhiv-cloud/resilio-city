import { Component, type ErrorInfo, type ReactNode } from 'react';

export type ErrorScope = 'GLOBAL' | 'MAP_VIEW' | 'TRANSITION';

interface Props {
  children: ReactNode;
  scope?: ErrorScope;
  cityName?: string;
  onRetry?: () => void;
  onReturnToCities?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  category: string;
}

export default class ResilioErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    category: 'REACT_RUNTIME_EXCEPTION'
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    let category = 'REACT_RUNTIME_EXCEPTION';
    const msg = (error?.message || '').toLowerCase();
    if (msg.includes('webgl') || msg.includes('three') || msg.includes('shader') || msg.includes('context')) {
      category = 'WEBGL_GRAPHICS_CONTEXT_FAILURE';
    } else if (msg.includes('deck') || msg.includes('layer') || msg.includes('viewstate')) {
      category = 'DECKGL_LAYER_PIPELINE_ERROR';
    } else if (msg.includes('network') || msg.includes('fetch') || msg.includes('timeout') || msg.includes('404') || msg.includes('500')) {
      category = 'API_DATA_SOURCE_FAILURE';
    } else if (msg.includes('initialization') || msg.includes('referenceerror') || msg.includes('undefined')) {
      category = 'STATE_MACHINE_CORRUPTION';
    }

    return {
      hasError: true,
      error,
      category
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`[ResilioErrorBoundary: ${this.props.scope || 'GLOBAL'}]`, error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onRetry) {
      this.props.onRetry();
    } else {
      window.location.reload();
    }
  };

  private handleReturn = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReturnToCities) {
      this.props.onReturnToCities();
    } else {
      window.location.href = '/';
    }
  };

  public render() {
    if (this.state.hasError) {
      const scope = this.props.scope || 'GLOBAL';
      const cityName = this.props.cityName || 'Metropolitan';
      const isMap = scope === 'MAP_VIEW';

      return (
        <div
          style={{
            position: isMap ? 'absolute' : 'fixed',
            inset: 0,
            zIndex: 99999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'radial-gradient(ellipse at 50% 30%, #0c1427 0%, #030712 70%, #01040a 100%)',
            color: '#e2f1ff',
            fontFamily: 'Space Grotesk, system-ui, sans-serif',
            padding: 24,
            overflow: 'hidden'
          }}
        >
          {/* Animated Background Grid */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              opacity: 0.15,
              backgroundImage: `linear-gradient(rgba(0, 212, 255, 0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(0, 212, 255, 0.25) 1px, transparent 1px)`,
              backgroundSize: '40px 40px'
            }}
          />

          {/* Glowing Beacon */}
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: '50%',
              background: 'rgba(255, 59, 107, 0.15)',
              border: '1px solid rgba(255, 59, 107, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 24,
              boxShadow: '0 0 32px rgba(255, 59, 107, 0.3)',
              marginBottom: 16
            }}
          >
            🛡️
          </div>

          {/* Recovery Card */}
          <div
            style={{
              position: 'relative',
              zIndex: 10,
              width: '100%',
              maxWidth: 580,
              background: 'rgba(10, 18, 36, 0.85)',
              border: '1px solid rgba(255, 59, 107, 0.4)',
              borderRadius: 18,
              padding: '32px 36px',
              backdropFilter: 'blur(24px)',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.9), 0 0 24px rgba(255, 59, 107, 0.15)',
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: 11, letterSpacing: 3, color: '#ff3b6b', textTransform: 'uppercase', fontWeight: 800, marginBottom: 8 }}>
              RESILIO CITY · RUNTIME RESILIENCE SHIELD
            </div>

            <h2 style={{ fontSize: 20, fontWeight: 900, color: '#ffffff', margin: '0 0 8px 0', letterSpacing: 0.5 }}>
              {isMap ? `MAP ENGINE INTERRUPTED — ${cityName.toUpperCase()}` : 'CITY PREPARATION INTERRUPTED'}
            </h2>

            <p style={{ fontSize: 13, color: 'rgba(180, 215, 245, 0.7)', margin: '0 0 20px 0', lineHeight: 1.5 }}>
              The resilient rendering engine caught an unexpected runtime anomaly. Zero application state was corrupted.
            </p>

            {/* Error Category Badge */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: 'rgba(255, 59, 107, 0.1)',
                border: '1px solid rgba(255, 59, 107, 0.3)',
                padding: '6px 14px',
                borderRadius: 20,
                fontSize: 11,
                fontWeight: 700,
                color: '#ff6b8b',
                fontFamily: 'monospace',
                marginBottom: 24
              }}
            >
              <span>CLASSIFICATION:</span>
              <span>{this.state.category}</span>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
              <button
                onClick={this.handleRetry}
                style={{
                  background: 'linear-gradient(135deg, #00d4ff 0%, #0088cc 100%)',
                  border: 'none',
                  borderRadius: 10,
                  color: '#020817',
                  padding: '10px 22px',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  boxShadow: '0 4px 16px rgba(0, 212, 255, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <span>🔄</span> Retry Preparation
              </button>

              <button
                onClick={this.handleReturn}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: 10,
                  color: '#e2f1ff',
                  padding: '10px 20px',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <span>🏙️</span> Return to Cities
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
