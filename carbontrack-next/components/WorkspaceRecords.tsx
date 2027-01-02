'use client';

/*
 * Everything saved in the app's database for one institution and reporting period: the totals
 * (calculation_snapshots) and the entries of the eight activity tables. Read-only; entries are
 * edited in the calculator.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { errorText, supabase, type Matrix } from '@/lib/workspace';
import { I, Icon, fmtDate } from '@/components/workspace-ui';

type Row = Record<string, string | number | null>;

const n = (v: Row[string]) => Number(v ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
/** 'auto-rickshaw' -> 'Auto rickshaw' */
const words = (v: Row[string]) => {
  const s = String(v ?? '').replace(/[-_]+/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

type Ledger = {
  module: string; // permission key
  table: string;
  label: string;
  total: string; // calculation_snapshots column
  offset?: boolean;
  yearly?: boolean; // no reporting month
  name: (r: Row) => string;
  amount: (r: Row) => string;
};

const LEDGERS: Ledger[] = [
  {
    module: 'vehicles', table: 'vehicle_activities', label: 'Vehicles', total: 'vehicle_kg',
    name: (r) => `${words(r.vehicle_type)} · ${words(r.fuel_type)} · ${words(r.ownership_type)}`,
    amount: (r) => `${n(r.vehicle_count)} × ${n(r.distance_km_per_day)} km/day × ${n(r.operating_days_per_month)} days`,
  },
  {
    module: 'energy', table: 'energy_activities', label: 'Electricity & Energy', total: 'energy_kg',
    name: (r) => `${r.meter_number} · ${words(r.energy_source)}`,
    amount: (r) => `${n(r.monthly_consumption_kwh)} kWh`,
  },
  {
    module: 'generators', table: 'generator_activities', label: 'Generators', total: 'generator_kg',
    name: (r) => `${r.generator_type} · ${words(r.fuel_type)}`,
    amount: (r) => `${n(r.monthly_fuel_consumption_litres)} litres`,
  },
  {
    module: 'lpg', table: 'lpg_activities', label: 'LPG', total: 'lpg_kg',
    name: (r) => (r.location_key === 'other' ? String(r.custom_location) : words(r.location_key)),
    amount: (r) => `${n(r.cylinder_count)} cylinders × ${n(r.cylinder_weight_kg)} kg`,
  },
  {
    module: 'paper', table: 'paper_activities', label: 'Paper', total: 'paper_kg',
    name: (r) => String(r.department_name),
    amount: (r) => `${n(r.ream_count)} reams × ${n(r.ream_weight_kg)} kg`,
  },
  {
    module: 'solar', table: 'solar_activities', label: 'Solar', total: 'solar_offset_kg', offset: true,
    name: (r) => `${r.array_name} · ${n(r.capacity_kw)} kW`,
    amount: (r) => `${n(r.monthly_generation_kwh)} kWh`,
  },
  {
    module: 'trees', table: 'tree_activities', label: 'Trees', total: 'tree_sink_kg', offset: true, yearly: true,
    name: (r) => (r.species_key === 'other' ? String(r.custom_species_name) : words(r.species_key)),
    amount: (r) => `${n(r.tree_count)} trees`,
  },
  {
    module: 'waste', table: 'waste_activities', label: 'Waste Recycling', total: 'waste_offset_kg', offset: true,
    name: (r) => words(r.material_key),
    amount: (r) => `${n(r.monthly_recycled_kg)} kg`,
  },
];

type Result = { rows: Row[]; error: string | null };
type Loaded = { key: string; ledgers: Result[]; totals: Row | null; totalsError: string | null };

const load = async (orgId: string, periodId: string): Promise<Omit<Loaded, 'key'>> => {
  const sb = supabase();
  const [snapshot, ...ledgers] = await Promise.all([
    sb.from('calculation_snapshots').select('*').eq('institution_id', orgId).eq('reporting_period_id', periodId).maybeSingle(),
    ...LEDGERS.map((l) => {
      let q = sb.from(l.table).select('*').eq('institution_id', orgId).eq('reporting_period_id', periodId);
      if (!l.yearly) q = q.order('reporting_month', { ascending: true });
      return q.order('created_at', { ascending: true });
    }),
  ]);
  return {
    totals: snapshot.data as Row | null,
    totalsError: snapshot.error && errorText(snapshot.error, 'Could not load the totals.'),
    ledgers: ledgers.map((r) => ({
      rows: (r.data ?? []) as Row[],
      error: r.error && errorText(r.error, 'Could not load these records.'),
    })),
  };
};

const tonnes = (kg: Row[string]) => `${(Number(kg ?? 0) / 1000).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} t`;
const month = (v: Row[string]) =>
  new Date(`${String(v).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

export default function WorkspaceRecords({ orgId, period, perms, canWrite }: {
  orgId: string;
  period: { id: string; name: string } | null;
  perms: Matrix;
  canWrite: boolean;
}) {
  const key = period ? `${orgId}:${period.id}` : null;
  const [data, setData] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!key) return;
    let off = false;
    const [org, periodId] = key.split(':');
    void load(org, periodId).then((d) => {
      if (!off) setData({ key, ...d });
    });
    return () => {
      off = true;
    };
  }, [key]);

  const current = data?.key === key ? data : null;
  const count = current?.ledgers.reduce((sum, l) => sum + l.rows.length, 0) ?? 0;
  const totals = current?.totals;
  // The totals are saved by the calculator and the app after each edit; flag them if a newer entry exists.
  const newest = Math.max(0, ...(current?.ledgers ?? []).flatMap((l) => l.rows.map((r) => Date.parse(String(r.updated_at)) || 0)));
  const outdated = !!totals && newest - Date.parse(String(totals.calculated_at)) > 60_000;

  return (
    <div className="tm-card wsp-card" id="records">
      <div className="tm-card-head">
        <span className="tm-head-icon tm-head-icon-teal"><Icon d={I.activity} size={24} /></span>
        <div className="tm-head-titles">
          <h3>Saved Records{period && ` · ${period.name}`}</h3>
          <p>{!key ? 'No reporting period yet.' : !current ? 'Loading records…' : `${count} ${count === 1 ? 'entry' : 'entries'} in this reporting period.`}</p>
        </div>
        <Link href="/calculator" className="tm-btn tm-btn-outline">{canWrite ? 'Add or edit' : 'Open calculator'}</Link>
      </div>

      {current && (
        <>
          {current.totalsError ? (
            <div className="tm-alert" role="alert"><Icon d={I.info} /> {current.totalsError}</div>
          ) : totals ? (
            <dl className="wsp-totals">
              <div><dt>Gross emissions</dt><dd>{tonnes(totals.gross_emissions_kg)}</dd></div>
              <div><dt>Offsets</dt><dd>{tonnes(totals.total_offsets_kg)}</dd></div>
              <div><dt>Net emissions</dt><dd>{tonnes(totals.net_emissions_kg)}</dd></div>
            </dl>
          ) : (
            count > 0 && <p className="tm-note">Totals have not been calculated for this period yet.</p>
          )}
          {totals && (
            <p className="tm-note">
              Totals in CO₂e, calculated {fmtDate(String(totals.calculated_at))}.
              {outdated && ' Records have changed since then, so the totals may be out of date.'}
            </p>
          )}

          <div className="wsp-ledgers">
            {LEDGERS.map((l, i) => {
              const { rows, error } = current.ledgers[i];
              if (perms[l.module]?.canView === false) return null;
              return (
                <details key={l.table}>
                  <summary>
                    <strong>{l.label}</strong>
                    <span>{error ? 'Not loaded' : `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`}</span>
                    <span>{totals ? `${l.offset && Number(totals[l.total]) ? '−' : ''}${tonnes(totals[l.total])}` : '—'}</span>
                  </summary>
                  {error ? (
                    <div className="tm-alert" role="alert"><Icon d={I.info} /> {error}</div>
                  ) : rows.length ? (
                    <div className="wsp-ledger-scroll">
                      <table>
                        <thead>
                          <tr>{!l.yearly && <th>Month</th>}<th>Record</th><th>Amount</th><th>Notes</th></tr>
                        </thead>
                        <tbody>
                          {rows.map((r) => (
                            <tr key={String(r.id)}>
                              {!l.yearly && <td>{month(r.reporting_month)}</td>}
                              <td>{l.name(r)}</td>
                              <td>{l.amount(r)}</td>
                              <td>{r.notes || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="tm-note">No entries in this period.</p>
                  )}
                </details>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
