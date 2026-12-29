/**
 * Central Registry for CoreStaff EMS Premium Animated Loaders.
 * 60 distinct, multi-layered animated loaders across 6 categories (A–F),
 * plus semantic EMS operation mappings for Employee and Admin portals.
 */

export const LOADER_CATEGORIES = [
  { id: 'A', name: 'Abstract & Geometric', count: 10 },
  { id: 'B', name: '3D & Spatial', count: 10 },
  { id: 'C', name: 'Liquid, Fluid & Gradient', count: 10 },
  { id: 'D', name: 'Particle & Connection', count: 10 },
  { id: 'E', name: 'Progress & Transformation', count: 10 },
  { id: 'F', name: 'Enterprise & EMS Operations', count: 10 },
];

export const LOADER_REGISTRY = {
  // =========================================================
  // A. PREMIUM ABSTRACT & GEOMETRIC LOADERS (1–10)
  // =========================================================
  'morphing-polygons': {
    id: 'morphing-polygons',
    name: 'Morphing Geometric Shapes',
    category: 'A',
    categoryLabel: 'Abstract & Geometric',
    description: 'Smoothly morphs between triangle, pentagon, hexagon, and diamond with inner echo.',
    defaultLabel: 'Preparing workspace…',
  },
  'rotating-3d-cube': {
    id: 'rotating-3d-cube',
    name: 'Rotating 3D Geometric Cube',
    category: 'A',
    categoryLabel: 'Abstract & Geometric',
    description: 'True CSS 3D wireframe cube with inner core prism rotating in perspective.',
    defaultLabel: 'Loading module…',
  },
  'interconnected-polygons': {
    id: 'interconnected-polygons',
    name: 'Animated Interconnected Polygons',
    category: 'A',
    categoryLabel: 'Abstract & Geometric',
    description: 'Counter-rotating linked polygonal frames with pulsing vertex nodes.',
    defaultLabel: 'Linking records…',
  },
  'concentric-gradient-rings': {
    id: 'concentric-gradient-rings',
    name: 'Expanding Concentric Gradient Rings',
    category: 'A',
    categoryLabel: 'Abstract & Geometric',
    description: 'Expanding radial rings with mint-to-teal gradient transitions.',
    defaultLabel: 'Synchronizing…',
  },
  'floating-geometric-particles': {
    id: 'floating-geometric-particles',
    name: 'Floating Geometric Particles',
    category: 'A',
    categoryLabel: 'Abstract & Geometric',
    description: 'Suspended diamonds, triangles, and hexes drifting with depth parallax.',
    defaultLabel: 'Gathering data…',
  },
  'rotating-hex-lattice': {
    id: 'rotating-hex-lattice',
    name: 'Rotating Hexagonal Lattice',
    category: 'A',
    categoryLabel: 'Abstract & Geometric',
    description: 'Three nested hexagonal structures rotating at harmonic intervals.',
    defaultLabel: 'Organizing structure…',
  },
  'morphing-liquid-blob': {
    id: 'morphing-liquid-blob',
    name: 'Morphing Liquid Blob',
    category: 'A',
    categoryLabel: 'Abstract & Geometric',
    description: 'Organic multi-axis border-radius morph with inner specular highlight.',
    defaultLabel: 'Updating content…',
  },
  'orbiting-geometric-objects': {
    id: 'orbiting-geometric-objects',
    name: 'Orbiting Geometric Objects',
    category: 'A',
    categoryLabel: 'Abstract & Geometric',
    description: 'Diamonds, circles, and squares orbiting along tilted elliptical tracks.',
    defaultLabel: 'Coordinating tasks…',
  },
  'multi-layer-infinity': {
    id: 'multi-layer-infinity',
    name: 'Multi-Layer Rotating Infinity',
    category: 'A',
    categoryLabel: 'Abstract & Geometric',
    description: 'Dual-layer lemniscate ribbon with traveling gradient stroke.',
    defaultLabel: 'Processing workflow…',
  },
  'particle-convergence': {
    id: 'particle-convergence',
    name: 'Dynamic Particle Convergence',
    category: 'A',
    categoryLabel: 'Abstract & Geometric',
    description: 'Eight directional particles converging into a luminous core pulse.',
    defaultLabel: 'Consolidating records…',
  },

  // =========================================================
  // B. ADVANCED 3D & SPATIAL LOADERS (11–20)
  // =========================================================
  '3d-glass-cube': {
    id: '3d-glass-cube',
    name: 'Rotating 3D Glass Cube',
    category: 'B',
    categoryLabel: '3D & Spatial',
    description: 'Frosted glassmorphism 6-face cube with specular edges in 3D space.',
    defaultLabel: 'Initializing portal…',
  },
  'glassmorphism-spheres': {
    id: 'glassmorphism-spheres',
    name: 'Floating Glassmorphism Spheres',
    category: 'B',
    categoryLabel: '3D & Spatial',
    description: 'Translucent glass spheres orbiting with Z-depth scaling and blur.',
    defaultLabel: 'Loading profile…',
  },
  'multi-dim-rings': {
    id: 'multi-dim-rings',
    name: 'Multi-Dimensional Rotating Rings',
    category: 'B',
    categoryLabel: '3D & Spatial',
    description: 'Gyroscopic 3D rings rotating across X, Y, and Z spatial axes.',
    defaultLabel: 'Calibrating view…',
  },
  '3d-dna-helix': {
    id: '3d-dna-helix',
    name: '3D DNA-Inspired Helix',
    category: 'B',
    categoryLabel: '3D & Spatial',
    description: 'Double-helix strands with depth-scaled base pairs and phase shift.',
    defaultLabel: 'Analyzing workforce…',
  },
  'layered-dimensional-cards': {
    id: 'layered-dimensional-cards',
    name: 'Animated Layered Dimensional Cards',
    category: 'B',
    categoryLabel: '3D & Spatial',
    description: 'Stacked glass cards fanning and interleaving in 3D perspective.',
    defaultLabel: 'Loading dashboard…',
  },
  'assembling-3d-blocks': {
    id: 'assembling-3d-blocks',
    name: 'Floating & Assembling 3D Blocks',
    category: 'B',
    categoryLabel: '3D & Spatial',
    description: 'Isometric 3D cubes floating into alignment and locking.',
    defaultLabel: 'Assembling modules…',
  },
  'holographic-structure': {
    id: 'holographic-structure',
    name: 'Rotating Holographic Structure',
    category: 'B',
    categoryLabel: '3D & Spatial',
    description: 'Wireframe octahedral prism with shimmering holographic scanlines.',
    defaultLabel: 'Verifying integrity…',
  },
  '3d-crystal-formation': {
    id: '3d-crystal-formation',
    name: 'Animated 3D Crystal Formation',
    category: 'B',
    categoryLabel: '3D & Spatial',
    description: 'Faceted crystal shards emerging and rotating around a central axis.',
    defaultLabel: 'Rendering insights…',
  },
  'spatial-particle-tunnel': {
    id: 'spatial-particle-tunnel',
    name: 'Spatial Particle Tunnel',
    category: 'B',
    categoryLabel: '3D & Spatial',
    description: 'Perspective depth rings and radial particle streaks rushing forward.',
    defaultLabel: 'Navigating workspace…',
  },
  'multi-layer-perspective': {
    id: 'multi-layer-perspective',
    name: 'Multi-Layer Perspective Rotation',
    category: 'B',
    categoryLabel: '3D & Spatial',
    description: 'Three tilted glass planes rotating asynchronously in 3D space.',
    defaultLabel: 'Loading overview…',
  },

  // =========================================================
  // C. LIQUID, FLUID & GRADIENT LOADERS (21–30)
  // =========================================================
  'liquid-filling-container': {
    id: 'liquid-filling-container',
    name: 'Animated Liquid Filling Container',
    category: 'C',
    categoryLabel: 'Liquid, Fluid & Gradient',
    description: 'Glass vessel filling with waving mint-teal liquid and rising bubbles.',
    defaultLabel: 'Uploading file…',
  },
  'morphing-gradient-waves': {
    id: 'morphing-gradient-waves',
    name: 'Morphing Gradient Waves',
    category: 'C',
    categoryLabel: 'Liquid, Fluid & Gradient',
    description: 'Layered harmonic sine waves with smooth mint-teal-navy gradients.',
    defaultLabel: 'Streaming updates…',
  },
  'fluid-motion-circular': {
    id: 'fluid-motion-circular',
    name: 'Fluid Motion Circular Loader',
    category: 'C',
    categoryLabel: 'Liquid, Fluid & Gradient',
    description: 'Viscous rotating fluid droplets merging and separating along a ring.',
    defaultLabel: 'Processing request…',
  },
  'liquid-metal-effect': {
    id: 'liquid-metal-effect',
    name: 'Animated Liquid Metal Effect',
    category: 'C',
    categoryLabel: 'Liquid, Fluid & Gradient',
    description: 'Chrome-mercury organic morphing sphere with sweeping specular sheen.',
    defaultLabel: 'Polishing report…',
  },
  'expanding-energy-rings': {
    id: 'expanding-energy-rings',
    name: 'Expanding Gradient Energy Rings',
    category: 'C',
    categoryLabel: 'Liquid, Fluid & Gradient',
    description: 'Phase-shifted gradient energy ripples radiating from an active core.',
    defaultLabel: 'Broadcasting update…',
  },
  'dynamic-fluid-blob': {
    id: 'dynamic-fluid-blob',
    name: 'Dynamic Fluid Blob Transformation',
    category: 'C',
    categoryLabel: 'Liquid, Fluid & Gradient',
    description: 'Dual-layer counter-morphing fluid silhouettes with soft glow.',
    defaultLabel: 'Adapting layout…',
  },
  'flowing-wave-layers': {
    id: 'flowing-wave-layers',
    name: 'Multi-Layer Flowing Wave',
    category: 'C',
    categoryLabel: 'Liquid, Fluid & Gradient',
    description: 'Three-phase undulating wave ribbons flowing across a capsule.',
    defaultLabel: 'Syncing stream…',
  },
  'animated-gradient-mesh': {
    id: 'animated-gradient-mesh',
    name: 'Animated Gradient Mesh',
    category: 'C',
    categoryLabel: 'Liquid, Fluid & Gradient',
    description: 'Smoothly drifting aurora mesh orbs inside a frosted glass frame.',
    defaultLabel: 'Preparing environment…',
  },
  'liquid-displacement': {
    id: 'liquid-displacement',
    name: 'Liquid Displacement Animation',
    category: 'C',
    categoryLabel: 'Liquid, Fluid & Gradient',
    description: 'Dual-wave interference meniscus creating organic liquid displacement.',
    defaultLabel: 'Transferring data…',
  },
  'flowing-gradient-ribbons': {
    id: 'flowing-gradient-ribbons',
    name: 'Continuous Flowing Gradient Ribbons',
    category: 'C',
    categoryLabel: 'Liquid, Fluid & Gradient',
    description: 'Intertwined figure-eight gradient ribbons with continuous stroke flow.',
    defaultLabel: 'Refreshing metrics…',
  },

  // =========================================================
  // D. PARTICLE & CONNECTION-BASED LOADERS (31–40)
  // =========================================================
  'particle-network': {
    id: 'particle-network',
    name: 'Animated Particle Network',
    category: 'D',
    categoryLabel: 'Particle & Connection',
    description: 'Connected employee/node graph with pulsing edges and active nodes.',
    defaultLabel: 'Loading directory…',
  },
  'connecting-nodes': {
    id: 'connecting-nodes',
    name: 'Connecting & Disconnecting Nodes',
    category: 'D',
    categoryLabel: 'Particle & Connection',
    description: 'Dynamic topology where links form, transmit, and dissolve smoothly.',
    defaultLabel: 'Mapping assignments…',
  },
  'particle-explosion-reconstruct': {
    id: 'particle-explosion-reconstruct',
    name: 'Particle Explosion & Reconstruction',
    category: 'D',
    categoryLabel: 'Particle & Connection',
    description: 'Structured particle grid dispersing outward and snapping back.',
    defaultLabel: 'Rebuilding index…',
  },
  'orbiting-constellation': {
    id: 'orbiting-constellation',
    name: 'Orbiting Particle Constellation',
    category: 'D',
    categoryLabel: 'Particle & Connection',
    description: 'Celestial constellation of linked data points rotating in harmony.',
    defaultLabel: 'Syncing attendance…',
  },
  'data-transmission-particles': {
    id: 'data-transmission-particles',
    name: 'Animated Data Transmission Particles',
    category: 'D',
    categoryLabel: 'Particle & Connection',
    description: 'Packets streaming along dual-channel conduits between endpoints.',
    defaultLabel: 'Transmitting payload…',
  },
  'magnetic-particle-attraction': {
    id: 'magnetic-particle-attraction',
    name: 'Magnetic Particle Attraction',
    category: 'D',
    categoryLabel: 'Particle & Connection',
    description: 'Particles curving along magnetic field lines toward a central dipole.',
    defaultLabel: 'Aggregating records…',
  },
  'neural-network-connections': {
    id: 'neural-network-connections',
    name: 'Animated Neural Network Connections',
    category: 'D',
    categoryLabel: 'Particle & Connection',
    description: 'Three-layer network firing sequential impulses across synapses.',
    defaultLabel: 'Computing analytics…',
  },
  'multi-directional-flow': {
    id: 'multi-directional-flow',
    name: 'Multi-Directional Particle Flow',
    category: 'D',
    categoryLabel: 'Particle & Connection',
    description: 'Cross-axis orthogonal particle streams intersecting at a hub.',
    defaultLabel: 'Routing requests…',
  },
  'particle-spiral': {
    id: 'particle-spiral',
    name: 'Particle Spiral Formation',
    category: 'D',
    categoryLabel: 'Particle & Connection',
    description: 'Vortex of phase-offset particles spiraling inward.',
    defaultLabel: 'Compiling history…',
  },
  'interconnected-data-nodes': {
    id: 'interconnected-data-nodes',
    name: 'Dynamic Interconnected Data Nodes',
    category: 'D',
    categoryLabel: 'Particle & Connection',
    description: 'Hexagonal mesh with traveling luminous data tokens.',
    defaultLabel: 'Syncing organization…',
  },

  // =========================================================
  // E. ADVANCED PROGRESS & TRANSFORMATION LOADERS (41–50)
  // =========================================================
  'multi-stage-circular-progress': {
    id: 'multi-stage-circular-progress',
    name: 'Multi-Stage Circular Progress',
    category: 'E',
    categoryLabel: 'Progress & Transformation',
    description: 'Dual counter-rotating progress arcs with precision stage ticks.',
    defaultLabel: 'Processing stage…',
  },
  'segmented-progress-ring': {
    id: 'segmented-progress-ring',
    name: 'Animated Segmented Progress Ring',
    category: 'E',
    categoryLabel: 'Progress & Transformation',
    description: '12-segment precision radial ring illuminating sequentially.',
    defaultLabel: 'Validating steps…',
  },
  'morphing-progress-bar': {
    id: 'morphing-progress-bar',
    name: 'Morphing Progress Bar',
    category: 'E',
    categoryLabel: 'Progress & Transformation',
    description: 'Fluid capsule bar with traveling gradient wave and subtle breathe.',
    defaultLabel: 'Updating status…',
  },
  'progress-geometric-transform': {
    id: 'progress-geometric-transform',
    name: 'Progress-Based Geometric Transform',
    category: 'E',
    categoryLabel: 'Progress & Transformation',
    description: 'Shape cycling through square, diamond, octagon, and circle.',
    defaultLabel: 'Calculating payroll…',
  },
  'loading-dashboard-composition': {
    id: 'loading-dashboard-composition',
    name: 'Animated Loading Dashboard Composition',
    category: 'E',
    categoryLabel: 'Progress & Transformation',
    description: 'Miniaturized KPI + sparkline + status composition animating in sequence.',
    defaultLabel: 'Building dashboard…',
  },
  'layered-progress-gradients': {
    id: 'layered-progress-gradients',
    name: 'Layered Progress Gradients',
    category: 'E',
    categoryLabel: 'Progress & Transformation',
    description: 'Three staggered gradient bars gliding at harmonic speeds.',
    defaultLabel: 'Processing batch…',
  },
  'completion-pathway': {
    id: 'completion-pathway',
    name: 'Animated Completion Pathway',
    category: 'E',
    categoryLabel: 'Progress & Transformation',
    description: 'Four milestone nodes connected by a traveling approval beam.',
    defaultLabel: 'Submitting workflow…',
  },
  'multi-layer-scanning': {
    id: 'multi-layer-scanning',
    name: 'Multi-Layer Scanning Animation',
    category: 'E',
    categoryLabel: 'Progress & Transformation',
    description: 'Precision laser scan sweep across layered verification grid.',
    defaultLabel: 'Scanning records…',
  },
  'progress-tunnel': {
    id: 'progress-tunnel',
    name: 'Animated Progress Tunnel',
    category: 'E',
    categoryLabel: 'Progress & Transformation',
    description: 'Depth-cascading chevron portals pulsing forward in sequence.',
    defaultLabel: 'Advancing pipeline…',
  },
  'progressive-shape-assembly': {
    id: 'progressive-shape-assembly',
    name: 'Dynamic Progressive Shape Assembly',
    category: 'E',
    categoryLabel: 'Progress & Transformation',
    description: 'Four precision quadrants sliding inward to lock into an emblem.',
    defaultLabel: 'Generating report…',
  },

  // =========================================================
  // F. ADDITIONAL PREMIUM & EMS-SPECIFIC LOADERS (51–60)
  // =========================================================
  'biometric-auth-shield': {
    id: 'biometric-auth-shield',
    name: 'Biometric Verification Shield',
    category: 'F',
    categoryLabel: 'Enterprise & EMS Operations',
    description: 'Security shield with rotating verification ring and scan line.',
    defaultLabel: 'Verifying credentials…',
  },
  'attendance-pulse-beacon': {
    id: 'attendance-pulse-beacon',
    name: 'Attendance Sync Pulse Beacon',
    category: 'F',
    categoryLabel: 'Enterprise & EMS Operations',
    description: 'Precision timepiece dial with sweeping hand and IST sync pulse.',
    defaultLabel: 'Syncing attendance…',
  },
  'payroll-ledger-cascade': {
    id: 'payroll-ledger-cascade',
    name: 'Payroll Ledger Cascade',
    category: 'F',
    categoryLabel: 'Enterprise & EMS Operations',
    description: 'Cascading ledger columns with mint calculation sweep and seal.',
    defaultLabel: 'Calculating payroll…',
  },
  'org-hierarchy-tree': {
    id: 'org-hierarchy-tree',
    name: 'Organization Hierarchy Tree',
    category: 'F',
    categoryLabel: 'Enterprise & EMS Operations',
    description: 'Animated org-chart branches lighting from root to team nodes.',
    defaultLabel: 'Loading organization…',
  },
  'analytics-chart-morph': {
    id: 'analytics-chart-morph',
    name: 'Analytics Chart Morph',
    category: 'F',
    categoryLabel: 'Enterprise & EMS Operations',
    description: 'Live animated bar-and-trendline visualization drawing continuously.',
    defaultLabel: 'Rendering analytics…',
  },
  'document-stream-export': {
    id: 'document-stream-export',
    name: 'Document Stream Export',
    category: 'F',
    categoryLabel: 'Enterprise & EMS Operations',
    description: 'Formatted sheets fanning and streaming into an export bundle.',
    defaultLabel: 'Preparing export…',
  },
  'cloud-database-sync': {
    id: 'cloud-database-sync',
    name: 'Database Synchronization Core',
    category: 'F',
    categoryLabel: 'Enterprise & EMS Operations',
    description: 'Layered database stack with bidirectional sync orbit.',
    defaultLabel: 'Synchronizing database…',
  },
  'radar-search-sweep': {
    id: 'radar-search-sweep',
    name: 'Precision Radar Search Sweep',
    category: 'F',
    categoryLabel: 'Enterprise & EMS Operations',
    description: 'Rotating radar beam illuminating matching target blips.',
    defaultLabel: 'Searching records…',
  },
  'ticket-workflow-relay': {
    id: 'ticket-workflow-relay',
    name: 'Helpdesk Ticket Workflow Relay',
    category: 'F',
    categoryLabel: 'Enterprise & EMS Operations',
    description: 'Support ticket token relaying smoothly across triage stages.',
    defaultLabel: 'Processing ticket…',
  },
  'training-prism-beacon': {
    id: 'training-prism-beacon',
    name: 'Training Knowledge Prism',
    category: 'F',
    categoryLabel: 'Enterprise & EMS Operations',
    description: 'Rotating faceted prism emitting ascending learning waves.',
    defaultLabel: 'Loading training…',
  },
};

