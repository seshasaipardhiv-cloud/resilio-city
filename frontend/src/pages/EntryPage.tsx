import { useState, useEffect, useRef } from 'react';
import bgCar from '../assets/bg_auth.png';

interface Props {
  onVisitWebsite: () => void;
  onFilePetition: () => void;
}

export default function EntryPage({ onVisitWebsite, onFilePetition }: Props) {
  const [mounted, setMounted] = useState(false);
  const [hoverBtn, setHoverBtn] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => { setTimeout(() => setMounted(true), 100); }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    window.addEventListener('resize', resize);

    // Dual-layer particles: embers (warm) + data-motes (cool)
    type Particle = { x: number; y: number; vx: number; vy: number; size: number; opacity: number; hue: number; type: 'ember' | 'mote' };
    const particles: Particle[] = [
      ...Array.from({ length: 45 }, (): Particle => ({
        x: Math.random() * window.innerWidth,
        y: window.innerHeight + Math.random() * 100,
        vx: (Math.random() - 0.5) * 0.6,
        vy: -(0.4 + Math.random() * 1.2),
        size: 1 + Math.random() * 2.5,
        opacity: 0.2 + Math.random() * 0.6,
        hue: 15 + Math.random() * 35,
        type: 'ember',
      })),
      ...Array.from({ length: 30 }, (): Particle => ({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx: (Math.random() - 0.5) * 0.3,
        vy: -(0.1 + Math.random() * 0.3),
        size: 0.5 + Math.random() * 1.5,
        opacity: 0.1 + Math.random() * 0.35,
        hue: 190 + Math.random() * 30,
        type: 'mote',
      })),
    ];

    // Connection lines between nearby motes
    let animId: number;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw connections between motes
      const motes = particles.filter(p => p.type === 'mote');
      for (let i = 0; i < motes.length; i++) {
        for (let j = i + 1; j < motes.length; j++) {
          const dx = motes[i].x - motes[j].x;
          const dy = motes[i].y - motes[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            ctx.beginPath();
            ctx.moveTo(motes[i].x, motes[i].y);
            ctx.lineTo(motes[j].x, motes[j].y);
            ctx.strokeStyle = `rgba(0, 200, 255, ${0.04 * (1 - dist / 120)})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        }
      }

      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.type === 'ember' && p.y < -10) { p.y = canvas.height + 10; p.x = Math.random() * canvas.width; }
        if (p.type === 'mote') {
          if (p.y < -10) p.y = canvas.height + 10;
          if (p.x < -10) p.x = canvas.width + 10;
          if (p.x > canvas.width + 10) p.x = -10;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        if (p.type === 'ember') {
          ctx.fillStyle = `hsla(${p.hue}, 90%, 65%, ${p.opacity})`;
          ctx.shadowBlur = 6;
          ctx.shadowColor = `hsla(${p.hue}, 90%, 65%, 0.3)`;
        } else {
          ctx.fillStyle = `hsla(${p.hue}, 80%, 70%, ${p.opacity})`;
          ctx.shadowBlur = 4;
          ctx.shadowColor = `hsla(${p.hue}, 80%, 70%, 0.2)`;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
      });
      animId = requestAnimationFrame(draw);
    };
    animId = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', resize); };
  }, []);

  const techLabels = [
    { icon: '🤖', label: 'YOLOv8', color: '#ffd200' },
    { icon: '🗺️', label: 'OSM', color: '#00ff9d' },
    { icon: '⚡', label: 'DeckGL', color: '#00d4ff' },
    { icon: '🧠', label: 'GeoAI', color: '#bd93f9' },
  ];

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      backgroundImage: `url(${bgCar})`,
      backgroundSize: 'cover', backgroundPosition: 'center bottom',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      overflow: 'hidden', fontFamily: "'Space Grotesk', sans-serif"
    }}>
      {/* Dark overlay — cinematic gradient */}
      <div style={{
        position: 'absolute', inset: 0, zIndex: 1,
        background: 'linear-gradient(180deg, rgba(2,4,10,0.93) 0%, rgba(3,5,12,0.72) 35%, rgba(4,6,14,0.6) 60%, rgba(2,3,8,0.92) 100%)',
      }} />

      {/* Aurora orbs */}
      <div className="aurora-orb" style={{ width: 300, height: 300, top: '10%', left: '5%', background: 'rgba(255,100,0,0.08)', zIndex: 2, animationDelay: '0s' }} />
      <div className="aurora-orb" style={{ width: 250, height: 250, top: '60%', right: '10%', background: 'rgba(0,180,255,0.06)', zIndex: 2, animationDelay: '-3s' }} />
      <div className="aurora-orb" style={{ width: 200, height: 200, bottom: '20%', left: '40%', background: 'rgba(189,147,249,0.05)', zIndex: 2, animationDelay: '-5s' }} />

      {/* Ember canvas */}
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none' }} />

      {/* Horizontal glow line at mid-level */}
      <div style={{
        position: 'absolute', bottom: '30%', left: 0, right: 0, height: 1, zIndex: 4,
        background: 'linear-gradient(90deg, transparent 5%, rgba(255,140,0,0.25) 30%, rgba(255,80,0,0.35) 50%, rgba(255,140,0,0.25) 70%, transparent 95%)',
        filter: 'blur(2px)',
      }} />

      {/* Content */}
      <div style={{ position: 'relative', zIndex: 5, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0, maxWidth: 700, padding: '0 24px' }}>

        {/* Top badge */}
        <div style={{
          opacity: mounted ? 1 : 0, transform: mounted ? 'translateY(0)' : 'translateY(-20px)',
          transition: 'all 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
          background: 'linear-gradient(135deg, rgba(255,120,0,0.12), rgba(255,80,0,0.06))',
          border: '1px solid rgba(255,120,0,0.25)',
          borderRadius: 30, padding: '8px 24px', fontSize: 11, fontWeight: 700,
          color: 'rgba(255,190,100,0.9)', letterSpacing: 3, textTransform: 'uppercase' as const, marginBottom: 28,
          backdropFilter: 'blur(10px)',
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <span style={{ fontSize: 15 }}>🇮🇳</span>
          India's National Urban Digital Twin Platform
        </div>

        {/* Main Logo */}
        <div style={{
          opacity: mounted ? 1 : 0, transform: mounted ? 'translateY(0) scale(1)' : 'translateY(-30px) scale(0.95)',
          transition: 'all 1s cubic-bezier(0.16, 1, 0.3, 1) 0.1s',
          textAlign: 'center', marginBottom: 8
        }}>
          <div style={{
            fontWeight: 900, fontSize: 'clamp(56px, 9vw, 100px)',
            background: 'linear-gradient(135deg, #ff8c00 0%, #ffd700 25%, #fff8e0 48%, #ffd700 52%, #ff8c00 75%, #ff5500 100%)',
            backgroundSize: '200% auto',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            letterSpacing: 6, lineHeight: 1,
            filter: 'drop-shadow(0 0 60px rgba(255,140,0,0.4)) drop-shadow(0 4px 12px rgba(0,0,0,0.5))',
            animation: 'shimmerText 6s linear infinite',
          }}>
            RESILIO CITY
          </div>
        </div>

        {/* Subtitle with gradient */}
        <div style={{
          opacity: mounted ? 1 : 0, transform: mounted ? 'translateY(0)' : 'translateY(15px)',
          transition: 'all 0.9s cubic-bezier(0.16, 1, 0.3, 1) 0.15s',
          fontSize: 'clamp(11px, 1.3vw, 15px)', 
          background: 'linear-gradient(90deg, rgba(200,170,120,0.6), rgba(255,200,140,0.9), rgba(200,170,120,0.6))',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          letterSpacing: 6, textTransform: 'uppercase' as const, marginBottom: 12, fontWeight: 600,
        }}>
          AI · Infrastructure Intelligence · Disaster Resilience
        </div>

        {/* Description */}
        <div style={{
          opacity: mounted ? 1 : 0, transition: 'all 0.9s ease 0.25s',
          fontSize: 14, color: 'rgba(180,165,140,0.65)', textAlign: 'center',
          maxWidth: 500, lineHeight: 1.6, marginBottom: 36, fontWeight: 400,
          fontFamily: 'Inter, sans-serif',
        }}>
          Real-time road condition monitoring, multi-hazard simulation,
          and AI-powered infrastructure resilience for smart cities
        </div>

        {/* Tech badges row */}
        <div style={{
          opacity: mounted ? 1 : 0, transition: 'all 0.8s ease 0.3s',
          display: 'flex', gap: 10, marginBottom: 44, flexWrap: 'wrap', justifyContent: 'center',
        }}>
          {techLabels.map((t, i) => (
            <div key={t.label} style={{
              fontSize: 11, fontWeight: 700, color: t.color,
              background: `${t.color}10`, border: `1px solid ${t.color}30`,
              borderRadius: 20, padding: '5px 14px',
              display: 'flex', alignItems: 'center', gap: 6,
              backdropFilter: 'blur(8px)',
              animation: mounted ? `fadeSlideIn 0.5s ${0.4 + i * 0.08}s cubic-bezier(0.16,1,0.3,1) forwards` : 'none',
              opacity: 0,
            }}>
              <span>{t.icon}</span> {t.label}
            </div>
          ))}
        </div>

        {/* Divider */}
        <div style={{
          opacity: mounted ? 1 : 0, transition: 'all 1s ease 0.35s',
          width: 320, height: 1,
          background: 'linear-gradient(90deg, transparent, rgba(255,140,0,0.5), rgba(0,200,255,0.3), transparent)',
          marginBottom: 44
        }} />

        {/* Buttons */}
        <div style={{
          opacity: mounted ? 1 : 0, transform: mounted ? 'translateY(0)' : 'translateY(30px)',
          transition: 'all 0.9s cubic-bezier(0.16, 1, 0.3, 1) 0.45s',
          display: 'flex', gap: 20, flexWrap: 'wrap', justifyContent: 'center'
        }}>
          {/* Visit Website Button */}
          <button
            onClick={onVisitWebsite}
            onMouseEnter={() => setHoverBtn('visit')}
            onMouseLeave={() => setHoverBtn(null)}
            style={{
              position: 'relative', overflow: 'hidden',
              background: hoverBtn === 'visit'
                ? 'linear-gradient(135deg, rgba(255,140,0,0.3), rgba(255,80,0,0.18))'
                : 'linear-gradient(135deg, rgba(255,140,0,0.18), rgba(255,80,0,0.08))',
              border: `1px solid ${hoverBtn === 'visit' ? 'rgba(255,140,0,0.8)' : 'rgba(255,140,0,0.5)'}`,
              borderRadius: 16, padding: '18px 44px',
              color: '#fff', fontFamily: 'Space Grotesk', fontWeight: 800,
              fontSize: 16, cursor: 'pointer', letterSpacing: 1.5,
              backdropFilter: 'blur(12px)',
              boxShadow: hoverBtn === 'visit'
                ? '0 16px 48px rgba(255,140,0,0.35), inset 0 1px 0 rgba(255,200,100,0.3)'
                : '0 4px 24px rgba(255,140,0,0.15), inset 0 1px 0 rgba(255,200,100,0.15)',
              transition: 'all 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)',
              transform: hoverBtn === 'visit' ? 'translateY(-4px) scale(1.03)' : 'translateY(0) scale(1)',
              display: 'flex', alignItems: 'center', gap: 14
            }}
          >
            {/* Light sweep */}
            <div style={{
              position: 'absolute', top: 0, left: '-30%', width: '30%', height: '100%',
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.12), transparent)',
              animation: hoverBtn === 'visit' ? 'lightSweep 0.8s ease forwards' : 'none',
              pointerEvents: 'none',
            }} />
            <span style={{ fontSize: 24, filter: 'drop-shadow(0 2px 6px rgba(255,140,0,0.3))' }}>🏙️</span>
            <div>
              <div style={{ textShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>EXPLORE CITIES</div>
              <div style={{ fontSize: 11, fontWeight: 500, opacity: 0.7, marginTop: 3 }}>Digital twin infrastructure</div>
            </div>
          </button>

          {/* File Petition Button */}
          <button
            onClick={onFilePetition}
            onMouseEnter={() => setHoverBtn('petition')}
            onMouseLeave={() => setHoverBtn(null)}
            style={{
              position: 'relative', overflow: 'hidden',
              background: hoverBtn === 'petition'
                ? 'rgba(255,255,255,0.08)'
                : 'rgba(255,255,255,0.03)',
              border: `1px solid ${hoverBtn === 'petition' ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.2)'}`,
              borderRadius: 16, padding: '18px 44px',
              color: 'rgba(220,200,170,0.9)', fontFamily: 'Space Grotesk', fontWeight: 800,
              fontSize: 16, cursor: 'pointer', letterSpacing: 1.5,
              backdropFilter: 'blur(12px)',
              boxShadow: hoverBtn === 'petition'
                ? '0 16px 48px rgba(0,0,0,0.5)'
                : '0 4px 20px rgba(0,0,0,0.3)',
              transition: 'all 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)',
              transform: hoverBtn === 'petition' ? 'translateY(-4px) scale(1.03)' : 'translateY(0) scale(1)',
              display: 'flex', alignItems: 'center', gap: 14
            }}
          >
            <span style={{ fontSize: 24 }}>📋</span>
            <div>
              <div>FILE A PETITION</div>
              <div style={{ fontSize: 11, fontWeight: 500, opacity: 0.6, marginTop: 3 }}>Request city to be added</div>
            </div>
          </button>
        </div>

        {/* Bottom stats */}
        <div style={{
          opacity: mounted ? 1 : 0, transition: 'all 1s ease 0.65s',
          display: 'flex', gap: 40, marginTop: 56, flexWrap: 'wrap', justifyContent: 'center'
        }}>
          {[
            { val: '50+', label: 'Cities', color: '#ffd200' },
            { val: 'LIVE', label: 'OSM Data', color: '#00ff9d' },
            { val: 'AI', label: 'Engine', color: '#00d4ff' },
            { val: '∞', label: 'Scale', color: '#bd93f9' },
          ].map(s => (
            <div key={s.label} style={{ textAlign: 'center' }}>
              <div style={{
                fontSize: 26, fontWeight: 900, lineHeight: 1,
                background: `linear-gradient(135deg, ${s.color}, ${s.color}aa)`,
                WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                filter: `drop-shadow(0 0 8px ${s.color}40)`,
              }}>{s.val}</div>
              <div style={{ fontSize: 10, color: 'rgba(180,150,100,0.6)', marginTop: 6, letterSpacing: 2, textTransform: 'uppercase' as const, fontWeight: 600 }}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom vignette */}
      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0, height: 140, zIndex: 4,
        background: 'linear-gradient(0deg, rgba(2,3,8,0.95) 0%, transparent 100%)',
        pointerEvents: 'none'
      }} />

      {/* Version watermark */}
      <div style={{
        position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
        zIndex: 6, fontSize: 10, color: 'rgba(120,100,70,0.3)', letterSpacing: 2,
        fontFamily: 'JetBrains Mono, monospace',
      }}>
        v4.0.0 · Powered by OpenStreetMap
      </div>
    </div>
  );
}
