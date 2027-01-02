'use client';

/*
 * Carbon Footprint Report, stage 1: the report's real figures for the open institution and period, so they
 * can be checked before the layout is built on top of them. Read-only.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { NOT_REPORTED, buildReport, fmt, loadReportSource, pct, qty, type Line, type ReportSource, type VehicleRule } from '@/lib/report';
import type { Organization, Period } from '@/lib/workspace';
import { AppNavbar, Gate, Hero, I, fmtDate, useGuard } from '@/components/workspace-ui';
import '../team/team-ui.css';
import '../workspace-ui.css';
import './report-check.css';

const Shell = ({ children }: { children?: ReactNode }) => (
  <>
    <AppNavbar current="workspace" />
    <div className="team-page">{children}</div>
  </>
);

export default function ReportPage() {
  const { session, blocked } = useGuard();
  if (blocked || !session?.active) return <Shell>{blocked}</Shell>;
  const { org, period } = session.active;
  return (
    <Shell>
      {period ? (
        <ReportNumbers key={`${org.id}:${period.id}`} org={org} period={period} />
      ) : (
        <Gate icon={I.calendar} title="No reporting period" message="Create a reporting period in the app before preparing a report." action={null} />
      )}
    </Shell>
  );
}

function ReportNumbers({ org, period }: { org: Organization; period: Period }) {
  const [src, setSrc] = useState<ReportSource | null>(null);
  const [error, setError] = useState<string | null>(null);
  const orgId = org.id;
  const periodId = period.id;

  useEffect(() => {
    let off = false;
    loadReportSource(orgId, periodId).then(
      (d) => !off && setSrc(d),
      (e) => !off && setError(e instanceof Error ? e.message : 'Could not load the report data.'),
    );
    return () => {
      off = true;
    };
  }, [orgId, periodId]);

  if (error) return <Gate icon={I.info} title="Could not load the report data" message={error} action={null} />;
  if (!src) return <p className="rc-loading">Loading the report numbers…</p>;

  const app = buildReport(org, period, src, 'app');
  const reference = buildReport(org, period, src, 'reference');
  const { intensity, people, areas } = app;
  const wrong = app.checks?.filter((c) => !c.ok) ?? [];
  const address = [org.address, org.city, org.state, org.pincode, org.country].filter(Boolean).join(', ');
  const logo = src.logo ?? org.logo;
  const photo = src.photo ?? org.photo;
  const image = (url: string | null | undefined, saved: string | null, alt: string) =>
    url ? (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL or data URL */}
        <img src={url} alt={alt} /> {saved ? '(from the database)' : '(saved only in this browser)'}
      </>
    ) : null;

  return (
    <>
      <Hero label="Report check" title="Report Numbers">
        {org.name} · {period.name} ({fmtDate(period.startDate)} to {fmtDate(period.endDate)})
      </Hero>
      <section className="tm-content rc">
        <Card title="1. Do the totals match the app?">
          {!app.checks ? (
            <p className="rc-bad">The app has not calculated totals for this period yet, so there is nothing to compare with.</p>
          ) : wrong.length ? (
            <p className="rc-bad">
              No. {wrong.map((c) => c.label).join(', ')} {wrong.length === 1 ? 'is' : 'are'} different from the totals saved on {fmtDate(app.calculatedAt!)}.
              Either an entry changed after that, or your role can’t see every category.
            </p>
          ) : (
            <p className="rc-good">Yes. Every total matches the totals saved on {fmtDate(app.calculatedAt!)}.</p>
          )}
          {app.checks && (
            <Table
              head={['Total', 'Report (kg CO₂e)', 'App (kg CO₂e)', 'Match']}
              rows={app.checks.map((c) => [c.label, fmt(c.report), fmt(c.app), c.ok ? 'Yes' : 'No'])}
            />
          )}
        </Card>

        <ScopeCard title="2. Table 13.1, vehicles as in the app" report={app} rule="app" />
        <ScopeCard title="3. Table 13.1, vehicles as in the reference PDF" report={reference} rule="reference" />

        <Card title="4. Offsets and net footprint">
          <Table
            head={['Offset', 'Activity data', 'kg CO₂e', '% of offsets', 'Months']}
            rows={[...app.offsets.map(lineCells), ['Total offsets', '', fmt(app.offsetTotal), app.offsetTotal ? '100.00%' : '', '']]}
            strongLast
          />
          <p className="rc-net">
            {app.net === null ? (
              <>Net: {NOT_REPORTED} (no emission entries in this period)</>
            ) : (
              <>Net = {fmt(app.gross)} − {fmt(app.offsetTotal ?? 0)} = <strong>{fmt(app.net)} kg CO₂e</strong></>
            )}
          </p>
        </Card>

        <Card title="5. Per person, per area and offset ratio">
          <Table
            head={['Measure', 'Gross', 'Net']}
            rows={[
              ['kg CO₂e per person', fmt(intensity.perCapitaGross), fmt(intensity.perCapitaNet)],
              ['kg CO₂e per m² of land', fmt(intensity.perLandGross), fmt(intensity.perLandNet)],
              ['kg CO₂e per m² built-up', fmt(intensity.perBuiltUpGross), fmt(intensity.perBuiltUpNet)],
              ['Offset ratio (offsets ÷ gross)', pct(intensity.offsetRatio), ''],
            ]}
          />
        </Card>

        <Card title="6. Biggest sources, ranked">
          {app.hotspots.length ? (
            <ol className="rc-rank">
              {app.hotspots.map((h) => (
                <li key={h.key}>{h.label}: {fmt(h.kg)} kg CO₂e ({pct(h.share)})</li>
              ))}
            </ol>
          ) : (
            <p>{NOT_REPORTED}</p>
          )}
        </Card>

        <Card title="7. Comparison with other institutes">
          <Table
            head={['Institute', 'Total (t CO₂e/year)', 'kg CO₂e per capita', 'Compared with you (net)', 'Your net ÷ their total']}
            rows={app.comparison.map((b) => [
              b.name,
              `~${qty(b.tonnes)}`,
              `${qty(b.perCapitaKg)} per ${b.per}`,
              b.times === null ? NOT_REPORTED : b.times >= 1 ? `${fmt(b.times, 1)}× higher` : `${fmt(1 / b.times, 1)}× lower`,
              pct(b.ofTheirTotal),
            ])}
          />
        </Card>

        <Card title="8. Institution details">
          <Table
            head={['Field', 'Value']}
            rows={(
              [
                ['Name', org.name],
                ['Address', address],
                ['Contact', org.contactPhone],
                ['Email', org.contactEmail],
                ['Website', org.website],
                ['Land area', areas.acres && `${qty(areas.acres)} acres (${qty(areas.land!)} m²)`],
                ['Built-up area', areas.builtUp && `${qty(areas.builtUp)} m²`],
                ['Students', people.students && qty(people.students)],
                ['Faculty and staff', people.faculty && qty(people.faculty)],
                ['Total population', people.population && `${qty(people.population)}${people.populationIsSum ? ' (students + faculty and staff)' : ''}`],
                ['Coordinates', null],
                ['Logo', image(logo, src.logo, 'Institution logo')],
                ['College photo', image(photo, src.photo, 'College campus')],
              ] as [string, ReactNode][]
            ).map(([k, v]) => [k, v || NOT_REPORTED])}
          />
          {src.imageError && <p className="rc-bad">{src.imageError}</p>}
        </Card>

        <Card title="9. Trees">
          <Table
            head={['Species', 'Trees', 'kg CO₂ per tree per year', 'kg CO₂ per year']}
            rows={app.trees.length ? app.trees.map((t) => [t.name, qty(t.count), fmt(t.factor), fmt(t.kg)]) : [[NOT_REPORTED, '', '', '']]}
          />
        </Card>
      </section>
    </>
  );
}