export const LOADER_LIST = Object.values(LOADER_REGISTRY);

/**
 * Semantic mapping from EMS Operations -> Optimal Loader Variant + Context Label.
 */
export const EMS_OPERATION_LOADERS = {
  // Auth & Session
  'auth.sessionRestore': {
    variant: 'biometric-auth-shield',
    label: 'Restoring secure session…',
    sublabel: 'Validating active credentials',
  },
  'auth.login': {
    variant: 'biometric-auth-shield',
    label: 'Authenticating access…',
    sublabel: 'Verifying role & attendance policy',
  },
  'auth.register': {
    variant: 'completion-pathway',
    label: 'Creating employee account…',
    sublabel: 'Provisioning workspace profile',
  },

  // Page / Route Transitions
  'page.transition': {
    variant: 'layered-dimensional-cards',
    label: 'Loading workspace…',
    sublabel: 'Preparing view',
  },

  // Dashboards
  'dashboard.employee': {
    variant: 'loading-dashboard-composition',
    label: 'Loading your workspace…',
    sublabel: 'Syncing attendance, tasks & schedule',
  },
  'dashboard.admin': {
    variant: 'multi-layer-perspective',
    label: 'Initializing Admin Command Center…',
    sublabel: 'Aggregating organization metrics',
  },

  // Profile & Directory
  'profile.load': {
    variant: 'glassmorphism-spheres',
    label: 'Loading employee profile…',
    sublabel: 'Fetching personal & payroll summary',
  },
  'profile.save': {
    variant: 'multi-stage-circular-progress',
    label: 'Saving profile changes…',
    sublabel: 'Updating employee record',
  },
  'profile.upload': {
    variant: 'liquid-filling-container',
    label: 'Uploading file…',
    sublabel: 'Optimizing & storing attachment',
  },
  'directory.employees': {
    variant: 'particle-network',
    label: 'Loading employee directory…',
    sublabel: 'Connecting workforce records',
  },
  'org.departments': {
    variant: 'org-hierarchy-tree',
    label: 'Loading departments…',
    sublabel: 'Mapping organizational structure',
  },
  'org.roles': {
    variant: 'rotating-hex-lattice',
    label: 'Loading access roles…',
    sublabel: 'Syncing permission matrix',
  },

  // Attendance & Shifts
  'attendance.sync': {
    variant: 'attendance-pulse-beacon',
    label: 'Synchronizing attendance…',
    sublabel: 'Applying IST 9:00 AM–5:00 PM policy',
  },
  'attendance.checkin': {
    variant: 'orbiting-constellation',
    label: 'Processing attendance session…',
    sublabel: 'Recording timestamp',
  },
  'attendance.admin': {
    variant: 'cloud-database-sync',
    label: 'Loading attendance roster…',
    sublabel: 'Syncing daily check-ins & sessions',
  },
  'shifts.schedule': {
    variant: 'orbiting-geometric-objects',
    label: 'Loading shift schedules…',
    sublabel: 'Aligning shift rotations',
  },

  // Leave Management
  'leave.history': {
    variant: 'flowing-wave-layers',
    label: 'Loading leave history…',
    sublabel: 'Fetching balances & requests',
  },
  'leave.submit': {
    variant: 'completion-pathway',
    label: 'Submitting leave request…',
    sublabel: 'Checking date overlaps & policy',
  },
  'leave.decision': {
    variant: 'multi-stage-circular-progress',
    label: 'Recording leave decision…',
    sublabel: 'Updating leave ledger & notifying employee',
  },

  // Payroll
  'payroll.calculate': {
    variant: 'payroll-ledger-cascade',
    label: 'Calculating payroll…',
    sublabel: 'Computing basic, allowances & deductions',
  },
  'payroll.statement': {
    variant: 'progress-geometric-transform',
    label: 'Loading payroll records…',
    sublabel: 'Fetching salary statements',
  },
  'payroll.finalize': {
    variant: 'segmented-progress-ring',
    label: 'Finalizing payroll…',
    sublabel: 'Locking immutable salary snapshot',
  },

  // Projects & Tasks
  'projects.load': {
    variant: 'assembling-3d-blocks',
    label: 'Loading projects…',
    sublabel: 'Syncing assignments & progress',
  },
  'tasks.load': {
    variant: 'interconnected-polygons',
    label: 'Loading tasks…',
    sublabel: 'Organizing priorities & deadlines',
  },

  // Daily Work Report & Helpdesk
  'report.dailySubmit': {
    variant: 'progressive-shape-assembly',
    label: 'Submitting Daily Work Report…',
    sublabel: 'Closing attendance session safely',
  },
  'helpdesk.ticket': {
    variant: 'ticket-workflow-relay',
    label: 'Loading helpdesk tickets…',
    sublabel: 'Syncing support queue & replies',
  },
  'helpdesk.submit': {
    variant: 'data-transmission-particles',
    label: 'Submitting support ticket…',
    sublabel: 'Routing to helpdesk queue',
  },

  // Notifications & Suggestions
  'notifications.sync': {
    variant: 'expanding-energy-rings',
    label: 'Syncing notifications…',
    sublabel: 'Checking recent broadcasts',
  },
  'suggestions.submit': {
    variant: 'morphing-gradient-waves',
    label: 'Submitting suggestion…',
    sublabel: 'Delivering feedback',
  },

  // Training & Assessments
  'training.module': {
    variant: 'training-prism-beacon',
    label: 'Loading training modules…',
    sublabel: 'Preparing curriculum & materials',
  },
  'training.assessment': {
    variant: 'multi-layer-scanning',
    label: 'Evaluating assessment…',
    sublabel: 'Scoring responses & updating progress',
  },

  // Analytics, Reports, Exports, Search
  'analytics.charts': {
    variant: 'analytics-chart-morph',
    label: 'Rendering analytics…',
    sublabel: 'Processing organization trends',
  },
  'reports.generate': {
    variant: 'progressive-shape-assembly',
    label: 'Generating report…',
    sublabel: 'Compiling structured dataset',
  },
  'export.csv': {
    variant: 'document-stream-export',
    label: 'Exporting CSV…',
    sublabel: 'Formatting records for download',
  },
  'export.pdf': {
    variant: 'document-stream-export',
    label: 'Generating PDF statement…',
    sublabel: 'Rendering multi-page document',
  },
  'search.query': {
    variant: 'radar-search-sweep',
    label: 'Searching records…',
    sublabel: 'Filtering matching entries',
  },
  'settings.save': {
    variant: 'multi-dim-rings',
    label: 'Saving preferences…',
    sublabel: 'Applying workspace settings',
  },
};

export function getLoaderConfig(variantOrOperation) {
  if (!variantOrOperation) {
    return {
      ...LOADER_REGISTRY['layered-dimensional-cards'],
      label: 'Loading…',
      sublabel: '',
    };
  }
  const op = EMS_OPERATION_LOADERS[variantOrOperation];
  if (op) {
    const reg = LOADER_REGISTRY[op.variant] || LOADER_REGISTRY['layered-dimensional-cards'];
    return {
      ...reg,
      label: op.label,
      sublabel: op.sublabel,
    };
  }
  const reg = LOADER_REGISTRY[variantOrOperation];
  if (reg) {
    return {
      ...reg,
      label: reg.defaultLabel,
      sublabel: '',
    };
  }
  return {
    ...LOADER_REGISTRY['layered-dimensional-cards'],
    label: 'Loading…',
    sublabel: '',
  };
}
