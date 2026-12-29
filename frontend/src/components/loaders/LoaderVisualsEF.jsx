import { useId } from 'react';

/**
 * Category E (41–50): Advanced Progress & Transformation Loaders
 * Category F (51–60): Enterprise & EMS-Specific Operation Loaders
 */
export default function VisualEF({ variant, px }) {
  const Component = VISUALS_EF[variant];
  return Component ? <Component px={px} /> : null;
}

// =========================================================
// CATEGORY E: ADVANCED PROGRESS & TRANSFORMATION (41–50)
// =========================================================

function MultiStageCircularProgress({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="24" fill="none" stroke="var(--ems-track)" strokeWidth="3" />
      <circle
        cx="32"
        cy="32"
        r="24"
        fill="none"
        stroke="var(--ems-mint)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeDasharray="48 104"
        style={{ transformOrigin: '32px 32px', animation: 'emsSpin 1.8s cubic-bezier(0.5, 0.1, 0.5, 0.9) infinite' }}
      />
      <circle
        cx="32"
        cy="32"
        r="16"
        fill="none"
        stroke="var(--ems-teal)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="28 74"
        style={{ transformOrigin: '32px 32px', animation: 'emsSpinReverse 2.4s linear infinite' }}
      />
      <circle cx="32" cy="32" r="4" fill="var(--ems-mint)" />
    </svg>
  );
}

function SegmentedProgressRing({ px }) {
  const segments = Array.from({ length: 12 }, (_, i) => i);
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      {segments.map((i) => {
        const angle = (i * 30 * Math.PI) / 180;
        const x1 = 32 + Math.cos(angle) * 18;
        const y1 = 32 + Math.sin(angle) * 18;
        const x2 = 32 + Math.cos(angle) * 25;
        const y2 = 32 + Math.sin(angle) * 25;
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={i % 3 === 0 ? 'var(--ems-mint)' : 'var(--ems-teal)'}
            strokeWidth="2.8"
            strokeLinecap="round"
            style={{
              transformOrigin: '32px 32px',
              animation: `emsSegmentLight 1.44s ease-in-out ${i * 0.12}s infinite`,
            }}
          />
        );
      })}
    </svg>
  );
}

function MorphingProgressBar({ px }) {
  const w = Math.max(48, Math.round(px * 1.15));
  const h = Math.max(10, Math.round(px * 0.22));
  return (
    <div
      className="relative overflow-hidden rounded-full"
      style={{
        width: w,
        height: h,
        background: 'var(--ems-track)',
        border: '1px solid var(--ems-glass-border)',
      }}
    >
      <div
        className="h-full w-1/2 rounded-full"
        style={{
          background: 'linear-gradient(90deg, var(--ems-mint), var(--ems-teal), var(--ems-mint))',
          animation: 'emsShimmerSweep 1.6s cubic-bezier(0.4, 0, 0.2, 1) infinite',
        }}
      />
    </div>
  );
}

function ProgressGeometricTransform({ px }) {
  return (
    <div className="relative flex items-center justify-center" style={{ width: px, height: px }}>
      <div
        style={{
          width: px * 0.62,
          height: px * 0.62,
          border: '2.4px solid var(--ems-mint)',
          background: 'var(--ems-glow)',
          animation: 'emsGeoMorph 3.2s cubic-bezier(0.4, 0, 0.2, 1) infinite',
        }}
      />
      <div
        className="absolute rounded-full"
        style={{
          width: px * 0.18,
          height: px * 0.18,
          background: 'var(--ems-teal)',
        }}
      />
    </div>
  );
}