const lineCells = (l: Line): ReactNode[] => [l.label, l.activity ?? NOT_REPORTED, fmt(l.kg), l.share === null ? '' : pct(l.share), l.months ?? ''];

function ScopeCard({ title, report, rule }: { title: string; report: ReturnType<typeof buildReport>; rule: VehicleRule }) {
  return (
    <Card title={title}>
      <p className="rc-note">
        {rule === 'app'
          ? 'Institute-owned vehicles are in Scope 1. Staff, student and other vehicles are in Scope 3.'
          : 'All vehicles are in Scope 3.'}{' '}
        Months = how many of the period’s {report.period.months} months have entries.
      </p>
      <div className="rc-scroll">
        <table data-rule={rule}>
          <thead>
            <tr>{['Sr', 'Scope', 'Parameter', 'Activity data', 'kg CO₂e', 'Individual %', 'Scope total %', 'Months'].map((h) => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {report.scopes.map((s) =>
              s.lines.map((l, i) => (
                <tr key={l.key}>
                  {i === 0 && (
                    <>
                      <td rowSpan={s.lines.length}>{s.scope}</td>
                      <td rowSpan={s.lines.length}>Scope {s.scope}</td>
                    </>
                  )}
                  <td>{l.label}</td>
                  <td>{l.activity ?? NOT_REPORTED}</td>
                  <td>{fmt(l.kg)}</td>
                  <td>{l.share === null ? '' : pct(l.share)}</td>
                  {i === 0 && <td rowSpan={s.lines.length}>{pct(s.share)}</td>}
                  <td>{l.months ?? ''}</td>
                </tr>
              )),
            )}
            <tr className="rc-total">
              <td colSpan={4}>Total (gross)</td>
              <td>{fmt(report.gross)}</td>
              <td>{report.gross ? '100.00%' : ''}</td>
              <td>{report.gross ? '100.00%' : ''}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="tm-card">
    <h3 className="rc-title">{title}</h3>
    {children}
  </div>
);

const Table = ({ head, rows, strongLast }: { head: string[]; rows: ReactNode[][]; strongLast?: boolean }) => (
  <div className="rc-scroll">
    <table>
      <thead>
        <tr>{head.map((h) => <th key={h}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={strongLast && i === rows.length - 1 ? 'rc-total' : undefined}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  </div>
);
