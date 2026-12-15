'use client';

/*
 * Institution form shared by onboarding (create) and the workspace profile (edit).
 * Sections and rules follow the Flutter app: institution_onboarding_screen.dart (create) and
 * institution_profile_card.dart (edit). The reporting period section only appears when creating;
 * later periods are added from the workspace. Location and Uploads are web extras used by the report.
 */

import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import {
  DEMO_MODE,
  ORG_TYPES,
  validateOptionalEmail,
  validateOptionalNonNegative,
  validatePeriodDates,
  validateRequiredName,
  type Organization,
  type OrganizationInput,
  type OrganizationPatch,
} from '@/lib/workspace';
import { I, Icon } from '@/components/workspace-ui';

type Values = {
  name: string;
  type: string;
  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  periodName: string;
  periodStart: string;
  periodEnd: string;
  campusArea: string;
  builtUpArea: string;
  studentCount: string;
  facultyCount: string;
  totalPopulation: string;
  mapsLink: string;
  latitude: string;
  longitude: string;
  elevation: string;
};
type Errors = Partial<Record<keyof Values, string>>;

/** Default reporting period: the Indian fiscal year (1 April – 31 March) containing today. */
export const defaultPeriod = () => {
  const d = new Date();
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return { periodName: `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`, periodStart: `${y}-04-01`, periodEnd: `${y + 1}-03-31` };
};

const txt = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v));
const num = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));

const initialValues = (org: Organization | undefined, email: string): Values => ({
  name: txt(org?.name),
  type: org?.type || 'university',
  address: txt(org?.address),
  city: txt(org?.city),
  state: txt(org?.state),
  country: org ? txt(org.country) : 'India',
  pincode: txt(org?.pincode),
  contactEmail: org ? txt(org.contactEmail) : email,
  contactPhone: txt(org?.contactPhone),
  website: txt(org?.website),
  ...defaultPeriod(),
  campusArea: txt(org?.campusArea),
  builtUpArea: txt(org?.builtUpArea),
  studentCount: txt(org?.studentCount),
  facultyCount: txt(org?.facultyCount),
  totalPopulation: txt(org?.totalPopulation),
  mapsLink: txt(org?.mapsLink),
  latitude: txt(org?.latitude),
  longitude: txt(org?.longitude),
  elevation: txt(org?.elevation),
});

const validate = (v: Values, withPeriod: boolean): Errors => {
  if (DEMO_MODE) return {}; // demo: no validation, blank fields are filled with demo data
  const e: Errors = {
    name: validateRequiredName(v.name, 'Institution name') ?? undefined,
    contactEmail: validateOptionalEmail(v.contactEmail) ?? undefined,
    campusArea: validateOptionalNonNegative(v.campusArea, 'Campus area') ?? undefined,
    builtUpArea: validateOptionalNonNegative(v.builtUpArea, 'Built-up area') ?? undefined,
    studentCount: validateOptionalNonNegative(v.studentCount, 'Students', true) ?? undefined,
    facultyCount: validateOptionalNonNegative(v.facultyCount, 'Faculty', true) ?? undefined,
    totalPopulation: validateOptionalNonNegative(v.totalPopulation, 'Population', true) ?? undefined,
  };
  if (withPeriod) {
    e.periodName = validateRequiredName(v.periodName, 'Reporting period name') ?? undefined;
    e.periodEnd = validatePeriodDates(v.periodStart, v.periodEnd) ?? undefined;
  }
  return Object.fromEntries(Object.entries(e).filter(([, m]) => m)) as Errors;
};

const readDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

type Props = {
  /** Existing institution to edit; omit to create a new one (adds the reporting period section). */
  org?: Organization;
  defaultEmail?: string;
  submitLabel: string;
  onSubmit: (data: OrganizationInput) => void | Promise<void>;
  onCancel?: () => void;
};

