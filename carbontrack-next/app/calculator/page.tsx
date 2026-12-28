'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { AccountNav, Gate, I, SiteNavLinks, useSignedIn } from '@/components/workspace-ui';
import SiteFooter from '@/components/SiteFooter';
import { getSession, permissionsFor, supabase, useDb } from '@/lib/workspace';
import './calculator-ui.css';
import '../team/team-ui.css';
import '../workspace-ui.css';

/** Hidden inputs (fixed elements; legacy scripts keep references) filled from the active institute. */
// Section navigation: emission sections, then offsets, then the Final Tab
const CALC_NAV: { sec: string; label: string; kind: 'emission' | 'offset' | 'final'; icon: ReactNode }[] = [
  { sec: 'sec-vehicle', label: 'Vehicle', kind: 'emission', icon: <><path d="M5 17h14v-5l-2-5H7l-2 5v5z" /><circle cx="8" cy="17" r="1.6" /><circle cx="16" cy="17" r="1.6" /><path d="M5 12h14" /></> },
  { sec: 'sec-energy', label: 'Energy', kind: 'emission', icon: <path d="M13 2 4 14h7l-1 8 9-12h-7z" /> },
  { sec: 'sec-generator', label: 'Generator', kind: 'emission', icon: <><rect x="3" y="7" width="18" height="12" rx="2" /><path d="M7 7V4h4v3M12 10l-2 3h4l-2 3" /></> },
  { sec: 'sec-lpg', label: 'LPG', kind: 'emission', icon: <path d="M12 2c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3 0-5 1-8.5z" /> },
  { sec: 'sec-paper', label: 'Paper', kind: 'emission', icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></> },
  { sec: 'sec-solar', label: 'Solar', kind: 'offset', icon: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></> },
  { sec: 'sec-trees', label: 'Trees', kind: 'offset', icon: <><path d="M12 2 5 12h4l-3 5h12l-3-5h4z" /><path d="M12 17v5" /></> },
  { sec: 'sec-waste', label: 'Waste', kind: 'offset', icon: <><path d="M7 19H4.8a1.8 1.8 0 0 1-1.6-2.7L5 13M11 19h8.2a1.8 1.8 0 0 0 1.6-2.7L19.5 14" /><path d="m14 16-3 3 3 3M8.3 13.4 7 9.6 3.2 10.9M9.3 5.7l1.1-1.8a1.8 1.8 0 0 1 3.1 0l3.8 6.3" /><path d="m13.4 9.7 3.9.9.9-3.9" /></> },
  { sec: 'sec-final', label: 'Final Tab', kind: 'final', icon: <><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 5-6" /></> },
];

const INSTITUTION_FIELDS = [
  'org-name', 'org-address', 'org-contact', 'org-email', 'org-total-area', 'org-builtup-area', 'org-population',
  'inst-num-students', 'inst-num-faculty-staff', 'org-website',
  'period-name', 'period-start', 'period-end',
] as const;

/** What calculator.js needs to read and save ledger rows (window.ctWorkspace). */
type CtWorkspace = {
  orgId: string;
  periodId: string | null;
  userId: string;
  role: string;
  perms: Record<string, { canView: boolean; canCreate: boolean; canUpdate: boolean; canDelete: boolean }>;
} | null;

function InstitutionData() {
  const db = useDb();
  const session = getSession(db);
  const active = session?.active;
  const org = active?.org;
  const period = active?.period;
  const perms = db && active ? permissionsFor(db, active.membership) : null;
  const permsKey = JSON.stringify(perms);

  useEffect(() => {
    const str = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v));
    const values: Record<(typeof INSTITUTION_FIELDS)[number], string> = {
      'org-name': str(org?.name),
      'org-address': str(org?.address),
      'org-contact': str(org?.contactPhone),
      'org-email': str(org?.contactEmail),
      'org-total-area': str(org?.campusArea),
      'org-builtup-area': str(org?.builtUpArea),
      'org-population': str(org?.totalPopulation),
      'inst-num-students': str(org?.studentCount),
      'inst-num-faculty-staff': str(org?.facultyCount),
      'org-website': str(org?.website),
      // Active reporting period: calculator entries pick a Reporting Month inside it
      'period-name': str(period?.name),
      'period-start': str(period?.startDate),
      'period-end': str(period?.endDate),
    };
    for (const id of INSTITUTION_FIELDS) {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (el) el.value = values[id];
    }
    for (const [id, src] of [['logo-preview-img', org?.logo], ['photo-preview-img', org?.photo]] as const) {
      const img = document.getElementById(id);
      if (src) img?.setAttribute('src', src);
      else img?.removeAttribute('src');
    }
    const win = window as Window & { ctWorkspace?: CtWorkspace };
    win.ctWorkspace =
      org && session && active
        ? { orgId: org.id, periodId: period?.id ?? null, userId: session.user.id, role: active.membership.role, perms: JSON.parse(permsKey) }
        : null;
    window.dispatchEvent(new Event('ct-institution-updated'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org, period, permsKey, session?.user.id, active?.membership.role]);

  return (
    <div hidden aria-hidden="true">
      {INSTITUTION_FIELDS.map((id) => (
        <input key={id} type="hidden" id={id} />
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img id="logo-preview-img" alt="" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img id="photo-preview-img" alt="" />
    </div>
  );
}

/**
 * "Include Student Paper Baseline" switch (app: FinalSummaryTab → AppSwitchTile).
 * Read from and saved to the app's calculation snapshot (calculation_snapshots.include_student_paper_baseline,
 * recompute_calculation_snapshot). calculator.js / report-generator.js read #include-student-baseline.
 */
function StudentBaselineSwitch() {
  const active = getSession(useDb())?.active;
  const orgId = active?.org.id;
  const periodId = active?.period?.id;
  const key = orgId && periodId ? `${orgId}:${periodId}` : null;
  const readOnly = !key || active?.membership.role === 'viewer';
  const [state, setState] = useState<{ key: string; value: boolean } | null>(null);
  const include = state && state.key === key ? state.value : true;

  // Saved choice for this institution / period (no snapshot yet: included, the app's default)
  useEffect(() => {
    if (!key) return;
    let off = false;
    void supabase()
      .from('calculation_snapshots')
      .select('include_student_paper_baseline')
      .eq('institution_id', orgId!)
      .eq('reporting_period_id', periodId!)
      .maybeSingle()
      .then(({ data }) => {
        if (!off) setState({ key, value: data?.include_student_paper_baseline ?? true });
      });
    return () => {
      off = true;
    };
  }, [key, orgId, periodId]);

  // Let the legacy calculator recalculate once the checkbox reflects the state
  useEffect(() => {
    document.getElementById('include-student-baseline')?.dispatchEvent(new Event('change', { bubbles: true }));
  }, [include]);

  const toggle = async (val: boolean) => {
    if (!key) return;
    setState({ key, value: val });
    const { error } = await supabase().rpc('recompute_calculation_snapshot', {
      p_institution_id: orgId,
      p_reporting_period_id: periodId,
      p_include_student_baseline: val,
    });
    if (error) {
      setState({ key, value: !val });
      const toast = (window as Window & { showToast?: (m: string, t?: string) => void }).showToast;
      toast?.(`Could not save: ${error.message}`, 'error');
    }
  };

  return (
    <label className={`student-baseline-switch${readOnly ? ' is-disabled' : ''}`}>
      <span className="sbs-text">
        <span className="sbs-title">Include Student Paper Baseline (0.75 kg/student/yr)</span>
        <span className="sbs-sub">Disable if student exam/courseware reams are already entered in Paper logs.</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        id="include-student-baseline"
        checked={include}
        disabled={readOnly}
        onChange={(e) => void toggle(e.target.checked)}
      />
      <span className="sbs-track" aria-hidden="true"><span className="sbs-thumb" /></span>
    </label>
  );
}

export default function CalculatorPage() {
  const storeReady = useDb() !== null;
  const signedIn = useSignedIn();
  useEffect(() => {
    let cancelled = false;

    const loadScript = (src: string): Promise<void> => {
      return new Promise((resolve) => {
        const existing = document.querySelector(`script[data-ct-src="${src}"]`) as HTMLScriptElement | null;
        if (existing) {
          if (existing.getAttribute('data-ct-loaded') === '1') {
            resolve();
            return;
          }
          existing.addEventListener('load', () => resolve(), { once: true });
          existing.addEventListener('error', () => resolve(), { once: true });
          return;
        }
        const script = document.createElement('script');
        script.src = src;
        script.setAttribute('data-ct-src', src);
        script.onload = () => {
          script.setAttribute('data-ct-loaded', '1');
          resolve();
        };
        script.onerror = () => resolve();
        document.body.appendChild(script);
      });
    };

    type Code2CarbonConfig = { SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string };
    const win = window as Window & { CODE2CARBON_CONFIG?: Code2CarbonConfig; ctSupabase?: ReturnType<typeof supabase> };

    const loadAll = async () => {
      // The app's Supabase project (.env.local). The scripts share the signed-in client.
      win.CODE2CARBON_CONFIG = {
        SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
        SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      };
      win.ctSupabase = supabase();
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js');
      await loadScript('/js/script.js');
      await loadScript('/js/calculator.js');
      await loadScript('/js/report-generator.js');
      await loadScript('/js/chatbot.js');
      if (cancelled) return;
      // Single DOMContentLoaded for scripts that only listen for it (e.g. script.js).
      // calculator.js / report-generator.js / chatbot.js self-init when the document is already ready.
      document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }));
    };

    loadAll();

    return () => {
      cancelled = true;
      const energyRoot = document.getElementById('energy-rows-container');
      energyRoot?.removeAttribute('data-ct-calc-init');
    };
  }, []);

  return (
    <>
      {/* Header / Navigation Bar */}
      <header className="navbar" id="navbar">
        <div className="nav-container">
          <Link href="/#home" className="logo" id="nav-logo">
            <svg className="logo-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 3.5 1 8.5C18.4 18 14.5 20 11 20z"></path>
              <path d="M19 2c-2.26 4.33-5.27 7.14-8 10"></path>
            </svg>
            <span>Carbon<span>Track</span></span>
          </Link>

          <nav className="nav-menu" id="nav-menu">
            <SiteNavLinks current="calculator" />
            <AccountNav mobile />
          </nav>

          <div className="nav-actions">
            <AccountNav />
            <button className="hamburger-toggle" id="hamburger-toggle" aria-label="Toggle Menu">
              <span></span>
              <span></span>
              <span></span>
            </button>
          </div>
        </div>
      </header>

      {/* Calculator is for signed-in users. The markup below stays mounted (legacy scripts wire it once) and is only hidden. */}
      {storeReady && !signedIn && (
        <div className="team-page">
          <Gate
            icon={I.lock}
            title="Sign in to use the calculator"
            message="Create an account or sign in to measure your institution's emissions and generate reports."
            action={
              <div className="tm-modal-foot">
                <Link className="tm-btn tm-btn-outline" href="/login?next=/calculator">Sign in</Link>
                <Link className="tm-btn tm-btn-primary" href="/signup">Create account</Link>
              </div>
            }
          />
        </div>
      )}

      {/* Scoped wrapper for all calculator page UI styles (see calculator-ui.css) */}
      <div className="calc-page" hidden={!signedIn}>

        {/* Page Title / Hero Area */}
        <section className="calculator-hero-section">
          <div className="container text-center">
            <span className="section-label">Assessment Suite</span>
            <h1 className="section-title">Institutional Carbon Emission Calculator</h1>
            <div className="title-bar"></div>
            <p className="section-desc">Estimate emissions and offsets across organizational operations, transport, energy, paper, and carbon absorption assets.</p>
          </div>
        </section>

        {/* Main Calculator Content */}
        <section className="calculator-page-content">
          <div className="container">
            <div className="calculator-layout-wrapper">

              {/* Institution details now come from the registered institute (Institute → Register).
                  Hidden fields keep the IDs calculator.js / report-generator.js read. */}
              <InstitutionData />

              {/* Calculator Category Sub-Navigation Bar */}
              <div className="calculator-subnav-wrapper" id="calc-subnav-wrapper" style={{marginTop: '15px'}}>
                <nav className="calculator-subnav" id="calc-subnav" aria-label="Calculator sections">
                  {CALC_NAV.map(({ sec, label, kind, icon }, i) => (
                    <Fragment key={sec}>
                      {kind === 'offset' && CALC_NAV[i - 1]?.kind === 'emission' && (
                        <span className="subnav-divider" aria-hidden="true" />
                      )}
                      {kind === 'final' && <span className="subnav-divider" aria-hidden="true" />}
                      <a href={`#${sec}`} className={`subnav-link subnav-${kind}${i === 0 ? ' active' : ''}`} data-sec={sec}>
                        <span className="subnav-icon" aria-hidden="true">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
                        </span>
                        <span className="subnav-text">{label}</span>
                      </a>
                    </Fragment>
                  ))}
                </nav>
              </div>

              {/* 2. Vehicle Emissions Data Card */}
              <div className="calc-card glass-card scroll-reveal" id="sec-vehicle">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-green">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"></path>
                      <circle cx="7" cy="17" r="2"></circle>
                      <path d="M9 17h6"></path>
                      <circle cx="17" cy="17" r="2"></circle>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3 style={{display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
                      Vehicle Emissions Data
                      <span className="init-scope-badge scope1">Scope 1</span>
                      <span className="init-scope-badge scope3">Scope 3</span>
                    </h3>
                    <p>Enter your vehicle details to calculate carbon emissions. Emission factors are automatically set based on fuel type.</p>
                  </div>
                  <div className="header-actions">
                    <button className="btn btn-export" id="btn-export-vehicle-csv">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                      CSV
                    </button>
                    <button className="btn btn-export" id="btn-export-vehicle-excel">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                      Excel
                    </button>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="table-container">
                    <table className="calc-table" id="vehicle-table">
                      <thead>
                        <tr>
                          <th>Vehicle Type</th>
                          <th>Fuel Type</th>
                          <th>Ownership Allocation</th>
                          <th>Reporting Month</th>
                          <th>Vehicle Count</th>
                          <th>Dist (km/day)</th>
                          <th>Operating Days / Month</th>
                          <th>Emission Factor</th>
                          <th>Emission / Day (kgCO₂)</th>
                          <th>Emission / Month (kgCO₂)</th>
                          <th>Emission / Month (tCO₂e)</th>
                          <th>Notes (Optional)</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody id="vehicle-rows-container">
                        {/* Dynamic rows inserted by calculator.js */}
                      </tbody>
                    </table>
                  </div>
                  <div className="form-actions-row" style={{marginTop:'16px',display:'flex',gap:'12px',flexWrap:'wrap'}}>
                    <button className="btn btn-add" id="btn-add-vehicle"><span>+ Add Vehicle</span></button>
                    <button className="btn btn-primary" id="btn-calculate-vehicles">Display Result</button>
                  </div>
                  <div className="vehicle-results-summary" id="vehicle-results-summary" style={{display:'none',marginTop:'24px',background:'rgba(46, 204, 113, 0.08)',padding:'18px 24px',borderRadius:'16px',border:'1px solid rgba(46, 204, 113, 0.15)'}}>
                    <h4 style={{fontSize:'1.1rem',fontWeight:700,color:'var(--primary)',marginBottom:'12px',fontFamily:'var(--font-display)'}}>Vehicle Emissions Summary</h4>
                    <div style={{display:'flex',gap:'24px',flexWrap:'wrap'}}>
                      <div style={{flex:1,minWidth:'150px'}}>
                        <span style={{fontSize:'0.85rem',color:'var(--text-secondary)',display:'block',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.5px'}}>Total Daily Emission</span>
                        <span id="vehicle-sum-day" style={{fontSize:'1.6rem',fontWeight:700,color:'var(--dark)',fontFamily:'var(--font-display)'}}>0.00 <span style={{fontSize:'0.9rem',fontWeight:500,color:'var(--text-secondary)'}}>kgCO₂/day</span></span>
                      </div>
                      <div style={{flex:1.5,minWidth:'180px'}}>
                        <span style={{fontSize:'0.85rem',color:'var(--text-secondary)',display:'block',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.5px'}}>Total Monthly Emission</span>
                        <span id="vehicle-sum-month" style={{fontSize:'1.6rem',fontWeight:700,color:'var(--dark)',fontFamily:'var(--font-display)'}}>0.00 <span style={{fontSize:'0.9rem',fontWeight:500,color:'var(--text-secondary)'}}>kgCO₂/month</span></span>
                      </div>
                      <div style={{flex:1.5,minWidth:'180px'}}>
                        <span style={{fontSize:'0.85rem',color:'var(--text-secondary)',display:'block',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.5px'}}>Total Monthly Emission (tCO₂e)</span>
                        <span id="vehicle-sum-year" style={{fontSize:'1.6rem',fontWeight:700,color:'var(--primary)',fontFamily:'var(--font-display)'}}>0.000 <span style={{fontSize:'0.9rem',fontWeight:500,color:'var(--text-secondary)'}}>tCO₂e/month</span></span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Electricity & Energy Consumption Card */}
              <div className="calc-card glass-card scroll-reveal" id="sec-energy">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-yellow">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3 style={{display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
                      Electricity &amp; Energy Consumption
                      <span className="init-scope-badge scope2">Scope 2</span>
                    </h3>
                    <p>Enter electricity details to calculate emissions - Consumption &times; Emission Factor</p>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="nested-form-section">
                    <h4 className="nested-title">Electricity &amp; Energy - Interactive Form</h4>
                    <p className="nested-subtitle">Enter energy details to calculate emissions - Activity Data &times; Emission Factor</p>
                    <div className="table-container" style={{marginTop:'16px'}}>
                      <table className="calc-table" id="energy-table">
                        <thead>
                          <tr>
                            <th>Energy Source Type</th>
                            <th>Reporting Month</th>
                            <th>Meter Number / Name</th>
                            <th>Monthly Consumption (kWh)</th>
                            <th>Emission Factor</th>
                            <th>Monthly Emission (kgCO₂)</th>
                            <th>Monthly Emission (tCO₂e)</th>
                            <th>Notes (Optional)</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody id="energy-rows-container"></tbody>
                      </table>
                    </div>
                    <div className="form-actions-row" style={{marginTop:'16px',display:'flex',gap:'12px',flexWrap:'wrap'}}>
                      <button className="btn btn-add" id="btn-add-energy"><span>+ Add Another Energy Source</span></button>
                      <button className="btn btn-primary" id="btn-calculate-energy">Calculate Energy Emissions</button>
                    </div>
                    <div className="form-control file-upload-control" style={{marginTop:'24px',maxWidth:'400px'}}>
                      <label style={{fontWeight:600,color:'var(--dark)'}}>Upload Electricity Bill Photo / PDF</label>
                      <div className="custom-file-upload" style={{marginTop:'8px'}}>
                        <input type="file" id="electricity-bill-file" accept="image/*,application/pdf" />
                        <div className="upload-placeholder" id="electricity-placeholder">
                          <span className="upload-icon">🧾</span>
                          <span className="upload-text">Choose Electricity Bill File</span>
                        </div>
                        <div className="logo-preview-container" id="electricity-preview-box" style={{display:'none',alignItems:'center',gap:'12px',padding:'10px',background:'rgba(0,0,0,0.02)',borderRadius:'8px',border:'1px dashed rgba(0,0,0,0.15)'}}>
                          <span className="file-icon" style={{fontSize:'1.5rem'}}>📄</span>
                          <span id="electricity-file-name" className="file-name-label" style={{fontSize:'0.9rem',fontWeight:500,color:'var(--dark)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',maxWidth:'200px'}}>electricity_bill.pdf</span>
                          <button className="remove-preview-btn" id="btn-remove-electricity" type="button" style={{marginLeft:'auto',background:'none',border:'none',fontSize:'1.2rem',cursor:'pointer',color:'#ef4444',fontWeight:'bold',padding:'0 5px'}}>&times;</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Diesel Generator Card */}
              <div className="calc-card glass-card scroll-reveal" id="sec-generator">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-orange">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3 style={{display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
                      Diesel Generator
                      <span className="init-scope-badge scope1">Scope 1</span>
                    </h3>
                    <p>Enter diesel generator details - Diesel Consumed &times; Emission Factor</p>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="nested-form-section">
                    <h4 className="nested-title">Diesel Generator - Interactive Form</h4>
                    <p className="nested-subtitle">Enter generator locations and diesel consumption details</p>
                    <div className="table-container" style={{marginTop:'16px'}}>
                      <table className="calc-table" id="generator-table">
                        <thead>
                          <tr>
                            <th>Generator Location / Name</th>
                            <th>Fuel Type</th>
                            <th>Reporting Month</th>
                            <th>Monthly Fuel (Litres)</th>
                            <th>Emission Factor</th>
                            <th>Monthly Emission (kgCO₂)</th>
                            <th>Monthly Emission (tCO₂e)</th>
                            <th>Notes (Optional)</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody id="generator-rows-container"></tbody>
                      </table>
                    </div>
                    <div className="form-actions-row" style={{marginTop:'16px',display:'flex',gap:'12px',flexWrap:'wrap'}}>
                      <button className="btn btn-add" id="btn-add-generator"><span>+ Add Generator Entry</span></button>
                      <button className="btn btn-primary" id="btn-calculate-generator">Calculate Generator Emissions</button>
                    </div>
                    <div className="form-control file-upload-control" style={{marginTop:'24px',maxWidth:'400px'}}>
                      <label style={{fontWeight:600,color:'var(--dark)'}}>Upload Generator Bill Photo / PDF</label>
                      <div className="custom-file-upload" style={{marginTop:'8px'}}>
                        <input type="file" id="generator-bill-file" accept="image/*,application/pdf" />
                        <div className="upload-placeholder" id="generator-placeholder">
                          <span className="upload-icon">🧾</span>
                          <span className="upload-text">Choose Generator Bill File</span>
                        </div>
                        <div className="logo-preview-container" id="generator-preview-box" style={{display:'none',alignItems:'center',gap:'12px',padding:'10px',background:'rgba(0,0,0,0.02)',borderRadius:'8px',border:'1px dashed rgba(0,0,0,0.15)'}}>
                          <span className="file-icon" style={{fontSize:'1.5rem'}}>📄</span>
                          <span id="generator-file-name" className="file-name-label" style={{fontSize:'0.9rem',fontWeight:500}}>generator_bill.pdf</span>
                          <button className="remove-preview-btn" id="btn-remove-generator-bill" type="button">&times;</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. LPG Card */}
              <div className="calc-card glass-card scroll-reveal" id="sec-lpg">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-red">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2c1.7 2.6 4.3 4.1 5.3 7.8 1.2 4-1 8.2-5.3 8.2-4.3 0-6.5-4.2-5.3-8.2 1-3.7 3.6-5.2 5.3-7.8z"></path>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3 style={{display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
                      Liquified Petroleum Gas (LPG)
                      <span className="init-scope-badge scope1">Scope 1</span>
                    </h3>
                    <p>Enter LPG details to calculate direct emissions - Cylinder Count &times; Weight &times; Emission Factor</p>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="nested-form-section">
                    <h4 className="nested-title">Liquified Petroleum Gas (LPG) - Interactive Form</h4>
                    <p className="nested-subtitle">Enter LPG cylinders consumption details</p>
                    <div className="table-container" style={{marginTop:'16px'}}>
                      <table className="calc-table" id="lpg-table">
                        <thead>
                          <tr>
                            <th>Kitchen Location Preset</th>
                            <th>Reporting Month</th>
                            <th>Cylinders / Month</th>
                            <th>Weight / Cyl (kg)</th>
                            <th>Emission Factor</th>
                            <th>Monthly Emission (kgCO₂)</th>
                            <th>Monthly Emission (tCO₂e)</th>
                            <th>Notes (Optional)</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody id="lpg-rows-container"></tbody>
                      </table>
                    </div>
                    <div className="form-actions-row" style={{marginTop:'16px',display:'flex',gap:'12px',flexWrap:'wrap'}}>
                      <button className="btn btn-add" id="btn-add-lpg"><span>+ Add LPG Entry</span></button>
                      <button className="btn btn-primary" id="btn-calculate-lpg">Calculate LPG Emissions</button>
                    </div>
                    <div className="lpg-results-summary" id="lpg-results-summary" style={{display:'none',marginTop:'24px',background:'rgba(231, 76, 60, 0.08)',padding:'18px 24px',borderRadius:'16px',border:'1px solid rgba(231, 76, 60, 0.15)'}}>
                      <h4 style={{fontSize:'1.1rem',fontWeight:700,color:'#c0392b',marginBottom:'12px',fontFamily:'var(--font-display)'}}>LPG Emissions Summary</h4>
                      <div style={{display:'flex',gap:'24px',flexWrap:'wrap'}}>
                        <div style={{flex:1,minWidth:'180px'}}>
                          <span style={{fontSize:'0.85rem',color:'var(--text-secondary)',display:'block',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.5px'}}>Total Monthly LPG Emission</span>
                          <span id="lpg-sum-month" style={{fontSize:'1.6rem',fontWeight:700,color:'var(--dark)',fontFamily:'var(--font-display)'}}>0.00 <span style={{fontSize:'0.9rem',fontWeight:500,color:'var(--text-secondary)'}}>kgCO₂/month</span></span>
                        </div>
                        <div style={{flex:1,minWidth:'180px'}}>
                          <span style={{fontSize:'0.85rem',color:'var(--text-secondary)',display:'block',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.5px'}}>Total Monthly LPG Emission (tCO₂e)</span>
                          <span id="lpg-sum-year" style={{fontSize:'1.6rem',fontWeight:700,color:'#c0392b',fontFamily:'var(--font-display)'}}>0.000 <span style={{fontSize:'0.9rem',fontWeight:500,color:'var(--text-secondary)'}}>tCO₂e/month</span></span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 6. Paper Usage Card */}
              <div className="calc-card glass-card scroll-reveal" id="sec-paper">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-purple">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                      <polyline points="14 2 14 8 20 8"></polyline>
                      <line x1="16" y1="13" x2="8" y2="13"></line>
                      <line x1="16" y1="17" x2="8" y2="17"></line>
                      <polyline points="10 9 9 9 8 9"></polyline>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3 style={{display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
                      Paper Usage
                      <span className="init-scope-badge scope3">Scope 3</span>
                    </h3>
                    <p>Track paper consumption emissions - Student Headcount &amp; Administrative Weight Ledger</p>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="nested-form-section">
                    <h4 className="nested-title">Paper Usage - Interactive Form</h4>
                    <p className="nested-subtitle">Administrative paper consumption &amp; dynamic student footprint sync</p>
                    <div className="paper-students-sync-card" style={{marginBottom:'24px',display:'flex',gap:'24px',flexWrap:'wrap',background:'rgba(155, 89, 182, 0.08)',padding:'18px 24px',borderRadius:'16px',border:'1px solid rgba(155, 89, 182, 0.15)'}}>
                      {/* Student Headcount Sync (app): headcount comes from the institution profile, shown as a badge */}
                      <div className="paper-sync-head">
                        <span className="paper-sync-title">Student Headcount Sync</span>
                        <span className="paper-sync-badge" id="paper-student-badge">0 Students</span>
                        <p className="paper-sync-note">Standard benchmark: 0.75 kg paper / student / academic year.</p>
                      </div>
                      <div style={{flex:1.5,minWidth:'220px'}}>
                        <span style={{fontSize:'0.85rem',color:'var(--text-secondary)',display:'block',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.5px'}}>Annual Paper Consumption</span>
                        <span id="paper-student-kg" style={{fontSize:'1.6rem',fontWeight:700,color:'var(--dark)',fontFamily:'var(--font-display)'}}>0 <span style={{fontSize:'0.9rem',fontWeight:500}}>kg</span></span>
                      </div>
                      <div style={{flex:1.5,minWidth:'200px'}}>
                        <span style={{fontSize:'0.85rem',color:'var(--text-secondary)',display:'block',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.5px'}}>Emissions (Scope 3)</span>
                        <span id="paper-total-emissions" style={{fontSize:'1.6rem',fontWeight:700,color:'var(--primary)',fontFamily:'var(--font-display)'}}>0.000 <span style={{fontSize:'0.9rem',fontWeight:500}}>tCO₂e / yr</span></span>
                      </div>
                      <p className="paper-sync-note paper-sync-hint">Omit student exam/courseware reams from department logs below to avoid double counting.</p>
                    </div>
                    <div className="table-container" style={{marginTop:'16px'}}>
                      <table className="calc-table" id="paper-table">
                        <thead>
                          <tr>
                            <th>Department / Office Name</th>
                            <th>Reporting Month</th>
                            <th>Ream Count</th>
                            <th>Weight / Ream (kg)</th>
                            <th>Emission Factor</th>
                            <th>Notes (Optional)</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody id="paper-rows-container"></tbody>
                      </table>
                    </div>
                    <div className="form-actions-row" style={{marginTop:'16px',display:'flex',gap:'12px',flexWrap:'wrap'}}>
                      <button className="btn btn-add" id="btn-add-paper"><span>+ Add Admin Paper Entry</span></button>
                      <button className="btn btn-primary" id="btn-calculate-paper">Calculate Paper Emissions</button>
                    </div>
                  </div>
                </div>
              </div>

              {/* 7. Solar Energy System Card */}
              <div className="calc-card glass-card scroll-reveal" id="sec-solar">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-orange">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="5"></circle>
                      <line x1="12" y1="1" x2="12" y2="3"></line>
                      <line x1="12" y1="21" x2="12" y2="23"></line>
                      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                      <line x1="1" y1="12" x2="3" y2="12"></line>
                      <line x1="21" y1="12" x2="23" y2="12"></line>
                      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3 style={{display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
                      Solar Energy System
                      <span className="init-scope-badge offset">Scope 2 Offset</span>
                    </h3>
                    <p>Calculate emissions offsets from clean solar energy generation</p>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="nested-form-section">
                    <h4 className="nested-title">Solar Energy System - Interactive Form</h4>
                    <p className="nested-subtitle">Enter solar panel capacity - emissions offset calculation</p>
                    <div className="table-container" style={{marginTop:'16px'}}>
                      <table className="calc-table" id="solar-table">
                        <thead>
                          <tr>
                            <th>Solar Installation Name</th>
                            <th>Reporting Month</th>
                            <th>Capacity (kW)</th>
                            <th>Monthly Gen (kWh)</th>
                            <th>Emission Factor</th>
                            <th>Avoided Emissions (kgCO₂ Saved / month)</th>
                            <th>Notes (Optional)</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody id="solar-rows-container"></tbody>
                      </table>
                    </div>
                    <div className="form-actions-row" style={{marginTop:'16px',display:'flex',gap:'12px',flexWrap:'wrap'}}>
                      <button className="btn btn-add" id="btn-add-solar"><span>+ Add Another Entry</span></button>
                      <button className="btn btn-primary" id="btn-calculate-solar">Calculate Solar Offset</button>
                    </div>
                    <div className="solar-results-summary" id="solar-results-summary" style={{display:'none',marginTop:'24px',background:'rgba(230, 126, 34, 0.08)',padding:'18px 24px',borderRadius:'16px',border:'1px solid rgba(230, 126, 34, 0.15)'}}>
                      <h4 style={{fontSize:'1.1rem',fontWeight:700,color:'#d35400',marginBottom:'12px',fontFamily:'var(--font-display)'}}>Solar Offset Summary</h4>
                      <div>
                        <strong>Total Solar Offset Generated:</strong> <span id="solar-sum-offset" style={{fontSize:'1.6rem',fontWeight:700,color:'#d35400',fontFamily:'var(--font-display)'}}>0.00 <span style={{fontSize:'0.9rem',fontWeight:500,color:'var(--text-secondary)'}}>kgCO₂ Saved/month</span></span>
                      </div>
                    </div>
                    <div className="form-control file-upload-control" style={{marginTop:'24px',maxWidth:'400px'}}>
                      <label style={{fontWeight:600,color:'var(--dark)'}}>Upload Solar Panel Photo</label>
                      <div className="custom-file-upload" style={{marginTop:'8px'}}>
                        <input type="file" id="solar-photo-file" accept="image/*" />
                        <div className="upload-placeholder" id="solar-placeholder">
                          <span className="upload-icon">☀️</span>
                          <span className="upload-text">Choose Solar Panel Photo</span>
                        </div>
                        <div className="photo-preview-container" id="solar-preview-box" style={{display:'none',padding:'10px',background:'rgba(0,0,0,0.02)',borderRadius:'8px',border:'1px dashed rgba(0,0,0,0.15)',alignItems:'center',justifyContent:'center',position:'relative'}}>
                          <img id="solar-preview-img" alt="Solar Panel Preview" style={{maxHeight:'100px',borderRadius:'8px'}} />
                          <button className="remove-preview-btn" id="btn-remove-solar-photo" type="button" style={{position:'absolute',top:'5px',right:'5px',background:'rgba(239, 68, 68, 0.8)',border:'none',fontSize:'1.2rem',cursor:'pointer',color:'white',fontWeight:'bold',width:'24px',height:'24px',borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',lineHeight:1}}>&times;</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 8. Green Cover & Trees Card (now a standalone card, same IDs) */}
              <div className="calc-card glass-card scroll-reveal" id="sec-trees">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-teal">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 22V12"></path>
                      <path d="M17 12H7"></path>
                      <path d="M12 2a5 5 0 0 0-5 5c0 2 2 3.5 5 5 3-1.5 5-3 5-5a5 5 0 0 0-5-5z"></path>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3 style={{display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
                      Green Cover &amp; Trees
                      <span className="init-scope-badge offset">Carbon Sink</span>
                    </h3>
                    <p>Calculate institutional carbon absorption from tree plantations</p>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="nested-form-section">
                    <h4 className="nested-title">Green Cover &amp; Trees - Interactive Form</h4>
                    <p className="nested-subtitle">Enter tree plantation details - trees absorb CO₂</p>
                    <div className="table-container" style={{marginTop:'16px'}}>
                      <table className="calc-table" id="trees-table">
                        <thead>
                          <tr>
                            <th>Tree Species</th>
                            <th>Number of Mature Trees</th>
                            <th>Absorption Factor (kg/tree/year)</th>
                            <th>Annual Absorption (kgCO₂)</th>
                            <th>Notes (Optional)</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody id="trees-rows-container"></tbody>
                      </table>
                    </div>
                    <div className="form-actions-row" style={{marginTop:'16px',display:'flex',gap:'12px',flexWrap:'wrap'}}>
                      <button className="btn btn-add" id="btn-add-tree"><span>+ Add Tree Entry</span></button>
                      <button className="btn btn-primary" id="btn-calculate-trees">Calculate Tree Absorption</button>
                    </div>
                    <div className="tree-results-summary" id="tree-results-summary" style={{display:'none',marginTop:'24px',background:'rgba(26, 188, 156, 0.08)',padding:'18px 24px',borderRadius:'16px',border:'1px solid rgba(26, 188, 156, 0.15)'}}>
                      <h4 style={{fontSize:'1.1rem',fontWeight:700,color:'#16a085',marginBottom:'12px',fontFamily:'var(--font-display)'}}>Trees Absorption Summary</h4>
                      <div>
                        <strong>Total Carbon Absorption:</strong> <span id="tree-sum-absorption" style={{fontSize:'1.6rem',fontWeight:700,color:'#16a085',fontFamily:'var(--font-display)'}}>0.00 <span style={{fontSize:'0.9rem',fontWeight:500,color:'var(--text-secondary)'}}>kgCO₂ Absorbed/yr</span></span>
                      </div>
                    </div>
                    <div className="form-control file-upload-control" style={{marginTop:'24px',maxWidth:'400px'}}>
                      <label style={{fontWeight:600,color:'var(--dark)'}}>Upload Trees Photo</label>
                      <div className="custom-file-upload" style={{marginTop:'8px'}}>
                        <input type="file" id="trees-photo-file" accept="image/*" />
                        <div className="upload-placeholder" id="trees-placeholder">
                          <span className="upload-icon">🌳</span>
                          <span className="upload-text">Choose Trees Photo</span>
                        </div>
                        <div className="photo-preview-container" id="trees-preview-box" style={{display:'none',padding:'10px',background:'rgba(0,0,0,0.02)',borderRadius:'8px',border:'1px dashed rgba(0,0,0,0.15)',alignItems:'center',justifyContent:'center',position:'relative'}}>
                          <img id="trees-preview-img" alt="Trees Preview" style={{maxHeight:'100px',borderRadius:'8px'}} />
                          <button className="remove-preview-btn" id="btn-remove-trees-photo" type="button" style={{position:'absolute',top:'5px',right:'5px',background:'rgba(239, 68, 68, 0.8)',border:'none',fontSize:'1.2rem',cursor:'pointer',color:'white',fontWeight:'bold',width:'24px',height:'24px',borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',lineHeight:1}}>&times;</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 9. Waste Management & Recycling Card */}
              <div className="calc-card glass-card scroll-reveal" id="sec-waste">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-purple">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                      <line x1="10" y1="11" x2="10" y2="17"></line>
                      <line x1="14" y1="11" x2="14" y2="17"></line>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3 style={{display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
                      Waste Management &amp; Recycling
                      <span className="init-scope-badge offset">Carbon Offset</span>
                    </h3>
                    <p>Calculate emissions offsets from recycling and proper waste treatment</p>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="nested-form-section">
                    <h4 className="nested-title">Waste Recycling - Interactive Form</h4>
                    <p className="nested-subtitle">Enter waste details - recycling avoids lifecycle emissions</p>
                    <div className="table-container" style={{marginTop:'16px'}}>
                      <table className="calc-table" id="waste-table">
                        <thead>
                          <tr>
                            <th>Material Category</th>
                            <th>Reporting Month</th>
                            <th>Monthly Recycled / Composted (kg)</th>
                            <th>Offset Factor (kgCO₂/kg)</th>
                            <th>Total Offset (kgCO₂ Saved / month)</th>
                            <th>Notes (Optional)</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody id="waste-rows-container"></tbody>
                      </table>
                    </div>
                    <div className="form-actions-row" style={{marginTop:'16px',display:'flex',gap:'12px',flexWrap:'wrap'}}>
                      <button className="btn btn-add" id="btn-add-waste"><span>+ Add Recycle Entry</span></button>
                      <button className="btn btn-primary" id="btn-calculate-waste">Calculate Waste Offset</button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Final Tab: Net Carbon Footprint */}
              <div className="calc-card glass-card scroll-reveal" id="sec-final">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-green">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10"></circle>
                      <path d="M12 8v4l3 3"></path>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3>Final Tab — Net Carbon Footprint</h3>
                    <p>Calculated Net Carbon Footprint for the Reporting Period</p>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="nested-form-section" style={{padding:'24px',borderRadius:'16px',background:'rgba(46, 204, 113, 0.08)',border:'1px solid rgba(46, 204, 113, 0.15)'}}>
                    <h4 className="nested-title" style={{color:'var(--primary)',fontSize:'1.3rem',marginBottom:'20px',fontFamily:'var(--font-display)'}}>Net Carbon Footprint Calculation</h4>

                    <StudentBaselineSwitch />

                    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(220px, 1fr))',gap:'20px',marginBottom:'24px'}}>
                      {[
                        {id:'final-paper-emission',label:'Paper Usage Emission'},
                        {id:'final-lpg-emission',label:'LPG Emission'},
                        {id:'final-electricity-emission',label:'Electricity Emission'},
                        {id:'final-generator-emission',label:'Generator Emission'},
                        {id:'final-vehicle-emission',label:'Vehicles Emission'},
                        {id:'final-solar-offset',label:'Solar Panel Offset',color:'#d35400'},
                        {id:'final-trees-offset',label:'Trees Absorption Offset',color:'#16a085'},
                        {id:'final-waste-offset',label:'Waste Recycling Offset',color:'#16a085'},
                      ].map(({id, label, color}) => (
                        <div key={id} style={{background:'rgba(255,255,255,0.5)',padding:'15px',borderRadius:'12px',border:'1px solid rgba(0,0,0,0.05)'}}>
                          <span style={{fontSize:'0.85rem',color:'var(--text-secondary)',textTransform:'uppercase',fontWeight:600,display:'block',letterSpacing:'0.5px'}}>{label}</span>
                          <span id={id} style={{display:'block',fontSize:'1.4rem',fontWeight:700,color:color||'var(--dark)',marginTop:'5px',fontFamily:'var(--font-display)'}}>0.00 kgCO₂</span>
                        </div>
                      ))}
                    </div>

                    <div style={{borderTop:'1px solid rgba(0,0,0,0.1)',paddingTop:'20px',display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:'20px'}}>
                      <div>
                        <h5 style={{fontSize:'1.2rem',fontWeight:700,margin:0,color:'var(--dark)',fontFamily:'var(--font-display)'}}>Net Carbon Footprint for the Reporting Period</h5>
                        <p style={{margin:'5px 0 0 0',fontSize:'0.85rem',color:'var(--text-secondary)'}}>
                          Formula: (Paper + LPG + Electricity + Generator + Vehicles) - (Solar + Trees + Waste)
                        </p>
                      </div>
                      <div style={{textAlign:'right'}}>
                        <span id="final-net-footprint" style={{fontSize:'2.2rem',fontWeight:800,color:'var(--primary)',display:'block',fontFamily:'var(--font-display)'}}>0.00 kgCO₂</span>
                        <span id="final-net-footprint-tons" style={{fontSize:'1.1rem',fontWeight:600,color:'var(--text-secondary)',display:'block',fontFamily:'var(--font-display)'}}>{'(0.000 tCO₂e)'}</span>
                      </div>
                    </div>

                    <div style={{marginTop:'20px',display:'flex',justifyContent:'center',gap:'14px',flexWrap:'wrap'}}>
                      <button className="btn btn-primary" id="btn-calculate-final">Calculate Net Footprint</button>
                      <button className="btn btn-secondary" id="btn-recalculate-all" type="button">Recalculate All</button>
                      <button className="btn btn-secondary" id="btn-view-summary-report" style={{background:'#3b82f6',borderColor:'#2563eb',color:'#ffffff',fontWeight:700}}>👁️ View Summary Report (New Tab)</button>
                      <button className="btn btn-primary" id="btn-direct-download-pdf" style={{background:'#10b981',borderColor:'#059669',fontWeight:700}}>📥 Download Report (PDF)</button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Institution Analytics & Performance Indicators Card */}
              <div className="calc-card glass-card scroll-reveal" id="sec-analytics">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-blue">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="20" x2="18" y2="10"></line>
                      <line x1="12" y1="20" x2="12" y2="4"></line>
                      <line x1="6" y1="20" x2="6" y2="14"></line>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3>Institution Analytics &amp; Indicators</h3>
                    <p>Emissions intensity and per-capita efficiency metrics</p>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="grid grid-3" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(220px, 1fr))',gap:'20px',marginTop:'15px'}}>
                    {[
                      {id:'analytics-population',label:'Total Population',sub:'Students + Staff',color:'var(--dark)'},
                      {id:'analytics-campus-area',label:'Campus Area',sub:'Acres',color:'var(--dark)'},
                      {id:'analytics-builtup-area',label:'Built-up Area',sub:'Square Metres (m²)',color:'var(--dark)'},
                      {id:'analytics-per-capita',label:'Emission per Capita',sub:'tCO₂e / person',color:'#2980b9',bg:'rgba(52, 152, 219, 0.06)',border:'rgba(52, 152, 219, 0.2)'},
                      {id:'analytics-per-sqm',label:'Emission per m²',sub:'kgCO₂e / m²',color:'var(--primary)',bg:'rgba(46, 125, 50, 0.06)',border:'rgba(46, 125, 50, 0.2)'},
                    ].map(({id,label,sub,color,bg,border}) => (
                      <div key={id} className="card analytics-stat-box" style={{padding:'20px',borderRadius:'12px',background:bg||'rgba(255, 255, 255, 0.5)',border:`1px solid ${border||'rgba(0, 0, 0, 0.05)'}`,display:'flex',flexDirection:'column'}}>
                        <span style={{fontSize:'0.85rem',color:color==='var(--dark)'?'var(--text-secondary)':color,textTransform:'uppercase',fontWeight:600,letterSpacing:'0.5px'}}>{label}</span>
                        <span id={id} style={{fontSize:'1.8rem',fontWeight:700,color:color,marginTop:'8px'}}>-</span>
                        <span style={{fontSize:'0.8rem',color:'var(--text-muted)',marginTop:'4px'}}>{sub}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Summary Dashboard Widget */}
              <div className="sticky-summary-widget shadow-reveal" id="summary-widget">
                <div className="summary-widget-container">
                  <div className="summary-stat-box">
                    <span className="stat-label">Gross Emissions</span>
                    <span className="stat-value text-red" id="summary-gross">0.00 <span className="stat-unit">tCO₂e</span></span>
                  </div>
                  <div className="summary-stat-box">
                    <span className="stat-label">Clean Offsets</span>
                    <span className="stat-value text-green" id="summary-offsets">0.00 <span className="stat-unit">tCO₂e</span></span>
                  </div>
                  <div className="summary-stat-box highlight">
                    <span className="stat-label">Net Carbon Footprint</span>
                    <span className="stat-value" id="summary-net">0.00 <span className="stat-unit">tCO₂e</span></span>
                  </div>
                  <div className="summary-actions" style={{display:'flex',gap:'8px',flexWrap:'wrap'}}>
                    <button className="btn btn-secondary" id="btn-view-summary-report-sticky" style={{background:'#3b82f6',borderColor:'#2563eb',color:'#ffffff',fontWeight:700,padding:'8px 14px',fontSize:'0.85rem'}}>👁️ View Report (New Tab)</button>
                    <button className="btn btn-primary" id="btn-direct-download-pdf-sticky" style={{background:'#10b981',borderColor:'#059669',fontWeight:700,padding:'8px 14px',fontSize:'0.85rem'}}>📥 Download PDF</button>
                  </div>
                </div>
              </div>

              {/* Calculation Formulas Card */}
              <div className="calc-card glass-card scroll-reveal">
                <div className="calc-card-header">
                  <div className="header-icon-box bg-dark">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                      <line x1="9" y1="9" x2="15" y2="15"></line>
                      <line x1="15" y1="9" x2="9" y2="15"></line>
                    </svg>
                  </div>
                  <div className="header-titles">
                    <h3>Calculation Formulas</h3>
                    <p>Understanding how your emissions are calculated</p>
                  </div>
                </div>
                <div className="calc-card-body">
                  <div className="formulas-container">
                    <div className="formula-box">
                      <p><strong>Emission per Day</strong> = Vehicle Count &times; Distance (km/day) &times; Emission Factor &times; 0.0485</p>
                    </div>
                    <div className="formula-box">
                      <p><strong>Emission per Month</strong> = Emission per Day &times; Operating Days / Month</p>
                    </div>
                    <div className="formula-box">
                      <p><strong>Reporting Period Total</strong> = Sum of the monthly entries in the reporting period</p>
                    </div>
                    <div className="formula-box">
                      <p><strong>Emission (tCO₂e)</strong> = Emission (kg CO₂) &divide; 1000</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Report Modal */}
              <div className="report-modal-overlay" id="report-modal-overlay" style={{position:'fixed',top:0,left:0,width:'100vw',height:'100vh',background:'rgba(15, 23, 42, 0.75)',backdropFilter:'blur(10px)',zIndex:10000,display:'none',alignItems:'center',justifyContent:'center',padding:'20px'}}>
                <div className="report-modal-window" style={{background:'#ffffff',borderRadius:'20px',width:'1000px',maxWidth:'95vw',height:'90vh',display:'flex',flexDirection:'column',overflow:'hidden',boxShadow:'0 25px 60px rgba(0,0,0,0.3)',border:'1px solid rgba(16,185,129,0.3)'}}>
                  <div className="report-modal-header" style={{background:'linear-gradient(135deg, #064e3b 0%, #047857 100%)',color:'#ffffff',padding:'18px 24px',display:'flex',alignItems:'center',justifyContent:'space-between',borderBottom:'1px solid rgba(255,255,255,0.1)'}}>
                    <div style={{display:'flex',alignItems:'center',gap:'12px'}}>
                      <div style={{width:'38px',height:'38px',borderRadius:'10px',background:'rgba(255,255,255,0.15)',display:'flex',alignItems:'center',justifyContent:'center'}}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{color:'#6ee7b7'}}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                      </div>
                      <div>
                        <h3 style={{fontSize:'1.15rem',fontWeight:700,color:'#ffffff',margin:0}}>Carbon Footprint Assessment Report</h3>
                        <p style={{fontSize:'0.76rem',color:'rgba(255,255,255,0.85)',margin:0}}>ISO 14064-1 &amp; GHG Protocol Institutional Assessment</p>
                      </div>
                    </div>
                    <div style={{display:'flex',alignItems:'center',gap:'10px'}}>
                      <button className="btn btn-primary" id="btn-modal-print-report" style={{background:'#10b981',borderColor:'#059669',fontWeight:700,padding:'8px 16px',fontSize:'0.85rem'}}>🖨️ Print / Save PDF</button>
                      <button className="btn btn-secondary" id="btn-modal-download-pdf-report" style={{background:'#3b82f6',borderColor:'#2563eb',color:'#ffffff',fontWeight:700,padding:'8px 16px',fontSize:'0.85rem'}}>📥 Download PDF</button>
                      <button className="ecobot-icon-btn" id="btn-modal-close-report" title="Close Preview" style={{background:'rgba(255,255,255,0.15)',color:'#ffffff',border:'none',width:'34px',height:'34px',borderRadius:'10px',cursor:'pointer'}}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{width:'18px',height:'18px'}}><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                      </button>
                    </div>
                  </div>
                  <div className="report-modal-body" id="report-modal-body" style={{flex:1,overflowY:'auto',padding:'30px',background:'#f8fafc'}}>
                    <div id="report-rendered-content"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Hidden report container */}
      <div id="pdf-report-render-target" style={{display:'none'}}></div>

      {/* Toast Notification System */}
      <div className="toast-container" id="toast-container"></div>

      {/* Footer */}
      <SiteFooter />
    </>
  );
}