function LoadingDashboardComposition({ px }) {
  return (
    <div
      className="flex flex-col justify-between rounded-xl p-1.5"
      style={{
        width: px * 0.95,
        height: px * 0.78,
        border: '1.5px solid var(--ems-glass-border)',
        background: 'var(--ems-glass)',
      }}
    >
      <div className="flex items-center gap-1">
        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--ems-mint)', animation: 'emsPulseScale 1.4s infinite' }} />
        <div className="h-1.5 flex-1 rounded-full" style={{ background: 'var(--ems-track)' }} />
      </div>
      <div className="flex items-end gap-1 flex-1 pt-1.5 px-0.5">
        {[0.55, 0.9, 0.65, 1, 0.75].map((h, i) => (
          <div
            key={i}
            className="flex-1 rounded-sm origin-bottom"
            style={{
              height: `${h * 100}%`,
              background: i % 2 === 0 ? 'var(--ems-mint)' : 'var(--ems-teal)',
              animation: `emsBarEquilizer 1.5s ease-in-out ${i * 0.14}s infinite`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function LayeredProgressGradients({ px }) {
  const w = Math.max(46, Math.round(px * 1.05));
  return (
    <div className="flex flex-col justify-center gap-1.5" style={{ width: w, height: px }}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="relative h-1.5 w-full overflow-hidden rounded-full"
          style={{ background: 'var(--ems-track)' }}
        >
          <div
            className="h-full w-1/2 rounded-full"
            style={{
              background:
                i === 0
                  ? 'linear-gradient(90deg, transparent, var(--ems-mint), transparent)'
                  : i === 1
                    ? 'linear-gradient(90deg, transparent, var(--ems-teal), transparent)'
                    : 'linear-gradient(90deg, transparent, var(--ems-navy), transparent)',
              animation: `emsShimmerSweep ${1.5 + i * 0.3}s ease-in-out ${i * 0.2}s infinite`,
            }}
          />
        </div>
      ))}
    </div>
  );
}

function CompletionPathway({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <line x1="10" y1="32" x2="54" y2="32" stroke="var(--ems-track)" strokeWidth="2.5" strokeLinecap="round" />
      <line
        x1="10"
        y1="32"
        x2="54"
        y2="32"
        stroke="var(--ems-mint)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="16 40"
        style={{ animation: 'emsDashFlow 1.6s linear infinite' }}
      />
      {[12, 25, 39, 52].map((cx, i) => (
        <circle
          key={cx}
          cx={cx}
          cy="32"
          r="4"
          fill="var(--ems-glass)"
          stroke={i % 2 === 0 ? 'var(--ems-mint)' : 'var(--ems-teal)'}
          strokeWidth="2"
          style={{
            transformOrigin: `${cx}px 32px`,
            animation: `emsPulseScale 1.6s ease-in-out ${i * 0.25}s infinite`,
          }}
        />
      ))}
    </svg>
  );
}

function MultiLayerScanning({ px }) {
  return (
    <div
      className="relative flex items-center justify-center overflow-hidden rounded-xl"
      style={{
        width: px * 0.82,
        height: px * 0.82,
        border: '1.5px solid var(--ems-teal)',
        background: 'var(--ems-glass)',
      }}
    >
      <div className="grid grid-cols-3 gap-1 opacity-35">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className="h-1.5 w-1.5 rounded-xs" style={{ background: 'var(--ems-navy)' }} />
        ))}
      </div>
      <div
        className="absolute inset-x-1 h-0.5 rounded-full"
        style={{
          background: 'linear-gradient(90deg, transparent, var(--ems-mint), transparent)',
          boxShadow: '0 0 8px var(--ems-mint)',
          animation: 'emsScanBeam 1.8s ease-in-out infinite',
        }}
      />
    </div>
  );
}

function ProgressTunnel({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      {[0, 1, 2].map((i) => (
        <polyline
          key={i}
          points={`${16 + i * 10},18 ${26 + i * 10},32 ${16 + i * 10},46`}
          fill="none"
          stroke={i === 2 ? 'var(--ems-mint)' : 'var(--ems-teal)'}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            animation: `emsSegmentLight 1.2s ease-in-out ${i * 0.22}s infinite`,
          }}
        />
      ))}
    </svg>
  );
}

function ProgressiveShapeAssembly({ px }) {
  const s = Math.round(px * 0.32);
  return (
    <div className="relative flex items-center justify-center" style={{ width: px, height: px }}>
      <div className="grid grid-cols-2 gap-1">
        <div className="rounded-tl-lg" style={{ width: s, height: s, background: 'var(--ems-mint)', animation: 'emsBlockAssembleA 2s ease-in-out infinite' }} />
        <div className="rounded-tr-lg" style={{ width: s, height: s, background: 'var(--ems-teal)', animation: 'emsBlockAssembleB 2s ease-in-out infinite' }} />
        <div className="rounded-bl-lg" style={{ width: s, height: s, background: 'var(--ems-teal)', animation: 'emsBlockAssembleC 2s ease-in-out infinite' }} />
        <div className="rounded-br-lg" style={{ width: s, height: s, background: 'var(--ems-mint)', animation: 'emsBlockAssembleD 2s ease-in-out infinite' }} />
      </div>
    </div>
  );
}

// =========================================================
// CATEGORY F: ENTERPRISE & EMS OPERATIONS (51–60)
// =========================================================

