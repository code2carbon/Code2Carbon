/*
 * Net-Zero Transition Hub (planner). Moved out of the homepage into its own page (/planner).
 * Markup, IDs and classes are unchanged: public/js/script.js wires the checkboxes, KPIs and
 * forecast chart by ID, and the styles live in app/home-ui.css under .home-page.
 */

const INITIATIVES = [
  {
    id: 'init-solar',
    title: 'Solar Rooftop Array (50 kW)',
    scope: 'scope2',
    desc: 'Install on-site photovoltaic solar panels to offset grid electricity consumption.',
    capex: '$45,000',
    payback: '~5 Years',
    impact: '-30% Electricity',
  },
  {
    id: 'init-ev',
    title: 'EV Campus Fleet Transition',
    scope: 'scope1',
    desc: 'Replace gasoline and diesel shuttle buses and facilities vehicles with electric models.',
    capex: '$60,000',
    payback: '~6 Years',
    impact: '-80% Fleet Fuel',
  },
  {
    id: 'init-led',
    title: 'LED Lighting & HVAC Retrofit',
    scope: 'scope2',
    desc: 'Upgrade campus buildings to smart LED fixtures and energy-efficient HVAC units.',
    capex: '$15,000',
    payback: '~3.5 Years',
    impact: '-15% Electricity',
  },
  {
    id: 'init-waste',
    title: 'Zero-Waste Composting & Recycling',
    scope: 'scope3',
    desc: 'Establish on-campus waste composting and enhanced recycling flow systems.',
    capex: '$8,000',
    payback: '~2 Years',
    impact: '-60% Waste',
  },
  {
    id: 'init-paper',
    title: 'Paperless Campus Transition',
    scope: 'scope3',
    desc: 'Transition to 100% digital administration, exams, and paperless class materials.',
    capex: '$3,000',
    payback: '~1 Year',
    impact: '-90% Paper',
  },
];

const SCOPE_LABEL: Record<string, string> = {
  scope1: 'Scope 1',
  scope2: 'Scope 2',
  scope3: 'Scope 3',
};

const PLANNER_KPIS = [
  { label: 'Simulated Reduction', id: 'planner-reduction-tons', initial: '0.00', unit: 'tCO₂e/yr', emerald: true },
  { label: 'Reduction Percentage', id: 'planner-reduction-pct', initial: '0', unit: '%', emerald: true },
  { label: 'Cumulative CapEx', id: 'planner-total-capex', initial: '0', unit: '$', unitFirst: true },
  { label: 'Est. Payback Period', id: 'planner-avg-payback', initial: '0.0', unit: 'years' },
];

const FORECAST_GRID_Y = [0, 62.5, 125, 187.5, 250];
const FORECAST_YEARS = ['2026', '2028', '2030', '2032', '2034', '2036'];

const FORECAST_LEGEND = [
  { line: 'line-bau', text: 'Business-As-Usual (BAU) baseline' },
  { line: 'line-decarb', text: 'Projected Decarbonization Pathway' },
  { line: 'line-target', text: 'Net-Zero Benchmark Alignment' },
];

/* ---------- Net-Zero Planner ---------- */

type Initiative = (typeof INITIATIVES)[number];

const InitiativeCard = ({ id, title, scope, desc, capex, payback, impact }: Initiative) => (
  <label className="initiative-card glass-card" htmlFor={id}>
    <div className="initiative-header">
      <input type="checkbox" id={id} />
      <span className="custom-checkbox"></span>
      <div className="initiative-title-box">
        <h4>{title}</h4>
        <span className={`init-scope-badge ${scope}`}>{SCOPE_LABEL[scope]}</span>
      </div>
    </div>
    <p className="initiative-desc">{desc}</p>
    <div className="initiative-meta">
      <span>
        <strong>Est. CapEx:</strong> {capex}
      </span>
      <span>
        <strong>Payback:</strong> {payback}
      </span>
      <span className="savings-text">
        <strong>Impact:</strong> {impact}
      </span>
    </div>
  </label>
);

