import { useId } from 'react';

/**
 * Category A (1–10): Premium Abstract & Geometric Loaders
 * Category B (11–20): Advanced 3D & Spatial Loaders
 */
export default function VisualAB({ variant, px }) {
  const Component = VISUALS_AB[variant];
  return Component ? <Component px={px} /> : null;
}

function MorphingPolygons({ px }) {
  const uid = useId();
  return (
    <svg width={px} height={px} viewBox="0 0 64 64" className="overflow-visible">
      <defs>
        <linearGradient id={`mp-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--ems-mint)" />
          <stop offset="100%" stopColor="var(--ems-teal)" />
        </linearGradient>
      </defs>
      <polygon
        fill="none"
        stroke={`url(#mp-${uid})`}
        strokeWidth="2.4"
        strokeLinejoin="round"
        points="32,8 54,24 46,50 18,50 10,24"
        style={{
          transformOrigin: '32px 32px',
          animation: 'emsSpin 4.5s cubic-bezier(0.4, 0, 0.2, 1) infinite',
        }}
      >
        <animate
          attributeName="points"
          dur="4.5s"
          repeatCount="indefinite"
          values="32,8 54,48 10,48; 32,7 55,24 46,51 18,51 9,24; 32,7 53,19 53,45 32,57 11,45 11,19; 32,8 56,32 32,56 8,32; 32,8 54,48 10,48"
        />
      </polygon>
      <polygon
        fill="var(--ems-glow)"
        stroke="var(--ems-navy)"
        strokeOpacity="0.45"
        strokeWidth="1.4"
        points="32,18 44,32 32,46 20,32"
        style={{
          transformOrigin: '32px 32px',
          animation: 'emsSpinReverse 3s ease-in-out infinite',
        }}
      />
    </svg>
  );
}

function Rotating3DCube({ px }) {
  const side = Math.round(px * 0.5);
  const half = side / 2;
  const faceStyle = {
    width: side,
    height: side,
    border: '1.5px solid var(--ems-mint)',
    background: 'linear-gradient(135deg, var(--ems-glow), transparent)',
  };
  return (
    <div className="ems-3d-scene" style={{ width: px, height: px }}>
      <div className="ems-3d-cube" style={{ width: side, height: side }}>
        <div className="ems-3d-face" style={{ ...faceStyle, transform: `translateZ(${half}px)` }} />
        <div className="ems-3d-face" style={{ ...faceStyle, transform: `rotateY(180deg) translateZ(${half}px)` }} />
        <div className="ems-3d-face" style={{ ...faceStyle, transform: `rotateY(90deg) translateZ(${half}px)` }} />
        <div className="ems-3d-face" style={{ ...faceStyle, transform: `rotateY(-90deg) translateZ(${half}px)` }} />
        <div className="ems-3d-face" style={{ ...faceStyle, transform: `rotateX(90deg) translateZ(${half}px)` }} />
        <div className="ems-3d-face" style={{ ...faceStyle, transform: `rotateX(-90deg) translateZ(${half}px)` }} />
      </div>
    </div>
  );
}

function InterconnectedPolygons({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64" className="overflow-visible">
      <g style={{ transformOrigin: '32px 32px', animation: 'emsSpin 6s linear infinite' }}>
        <polygon
          points="32,7 54,20 54,44 32,57 10,44 10,20"
          fill="none"
          stroke="var(--ems-teal)"
          strokeWidth="1.6"
          strokeOpacity="0.65"
        />
        <line x1="32" y1="7" x2="32" y2="57" stroke="var(--ems-track)" strokeWidth="1" />
        <line x1="10" y1="20" x2="54" y2="44" stroke="var(--ems-track)" strokeWidth="1" />
        <line x1="54" y1="20" x2="10" y2="44" stroke="var(--ems-track)" strokeWidth="1" />
      </g>
      <g style={{ transformOrigin: '32px 32px', animation: 'emsSpinReverse 4s linear infinite' }}>
        <polygon
          points="32,14 48,32 32,50 16,32"
          fill="var(--ems-glow)"
          stroke="var(--ems-mint)"
          strokeWidth="2"
        />
        {[
          [32, 14],
          [48, 32],
          [32, 50],
          [16, 32],
        ].map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="2.6" fill="var(--ems-mint)" />
        ))}
      </g>
    </svg>
  );
}