function BiometricAuthShield({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="none"
        stroke="var(--ems-mint)"
        strokeWidth="1.8"
        strokeDasharray="36 28"
        style={{ transformOrigin: '32px 32px', animation: 'emsSpin 2.8s linear infinite' }}
      />
      <path
        d="M32 13 L47 19 V31 C47 41 40 48 32 51 C24 48 17 41 17 31 V19 Z"
        fill="var(--ems-glow)"
        stroke="var(--ems-teal)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <line
        x1="21"
        y1="32"
        x2="43"
        y2="32"
        stroke="var(--ems-mint)"
        strokeWidth="2"
        style={{ animation: 'emsScanBeam 2s ease-in-out infinite' }}
      />
    </svg>
  );
}

function AttendancePulseBeacon({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="22" fill="var(--ems-glow)" stroke="var(--ems-teal)" strokeWidth="2" />
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="none"
        stroke="var(--ems-mint)"
        strokeWidth="1.5"
        style={{ transformOrigin: '32px 32px', animation: 'emsTunnelRing 2.2s ease-out infinite' }}
      />
      <line
        x1="32"
        y1="32"
        x2="32"
        y2="17"
        stroke="var(--ems-navy)"
        strokeWidth="2.4"
        strokeLinecap="round"
        style={{ transformOrigin: '32px 32px', animation: 'emsSpin 2.4s linear infinite' }}
      />
      <line x1="32" y1="32" x2="41" y2="32" stroke="var(--ems-mint)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="32" cy="32" r="3" fill="var(--ems-mint)" />
    </svg>
  );
}

function PayrollLedgerCascade({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <rect x="12" y="12" width="40" height="40" rx="8" fill="var(--ems-glass)" stroke="var(--ems-teal)" strokeWidth="1.8" />
      {[22, 30, 38, 44].map((y, i) => (
        <rect
          key={y}
          x="19"
          y={y - 2}
          width={i === 3 ? 16 : 26}
          height="3.5"
          rx="1.75"
          fill={i === 3 ? 'var(--ems-mint)' : 'var(--ems-teal)'}
          style={{
            animation: `emsSegmentLight 1.6s ease-in-out ${i * 0.22}s infinite`,
          }}
        />
      ))}
    </svg>
  );
}

function OrgHierarchyTree({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <path d="M32 18 V30 M16 30 H48 M16 30 V42 M32 30 V42 M48 30 V42" fill="none" stroke="var(--ems-track)" strokeWidth="2" />
      <path
        d="M32 18 V30 M16 30 H48 M16 30 V42 M48 30 V42"
        fill="none"
        stroke="var(--ems-mint)"
        strokeWidth="2"
        strokeDasharray="18 60"
        style={{ animation: 'emsDashFlow 2s linear infinite' }}
      />
      <circle cx="32" cy="14" r="4.5" fill="var(--ems-mint)" />
      {[16, 32, 48].map((cx, i) => (
        <circle
          key={cx}
          cx={cx}
          cy="46"
          r="3.8"
          fill="var(--ems-teal)"
          style={{ transformOrigin: `${cx}px 46px`, animation: `emsPulseScale 1.8s ease-in-out ${i * 0.25}s infinite` }}
        />
      ))}
    </svg>
  );
}

function AnalyticsChartMorph({ px }) {
  const uid = useId();
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <defs>
        <linearGradient id={`acm-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--ems-mint)" />
          <stop offset="100%" stopColor="var(--ems-teal)" />
        </linearGradient>
      </defs>
      {[16, 26, 36, 46].map((x, i) => (
        <rect
          key={x}
          x={x - 3}
          y="20"
          width="6"
          height="28"
          rx="2"
          fill={`url(#acm-${uid})`}
          style={{
            transformOrigin: `${x}px 48px`,
            animation: `emsBarEquilizer 1.4s ease-in-out ${i * 0.18}s infinite`,
          }}
        />
      ))}
      <polyline
        points="14,34 26,22 36,28 48,14"
        fill="none"
        stroke="var(--ems-navy)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="48"
        style={{ animation: 'emsDashFlow 2s linear infinite' }}
      />
    </svg>
  );
}

