/*
 * Data and calculations of the Carbon Footprint Report.
 *
 * loadReportSource() reads everything from the app's database (read-only). buildReport() turns it into the
 * report's figures with the same rules as the app (recompute_calculation_snapshot and
 * emission_calculation_service.dart), and checks them against the saved calculation_snapshots row.
 * A category without entries has `kg: null` ("Not reported"), which is different from 0 kg.
 */

import { errorText, supabase, type Organization, type Period } from '@/lib/workspace';

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const text = (v: unknown) => String(v ?? '');

/* ---------- Formatting ---------- */

export const NOT_REPORTED = 'Not reported';

/** 103,730.22 (the reference report's number style) */
export const fmt = (v: number | null, digits = 2) =>
  v === null ? NOT_REPORTED : v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** Quantities: up to 2 decimals, none when not needed. */
export const qty = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
export const pct = (v: number | null) => (v === null ? NOT_REPORTED : `${fmt(v)}%`);

/* ---------- Loading ---------- */

const TABLES = {
  vehicles: 'vehicle_activities',
  energy: 'energy_activities',
  generators: 'generator_activities',
  lpg: 'lpg_activities',
  paper: 'paper_activities',
  solar: 'solar_activities',
  trees: 'tree_activities',
  waste: 'waste_activities',
} as const;
type Module = keyof typeof TABLES;
const MODULES = Object.keys(TABLES) as Module[];

export type ReportSource = {
  rows: Record<Module, Row[]>;
  factors: Row[];
  snapshot: Row | null;
  logo: string | null;
  photo: string | null;
  imageError: string | null;
};

const PAGE = 1000; // Supabase returns at most 1000 rows per request

