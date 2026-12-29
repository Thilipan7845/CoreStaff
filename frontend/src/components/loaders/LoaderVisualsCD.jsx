import { useId } from 'react';

/**
 * Category C (21–30): Liquid, Fluid & Gradient Loaders
 * Category D (31–40): Particle & Connection-Based Loaders
 */
export default function VisualCD({ variant, px }) {
  const Component = VISUALS_CD[variant];
  return Component ? <Component px={px} /> : null;
}

// =========================================================
// CATEGORY C: LIQUID, FLUID & GRADIENT (21–30)
// =========================================================

function LiquidFillingContainer({ px }) {
  const uid = useId();
  return (
    <div
      className="relative overflow-hidden rounded-2xl"
      style={{
        width: px * 0.78,
        height: px * 0.88,
        border: '1.8px solid var(--ems-glass-border)',
        background: 'var(--ems-glass)',
      }}
    >
      <div
        className="absolute inset-x-0 bottom-0 h-full"
        style={{
          animation: 'emsLiquidRise 3.2s ease-in-out infinite',
        }}
      >
        <svg viewBox="0 0 120 30" preserveAspectRatio="none" className="w-[200%] h-4 -mt-3" style={{ animation: 'emsWaveSlide 2s linear infinite' }}>
          <defs>
            <linearGradient id={`lfc-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--ems-mint)" />
              <stop offset="100%" stopColor="var(--ems-teal)" />
            </linearGradient>
          </defs>
          <path
            d="M0 15 Q 15 5, 30 15 T 60 15 T 90 15 T 120 15 V 30 H 0 Z"
            fill={`url(#lfc-${uid})`}
          />
        </svg>
        <div
          className="h-full w-full"
          style={{ background: 'linear-gradient(180deg, var(--ems-mint), var(--ems-teal))' }}
        />
      </div>
      {[0, 1, 2].map((b) => (
        <span
          key={b}
          className="absolute bottom-2 rounded-full bg-white/70"
          style={{
            width: 4 + b,
            height: 4 + b,
            left: `${24 + b * 24}%`,
            animation: `emsBubbleRise 2.1s ease-in ${b * 0.5}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

function MorphingGradientWaves({ px }) {
  const uid = useId();
  return (
    <svg width={px} height={px} viewBox="0 0 64 64" className="overflow-hidden rounded-2xl">
      <defs>
        <linearGradient id={`mgw-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--ems-mint)" stopOpacity="0.85" />
          <stop offset="100%" stopColor="var(--ems-teal)" stopOpacity="0.45" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="14" fill="var(--ems-track)" />
      <g style={{ animation: 'emsWaveSlide 2.6s linear infinite' }}>
        <path
          d="M0 36 Q 16 24, 32 36 T 64 36 T 96 36 T 128 36 V 64 H 0 Z"
          fill={`url(#mgw-${uid})`}
        />
      </g>
      <g style={{ animation: 'emsWaveSlide 3.6s linear reverse infinite', opacity: 0.6 }}>
        <path
          d="M0 40 Q 16 50, 32 40 T 64 40 T 96 40 T 128 40 V 64 H 0 Z"
          fill="var(--ems-navy)"
        />
      </g>
    </svg>
  );
}

function FluidMotionCircular({ px }) {
  return (
    <div className="relative flex items-center justify-center" style={{ width: px, height: px }}>
      <div
        className="absolute inset-1 rounded-full"
        style={{
          border: '3px solid transparent',
          borderTopColor: 'var(--ems-mint)',
          borderRightColor: 'var(--ems-teal)',
          animation: 'emsSpin 1.4s cubic-bezier(0.6, 0.1, 0.4, 0.9) infinite',
        }}
      />
      <div
        className="absolute inset-2.5 rounded-full"
        style={{
          border: '2.5px solid transparent',
          borderBottomColor: 'var(--ems-teal)',
          borderLeftColor: 'var(--ems-navy)',
          animation: 'emsSpinReverse 1.9s ease-in-out infinite',
        }}
      />
      <div
        className="rounded-full"
        style={{
          width: px * 0.28,
          height: px * 0.28,
          background: 'linear-gradient(135deg, var(--ems-mint), var(--ems-teal))',
          animation: 'emsBlobMorph 2.4s ease-in-out infinite',
        }}
      />
    </div>
  );
}

function LiquidMetalEffect({ px }) {
  return (
    <div className="relative flex items-center justify-center" style={{ width: px, height: px }}>
      <div
        className="relative overflow-hidden"
        style={{
          width: px * 0.76,
          height: px * 0.76,
          background:
            'radial-gradient(circle at 32% 28%, #ffffff 0%, #cbd5e1 35%, #64748b 72%, #1e293b 100%)',
          boxShadow: 'inset 0 2px 6px rgba(255,255,255,0.8), 0 8px 20px -6px rgba(15,23,42,0.35)',
          animation: 'emsBlobMorph 3.2s ease-in-out infinite',
        }}
      >
        <div
          className="absolute inset-y-0 w-1/2"
          style={{
            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.65), transparent)',
            animation: 'emsShimmerSweep 2s ease-in-out infinite',
          }}
        />
      </div>
    </div>
  );
}

function ExpandingEnergyRings({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      {[0, 1, 2, 3].map((i) => (
        <circle
          key={i}
          cx="32"
          cy="32"
          r="26"
          fill="none"
          stroke={i % 2 === 0 ? 'var(--ems-mint)' : 'var(--ems-teal)'}
          strokeWidth="1.8"
          strokeDasharray="24 10"
          style={{
            transformOrigin: '32px 32px',
            animation: `emsTunnelRing 2.2s ease-out ${i * 0.55}s infinite`,
          }}
        />
      ))}
      <circle cx="32" cy="32" r="4" fill="var(--ems-mint)" />
    </svg>
  );
}

function DynamicFluidBlob({ px }) {
  return (
    <div className="relative flex items-center justify-center" style={{ width: px, height: px }}>
      <div
        className="absolute"
        style={{
          width: px * 0.78,
          height: px * 0.78,
          background: 'var(--ems-glow)',
          animation: 'emsBlobMorphReverse 4s ease-in-out infinite',
        }}
      />
      <div
        className="absolute"
        style={{
          width: px * 0.56,
          height: px * 0.56,
          background: 'linear-gradient(135deg, var(--ems-mint), var(--ems-teal))',
          animation: 'emsBlobMorph 3s ease-in-out infinite',
        }}
      />
    </div>
  );
}

function FlowingWaveLayers({ px }) {
  return (
    <div
      className="relative flex items-center justify-center overflow-hidden rounded-full"
      style={{
        width: px * 0.86,
        height: px * 0.86,
        border: '1.5px solid var(--ems-glass-border)',
        background: 'var(--ems-track)',
      }}
    >
      <svg viewBox="0 0 120 60" className="w-[200%] h-full" style={{ animation: 'emsWaveSlide 2.2s linear infinite' }}>
        <path
          d="M0 32 Q 15 18, 30 32 T 60 32 T 90 32 T 120 32"
          fill="none"
          stroke="var(--ems-mint)"
          strokeWidth="3"
        />
        <path
          d="M0 38 Q 15 24, 30 38 T 60 38 T 90 38 T 120 38"
          fill="none"
          stroke="var(--ems-teal)"
          strokeWidth="2.4"
          opacity="0.75"
        />
        <path
          d="M0 44 Q 15 30, 30 44 T 60 44 T 90 44 T 120 44"
          fill="none"
          stroke="var(--ems-navy)"
          strokeWidth="1.8"
          opacity="0.45"
        />
      </svg>
    </div>
  );
}

function AnimatedGradientMesh({ px }) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl"
      style={{
        width: px * 0.82,
        height: px * 0.82,
        border: '1px solid var(--ems-glass-border)',
        background: 'var(--ems-glass)',
      }}
    >
      <div
        className="absolute inset-0 rounded-full blur-md"
        style={{
          background: 'var(--ems-mint)',
          opacity: 0.55,
          animation: 'emsMeshDriftA 3.5s ease-in-out infinite',
        }}
      />
      <div
        className="absolute inset-0 rounded-full blur-md"
        style={{
          background: 'var(--ems-teal)',
          opacity: 0.55,
          animation: 'emsMeshDriftB 3.5s ease-in-out infinite',
        }}
      />
    </div>
  );
}

function LiquidDisplacement({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="24" fill="none" stroke="var(--ems-track)" strokeWidth="3" />
      <g style={{ transformOrigin: '32px 32px', animation: 'emsSpin 2.4s linear infinite' }}>
        <circle cx="32" cy="10" r="5" fill="var(--ems-mint)" />
        <circle cx="52" cy="38" r="4" fill="var(--ems-teal)" />
        <circle cx="14" cy="40" r="3.5" fill="var(--ems-navy)" opacity="0.7" />
      </g>
      <circle
        cx="32"
        cy="32"
        r="10"
        fill="var(--ems-mint)"
        fillOpacity="0.25"
        stroke="var(--ems-teal)"
        strokeWidth="1.8"
        style={{ transformOrigin: '32px 32px', animation: 'emsPulseScale 1.8s ease-in-out infinite' }}
      />
    </svg>
  );
}

function FlowingGradientRibbons({ px }) {
  const uid = useId();
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <defs>
        <linearGradient id={`fgr-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--ems-mint)" />
          <stop offset="100%" stopColor="var(--ems-teal)" />
        </linearGradient>
      </defs>
      <path
        d="M10 42 C 20 12, 44 12, 54 42"
        fill="none"
        stroke={`url(#fgr-${uid})`}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeDasharray="44 80"
        style={{ animation: 'emsDashFlow 1.8s linear infinite' }}
      />
      <path
        d="M10 22 C 20 52, 44 52, 54 22"
        fill="none"
        stroke="var(--ems-navy)"
        strokeOpacity="0.6"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray="36 80"
        style={{ animation: 'emsDashFlow 2.2s linear reverse infinite' }}
      />
    </svg>
  );
}

// =========================================================
// CATEGORY D: PARTICLE & CONNECTION-BASED (31–40)
// =========================================================

function ParticleNetwork({ px }) {
  const nodes = [
    [16, 18],
    [48, 16],
    [32, 32],
    [14, 48],
    [50, 46],
  ];
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <g stroke="var(--ems-teal)" strokeWidth="1.4" strokeOpacity="0.55">
        <line x1="16" y1="18" x2="32" y2="32" strokeDasharray="4 4" style={{ animation: 'emsDashFlow 2s linear infinite' }} />
        <line x1="48" y1="16" x2="32" y2="32" strokeDasharray="4 4" style={{ animation: 'emsDashFlow 2s linear infinite' }} />
        <line x1="14" y1="48" x2="32" y2="32" strokeDasharray="4 4" style={{ animation: 'emsDashFlow 2s linear infinite' }} />
        <line x1="50" y1="46" x2="32" y2="32" strokeDasharray="4 4" style={{ animation: 'emsDashFlow 2s linear infinite' }} />
        <line x1="16" y1="18" x2="48" y2="16" strokeOpacity="0.3" />
        <line x1="14" y1="48" x2="50" y2="46" strokeOpacity="0.3" />
      </g>
      {nodes.map(([cx, cy], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={i === 2 ? 4.5 : 3.2}
          fill={i === 2 ? 'var(--ems-mint)' : 'var(--ems-teal)'}
          style={{
            transformOrigin: `${cx}px ${cy}px`,
            animation: `emsPulseScale 1.8s ease-in-out ${i * 0.25}s infinite`,
          }}
        />
      ))}
    </svg>
  );
}

function ConnectingNodes({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <line
        x1="14"
        y1="32"
        x2="50"
        y2="32"
        stroke="var(--ems-mint)"
        strokeWidth="2.2"
        strokeDasharray="16 20"
        style={{ animation: 'emsDashPulse 2s ease-in-out infinite' }}
      />
      <line
        x1="32"
        y1="14"
        x2="32"
        y2="50"
        stroke="var(--ems-teal)"
        strokeWidth="2.2"
        strokeDasharray="16 20"
        style={{ animation: 'emsDashPulse 2s ease-in-out 0.6s infinite' }}
      />
      {[
        [14, 32],
        [50, 32],
        [32, 14],
        [32, 50],
      ].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="4" fill="var(--ems-navy)" stroke="var(--ems-mint)" strokeWidth="1.5" />
      ))}
    </svg>
  );
}