function DocumentStreamExport({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <rect x="16" y="12" width="24" height="32" rx="4" fill="var(--ems-glass)" stroke="var(--ems-track)" strokeWidth="1.6" />
      <rect
        x="22"
        y="18"
        width="24"
        height="32"
        rx="4"
        fill="var(--ems-glass)"
        stroke="var(--ems-teal)"
        strokeWidth="1.8"
        style={{ animation: 'emsFloatY 1.8s ease-in-out infinite' }}
      />
      <path d="M28 28 H40 M28 34 H40 M28 40 H36" stroke="var(--ems-mint)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CloudDatabaseSync({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <ellipse cx="32" cy="18" rx="16" ry="5.5" fill="var(--ems-glow)" stroke="var(--ems-mint)" strokeWidth="1.8" />
      <path d="M16 18 V30 C16 33 23 35.5 32 35.5 C41 35.5 48 33 48 30 V18" fill="none" stroke="var(--ems-teal)" strokeWidth="1.8" />
      <path d="M16 30 V42 C16 45 23 47.5 32 47.5 C41 47.5 48 45 48 42 V30" fill="none" stroke="var(--ems-navy)" strokeOpacity="0.6" strokeWidth="1.8" />
      <circle
        cx="48"
        cy="30"
        r="3.2"
        fill="var(--ems-mint)"
        style={{ transformOrigin: '32px 30px', animation: 'emsSpin 2.2s linear infinite' }}
      />
    </svg>
  );
}

function RadarSearchSweep({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="24" fill="none" stroke="var(--ems-track)" strokeWidth="1.6" />
      <circle cx="32" cy="32" r="14" fill="none" stroke="var(--ems-track)" strokeWidth="1.2" />
      <g style={{ transformOrigin: '32px 32px', animation: 'emsSpin 2.2s linear infinite' }}>
        <path d="M32 32 L32 8 A24 24 0 0 1 53 20 Z" fill="var(--ems-glow)" />
        <line x1="32" y1="32" x2="32" y2="8" stroke="var(--ems-mint)" strokeWidth="2" strokeLinecap="round" />
      </g>
      <circle cx="42" cy="22" r="2.6" fill="var(--ems-teal)" style={{ animation: 'emsPulseScale 1.8s infinite' }} />
      <circle cx="32" cy="32" r="3" fill="var(--ems-mint)" />
    </svg>
  );
}

function TicketWorkflowRelay({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <rect x="8" y="24" width="12" height="16" rx="3" fill="var(--ems-track)" stroke="var(--ems-teal)" strokeWidth="1.5" />
      <rect x="26" y="24" width="12" height="16" rx="3" fill="var(--ems-glow)" stroke="var(--ems-mint)" strokeWidth="1.5" />
      <rect x="44" y="24" width="12" height="16" rx="3" fill="var(--ems-track)" stroke="var(--ems-navy)" strokeWidth="1.5" />
      <line
        x1="14"
        y1="32"
        x2="50"
        y2="32"
        stroke="var(--ems-mint)"
        strokeWidth="2.5"
        strokeDasharray="10 30"
        style={{ animation: 'emsDashFlow 1.5s linear infinite' }}
      />
    </svg>
  );
}

function TrainingPrismBeacon({ px }) {
  return (
    <svg width={px} height={px} viewBox="0 0 64 64">
      <polygon
        points="32,12 50,46 14,46"
        fill="var(--ems-glow)"
        stroke="var(--ems-mint)"
        strokeWidth="2"
        strokeLinejoin="round"
        style={{ transformOrigin: '32px 34px', animation: 'emsCrystalPulse 3s ease-in-out infinite' }}
      />
      <circle
        cx="32"
        cy="34"
        r="22"
        fill="none"
        stroke="var(--ems-teal)"
        strokeWidth="1.4"
        strokeDasharray="14 10"
        style={{ transformOrigin: '32px 34px', animation: 'emsSpin 4s linear infinite' }}
      />
    </svg>
  );
}

const VISUALS_EF = {
  'multi-stage-circular-progress': MultiStageCircularProgress,
  'segmented-progress-ring': SegmentedProgressRing,
  'morphing-progress-bar': MorphingProgressBar,
  'progress-geometric-transform': ProgressGeometricTransform,
  'loading-dashboard-composition': LoadingDashboardComposition,
  'layered-progress-gradients': LayeredProgressGradients,
  'completion-pathway': CompletionPathway,
  'multi-layer-scanning': MultiLayerScanning,
  'progress-tunnel': ProgressTunnel,
  'progressive-shape-assembly': ProgressiveShapeAssembly,
  'biometric-auth-shield': BiometricAuthShield,
  'attendance-pulse-beacon': AttendancePulseBeacon,
  'payroll-ledger-cascade': PayrollLedgerCascade,
  'org-hierarchy-tree': OrgHierarchyTree,
  'analytics-chart-morph': AnalyticsChartMorph,
  'document-stream-export': DocumentStreamExport,
  'cloud-database-sync': CloudDatabaseSync,
  'radar-search-sweep': RadarSearchSweep,
  'ticket-workflow-relay': TicketWorkflowRelay,
  'training-prism-beacon': TrainingPrismBeacon,
};