function ConcentricGradientRings({ px }) {
  const uid = useId();
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <defs>
        <linearGradient id={`cgr-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--ems-mint)" />
          <stop offset="50%" stopColor="var(--ems-teal)" />
          <stop offset="100%" stopColor="var(--ems-navy)" />
        </linearGradient>
      </defs>
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          cx="32"
          cy="32"
          r="24"
          fill="none"
          stroke={`url(#cgr-${uid})`}
          strokeWidth="2.2"
          style={{
            transformOrigin: '32px 32px',
            animation: `emsRippleExpand 2.4s cubic-bezier(0.16, 1, 0.3, 1) ${i * 0.75}s infinite`,
          }}
        />
      ))}
      <circle
        cx="32"
        cy="32"
        r="5.5"
        fill="var(--ems-mint)"
        style={{ transformOrigin: '32px 32px', animation: 'emsPulseScale 1.6s ease-in-out infinite' }}
      />
    </svg>
  );
}

function FloatingGeometricParticles({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64" className="overflow-visible">
      <rect
        x="14"
        y="16"
        width="10"
        height="10"
        rx="2"
        fill="var(--ems-mint)"
        fillOpacity="0.85"
        style={{ transformOrigin: '19px 21px', animation: 'emsFloatY 2.2s ease-in-out infinite' }}
      />
      <polygon
        points="46,12 53,24 39,24"
        fill="var(--ems-teal)"
        fillOpacity="0.85"
        style={{ transformOrigin: '46px 18px', animation: 'emsFloatY 2.6s ease-in-out 0.4s infinite' }}
      />
      <polygon
        points="32,34 40,42 32,50 24,42"
        fill="none"
        stroke="var(--ems-navy)"
        strokeWidth="2"
        style={{ transformOrigin: '32px 42px', animation: 'emsFloatY 2.0s ease-in-out 0.8s infinite' }}
      />
      <circle
        cx="16"
        cy="44"
        r="4"
        fill="var(--ems-mint)"
        fillOpacity="0.45"
        style={{ animation: 'emsFloatY 2.8s ease-in-out 1.1s infinite' }}
      />
      <circle
        cx="48"
        cy="42"
        r="3"
        fill="var(--ems-teal)"
        style={{ animation: 'emsFloatY 2.4s ease-in-out 0.2s infinite' }}
      />
    </svg>
  );
}

function RotatingHexLattice({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <polygon
        points="32,5 55,18.5 55,45.5 32,59 9,45.5 9,18.5"
        fill="none"
        stroke="var(--ems-track)"
        strokeWidth="1.8"
      />
      <polygon
        points="32,8 52,20 52,44 32,56 12,44 12,20"
        fill="none"
        stroke="var(--ems-mint)"
        strokeWidth="2.2"
        strokeDasharray="36 18"
        style={{ transformOrigin: '32px 32px', animation: 'emsSpin 3.4s linear infinite' }}
      />
      <polygon
        points="32,16 45,24 45,40 32,48 19,40 19,24"
        fill="none"
        stroke="var(--ems-teal)"
        strokeWidth="2"
        strokeDasharray="24 12"
        style={{ transformOrigin: '32px 32px', animation: 'emsSpinReverse 2.4s linear infinite' }}
      />
      <polygon
        points="32,24 39,28 39,36 32,40 25,36 25,28"
        fill="var(--ems-mint)"
        fillOpacity="0.85"
        style={{ transformOrigin: '32px 32px', animation: 'emsPulseScale 1.8s ease-in-out infinite' }}
      />
    </svg>
  );
}

function MorphingLiquidBlob({ px }) {
  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: px, height: px }}
    >
      <div
        style={{
          width: px * 0.72,
          height: px * 0.72,
          background: 'linear-gradient(135deg, var(--ems-mint), var(--ems-teal))',
          animation: 'emsBlobMorph 3.6s ease-in-out infinite',
          boxShadow: '0 8px 20px -6px var(--ems-glow)',
        }}
      />
      <div
        className="absolute"
        style={{
          width: px * 0.34,
          height: px * 0.34,
          background: 'rgba(255,255,255,0.45)',
          animation: 'emsBlobMorphReverse 2.8s ease-in-out infinite',
        }}
      />
    </div>
  );
}