function ParticleExplosionReconstruct({ px }) {
  const offsets = [
    [-12, -12],
    [0, -14],
    [12, -12],
    [-14, 0],
    [14, 0],
    [-12, 12],
    [0, 14],
    [12, 12],
  ];
  return (
    <div className="relative flex items-center justify-center" style={{ width: px, height: px }}>
      <div className="h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--ems-mint)' }} />
      {offsets.map(([tx, ty], i) => (
        <span
          key={i}
          className="absolute h-1.5 w-1.5 rounded-full"
          style={{
            background: i % 2 === 0 ? 'var(--ems-mint)' : 'var(--ems-teal)',
            '--tx': `${tx}px`,
            '--ty': `${ty}px`,
            animation: `emsExplode 2.2s cubic-bezier(0.22, 1, 0.36, 1) ${i * 0.06}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

function OrbitingConstellation({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="22" fill="none" stroke="var(--ems-track)" strokeWidth="1.2" strokeDasharray="3 4" />
      <g style={{ transformOrigin: '32px 32px', animation: 'emsSpin 4.5s linear infinite' }}>
        <polygon points="32,10 51,26 42,49 18,45 14,22" fill="none" stroke="var(--ems-teal)" strokeWidth="1.2" strokeOpacity="0.6" />
        {[
          [32, 10],
          [51, 26],
          [42, 49],
          [18, 45],
          [14, 22],
        ].map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r="2.8" fill={i % 2 === 0 ? 'var(--ems-mint)' : 'var(--ems-teal)'} />
        ))}
      </g>
      <circle cx="32" cy="32" r="3.5" fill="var(--ems-mint)" />
    </svg>
  );
}

function DataTransmissionParticles({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <rect x="8" y="20" width="10" height="24" rx="3" fill="var(--ems-track)" stroke="var(--ems-teal)" strokeWidth="1.5" />
      <rect x="46" y="20" width="10" height="24" rx="3" fill="var(--ems-track)" stroke="var(--ems-mint)" strokeWidth="1.5" />
      {[24, 32, 40].map((y, idx) => (
        <g key={y}>
          <line x1="18" y1={y} x2="46" y2={y} stroke="var(--ems-track)" strokeWidth="1.5" />
          <line
            x1="18"
            y1={y}
            x2="46"
            y2={y}
            stroke={idx === 1 ? 'var(--ems-mint)' : 'var(--ems-teal)'}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray="6 24"
            style={{ animation: `emsDashFlow 1.2s linear ${idx * 0.25}s infinite` }}
          />
        </g>
      ))}
    </svg>
  );
}

function MagneticParticleAttraction({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <ellipse cx="32" cy="32" rx="24" ry="12" fill="none" stroke="var(--ems-track)" strokeWidth="1.2" />
      <ellipse cx="32" cy="32" rx="12" ry="24" fill="none" stroke="var(--ems-track)" strokeWidth="1.2" />
      <circle
        cx="32"
        cy="32"
        r="6"
        fill="var(--ems-mint)"
        style={{ transformOrigin: '32px 32px', animation: 'emsPulseScale 1.5s ease-in-out infinite' }}
      />
      {[0, 90, 180, 270].map((deg, i) => (
        <circle
          key={deg}
          cx="32"
          cy="10"
          r="2.6"
          fill={i % 2 === 0 ? 'var(--ems-teal)' : 'var(--ems-navy)'}
          style={{
            transformOrigin: '32px 32px',
            transform: `rotate(${deg}deg)`,
            animation: `emsSpin 2.6s cubic-bezier(0.5, 0, 0.5, 1) ${i * 0.2}s infinite`,
          }}
        />
      ))}
    </svg>
  );
}

function NeuralNetworkConnections({ px }) {
  const left = [18, 32, 46];
  const mid = [22, 42];
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      {left.map((y1, i) =>
        mid.map((y2, j) => (
          <line
            key={`${i}-${j}`}
            x1="14"
            y1={y1}
            x2="32"
            y2={y2}
            stroke="var(--ems-teal)"
            strokeWidth="1.4"
            strokeDasharray="8 18"
            style={{ animation: `emsDashFlow 1.4s linear ${(i + j) * 0.15}s infinite` }}
          />
        ))
      )}
      {mid.map((y1, j) => (
        <line
          key={`out-${j}`}
          x1="32"
          y1={y1}
          x2="50"
          y2="32"
          stroke="var(--ems-mint)"
          strokeWidth="1.6"
          strokeDasharray="8 18"
          style={{ animation: `emsDashFlow 1.4s linear ${0.4 + j * 0.2}s infinite` }}
        />
      ))}
      {left.map((y, i) => (
        <circle key={`l-${i}`} cx="14" cy={y} r="3" fill="var(--ems-teal)" />
      ))}
      {mid.map((y, i) => (
        <circle key={`m-${i}`} cx="32" cy={y} r="3.4" fill="var(--ems-mint)" />
      ))}
      <circle
        cx="50"
        cy="32"
        r="4"
        fill="var(--ems-mint)"
        style={{ transformOrigin: '50px 32px', animation: 'emsPulseScale 1.4s ease-in-out infinite' }}
      />
    </svg>
  );
}

function MultiDirectionalFlow({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <line x1="8" y1="32" x2="56" y2="32" stroke="var(--ems-track)" strokeWidth="2" />
      <line x1="32" y1="8" x2="32" y2="56" stroke="var(--ems-track)" strokeWidth="2" />
      <line
        x1="8"
        y1="32"
        x2="56"
        y2="32"
        stroke="var(--ems-mint)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="10 38"
        style={{ animation: 'emsDashFlow 1.3s linear infinite' }}
      />
      <line
        x1="32"
        y1="8"
        x2="32"
        y2="56"
        stroke="var(--ems-teal)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="10 38"
        style={{ animation: 'emsDashFlow 1.3s linear 0.65s infinite' }}
      />
      <circle cx="32" cy="32" r="5" fill="var(--ems-navy)" stroke="var(--ems-mint)" strokeWidth="2" />
    </svg>
  );
}

function ParticleSpiral({ px }) {
  const dots = Array.from({ length: 10 }, (_, i) => i);
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <g style={{ transformOrigin: '32px 32px', animation: 'emsSpin 3s linear infinite' }}>
        {dots.map((i) => {
          const angle = i * 0.65;
          const r = 4 + i * 2.2;
          const cx = 32 + Math.cos(angle) * r;
          const cy = 32 + Math.sin(angle) * r;
          return (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={1.6 + (i % 3) * 0.6}
              fill={i % 2 === 0 ? 'var(--ems-mint)' : 'var(--ems-teal)'}
              opacity={0.35 + i * 0.065}
            />
          );
        })}
      </g>
    </svg>
  );
}

function InterconnectedDataNodes({ px }) {
  const pts = [
    [32, 10],
    [51, 21],
    [51, 43],
    [32, 54],
    [13, 43],
    [13, 21],
  ];
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <polygon
        points="32,10 51,21 51,43 32,54 13,43 13,21"
        fill="none"
        stroke="var(--ems-track)"
        strokeWidth="1.8"
      />
      <polygon
        points="32,10 51,21 51,43 32,54 13,43 13,21"
        fill="none"
        stroke="var(--ems-mint)"
        strokeWidth="2.2"
        strokeDasharray="24 110"
        style={{ animation: 'emsDashFlow 2.2s linear infinite' }}
      />
      {pts.map(([cx, cy], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r="3.2"
          fill={i % 2 === 0 ? 'var(--ems-mint)' : 'var(--ems-teal)'}
        />
      ))}
      <circle cx="32" cy="32" r="5" fill="var(--ems-glow)" stroke="var(--ems-teal)" strokeWidth="1.6" />
    </svg>
  );
}

const VISUALS_CD = {
  'liquid-filling-container': LiquidFillingContainer,
  'morphing-gradient-waves': MorphingGradientWaves,
  'fluid-motion-circular': FluidMotionCircular,
  'liquid-metal-effect': LiquidMetalEffect,
  'expanding-energy-rings': ExpandingEnergyRings,
  'dynamic-fluid-blob': DynamicFluidBlob,
  'flowing-wave-layers': FlowingWaveLayers,
  'animated-gradient-mesh': AnimatedGradientMesh,
  'liquid-displacement': LiquidDisplacement,
  'flowing-gradient-ribbons': FlowingGradientRibbons,
  'particle-network': ParticleNetwork,
  'connecting-nodes': ConnectingNodes,
  'particle-explosion-reconstruct': ParticleExplosionReconstruct,
  'orbiting-constellation': OrbitingConstellation,
  'data-transmission-particles': DataTransmissionParticles,
  'magnetic-particle-attraction': MagneticParticleAttraction,
  'neural-network-connections': NeuralNetworkConnections,
  'multi-directional-flow': MultiDirectionalFlow,
  'particle-spiral': ParticleSpiral,
  'interconnected-data-nodes': InterconnectedDataNodes,
};