export default function InstitutionForm({ org, defaultEmail = '', submitLabel, onSubmit, onCancel }: Props) {
  const creating = !org;
  const [v, setV] = useState<Values>(() => initialValues(org, defaultEmail));
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logo, setLogo] = useState<string | null>(org?.logo ?? null);
  const [photo, setPhoto] = useState<string | null>(org?.photo ?? null);
  const [layoutName, setLayoutName] = useState<string | null>(org?.layoutName ?? null);

  const set = (k: keyof Values) => (e: { target: { value: string } }) => {
    const next = { ...v, [k]: e.target.value };
    setV(next);
    // Re-check live only after the first submit, so people aren't nagged while typing.
    if (submitted) setErrors(validate(next, creating));
  };

  const pickImage = (setter: (x: string | null) => void) => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setter(await readDataUrl(file));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setSubmitted(true);
    const errs = validate(v, creating);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Please fix the highlighted fields.');
      return;
    }
    const patch: OrganizationPatch = {
      name: v.name.trim(),
      type: v.type,
      address: v.address.trim(),
      city: v.city.trim(),
      state: v.state.trim(),
      country: v.country.trim() || 'India',
      pincode: v.pincode.trim(),
      contactEmail: v.contactEmail.trim(),
      contactPhone: v.contactPhone.trim(),
      website: v.website.trim(),
      campusArea: num(v.campusArea),
      builtUpArea: num(v.builtUpArea),
      studentCount: num(v.studentCount),
      facultyCount: num(v.facultyCount),
      totalPopulation: num(v.totalPopulation),
      latitude: v.latitude.trim(),
      longitude: v.longitude.trim(),
      elevation: v.elevation.trim(),
      mapsLink: v.mapsLink.trim(),
      logo,
      photo,
      layoutName,
    };
    setBusy(true);
    setFormError(null);
    try {
      await onSubmit({ ...patch, periodName: v.periodName.trim(), periodStart: v.periodStart, periodEnd: v.periodEnd });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save the institution.');
    } finally {
      setBusy(false);
    }
  };

  const field = (k: keyof Values, label: string, props: Record<string, unknown> = {}, required = false) => (
    <label className={`tm-field${errors[k] ? ' has-error' : ''}`}>
      <span>
        {label} {required && <em>*</em>}
      </span>
      <input value={v[k]} onChange={set(k)} aria-invalid={!!errors[k]} {...props} />
      {errors[k] && <small className="ws-field-error">{errors[k]}</small>}
    </label>
  );

  const upload = (label: string, accept: string, onChange: (e: ChangeEvent<HTMLInputElement>) => void, preview: ReactNode, onClear: () => void) => (
    <div className="tm-field ws-upload">
      <span>{label}</span>
      {preview ? (
        <div className="ws-upload-preview">
          {preview}
          <button type="button" className="tm-icon-btn" aria-label={`Remove ${label}`} onClick={onClear}>
            <Icon d={I.x} />
          </button>
        </div>
      ) : (
        <input type="file" accept={accept} onChange={onChange} />
      )}
    </div>
  );

  return (
    <form className="ws-form" onSubmit={submit} noValidate>
      {formError && (
        <div className="tm-alert" role="alert">
          <Icon d={I.info} /> {formError}
        </div>
      )}

      {/* 1. Institution Details */}
      <fieldset className="ws-fieldset">
        <legend>
          Institution Details <small>Required</small>
        </legend>
        {field('name', 'Institution Name', { placeholder: 'e.g. Greenfield University', autoFocus: creating }, true)}
        <label className="tm-field">
          <span>Institution Type</span>
          <select value={v.type} onChange={set('type')}>
            {ORG_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        {field('address', 'Street / Campus Address', { placeholder: 'Enter address' })}
        <div className="ws-row">
          {field('city', 'City')}
          {field('state', 'State')}
        </div>
        <div className="ws-row">
          {field('country', 'Country')}
          {field('pincode', 'Pincode / ZIP', { inputMode: 'numeric' })}
        </div>
        {field('contactEmail', 'Contact Email', { type: 'email', placeholder: 'info@college.edu' })}
        <div className="ws-row">
          {field('contactPhone', 'Contact Phone', { type: 'tel', placeholder: '+91 Enter 10-digit number' })}
          {field('website', 'Website (Optional)', { type: 'url', placeholder: 'https://campus.edu' })}
        </div>
      </fieldset>

      {/* 2. Initial Reporting Period (create only) */}
      {creating && (
        <fieldset className="ws-fieldset">
          <legend>
            Initial Reporting Period <small>Active cycle · the fiscal or academic year of your first carbon inventory</small>
          </legend>
          {field('periodName', 'Reporting Period Name', { placeholder: 'e.g. FY 2026-27' }, true)}
          <div className="ws-row">
            {field('periodStart', 'Start Date', { type: 'date' })}
            {field('periodEnd', 'End Date', { type: 'date' })}
          </div>
        </fieldset>
      )}

      {/* 3. Campus Scale & Population */}
      <fieldset className="ws-fieldset">
        <legend>
          Campus Scale &amp; Population <small>Optional · used for per-capita and area-intensity benchmarks</small>
        </legend>
        <div className="ws-row">
          {field('campusArea', 'Campus Area (Acres)', { type: 'number', min: 0, step: 'any' })}
          {field('builtUpArea', 'Built-up Area (m²)', { type: 'number', min: 0, step: 'any' })}
        </div>
        <div className="ws-row">
          {field('studentCount', 'Students', { type: 'number', min: 0 })}
          {field('facultyCount', 'Faculty & Staff', { type: 'number', min: 0 })}
        </div>
        {field('totalPopulation', 'Total Campus Population', {
          type: 'number',
          min: 0,
          placeholder: 'Combined students, faculty, and residential staff',
        })}
      </fieldset>

      {/* Web extras used by the calculator's PDF report */}
      <fieldset className="ws-fieldset">
        <legend>
          Location <small>Optional · shown in the generated report</small>
        </legend>
        {field('mapsLink', 'Google Location Link', { type: 'url', placeholder: 'Google Maps location link' })}
        <div className="ws-row ws-row-3">
          {field('latitude', 'Latitude', { type: 'number', step: 'any' })}
          {field('longitude', 'Longitude', { type: 'number', step: 'any' })}
          {field('elevation', 'Elevation (m)', { type: 'number' })}
        </div>
      </fieldset>

      <fieldset className="ws-fieldset">
        <legend>
          Institutional Assets &amp; Branding <small>Optional · shown in the generated report</small>
        </legend>
        <div className="ws-row ws-row-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {upload('College Logo', 'image/*', pickImage(setLogo), logo && <img src={logo} alt="Logo preview" />, () => setLogo(null))}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {upload('Campus Photo', 'image/*', pickImage(setPhoto), photo && <img src={photo} alt="Campus preview" />, () => setPhoto(null))}
          {upload(
            'Layout Plan',
            'image/*,application/pdf',
            (e) => setLayoutName(e.target.files?.[0]?.name ?? null),
            layoutName && <span className="ws-upload-name">📄 {layoutName}</span>,
            () => setLayoutName(null),
          )}
        </div>
      </fieldset>

      <div className={onCancel ? 'tm-modal-foot' : undefined}>
        {onCancel && (
          <button type="button" className="tm-btn tm-btn-outline" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
        <button type="submit" className={`tm-btn tm-btn-primary${onCancel ? '' : ' tm-btn-block'}`} disabled={busy}>
          <Icon d={I.check} /> {busy ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