function OrbitingGeometricObjects({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64" className="overflow-visible">
      <ellipse
        cx="32"
        cy="32"
        rx="24"
        ry="10"
        fill="none"
        stroke="var(--ems-track)"
        strokeWidth="1.4"
        transform="rotate(-28 32 32)"
      />
      <ellipse
        cx="32"
        cy="32"
        rx="24"
        ry="10"
        fill="none"
        stroke="var(--ems-track)"
        strokeWidth="1.4"
        transform="rotate(28 32 32)"
      />
      <g style={{ transformOrigin: '32px 32px', animation: 'emsSpin 2.6s linear infinite' }}>
        <rect x="50" y="29" width="6" height="6" rx="1" transform="rotate(45 53 32)" fill="var(--ems-mint)" />
        <circle cx="11" cy="32" r="3" fill="var(--ems-teal)" />
      </g>
      <g style={{ transformOrigin: '32px 32px', animation: 'emsSpinReverse 3.4s linear infinite' }}>
        <polygon points="32,7 36,13 28,13" fill="var(--ems-navy)" />
      </g>
      <circle cx="32" cy="32" r="4.5" fill="var(--ems-mint)" />
    </svg>
  );
}

function MultiLayerInfinity({ px }) {
  const uid = useId();
  const path =
    'M 18 32 C 18 22, 30 22, 32 32 C 34 42, 46 42, 46 32 C 46 22, 34 22, 32 32 C 30 42, 18 42, 18 32 Z';
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <defs>
        <linearGradient id={`inf-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--ems-mint)" />
          <stop offset="50%" stopColor="var(--ems-teal)" />
          <stop offset="100%" stopColor="var(--ems-navy)" />
        </linearGradient>
      </defs>
      <path d={path} fill="none" stroke="var(--ems-track)" strokeWidth="4" strokeLinecap="round" />
      <path
        d={path}
        fill="none"
        stroke={`url(#inf-${uid})`}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray="48 90"
        style={{ animation: 'emsDashFlow 2.1s linear infinite' }}
      />
      <path
        d={path}
        fill="none"
        stroke="var(--ems-mint)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray="16 122"
        style={{ animation: 'emsDashFlow 1.4s linear infinite' }}
      />
    </svg>
  );
}

function ParticleConvergence({ px }) {
  const angles = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <div className="relative flex items-center justify-center" style={{ width: px, height: px }}>
      <div
        className="rounded-full"
        style={{
          width: px * 0.22,
          height: px * 0.22,
          background: 'linear-gradient(135deg, var(--ems-mint), var(--ems-teal))',
          animation: 'emsPulseScale 1.8s ease-in-out infinite',
        }}
      />
      {angles.map((ang, i) => (
        <span
          key={ang}
          className="absolute rounded-full"
          style={{
            width: Math.max(4, px * 0.1),
            height: Math.max(4, px * 0.1),
            background: i % 2 === 0 ? 'var(--ems-mint)' : 'var(--ems-teal)',
            '--ang': `${ang}deg`,
            animation: `emsConverge 2.2s cubic-bezier(0.4, 0, 0.2, 1) ${i * 0.08}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

// =========================================================
// CATEGORY B: 3D & SPATIAL LOADERS (11–20)
// =========================================================

function GlassCube3D({ px }) {
  const side = Math.round(px * 0.52);
  const half = side / 2;
  const face = {
    width: side,
    height: side,
    background: 'var(--ems-glass)',
    border: '1px solid var(--ems-glass-border)',
    backdropFilter: 'blur(6px)',
    boxShadow: 'inset 0 0 10px var(--ems-glow)',
  };
  return (
    <div className="ems-3d-scene" style={{ width: px, height: px }}>
      <div className="ems-3d-glass-cube" style={{ width: side, height: side }}>
        <div className="ems-3d-face" style={{ ...face, transform: `translateZ(${half}px)` }} />
        <div className="ems-3d-face" style={{ ...face, transform: `rotateY(180deg) translateZ(${half}px)` }} />
        <div className="ems-3d-face" style={{ ...face, transform: `rotateY(90deg) translateZ(${half}px)` }} />
        <div className="ems-3d-face" style={{ ...face, transform: `rotateY(-90deg) translateZ(${half}px)` }} />
        <div className="ems-3d-face" style={{ ...face, transform: `rotateX(90deg) translateZ(${half}px)` }} />
        <div className="ems-3d-face" style={{ ...face, transform: `rotateX(-90deg) translateZ(${half}px)` }} />
      </div>
    </div>
  );
}

function GlassmorphismSpheres({ px }) {
  const s = px * 0.36;
  return (
    <div className="relative flex items-center justify-center" style={{ width: px, height: px }}>
      <div
        className="absolute rounded-full"
        style={{
          width: s * 1.25,
          height: s * 1.25,
          background: 'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.85), var(--ems-mint))',
          border: '1px solid var(--ems-glass-border)',
          animation: 'emsDnaOrbA 2.6s ease-in-out infinite',
        }}
      />
      <div
        className="absolute rounded-full"
        style={{
          width: s,
          height: s,
          background: 'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.75), var(--ems-teal))',
          border: '1px solid var(--ems-glass-border)',
          backdropFilter: 'blur(4px)',
          animation: 'emsDnaOrbB 2.6s ease-in-out infinite',
        }}
      />
    </div>
  );
}

function MultiDimRings({ px }) {
  const ringSize = px * 0.78;
  return (
    <div className="ems-3d-scene relative" style={{ width: px, height: px }}>
      <div
        className="absolute rounded-full"
        style={{
          width: ringSize,
          height: ringSize,
          border: '2px solid var(--ems-mint)',
          animation: 'emsRingGyroX 2.4s linear infinite',
        }}
      />
      <div
        className="absolute rounded-full"
        style={{
          width: ringSize * 0.82,
          height: ringSize * 0.82,
          border: '2px solid var(--ems-teal)',
          animation: 'emsRingGyroY 3.0s linear infinite',
        }}
      />
      <div
        className="absolute rounded-full"
        style={{
          width: ringSize * 0.62,
          height: ringSize * 0.62,
          border: '2px solid var(--ems-navy)',
          opacity: 0.7,
          animation: 'emsRingGyroZ 1.9s linear infinite',
        }}
      />
    </div>
  );
}

function DnaHelix3D({ px }) {
  const rows = [0, 1, 2, 3, 4];
  const dot = Math.max(4, Math.round(px * 0.11));
  return (
    <div
      className="flex flex-col items-center justify-between py-1"
      style={{ width: px, height: px }}
    >
      {rows.map((r) => (
        <div key={r} className="relative flex w-full items-center justify-center" style={{ height: dot }}>
          <span
            className="absolute rounded-full"
            style={{
              width: dot,
              height: dot,
              background: 'var(--ems-mint)',
              animation: `emsDnaOrbA 1.8s ease-in-out ${r * 0.18}s infinite`,
            }}
          />
          <span
            className="absolute rounded-full"
            style={{
              width: dot,
              height: dot,
              background: 'var(--ems-teal)',
              animation: `emsDnaOrbB 1.8s ease-in-out ${r * 0.18}s infinite`,
            }}
          />
        </div>
      ))}
    </div>
  );
}

function LayeredDimensionalCards({ px }) {
  const w = px * 0.56;
  const h = px * 0.68;
  return (
    <div className="ems-3d-scene relative" style={{ width: px, height: px }}>
      <div
        className="absolute rounded-xl"
        style={{
          width: w,
          height: h,
          background: 'var(--ems-glass)',
          border: '1.5px solid var(--ems-teal)',
          animation: 'emsCardFan1 2.4s ease-in-out infinite',
        }}
      />
      <div
        className="absolute rounded-xl"
        style={{
          width: w,
          height: h,
          background: 'linear-gradient(145deg, var(--ems-glow), var(--ems-glass))',
          border: '1.5px solid var(--ems-mint)',
          backdropFilter: 'blur(6px)',
          animation: 'emsCardFan2 2.4s ease-in-out infinite',
        }}
      />
    </div>
  );
}

function Assembling3DBlocks({ px }) {
  const b = Math.round(px * 0.28);
  const gap = 2;
  return (
    <div
      className="grid grid-cols-2 place-items-center"
      style={{ width: b * 2 + gap * 2, height: b * 2 + gap * 2, gap }}
    >
      <div
        className="rounded-md"
        style={{
          width: b,
          height: b,
          background: 'var(--ems-mint)',
          animation: 'emsBlockAssembleA 2.2s cubic-bezier(0.22, 1, 0.36, 1) infinite',
        }}
      />
      <div
        className="rounded-md"
        style={{
          width: b,
          height: b,
          background: 'var(--ems-teal)',
          animation: 'emsBlockAssembleB 2.2s cubic-bezier(0.22, 1, 0.36, 1) infinite',
        }}
      />
      <div
        className="rounded-md"
        style={{
          width: b,
          height: b,
          background: 'var(--ems-navy)',
          opacity: 0.85,
          animation: 'emsBlockAssembleC 2.2s cubic-bezier(0.22, 1, 0.36, 1) infinite',
        }}
      />
      <div
        className="rounded-md"
        style={{
          width: b,
          height: b,
          background: 'linear-gradient(135deg, var(--ems-mint), var(--ems-teal))',
          animation: 'emsBlockAssembleD 2.2s cubic-bezier(0.22, 1, 0.36, 1) infinite',
        }}
      />
    </div>
  );
}

function HolographicStructure({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64" className="overflow-visible">
      <g style={{ transformOrigin: '32px 32px', animation: 'emsSpin 5s linear infinite' }}>
        <polygon
          points="32,6 56,32 32,58 8,32"
          fill="var(--ems-glow)"
          stroke="var(--ems-mint)"
          strokeWidth="1.6"
        />
        <line x1="32" y1="6" x2="32" y2="58" stroke="var(--ems-teal)" strokeWidth="1.2" strokeDasharray="3 3" />
        <line x1="8" y1="32" x2="56" y2="32" stroke="var(--ems-teal)" strokeWidth="1.2" strokeDasharray="3 3" />
      </g>
      <polygon
        points="32,14 48,32 32,50 16,32"
        fill="none"
        stroke="var(--ems-navy)"
        strokeOpacity="0.5"
        strokeWidth="1.4"
        style={{ transformOrigin: '32px 32px', animation: 'emsSpinReverse 3.2s linear infinite' }}
      />
      <line
        x1="12"
        y1="32"
        x2="52"
        y2="32"
        stroke="var(--ems-mint)"
        strokeWidth="2"
        style={{ animation: 'emsScanBeam 2s ease-in-out infinite' }}
      />
    </svg>
  );
}

function CrystalFormation3D({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <g style={{ transformOrigin: '32px 32px', animation: 'emsCrystalPulse 3.2s ease-in-out infinite' }}>
        <polygon points="32,6 44,26 32,58 20,26" fill="var(--ems-mint)" fillOpacity="0.28" stroke="var(--ems-mint)" strokeWidth="1.6" />
        <polygon points="32,6 44,26 32,32" fill="var(--ems-teal)" fillOpacity="0.55" />
        <polygon points="32,6 20,26 32,32" fill="var(--ems-mint)" fillOpacity="0.7" />
        <polygon points="20,26 32,32 32,58" fill="var(--ems-navy)" fillOpacity="0.25" />
      </g>
    </svg>
  );
}

function SpatialParticleTunnel({ px }) {
  return (
    <div className="relative flex items-center justify-center overflow-hidden rounded-full" style={{ width: px, height: px }}>
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="absolute rounded-full"
          style={{
            width: px * 0.85,
            height: px * 0.85,
            border: `1.8px solid ${i % 2 === 0 ? 'var(--ems-mint)' : 'var(--ems-teal)'}`,
            animation: `emsTunnelRing 2s linear ${i * 0.5}s infinite`,
          }}
        />
      ))}
      <div
        className="rounded-full"
        style={{
          width: px * 0.14,
          height: px * 0.14,
          background: 'var(--ems-mint)',
        }}
      />
    </div>
  );
}

function MultiLayerPerspective({ px }) {
  const s = px * 0.56;
  return (
    <div className="ems-3d-scene relative" style={{ width: px, height: px }}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="absolute rounded-xl"
          style={{
            width: s,
            height: s,
            border: `1.6px solid ${i === 0 ? 'var(--ems-mint)' : i === 1 ? 'var(--ems-teal)' : 'var(--ems-navy)'}`,
            background: 'var(--ems-glass)',
            '--tz': `${(i - 1) * 10}px`,
            animation: `emsPlaneTilt 3.2s ease-in-out ${i * 0.35}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

const VISUALS_AB = {
  'morphing-polygons': MorphingPolygons,
  'rotating-3d-cube': Rotating3DCube,
  'interconnected-polygons': InterconnectedPolygons,
  'concentric-gradient-rings': ConcentricGradientRings,
  'floating-geometric-particles': FloatingGeometricParticles,
  'rotating-hex-lattice': RotatingHexLattice,
  'morphing-liquid-blob': MorphingLiquidBlob,
  'orbiting-geometric-objects': OrbitingGeometricObjects,
  'multi-layer-infinity': MultiLayerInfinity,
  'particle-convergence': ParticleConvergence,
  '3d-glass-cube': GlassCube3D,
  'glassmorphism-spheres': GlassmorphismSpheres,
  'multi-dim-rings': MultiDimRings,
  '3d-dna-helix': DnaHelix3D,
  'layered-dimensional-cards': LayeredDimensionalCards,
  'assembling-3d-blocks': Assembling3DBlocks,
  'holographic-structure': HolographicStructure,
  '3d-crystal-formation': CrystalFormation3D,
  'spatial-particle-tunnel': SpatialParticleTunnel,
  'multi-layer-perspective': MultiLayerPerspective,
};