const activityRows = async (table: string, orgId: string, periodId: string) => {
  const all: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase()
      .from(table)
      .select('*')
      .eq('institution_id', orgId)
      .eq('reporting_period_id', periodId)
      .order('created_at')
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${errorText(error, 'could not be loaded')}`);
    all.push(...(data as Row[]));
    if (data.length < PAGE) return all;
  }
};

/** Newest uploaded logo and campus photo (institution_attachments + private `institution-assets` bucket). */
const loadImages = async (orgId: string) => {
  const sb = supabase();
  const { data, error } = await sb
    .from('institution_attachments')
    .select('attachment_kind, bucket_id, storage_path, mime_type')
    .eq('institution_id', orgId)
    .in('attachment_kind', ['logo', 'campus-photo'])
    .order('created_at', { ascending: false });
  if (error) return { logo: null, photo: null, imageError: errorText(error, 'Could not load the logo and photo.') };

  let imageError: string | null = null;
  const url = async (kind: string) => {
    const file = data.find((a) => a.attachment_kind === kind && text(a.mime_type).startsWith('image/'));
    if (!file) return null;
    const signed = await sb.storage.from(file.bucket_id).createSignedUrl(file.storage_path, 3600);
    if (signed.error) imageError = errorText(signed.error, 'Could not load the logo and photo.');
    return signed.data?.signedUrl ?? null;
  };
  const [logo, photo] = await Promise.all([url('logo'), url('campus-photo')]);
  return { logo, photo, imageError };
};

export const loadReportSource = async (orgId: string, periodId: string): Promise<ReportSource> => {
  const sb = supabase();
  const [lists, factors, snapshot, images] = await Promise.all([
    Promise.all(MODULES.map((m) => activityRows(TABLES[m], orgId, periodId))),
    sb.from('emission_factors').select('*').eq('version', 'v1.0.0').eq('is_active', true),
    sb.from('calculation_snapshots').select('*').eq('institution_id', orgId).eq('reporting_period_id', periodId).maybeSingle(),
    loadImages(orgId),
  ]);
  if (factors.error) throw new Error(`emission_factors: ${errorText(factors.error, 'could not be loaded')}`);
  if (!factors.data.length) throw new Error('emission_factors: no active factors were found');
  if (snapshot.error) throw new Error(`calculation_snapshots: ${errorText(snapshot.error, 'could not be loaded')}`);
  return {
    rows: Object.fromEntries(MODULES.map((m, i) => [m, lists[i]])) as Record<Module, Row[]>,
    factors: factors.data as Row[],
    snapshot: snapshot.data as Row | null,
    ...images,
  };
};

/* ---------- Report figures ---------- */

/**
 * Where vehicles are counted.
 * app: institute-owned vehicles in Scope 1 (electric: Scope 2), staff, student and other vehicles in Scope 3.
 * reference: all transportation in Scope 3, as in calculation-reference.pdf.
 */
export type VehicleRule = 'app' | 'reference';

export type Line = {
  key: string;
  label: string;
  activity: string | null;
  kg: number | null;
  share: number | null; // % of gross emissions (or of total offsets)
  months: number | null; // months with at least one entry; null when not recorded per month
};
export type Scope = { scope: 1 | 2 | 3; lines: Line[]; kg: number | null; share: number | null };

export type TreeLine = { name: string; count: number; factor: number; kg: number };

/** Published values from calculation-reference.pdf, Annexure 2. */
export const BENCHMARKS = [
  { name: 'Sona College of Technology, Salem', type: 'Engineering college', tonnes: 1340, perCapitaKg: 251.75, per: 'person', scope2: null, dominant: 'Transport, DG/LPG and electricity' },
  { name: 'M S Ramaiah Institute of Technology', type: 'Engineering college', tonnes: 2081, perCapitaKg: 321, per: 'person', scope2: 55, dominant: 'Electricity and human (Scope 3)' },
  { name: 'NIT Kurukshetra', type: 'National institute', tonnes: 11254, perCapitaKg: 2240, per: 'student', scope2: 87, dominant: 'Electricity (Scope 2)' },
  { name: 'IIT Madras', type: 'Residential IIT (Scope 1 + 2 only)', tonnes: 4269, perCapitaKg: 336, per: 'person', scope2: null, dominant: 'Electricity (Scope 2)' },
] as const;

const SQM_PER_ACRE = 4046.8564224;

const words = (v: unknown) => {
  const s = text(v).replace(/[-_]+/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const sum = (rows: Row[], f: (r: Row) => number) => rows.reduce((t, r) => t + f(r), 0);
const monthsIn = (rows: Row[]) => new Set(rows.map((r) => text(r.reporting_month).slice(0, 7))).size;
/** null + null = null, so a total of unreported categories stays "Not reported". */
const total = (values: (number | null)[]) => {
  const known = values.filter((v) => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};
const ratio = (a: number | null, b: number | null) => (a === null || !b ? null : a / b);
const percent = (a: number | null, b: number | null) => {
  const r = ratio(a, b);
  return r === null ? null : r * 100;
};

/** Calendar months covered by the period. */
const periodMonths = (p: Period) => {
  const [y1, m1] = p.startDate.split('-').map(Number);
  const [y2, m2] = p.endDate.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) + 1;
};

export const buildReport = (org: Organization, period: Period, src: ReportSource, vehicleRule: VehicleRule) => {
  const { rows } = src;
  const table = new Map(src.factors.map((f) => [`${f.category}:${f.factor_key}`, num(f.factor_value)]));
  // The fallbacks are the ones in recompute_calculation_snapshot
  const factor = (category: string, key: unknown, fallback: number) => table.get(`${category}:${key}`) ?? fallback;
  const f = {
    vehicleKm: factor('vehicle', 'day-factor', 0.0485),
    grid: factor('energy', 'purchased-grid', 0.792),
    diesel: factor('generator', 'diesel', 2.684),
    lpg: factor('lpg', 'lpg', 2.988),
    paper: factor('paper', 'paper', 3.591),
    studentPaper: factor('paper', 'student-baseline-kg', 0.75),
    solar: factor('solar', 'solar-offset', 0.792),
  };

  const line = (key: string, label: string, list: Row[], kg: (r: Row) => number, activity: () => string): Line => ({
    key,
    label,
    activity: list.length ? activity() : null,
    kg: list.length ? sum(list, kg) : null,
    share: null,
    months: list.length ? monthsIn(list) : null,
  });
  /** Lines that only appear when the institution has such entries. */
  const optional = (...args: Parameters<typeof line>) => (args[2].length ? [line(...args)] : []);

  /* Scope 1 and 2: generators, LPG, energy */
  const fuels = [...new Set(rows.generators.map((r) => text(r.fuel_type)))];
  const generator = line(
    'generator',
    fuels.length ? `Generator (${fuels.map(words).join(', ')})` : 'Generator',
    rows.generators,
    (r) => num(r.monthly_fuel_consumption_litres) * factor('generator', r.fuel_type, 2.684),
    () =>
      fuels
        .map((fuel) => {
          const used = sum(rows.generators.filter((r) => r.fuel_type === fuel), (r) => num(r.monthly_fuel_consumption_litres));
          return `${qty(used)} ${fuel === 'natural-gas' ? 'units natural gas' : `litres ${fuel}`}`;
        })
        .join(', '),
  );
  const lpg = line(
    'lpg',
    'LPG',
    rows.lpg,
    (r) => num(r.cylinder_count) * num(r.cylinder_weight_kg) * f.lpg,
    () => `${qty(sum(rows.lpg, (r) => num(r.cylinder_count) * num(r.cylinder_weight_kg)))} kg LPG (${qty(sum(rows.lpg, (r) => num(r.cylinder_count)))} cylinders)`,
  );
  const energyFrom = (source: string) => rows.energy.filter((r) => r.energy_source === source);
  const kwh = (list: Row[]) => `${qty(sum(list, (r) => num(r.monthly_consumption_kwh)))} kWh`;
  const energyLine = (key: string, label: string, source: string, fallback: number): Parameters<typeof line> => {
    const list = energyFrom(source);
    return [key, label, list, (r) => num(r.monthly_consumption_kwh) * factor('energy', source, fallback), () => kwh(list)];
  };

  /* Vehicles */
  const vehicleKg = (r: Row) =>
    num(r.vehicle_count) * num(r.distance_km_per_day) * factor('vehicle', r.fuel_type, r.fuel_type === 'electric' ? 0 : 2.314) * f.vehicleKm * num(r.operating_days_per_month);
  const vehicleKm = (list: Row[]) => `${qty(sum(list, (r) => num(r.vehicle_count) * num(r.distance_km_per_day) * num(r.operating_days_per_month)))} vehicle-km`;
  const owned = rows.vehicles.filter((r) => r.ownership_type === 'institute-owned');
  const ownedFuel = owned.filter((r) => r.fuel_type !== 'electric');
  const ownedElectric = owned.filter((r) => r.fuel_type === 'electric');
  const commuting = rows.vehicles.filter((r) => r.ownership_type !== 'institute-owned');
  const byApp = vehicleRule === 'app';
  const transport = byApp && owned.length && !commuting.length ? [] : [
    line(
      'transport',
      byApp ? 'Transportation (staff, student and other vehicles)' : 'Transportation',
      byApp ? commuting : rows.vehicles,
      vehicleKg,
      () => vehicleKm(byApp ? commuting : rows.vehicles),
    ),
  ];

  /* Paper: departments + the optional student baseline saved with the snapshot */
  const students = org.studentCount && org.studentCount > 0 ? org.studentCount : null;
  const includeBaseline = src.snapshot ? src.snapshot.include_student_paper_baseline !== false : true;
  const deptPaper = sum(rows.paper, (r) => num(r.ream_count) * num(r.ream_weight_kg));
  const studentPaper = includeBaseline && students ? students * f.studentPaper : 0;
  const hasPaper = rows.paper.length > 0 || studentPaper > 0;
  const paper: Line = {
    key: 'paper',
    label: 'Paper',
    activity: hasPaper
      ? [
          rows.paper.length && `${qty(deptPaper)} kg office paper`,
          studentPaper && `${qty(studentPaper)} kg student baseline (${qty(students!)} × ${f.studentPaper} kg)`,
        ]
          .filter(Boolean)
          .join(' + ')
      : null,
    kg: hasPaper ? (deptPaper + studentPaper) * f.paper : null,
    share: null,
    months: rows.paper.length ? monthsIn(rows.paper) : null,
  };

  /* Scopes */
  const scopeLines: [1 | 2 | 3, Line[]][] = [
    [
      1,
      [
        generator,
        lpg,
        ...optional(...energyLine('natural-gas', 'Natural gas', 'natural-gas', 0.45)),
        ...(byApp ? optional('owned-vehicles', 'Institute-owned vehicles', ownedFuel, vehicleKg, () => vehicleKm(ownedFuel)) : []),
      ],
    ],
    [
      2,
      [
        line(...energyLine('grid', 'Grid electricity', 'purchased-grid', 0.792)),
        ...optional(...energyLine('coal', 'Coal-based electricity', 'coal-power', 0.792)),
        ...(byApp ? optional('electric-vehicles', 'Institute-owned electric vehicles', ownedElectric, vehicleKg, () => vehicleKm(ownedElectric)) : []),
      ],
    ],
    [3, [paper, ...transport]],
  ];
  const gross = total(scopeLines.flatMap(([, lines]) => lines.map((l) => l.kg)));
  const withShare = (lines: Line[], of: number | null) => lines.map((l) => ({ ...l, share: percent(l.kg, of) }));
  const scopes: Scope[] = scopeLines.map(([scope, lines]) => {
    const kg = total(lines.map((l) => l.kg));
    return { scope, lines: withShare(lines, gross), kg, share: percent(kg, gross) };
  });

  /* Offsets */
  const trees: TreeLine[] = [];
  for (const r of rows.trees) {
    const other = r.species_key === 'other';
    const own = r.custom_absorption_rate_kg === null || r.custom_absorption_rate_kg === undefined ? 25 : num(r.custom_absorption_rate_kg);
    const rate = other ? own : factor('tree', r.species_key, own);
    const name = other ? text(r.custom_species_name) : words(r.species_key);
    const same = trees.find((t) => t.name === name && t.factor === rate);
    const count = num(r.tree_count);
    if (same) {
      same.count += count;
      same.kg += count * rate;
    } else trees.push({ name, count, factor: rate, kg: count * rate });
  }
  const treeCount = trees.reduce((t, x) => t + x.count, 0);
  const offsetLines: Line[] = [
    line('solar', 'Solar power generation', rows.solar, (r) => num(r.monthly_generation_kwh) * f.solar, () => `${qty(sum(rows.solar, (r) => num(r.monthly_generation_kwh)))} kWh`),
    {
      key: 'trees',
      label: 'Tree sequestration',
      activity: trees.length ? `${qty(treeCount)} trees` : null,
      kg: trees.length ? trees.reduce((t, x) => t + x.kg, 0) : null,
      share: null,
      months: null,
    },
    line('waste', 'Waste recycling', rows.waste, (r) => num(r.monthly_recycled_kg) * factor('waste', r.material_key, 0.5), () => `${qty(sum(rows.waste, (r) => num(r.monthly_recycled_kg)))} kg recycled`),
  ];
  const offsetTotal = total(offsetLines.map((l) => l.kg));
  const offsets = withShare(offsetLines, offsetTotal);
  const net = gross === null ? null : gross - (offsetTotal ?? 0);

  /* Institution scale and intensities */
  const faculty = org.facultyCount && org.facultyCount > 0 ? org.facultyCount : null;
  const saved = org.totalPopulation && org.totalPopulation > 0 ? org.totalPopulation : null;
  const population = saved ?? (students && faculty ? students + faculty : null);
  const builtUp = org.builtUpArea || null;
  const land = org.campusArea ? org.campusArea * SQM_PER_ACRE : null;
  const perCapitaNet = ratio(net, population);

  /* Comparison with published institutes */
  const comparison = BENCHMARKS.map((b) => ({
    ...b,
    // Only meaningful for a positive net footprint
    times: perCapitaNet && perCapitaNet > 0 ? b.perCapitaKg / perCapitaNet : null,
    ofTheirTotal: net && net > 0 ? (net / 1000 / b.tonnes) * 100 : null,
  }));

  /* Check against the totals the app saved for this period */
  const s = src.snapshot;
  const part = (...keys: string[]) => scopes.flatMap((x) => x.lines).filter((l) => keys.includes(l.key)).reduce((t, l) => t + (l.kg ?? 0), 0);
  const off = (key: string) => offsets.find((l) => l.key === key)!.kg ?? 0;
  const checks = s
    ? ([
        ['Generator', part('generator'), 'generator_kg'],
        ['LPG', part('lpg'), 'lpg_kg'],
        ['Electricity and energy', part('grid', 'coal', 'natural-gas'), 'energy_kg'],
        ['Vehicles', part('transport', 'owned-vehicles', 'electric-vehicles'), 'vehicle_kg'],
        ['Paper', part('paper'), 'paper_kg'],
        ['Solar', off('solar'), 'solar_offset_kg'],
        ['Trees', off('trees'), 'tree_sink_kg'],
        ['Waste recycling', off('waste'), 'waste_offset_kg'],
        ['Gross emissions', gross ?? 0, 'gross_emissions_kg'],
        ['Total offsets', offsetTotal ?? 0, 'total_offsets_kg'],
        ['Net emissions', net ?? -(offsetTotal ?? 0), 'net_emissions_kg'],
      ] as const).map(([label, report, column]) => {
        const app = num(s[column]);
        return { label, report, app, ok: Math.abs(report - app) < 0.01 };
      })
    : null;

  return {
    period: { ...period, months: periodMonths(period) },
    factors: f,
    includeBaseline,
    scopes,
    gross,
    offsets,
    offsetTotal,
    net,
    trees,
    treeCount,
    people: { students, faculty, population, populationIsSum: !saved && population !== null },
    areas: { acres: org.campusArea || null, land, builtUp },
    intensity: {
      perCapitaGross: ratio(gross, population),
      perCapitaNet,
      perLandGross: ratio(gross, land),
      perLandNet: ratio(net, land),
      perBuiltUpGross: ratio(gross, builtUp),
      perBuiltUpNet: ratio(net, builtUp),
      offsetRatio: percent(offsetTotal, gross),
    },
    hotspots: scopes
      .flatMap((x) => x.lines.map((l) => ({ ...l, scope: x.scope })))
      .filter((l) => (l.kg ?? 0) > 0)
      .sort((a, b) => b.kg! - a.kg!),
    comparison,
    checks,
    calculatedAt: s ? text(s.calculated_at) : null,
  };
};

export type Report = ReturnType<typeof buildReport>;