const PlannerKpi = ({
  label,
  id,
  initial,
  unit,
  emerald,
  unitFirst,
}: {
  label: string;
  id: string;
  initial: string;
  unit: string;
  emerald?: boolean;
  unitFirst?: boolean;
}) => (
  <div className="planner-kpi">
    <span className="kpi-label">{label}</span>
    <div className={emerald ? 'kpi-value-wrapper text-emerald' : 'kpi-value-wrapper'}>
      {unitFirst && <span className="kpi-unit">{unit}</span>}
      <span className="kpi-num" id={id}>
        {initial}
      </span>
      {!unitFirst && <span className="kpi-unit">{unit}</span>}
    </div>
  </div>
);

const Planner = () => (
  <section className="planner-section" id="planner">
    <div className="container">
      <div className="section-header text-center">
        <span className="section-label">Decarbonization Pathway</span>
        <h2 className="section-title">
          Net-Zero <span className="pl-accent">Transition Hub</span>
        </h2>
        <div className="title-bar"></div>
        <p className="section-desc">
          Simulate your path to sustainability. Toggle specific green initiatives to see their direct CapEx cost,
          payback time, and aggregate impact on your 10-year carbon emissions forecast.
        </p>
      </div>

      <div className="planner-wrapper">
        {/* Left: checklist of initiatives */}
        <div className="planner-initiatives">
          <h3 className="planner-subtitle">Select Mitigation Initiatives</h3>
          <div className="initiatives-list">
            {INITIATIVES.map((item) => (
              <InitiativeCard key={item.id} {...item} />
            ))}
          </div>
        </div>

        {/* Right: 10-year trajectory chart */}
        <div className="planner-chart-card glass-card">
          <div className="planner-chart-header">
            <h3>10-Year Decarbonization Trajectory</h3>
            <p>Simulated pathway vs. Business-As-Usual (BAU) (+1.5%/yr expansion)</p>
          </div>

          <div className="planner-kpis">
            {PLANNER_KPIS.map((kpi) => (
              <PlannerKpi key={kpi.id} {...kpi} />
            ))}
          </div>

          <div className="forecast-chart-container">
            <div className="y-axis-labels-forecast">
              <span className="y-label-max" id="forecast-y-max">120t</span>
              <span className="y-label-mid2" id="forecast-y-mid2">80t</span>
              <span className="y-label-mid1" id="forecast-y-mid1">40t</span>
              <span className="y-label-min" id="forecast-y-min">0t</span>
            </div>
            <div className="forecast-chart-wrapper" id="forecast-chart-wrapper">
              <svg className="forecast-chart-svg" viewBox="0 0 500 250" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="forecast-grad-emerald" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                  </linearGradient>
                  <linearGradient id="forecast-grad-grey" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ef4444" stopOpacity="0.1" />
                    <stop offset="100%" stopColor="#ef4444" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                {FORECAST_GRID_Y.map((y) => (
                  <line key={y} x1="0" y1={y} x2="500" y2={y} className="chart-grid-line-svg" />
                ))}
                <line x1="0" y1="230" x2="500" y2="230" className="chart-net-zero-line" strokeDasharray="5 5" />
                <path id="chart-path-bau-area" d="" fill="url(#forecast-grad-grey)" />
                <path id="chart-path-bau" d="" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeDasharray="6 4" />
                <path id="chart-path-decarb-area" d="" fill="url(#forecast-grad-emerald)" />
                <path id="chart-path-decarb" d="" fill="none" stroke="#10B981" strokeWidth="3.5" />
              </svg>
            </div>
          </div>

          <div className="forecast-x-axis">
            {FORECAST_YEARS.map((year) => (
              <span key={year}>{year}</span>
            ))}
          </div>

          <div className="forecast-legend">
            {FORECAST_LEGEND.map((item) => (
              <div className="legend-item" key={item.line}>
                <span className={`legend-line ${item.line}`}></span>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </section>
);

export default Planner;
