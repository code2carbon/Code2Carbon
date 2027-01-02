/* ==========================================================================
   Code2Carbon Detailed Calculator Script
   ========================================================================== */

function initCode2CarbonCalculator() {
    const calculatorRoot = document.getElementById('energy-rows-container');
    if (!calculatorRoot || calculatorRoot.getAttribute('data-ct-calc-init') === '1') {
        return;
    }
    calculatorRoot.setAttribute('data-ct-calc-init', '1');

    // Signed-in Supabase client of the Flutter app's project and the open institution / period
    // (both set by app/calculator/page.tsx: window.ctSupabase, window.ctWorkspace).
    const sb = () => window.ctSupabase || null;
    const ws = () => window.ctWorkspace || null;
 
    // Default Coefficients configuration
    const VEHICLE_FUEL_FACTORS = {
        petrol: 2.314,
        diesel: 2.684,
        cng: 2.314,
        electric: 0
    };

    const ENERGY_COEFFICIENTS = {
        'purchased-grid': { factor: 0.792, unit: 'kWh' },
        'coal-power': { factor: 1.00, unit: 'kWh' },
        'natural-gas': { factor: 0.45, unit: 'kWh' },
        'solar-power': { factor: 0.00, unit: 'kWh' },
        'wind-power': { factor: 0.00, unit: 'kWh' }
    };

    const LPG_COEFFICIENTS = 2.988; // kgCO2 per kg LPG

    const PAPER_COEFFICIENTS = 3.591; // kgCO2 per kg paper

    const TREE_ABSORPTION = {
        'cluster-fig': 45.0,
        'banyan': 60.0,
        'neem': 52.5,
        'peepal': 50.0,
        'almond': 42.5,
        'palm': 15.0,
        'rosewood': 32.5,
        'guava': 25.0,
        'ashoka': 25.0,
        'jasmine': 2.5,
        'thuja': 25.0,
        'tamarind': 37.5,
        'mango': 62.5,
        'coconut': 60.0,
        'gulmohar': 22.5,
        'potted-plants': 2.5
    };

    // Same constants as the Flutter app (lib/core/constants/emission_factors.dart)
    const VEHICLE_DAY_FACTOR = 0.0485;
    const GENERATOR_FUEL_FACTORS = { diesel: 2.684, petrol: 2.314, 'natural-gas': 2.02 }; // kgCO2e per litre
    const STUDENT_PAPER_KG_PER_YEAR = 0.75; // 12 months × 125 sheets × 0.0005 kg
    const SOLAR_OFFSET_FACTOR = 0.792; // kgCO2e avoided per kWh generated
    const CUSTOM_TREE_DEFAULT_RATE = 25.0; // kg/tree/yr for custom species

    // Extended database for custom trees
    const OTHER_TREES_DATABASE = {
        'teak': 15.0,
        'oak': 22.0,
        'pine': 18.0,
        'eucalyptus': 25.0,
        'bamboo': 12.0,
        'mahogany': 23.0,
        'maple': 21.0,
        'birch': 16.0,
        'cedar': 15.0,
        'sandalwood': 10.0,
        'ash': 20.0,
        'elm': 22.0,
        'cherry': 14.0,
        'apple': 12.0,
        'jackfruit': 19.0,
        'ficus': 35.0,
        'acacia': 15.0,
        'rose': 0.5,
        'hibiscus': 1.0,
        'bougainvillea': 1.5,
        'cypress': 12.0,
        'fir': 15.0,
        'redwood': 45.0,
        'spruce': 14.0
    };

    const WASTE_COEFFICIENTS = {
        'paper': 1.37,
        'plastic': 1.80,
        'organic': 0.50,
        'metal': 8.50,
        'glass': 0.35,
        'ewaste': 2.20,
        'battery': 1.50,
        'biomedical': 0.20,
        'hazardous': 0.30
    };

    // DOM Elements
    const vehicleContainer = document.getElementById('vehicle-rows-container');
    const energyContainer = document.getElementById('energy-rows-container');
    const generatorContainer = document.getElementById('generator-rows-container');
    const lpgContainer = document.getElementById('lpg-rows-container');
    const paperContainer = document.getElementById('paper-rows-container');
    const treesContainer = document.getElementById('trees-rows-container');
    const solarContainer = document.getElementById('solar-rows-container');
    const wasteContainer = document.getElementById('waste-rows-container');

    const btnAddVehicle = document.getElementById('btn-add-vehicle');
    const btnCalculateVehicles = document.getElementById('btn-calculate-vehicles');
    const vehicleResultsSummary = document.getElementById('vehicle-results-summary');
    const vehicleSumDaySpan = document.getElementById('vehicle-sum-day');
    const vehicleSumMonthSpan = document.getElementById('vehicle-sum-month');
    const vehicleSumYearSpan = document.getElementById('vehicle-sum-year');

    const btnAddEnergy = document.getElementById('btn-add-energy');
    const btnAddGenerator = document.getElementById('btn-add-generator');
    const btnCalculateGenerator = document.getElementById('btn-calculate-generator');
    
    const btnAddLpg = document.getElementById('btn-add-lpg');
    const btnCalculateLpg = document.getElementById('btn-calculate-lpg');
    const lpgResultsSummary = document.getElementById('lpg-results-summary');
    const lpgSumMonthSpan = document.getElementById('lpg-sum-month');
    const lpgSumYearSpan = document.getElementById('lpg-sum-year');

    const btnAddPaper = document.getElementById('btn-add-paper');
    const btnAddTree = document.getElementById('btn-add-tree');
    const btnCalculateTrees = document.getElementById('btn-calculate-trees');
    const treeResultsSummary = document.getElementById('tree-results-summary');
    const treeSumAbsorptionSpan = document.getElementById('tree-sum-absorption');
    
    const btnAddSolar = document.getElementById('btn-add-solar');
    const btnCalculateSolar = document.getElementById('btn-calculate-solar');
    const solarResultsSummary = document.getElementById('solar-results-summary');
    const solarSumOffsetSpan = document.getElementById('solar-sum-offset');

    const btnAddWaste = document.getElementById('btn-add-waste');

    // Institution Details DOM Elements
    const instName = document.getElementById('org-name');
    const instAddress = document.getElementById('org-address');
    const instContact = document.getElementById('org-contact');
    const instEmail = document.getElementById('org-email');
    const instCampusArea = document.getElementById('org-total-area');
    const instBuiltupArea = document.getElementById('org-builtup-area');
    const instTotalPopulation = document.getElementById('org-population');
    const instNumStudents = document.getElementById('inst-num-students');
    const instNumFacultyStaff = document.getElementById('inst-num-faculty-staff');

    // Analytics and Synchronization DOM Elements
    const paperStudentBadge = document.getElementById('paper-student-badge');
    const paperStudentKgSpan = document.getElementById('paper-student-kg');
    const paperTotalEmissionsSpan = document.getElementById('paper-total-emissions');

    const analyticsPopulationSpan = document.getElementById('analytics-population');
    const analyticsCampusAreaSpan = document.getElementById('analytics-campus-area');
    const analyticsBuiltupAreaSpan = document.getElementById('analytics-builtup-area');
    const analyticsPerCapitaSpan = document.getElementById('analytics-per-capita');
    const analyticsPerSqmSpan = document.getElementById('analytics-per-sqm');

    // Toast utility (defined in script.js, fallback if not found)
    const showToastMsg = (msg, type = 'success') => {
        if (typeof showToast === 'function') {
            showToast(msg, type);
        } else {
            console.log(`[Toast ${type}]: ${msg}`);
            // Fallback simple toast
            const container = document.getElementById('toast-container');
            if (container) {
                const toast = document.createElement('div');
                toast.className = `toast toast-${type} show`;
                toast.innerHTML = `<span>${msg}</span>`;
                container.appendChild(toast);
                setTimeout(() => {
                    toast.classList.remove('show');
                    setTimeout(() => toast.remove(), 400);
                }, 3000);
            }
        }
    };

    /* ==========================================
       Calculator rows — fields, dropdown options, defaults and formulas follow the
       signed-in Flutter app (lib/features/calculator/widgets/*_widget.dart, form
       sheets). Every entry is one Reporting Month of the institution's active
       reporting period; period totals are the sum of the monthly entries
       (EmissionCalculationService). The emission factor column is the website's own.
       ========================================== */
    const DELETE_BTN_HTML = `
                <button class="btn-delete-row" title="Delete Row">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                </button>`;

    function escapeAttr(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    // Numbers in dropdown labels are printed the way Dart prints doubles (45.0, 52.5, 1.8)
    function dartNum(n) {
        return Number.isInteger(n) ? n.toFixed(1) : String(n);
    }

    function optionsHtml(options, selected) {
        return options
            .map(([value, label]) => `<option value="${escapeAttr(value)}" ${value === selected ? 'selected' : ''}>${escapeAttr(label)}</option>`)
            .join('');
    }

    function num(row, selector) {
        const el = row.querySelector(selector);
        return el ? Math.max(0, parseFloat(el.value) || 0) : 0;
    }

    /* ---------- Reporting month (ActivityValidators.monthsInRange) ---------- */
    const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    function monthKey(year, monthIndex) {
        return `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`;
    }

    // Months of the active reporting period (hidden #period-start / #period-end).
    // Without a period the app offers only the current month.
    function reportingMonths() {
        const now = new Date();
        const start = /^(\d{4})-(\d{2})/.exec(document.getElementById('period-start')?.value || '');
        const end = /^(\d{4})-(\d{2})/.exec(document.getElementById('period-end')?.value || '');
        if (!start || !end) return [monthKey(now.getFullYear(), now.getMonth())];

        const months = [];
        let y = Number(start[1]);
        let m = Number(start[2]) - 1;
        const endY = Number(end[1]);
        const endM = Number(end[2]) - 1;
        while (y < endY || (y === endY && m <= endM)) {
            months.push(monthKey(y, m));
            m += 1;
            if (m === 12) { m = 0; y += 1; }
        }
        return months.length ? months : [monthKey(now.getFullYear(), now.getMonth())];
    }

    // Default: the current month when it lies in the period, else the period's first month
    function defaultMonth(months) {
        const now = new Date();
        const current = monthKey(now.getFullYear(), now.getMonth());
        return months.includes(current) ? current : months[0];
    }

    function monthOptionsHtml(selected) {
        const months = reportingMonths();
        const value = months.includes(selected) ? selected : defaultMonth(months);
        return optionsHtml(months.map(k => [k, `${MONTH_NAMES[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`]), value);
    }

    function monthCellHtml() {
        return `<td><select class="row-month" required>${monthOptionsHtml('')}</select></td>`;
    }

    // Re-list the months on every row when the institution's period changes
    function refreshMonthSelects() {
        document.querySelectorAll('.calc-page select.row-month, select.row-month').forEach(sel => {
            sel.innerHTML = monthOptionsHtml(sel.value);
        });
    }

    function notesCellHtml(notes, placeholder) {
        return `<td class="row-notes-cell"><input type="text" class="row-notes" value="${escapeAttr(notes)}" placeholder="${escapeAttr(placeholder)}" maxlength="500"></td>`;
    }

    /* ---------- Input rules (activity_validators.dart) ---------- */
    // Live: negative numbers are not allowed
    function bindNumericInputs(inputs, onChange) {
        inputs.forEach(input => {
            input.addEventListener('input', () => {
                if (parseFloat(input.value) < 0) {
                    input.value = 0;
                    showToastMsg('Negative values are not allowed.', 'error');
                }
                onChange();
            });
        });
    }

    // On commit: whole numbers and min/max limits
    function bindLimits(input, { integer = false, min = 0, max = Infinity, label }, onChange) {
        input.addEventListener('change', () => {
            let v = parseFloat(input.value);
            if (Number.isNaN(v)) v = min;
            if (integer) v = Math.round(v);
            if (v < min || v > max) {
                v = Math.min(max, Math.max(min, v));
                showToastMsg(`${label} must be ${max === Infinity ? `at least ${min}` : `between ${min} and ${max}`}.`, 'error');
            }
            input.value = v;
            onChange();
        });
    }

    function bindDelete(row, message) {
        row.querySelector('.btn-delete-row').addEventListener('click', async () => {
            const ledger = ledgerOf(row);
            if (ledger && row.dataset.id) {
                const ok = await deleteRecord(ledger, row);
                if (!ok) return;
            }
            row.remove();
            calculateAll();
            showToastMsg(message, 'info');
        });
    }

    function bindCustomField(select, input) {
        select.addEventListener('change', () => {
            if (select.value === 'other') {
                input.style.display = 'block';
                input.focus();
            } else {
                input.style.display = 'none';
                input.value = '';
            }
        });
    }

    /* ==========================================
       1. Vehicle Fleet & Commute
       Fields: Vehicle Type, Fuel Type, Ownership Allocation, Reporting Month,
       Vehicle Count, Dist (km/day), Operating Days / Month, Notes
       Daily = Count × km/day × Factor × 0.0485 ; Monthly = Daily × Operating Days
       ========================================== */
    const VEHICLE_TYPES = [
        ['car', 'Car'], ['bus', 'Bus'], ['van', 'Van'], ['bike', 'Motorcycle/Bike'],
        ['truck', 'Truck'], ['auto-rickshaw', 'Auto Rickshaw']
    ];
    const VEHICLE_FUELS = [['petrol', 'Petrol'], ['diesel', 'Diesel'], ['cng', 'CNG'], ['electric', 'Electric (EV)']];
    const VEHICLE_OWNERSHIP = [
        ['institute-owned', 'Institute Owned (Scope 1/2)'],
        ['staff-owned', 'Staff Owned (Scope 3)'],
        ['student-owned', 'Student Owned (Scope 3)'],
        ['other', 'Other Commuter (Scope 3)']
    ];

    function vehicleScope(ownership, fuel) {
        if (ownership === 'institute-owned') return fuel === 'electric' ? 'Scope 2' : 'Scope 1';
        return 'Scope 3';
    }

    function createVehicleRow() {
        const tr = document.createElement('tr');

        tr.innerHTML = `
            <td><select class="vehicle-type">${optionsHtml(VEHICLE_TYPES, 'car')}</select></td>
            <td><select class="fuel-type">${optionsHtml(VEHICLE_FUELS, 'petrol')}</select></td>
            <td><select class="vehicle-ownership">${optionsHtml(VEHICLE_OWNERSHIP, 'institute-owned')}</select></td>
            ${monthCellHtml()}
            <td><input type="number" class="vehicle-count" min="1" step="1" placeholder="e.g. 2"></td>
            <td><input type="number" class="vehicle-distance" min="0" step="any" placeholder="e.g. 25"></td>
            <td><input type="number" class="vehicle-days" value="20" min="0" max="31" step="1" placeholder="0 to 31 days"></td>
            <td><input type="number" class="vehicle-factor readonly-input" value="${VEHICLE_FUEL_FACTORS.petrol.toFixed(3)}" readonly></td>
            <td class="vehicle-day">0.00</td>
            <td class="vehicle-month">0.00</td>
            <td class="vehicle-month-tons">0.000</td>
            ${notesCellHtml('', 'Route, fleet group, or meter memo')}
            <td>${DELETE_BTN_HTML}</td>
        `;

        const recalc = () => { calculateVehicleRow(tr); calculateSummary(); };
        const selFuel = tr.querySelector('.fuel-type');
        selFuel.addEventListener('change', () => {
            tr.querySelector('.vehicle-factor').value = (VEHICLE_FUEL_FACTORS[selFuel.value] ?? 2.314).toFixed(3);
            recalc();
        });
        tr.querySelector('.vehicle-ownership').addEventListener('change', recalc);
        const inpCount = tr.querySelector('.vehicle-count');
        const inpDist = tr.querySelector('.vehicle-distance');
        const inpDays = tr.querySelector('.vehicle-days');
        bindNumericInputs([inpCount, inpDist, inpDays], recalc);
        bindLimits(inpCount, { integer: true, min: 1, label: 'Vehicle count' }, recalc);
        bindLimits(inpDays, { integer: true, min: 0, max: 31, label: 'Operating days' }, recalc);
        bindDelete(tr, 'Vehicle entry deleted.');

        vehicleContainer.appendChild(tr);
        calculateVehicleRow(tr);
    }

    function vehicleRowValues(row) {
        const dayKg = num(row, '.vehicle-count') * num(row, '.vehicle-distance') * num(row, '.vehicle-factor') * VEHICLE_DAY_FACTOR;
        const monthKg = dayKg * Math.min(31, num(row, '.vehicle-days'));
        return { dayKg, monthKg };
    }

    function calculateVehicleRow(row) {
        const { dayKg, monthKg } = vehicleRowValues(row);
        row.querySelector('.vehicle-day').textContent = dayKg.toFixed(2);
        row.querySelector('.vehicle-month').textContent = monthKg.toFixed(2);
        row.querySelector('.vehicle-month-tons').textContent = (monthKg / 1000).toFixed(3);

        if (vehicleResultsSummary && vehicleResultsSummary.style.display === 'block') {
            updateVehicleTotals();
        }
    }

    function updateVehicleTotals() {
        let totalDay = 0;
        let totalMonth = 0;
        vehicleContainer.querySelectorAll('tr').forEach(row => {
            const v = vehicleRowValues(row);
            totalDay += v.dayKg;
            totalMonth += v.monthKg;
        });

        if (vehicleSumDaySpan) vehicleSumDaySpan.innerHTML = `${totalDay.toFixed(2)} <span style="font-size: 0.9rem; font-weight: 500; color: var(--text-secondary);">kgCO₂/day</span>`;
        if (vehicleSumMonthSpan) vehicleSumMonthSpan.innerHTML = `${totalMonth.toFixed(2)} <span style="font-size: 0.9rem; font-weight: 500; color: var(--text-secondary);">kgCO₂/month</span>`;
        if (vehicleSumYearSpan) vehicleSumYearSpan.innerHTML = `${(totalMonth / 1000).toFixed(3)} <span style="font-size: 0.9rem; font-weight: 500; color: var(--text-secondary);">tCO₂e/month</span>`;
    }

    /* ==========================================
       2. Electricity & Energy
       Fields: Energy Source Type, Reporting Month, Meter Number / Name,
       Monthly Consumption (kWh), Notes
       Monthly = kWh × Factor
       ========================================== */
    const ENERGY_SOURCES = [
        ['purchased-grid', 'Purchased Grid Power (Scope 2)'],
        ['coal-power', 'Coal / Thermal Power (Scope 2)'],
        ['natural-gas', 'Natural Gas / Co-Gen (Scope 1)'],
        ['solar-power', 'Purchased Solar Power (0 kg/kWh)'],
        ['wind-power', 'Purchased Wind Power (0 kg/kWh)']
    ];

    function energyScope(source) {
        if (source === 'solar-power' || source === 'wind-power') return 'Renewable (0)';
        if (source === 'natural-gas') return 'Scope 1';
        return 'Scope 2';
    }

    function createEnergyRow() {
        const tr = document.createElement('tr');

        tr.innerHTML = `
            <td><select class="energy-type">${optionsHtml(ENERGY_SOURCES, 'purchased-grid')}</select></td>
            ${monthCellHtml()}
            <td><input type="text" class="energy-source" placeholder="e.g. Main Campus Substation" maxlength="120" required></td>
            <td><input type="number" class="energy-consumption" min="0" step="any" placeholder="e.g. 12500"></td>
            <td><input type="number" class="energy-factor readonly-input" value="${ENERGY_COEFFICIENTS['purchased-grid'].factor.toFixed(3)}" readonly></td>
            <td class="energy-monthly">0.00</td>
            <td class="energy-monthly-tons">0.000</td>
            ${notesCellHtml('', 'Tariff category, building wing, or billing note')}
            <td>${DELETE_BTN_HTML}</td>
        `;

        const recalc = () => { calculateEnergyRow(tr); calculateSummary(); };
        const selType = tr.querySelector('.energy-type');
        selType.addEventListener('change', () => {
            tr.querySelector('.energy-factor').value = (ENERGY_COEFFICIENTS[selType.value]?.factor ?? 0.792).toFixed(3);
            recalc();
        });
        bindNumericInputs([tr.querySelector('.energy-consumption')], recalc);
        bindDelete(tr, 'Energy entry deleted.');

        energyContainer.appendChild(tr);
        calculateEnergyRow(tr);
    }

    function energyRowMonthly(row) {
        return num(row, '.energy-consumption') * num(row, '.energy-factor');
    }

    function calculateEnergyRow(row) {
        const monthly = energyRowMonthly(row);
        row.querySelector('.energy-monthly').textContent = monthly.toFixed(2);
        row.querySelector('.energy-monthly-tons').textContent = (monthly / 1000).toFixed(3);
    }

    /* ==========================================
       3. Diesel / Backup Generators (Scope 1)
       Fields: Generator Location / Name, Fuel Type, Reporting Month,
       Monthly Fuel (Litres), Notes
       Monthly = Litres × Fuel Factor
       ========================================== */
    const GENERATOR_FUELS = [['diesel', 'Diesel'], ['petrol', 'Petrol'], ['natural-gas', 'Natural Gas']];

    function createGeneratorRow() {
        const tr = document.createElement('tr');

        tr.innerHTML = `
            <td><input type="text" class="generator-location" placeholder="e.g. Central Campus Substation DG" maxlength="120" required></td>
            <td><select class="generator-fuel">${optionsHtml(GENERATOR_FUELS, 'diesel')}</select></td>
            ${monthCellHtml()}
            <td><input type="number" class="generator-liters" min="0" step="any" placeholder="e.g. 450"></td>
            <td><input type="number" class="generator-factor readonly-input" value="${GENERATOR_FUEL_FACTORS.diesel.toFixed(3)}" readonly></td>
            <td class="generator-monthly">0.00</td>
            <td class="generator-monthly-tons">0.000</td>
            ${notesCellHtml('', 'Capacity kVA, runtime hours, or logbook note')}
            <td>${DELETE_BTN_HTML}</td>
        `;

        const recalc = () => { calculateGeneratorRow(tr); calculateSummary(); };
        const selFuel = tr.querySelector('.generator-fuel');
        selFuel.addEventListener('change', () => {
            tr.querySelector('.generator-factor').value = (GENERATOR_FUEL_FACTORS[selFuel.value] ?? GENERATOR_FUEL_FACTORS.diesel).toFixed(3);
            recalc();
        });
        bindNumericInputs([tr.querySelector('.generator-liters')], recalc);
        bindDelete(tr, 'Generator entry deleted.');

        generatorContainer.appendChild(tr);
        calculateGeneratorRow(tr);
    }

    function generatorRowMonthly(row) {
        return num(row, '.generator-liters') * num(row, '.generator-factor');
    }

    function calculateGeneratorRow(row) {
        const monthly = generatorRowMonthly(row);
        row.querySelector('.generator-monthly').textContent = monthly.toFixed(2);
        row.querySelector('.generator-monthly-tons').textContent = (monthly / 1000).toFixed(3);
    }

    /* ==========================================
       4. LPG Dining & Mess (Scope 1)
       Fields: Kitchen Location Preset (+ Custom Dining Facility Name),
       Reporting Month, Cylinders / Month, Weight / Cyl (kg), Notes
       Monthly = Cylinders × Weight × 2.988
       ========================================== */
    const LPG_LOCATIONS = [
        ['boys-hostel-mess', 'Boys Hostel Mess'],
        ['girls-hostel-mess', 'Girls Hostel Mess'],
        ['canteen', 'Campus Central Cafeteria'],
        ['faculty-dining', 'Faculty Club Dining'],
        ['other', 'Custom Mess / Dining Location']
    ];

    function createLpgRow() {
        const tr = document.createElement('tr');

        tr.innerHTML = `
            <td>
                <div class="lpg-location-wrapper" style="display: flex; flex-direction: column; gap: 4px;">
                    <select class="lpg-location">${optionsHtml(LPG_LOCATIONS, 'canteen')}</select>
                    <input type="text" class="lpg-location-custom" placeholder="Custom Dining Facility Name, e.g. Sports Complex Pantry" maxlength="120" style="display: none; margin-top: 4px;">
                </div>
            </td>
            ${monthCellHtml()}
            <td><input type="number" class="lpg-cylinders" min="0" step="any" placeholder="e.g. 15"></td>
            <td><input type="number" class="lpg-weight" value="19" min="0.1" step="any" placeholder="e.g. 19"></td>
            <td><input type="number" class="lpg-factor readonly-input" value="${LPG_COEFFICIENTS.toFixed(3)}" readonly></td>
            <td class="lpg-monthly">0.00</td>
            <td class="lpg-monthly-tons">0.000</td>
            ${notesCellHtml('', 'Vendor bill reference or kitchen note')}
            <td>${DELETE_BTN_HTML}</td>
        `;

        const recalc = () => { calculateLpgRow(tr); calculateSummary(); };
        bindCustomField(tr.querySelector('.lpg-location'), tr.querySelector('.lpg-location-custom'));
        const inpWeight = tr.querySelector('.lpg-weight');
        bindNumericInputs([tr.querySelector('.lpg-cylinders'), inpWeight], recalc);
        bindLimits(inpWeight, { min: 0.1, label: 'Cylinder weight' }, recalc);
        bindDelete(tr, 'LPG entry deleted.');

        lpgContainer.appendChild(tr);
        calculateLpgRow(tr);
    }

    function lpgRowMonthly(row) {
        return num(row, '.lpg-cylinders') * num(row, '.lpg-weight') * num(row, '.lpg-factor');
    }

    function calculateLpgRow(row) {
        const monthly = lpgRowMonthly(row);
        row.querySelector('.lpg-monthly').textContent = monthly.toFixed(2);
        row.querySelector('.lpg-monthly-tons').textContent = (monthly / 1000).toFixed(3);

        if (lpgResultsSummary && lpgResultsSummary.style.display === 'block') {
            updateLpgTotals();
        }
    }

    function updateLpgTotals() {
        const totalMonth = sumRows(lpgContainer, lpgRowMonthly);
        if (lpgSumMonthSpan) lpgSumMonthSpan.innerHTML = `${totalMonth.toFixed(2)} <span style="font-size: 0.9rem; font-weight: 500; color: var(--text-secondary);">kgCO₂/month</span>`;
        if (lpgSumYearSpan) lpgSumYearSpan.innerHTML = `${(totalMonth / 1000).toFixed(3)} <span style="font-size: 0.9rem; font-weight: 500; color: var(--text-secondary);">tCO₂e/month</span>`;
    }

    /* ==========================================
       5. Paper & Headcount Ledger (Scope 3)
       Department fields: Department / Office Name, Reporting Month, Ream Count,
       Weight / Ream (kg), Notes  →  Monthly = Reams × Weight × 3.591
       Student Headcount Sync: students come from the institution profile,
       0.75 kg paper / student / year × 3.591
       ========================================== */
    function createPaperRow() {
        const tr = document.createElement('tr');

        tr.innerHTML = `
            <td><input type="text" class="paper-purpose" placeholder="e.g. Examination Cell or Registrar Office" maxlength="120" required></td>
            ${monthCellHtml()}
            <td><input type="number" class="paper-reams" min="0" step="any" placeholder="e.g. 40"></td>
            <td><input type="number" class="paper-ream-weight" value="2.5" min="0.1" step="any" placeholder="e.g. 2.5"></td>
            <td><input type="number" class="paper-factor readonly-input" value="${PAPER_COEFFICIENTS.toFixed(3)}" readonly></td>
            ${notesCellHtml('', 'Stationery requisition or printing batch note')}
            <td>${DELETE_BTN_HTML}</td>
        `;

        const recalc = () => { updatePaperStudentSync(); calculateSummary(); };
        const inpWeight = tr.querySelector('.paper-ream-weight');
        bindNumericInputs([tr.querySelector('.paper-reams'), inpWeight], recalc);
        bindLimits(inpWeight, { min: 0.1, label: 'Ream weight' }, recalc);
        bindDelete(tr, 'Paper usage entry deleted.');

        paperContainer.appendChild(tr);
    }

    function paperRowMonthly(row) {
        return num(row, '.paper-reams') * num(row, '.paper-ream-weight') * PAPER_COEFFICIENTS;
    }

    function studentCount() {
        return Math.max(0, parseInt(instNumStudents ? instNumStudents.value : 0, 10) || 0);
    }

    function studentBaselineKgAnnual() {
        return studentCount() * STUDENT_PAPER_KG_PER_YEAR;
    }

    function includeStudentBaseline() {
        const sw = document.getElementById('include-student-baseline');
        return !sw || sw.checked;
    }

    function updatePaperStudentSync() {
        const students = studentCount();
        const paperKg = studentBaselineKgAnnual();
        if (paperStudentBadge) paperStudentBadge.textContent = `${students} Students`;
        if (paperStudentKgSpan) {
            paperStudentKgSpan.innerHTML = `${Math.round(paperKg).toLocaleString('en-US')} <span style="font-size: 0.9rem; font-weight: 500;">kg</span>`;
        }
        if (paperTotalEmissionsSpan) {
            paperTotalEmissionsSpan.innerHTML = `${((paperKg * PAPER_COEFFICIENTS) / 1000).toFixed(3)} <span style="font-size: 0.9rem; font-weight: 500;">tCO₂e / yr</span>`;
        }
    }

    /* ==========================================
       6. Solar PV Clean Offsets
       Fields: Solar Installation Name, Reporting Month, Capacity (kW),
       Monthly Gen (kWh), Notes
       Monthly offset = Monthly Gen × 0.792
       ========================================== */
    function createSolarRow() {
        const tr = document.createElement('tr');

        tr.innerHTML = `
            <td><input type="text" class="solar-name" placeholder="e.g. Engineering Block Rooftop PV" maxlength="120" required></td>
            ${monthCellHtml()}
            <td><input type="number" class="solar-capacity" min="0" step="any" placeholder="e.g. 50"></td>
            <td><input type="number" class="solar-generation" min="0" step="any" placeholder="e.g. 6200"></td>
            <td><input type="number" class="solar-factor readonly-input" value="${SOLAR_OFFSET_FACTOR.toFixed(3)}" readonly></td>
            <td class="solar-result">0.00</td>
            ${notesCellHtml('', 'Net-metering meter ID or inverter log')}
            <td>${DELETE_BTN_HTML}</td>
        `;

        bindNumericInputs([tr.querySelector('.solar-capacity'), tr.querySelector('.solar-generation')], () => {
            calculateSolarRow(tr);
            calculateSummary();
        });
        bindDelete(tr, 'Solar entry deleted.');

        solarContainer.appendChild(tr);
        calculateSolarRow(tr);
    }

    function solarRowMonthly(row) {
        return num(row, '.solar-generation') * num(row, '.solar-factor');
    }

    function calculateSolarRow(row) {
        row.querySelector('.solar-result').textContent = solarRowMonthly(row).toFixed(2);

        if (solarResultsSummary && solarResultsSummary.style.display === 'block') {
            updateSolarTotals();
        }
    }

    function updateSolarTotals() {
        const total = sumRows(solarContainer, solarRowMonthly);
        if (solarSumOffsetSpan) {
            solarSumOffsetSpan.innerHTML = `${total.toFixed(2)} <span style="font-size: 0.9rem; font-weight: 500; color: var(--text-secondary);">kgCO₂ Saved/month</span>`;
        }
    }

    /* ==========================================
       7. Native Tree Carbon Sinks (annual inventory, no reporting month)
       Fields: Tree Species (+ Custom Species Name and Absorption (kg/yr)
       for "Other / Custom Species"), Number of Mature Trees, Notes
       Annual = Trees × Absorption
       ========================================== */
    const TREE_OPTIONS = [
        ...Object.entries(TREE_ABSORPTION).map(([key, rate]) => [
            key,
            `${key.split('-').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ')} (${dartNum(rate)} kg/yr)`
        ]),
        ['other', 'Other / Custom Species']
    ];

    function createTreeRow() {
        const tr = document.createElement('tr');

        tr.innerHTML = `
            <td>
                <div class="tree-type-wrapper" style="display: flex; flex-direction: column; gap: 4px;">
                    <select class="tree-species">${optionsHtml(TREE_OPTIONS, 'neem')}</select>
                    <input type="text" class="tree-custom-name" placeholder="Custom Species Name, e.g. Silver Oak" maxlength="120" style="display: none; margin-top: 4px;">
                </div>
            </td>
            <td><input type="number" class="tree-count" min="0" step="1" placeholder="e.g. 50"></td>
            <td><input type="number" class="tree-factor readonly-input" value="${TREE_ABSORPTION.neem.toFixed(1)}" min="0.1" step="any" readonly></td>
            <td class="tree-absorption-result">0.00</td>
            ${notesCellHtml('', 'Campus garden block or plantation drive note')}
            <td>${DELETE_BTN_HTML}</td>
        `;

        const recalc = () => { calculateTreeRow(tr); calculateSummary(); };
        const selSpecies = tr.querySelector('.tree-species');
        const inpCustomName = tr.querySelector('.tree-custom-name');
        const inpFactor = tr.querySelector('.tree-factor');
        const inpCount = tr.querySelector('.tree-count');

        // "Other": the factor cell becomes the app's editable "Absorption (kg/yr)" (default 25.0)
        selSpecies.addEventListener('change', () => {
            if (selSpecies.value === 'other') {
                inpCustomName.style.display = 'block';
                inpCustomName.focus();
                inpFactor.value = CUSTOM_TREE_DEFAULT_RATE.toFixed(1);
                inpFactor.readOnly = false;
                inpFactor.classList.remove('readonly-input');
            } else {
                inpCustomName.style.display = 'none';
                inpCustomName.value = '';
                inpFactor.value = TREE_ABSORPTION[selSpecies.value].toFixed(1);
                inpFactor.readOnly = true;
                inpFactor.classList.add('readonly-input');
            }
            recalc();
        });
        bindNumericInputs([inpCount, inpFactor], recalc);
        bindLimits(inpCount, { integer: true, min: 0, label: 'Tree count' }, recalc);
        bindLimits(inpFactor, { min: 0.1, label: 'Absorption rate' }, recalc);
        bindDelete(tr, 'Tree entry deleted.');

        treesContainer.appendChild(tr);
        calculateTreeRow(tr);
    }

    function treeRowAnnual(row) {
        let rate = num(row, '.tree-factor');
        if (row.querySelector('.tree-species').value === 'other' && rate <= 0) rate = CUSTOM_TREE_DEFAULT_RATE;
        return num(row, '.tree-count') * rate;
    }

    function calculateTreeRow(row) {
        row.querySelector('.tree-absorption-result').textContent = treeRowAnnual(row).toFixed(2);

        if (treeResultsSummary && treeResultsSummary.style.display === 'block') {
            updateTreeTotals();
        }
    }

    function updateTreeTotals() {
        const total = sumRows(treesContainer, treeRowAnnual);
        if (treeSumAbsorptionSpan) {
            treeSumAbsorptionSpan.innerHTML = `${total.toFixed(2)} <span style="font-size: 0.9rem; font-weight: 500; color: var(--text-secondary);">kgCO₂ Absorbed/yr</span>`;
        }
    }

    /* ==========================================
       8. Waste Recycling & Offsets
       Fields: Material Category, Reporting Month,
       Monthly Recycled / Composted (kg), Notes
       Monthly offset = kg × Factor
       ========================================== */
    const WASTE_OPTIONS = Object.entries(WASTE_COEFFICIENTS).map(([key, factor]) => [
        key,
        `${key === 'ewaste' ? 'E-Waste' : key[0].toUpperCase() + key.slice(1)} (${dartNum(factor)} kg avoided/kg)`
    ]);

    function createWasteRow() {
        const tr = document.createElement('tr');

        tr.innerHTML = `
            <td><select class="waste-material">${optionsHtml(WASTE_OPTIONS, 'organic')}</select></td>
            ${monthCellHtml()}
            <td><input type="number" class="waste-qty" min="0" step="any" placeholder="e.g. 400"></td>
            <td><input type="number" class="waste-factor readonly-input" value="${WASTE_COEFFICIENTS.organic.toFixed(2)}" readonly></td>
            <td class="waste-result">0.00</td>
            ${notesCellHtml('', 'Recycler vendor, compost pit, or manifest ID')}
            <td>${DELETE_BTN_HTML}</td>
        `;

        const recalc = () => { calculateWasteRow(tr); calculateSummary(); };
        const selMaterial = tr.querySelector('.waste-material');
        selMaterial.addEventListener('change', () => {
            tr.querySelector('.waste-factor').value = WASTE_COEFFICIENTS[selMaterial.value].toFixed(2);
            recalc();
        });
        bindNumericInputs([tr.querySelector('.waste-qty')], recalc);
        bindDelete(tr, 'Waste recycling entry deleted.');

        wasteContainer.appendChild(tr);
        calculateWasteRow(tr);
    }

    function wasteRowMonthly(row) {
        return num(row, '.waste-qty') * num(row, '.waste-factor');
    }

    function calculateWasteRow(row) {
        row.querySelector('.waste-result').textContent = wasteRowMonthly(row).toFixed(2);
    }

    /* ==========================================
       9. Period totals (EmissionCalculationService.calculate)
       Scope 1 = fleet vehicles + natural-gas energy + generators + LPG
       Scope 2 = grid / coal energy + EV fleet
       Scope 3 = commuter vehicles + department paper + student baseline
       Offsets = solar + trees + waste ; Net = Gross − Offsets (not floored)
       ========================================== */
    function sumRows(container, fn) {
        let total = 0;
        container.querySelectorAll('tr').forEach(row => { total += fn(row); });
        return total;
    }

    function computeTotals() {
        const vehicleKg = sumRows(vehicleContainer, row => vehicleRowValues(row).monthKg);
        const energyKg = sumRows(energyContainer, energyRowMonthly);
        const generatorKg = sumRows(generatorContainer, generatorRowMonthly);
        const lpgKg = sumRows(lpgContainer, lpgRowMonthly);
        const paperDeptKg = sumRows(paperContainer, paperRowMonthly);
        // Final Tab switch (app: includeStudentPaperBaseline, default on)
        const paperStudentBaselineKg = includeStudentBaseline()
            ? studentBaselineKgAnnual() * PAPER_COEFFICIENTS
            : 0;
        const paperKg = paperDeptKg + paperStudentBaselineKg;
        const solarKg = sumRows(solarContainer, solarRowMonthly);
        const treeKg = sumRows(treesContainer, treeRowAnnual);
        const wasteKg = sumRows(wasteContainer, wasteRowMonthly);

        let scope1Kg = generatorKg + lpgKg;
        let scope2Kg = 0;
        let scope3Kg = paperKg;
        vehicleContainer.querySelectorAll('tr').forEach(row => {
            const kg = vehicleRowValues(row).monthKg;
            const scope = vehicleScope(row.querySelector('.vehicle-ownership').value, row.querySelector('.fuel-type').value);
            if (scope === 'Scope 1') scope1Kg += kg;
            else if (scope === 'Scope 2') scope2Kg += kg;
            else scope3Kg += kg;
        });
        energyContainer.querySelectorAll('tr').forEach(row => {
            const scope = energyScope(row.querySelector('.energy-type').value);
            if (scope === 'Scope 1') scope1Kg += energyRowMonthly(row);
            else if (scope === 'Scope 2') scope2Kg += energyRowMonthly(row);
        });

        const grossKg = scope1Kg + scope2Kg + scope3Kg;
        const offsetKg = solarKg + treeKg + wasteKg;
        return {
            vehicleKg, energyKg, generatorKg, lpgKg, paperKg, paperDeptKg, paperStudentBaselineKg,
            solarKg, treeKg, wasteKg, scope1Kg, scope2Kg, scope3Kg, grossKg, offsetKg,
            netKg: grossKg - offsetKg
        };
    }

    function calculateAll() {
        vehicleContainer.querySelectorAll('tr').forEach(calculateVehicleRow);
        energyContainer.querySelectorAll('tr').forEach(calculateEnergyRow);
        generatorContainer.querySelectorAll('tr').forEach(calculateGeneratorRow);
        lpgContainer.querySelectorAll('tr').forEach(calculateLpgRow);
        solarContainer.querySelectorAll('tr').forEach(calculateSolarRow);
        treesContainer.querySelectorAll('tr').forEach(calculateTreeRow);
        wasteContainer.querySelectorAll('tr').forEach(calculateWasteRow);
        updatePaperStudentSync();
        calculateSummary();
    }

    // Sticky summary bar (DockedSummaryBar)
    function calculateSummary() {
        const t = computeTotals();
        document.getElementById('summary-gross').innerHTML = `${(t.grossKg / 1000).toFixed(2)} <span class="stat-unit">tCO₂e</span>`;
        document.getElementById('summary-offsets').innerHTML = `${(t.offsetKg / 1000).toFixed(2)} <span class="stat-unit">tCO₂e</span>`;
        document.getElementById('summary-net').innerHTML = `${(t.netKg / 1000).toFixed(2)} <span class="stat-unit">tCO₂e</span>`;

        calculateFinalFootprint(t);
        updateAnalytics(t);
    }

    // Final Tab (FinalSummaryTab: category totals of the active period)
    function calculateFinalFootprint(t = computeTotals()) {
        const setText = (id, kg) => {
            const el = document.getElementById(id);
            if (el) el.textContent = `${kg.toFixed(2)} kgCO₂`;
        };

        setText('final-paper-emission', t.paperKg);
        setText('final-lpg-emission', t.lpgKg);
        setText('final-electricity-emission', t.energyKg);
        setText('final-generator-emission', t.generatorKg);
        setText('final-vehicle-emission', t.vehicleKg);
        setText('final-solar-offset', t.solarKg);
        setText('final-trees-offset', t.treeKg);
        setText('final-waste-offset', t.wasteKg);

        const elNet = document.getElementById('final-net-footprint');
        const elNetTons = document.getElementById('final-net-footprint-tons');
        if (elNet) {
            elNet.textContent = `${t.netKg.toFixed(2)} kgCO₂`;
            elNet.style.color = t.netKg > 0 ? '#c0392b' : '#27ae60';
        }
        if (elNetTons) elNetTons.textContent = `(${(t.netKg / 1000).toFixed(3)} tCO₂e)`;

        if (typeof window.updateReportDashboardUI === 'function') {
            window.updateReportDashboardUI();
        }
    }

    // Institution Analytics: per capita (tCO₂e / person) and spatial density (kgCO₂e / m²) on net
    function updateAnalytics(t = computeTotals()) {
        const population = Math.max(0, parseInt(instTotalPopulation?.value, 10) || 0);
        const builtUp = Math.max(0, parseFloat(instBuiltupArea?.value) || 0);
        const campus = Math.max(0, parseFloat(instCampusArea?.value) || 0);
        const setText = (el, text) => { if (el) el.textContent = text; };

        setText(analyticsPopulationSpan, population ? population.toLocaleString('en-IN') : '-');
        setText(analyticsCampusAreaSpan, campus ? String(campus) : '-');
        setText(analyticsBuiltupAreaSpan, builtUp ? builtUp.toLocaleString('en-IN') : '-');
        setText(analyticsPerCapitaSpan, population ? (t.netKg / 1000 / population).toFixed(2) : '-');
        setText(analyticsPerSqmSpan, builtUp ? (t.netKg / builtUp).toFixed(1) : '-');
    }

    // Read-only access for report-generator.js
    window.code2carbonTotals = computeTotals;

    // The page fills the institution fields and reporting period; refresh months and totals
    window.addEventListener('ct-institution-updated', () => {
        refreshMonthSelects();
        calculateAll();
        loadLedgers();
    });

    // "Include Student Paper Baseline" switch on the Final Tab (rendered by React)
    document.addEventListener('change', (e) => {
        if (e.target && e.target.id === 'include-student-baseline') calculateSummary();
    });

    /* ==========================================
       7. Button Handlers
       ========================================== */
    if (btnAddVehicle) {
        btnAddVehicle.addEventListener('click', (e) => {
            e.preventDefault();
            createVehicleRow();
            showToastMsg('Added new vehicle row.', 'success');
        });
    }

    if (btnCalculateVehicles) {
        btnCalculateVehicles.addEventListener('click', (e) => {
            e.preventDefault();
            updateVehicleTotals();
            if (vehicleResultsSummary) vehicleResultsSummary.style.display = 'block';
            calculateSummary();
            showToastMsg('Vehicle emissions calculated.', 'success');
        });
    }

    if (btnAddEnergy) {
        btnAddEnergy.addEventListener('click', (e) => {
            e.preventDefault();
            createEnergyRow();
            showToastMsg('Added new energy consumption row.', 'success');
        });
    }

    if (btnAddGenerator) {
        btnAddGenerator.addEventListener('click', (e) => {
            e.preventDefault();
            createGeneratorRow();
            showToastMsg('Added new generator consumption row.', 'success');
        });
    }

    if (btnCalculateGenerator) {
        btnCalculateGenerator.addEventListener('click', (e) => {
            e.preventDefault();
            calculateSummary();
            showToastMsg('Generator emissions calculated.', 'success');
        });
    }

    if (btnAddLpg) {
        btnAddLpg.addEventListener('click', (e) => {
            e.preventDefault();
            createLpgRow();
            showToastMsg('Added new LPG weight row.', 'success');
        });
    }

    if (btnAddPaper) {
        btnAddPaper.addEventListener('click', (e) => {
            e.preventDefault();
            createPaperRow();
            showToastMsg('Added new paper quantity row.', 'success');
        });
    }

    if (btnAddTree) {
        btnAddTree.addEventListener('click', (e) => {
            e.preventDefault();
            createTreeRow();
            showToastMsg('Added new tree plantation row.', 'success');
        });
    }

    if (btnAddSolar) {
        btnAddSolar.addEventListener('click', (e) => {
            e.preventDefault();
            createSolarRow();
            showToastMsg('Added new solar installation row.', 'success');
        });
    }

    if (btnAddWaste) {
        btnAddWaste.addEventListener('click', (e) => {
            e.preventDefault();
            createWasteRow();
            showToastMsg('Added new waste recycling row.', 'success');
        });
    }

    const btnCalculateEnergy = document.getElementById('btn-calculate-energy');
    if (btnCalculateEnergy) {
        btnCalculateEnergy.addEventListener('click', (e) => {
            e.preventDefault();
            calculateSummary();
            showToastMsg('Energy calculations updated.', 'success');
        });
    }

    if (btnCalculateLpg) {
        btnCalculateLpg.addEventListener('click', (e) => {
            e.preventDefault();
            updateLpgTotals();
            if (lpgResultsSummary) lpgResultsSummary.style.display = 'block';
            calculateSummary();
            showToastMsg('LPG emissions updated.', 'success');
        });
    }

    const btnCalculatePaper = document.getElementById('btn-calculate-paper');
    if (btnCalculatePaper) {
        btnCalculatePaper.addEventListener('click', (e) => {
            e.preventDefault();
            calculateSummary();
            showToastMsg('Paper emissions updated.', 'success');
        });
    }

    if (btnCalculateSolar) {
        btnCalculateSolar.addEventListener('click', (e) => {
            e.preventDefault();
            updateSolarTotals();
            if (solarResultsSummary) solarResultsSummary.style.display = 'block';
            calculateAll();
            showToastMsg('Solar clean offsets calculated.', 'success');
        });
    }

    if (btnCalculateTrees) {
        btnCalculateTrees.addEventListener('click', (e) => {
            e.preventDefault();
            updateTreeTotals();
            if (treeResultsSummary) treeResultsSummary.style.display = 'block';
            calculateSummary();
            showToastMsg('Tree absorption offsets calculated.', 'success');
        });
    }

    const btnCalculateWaste = document.getElementById('btn-calculate-waste');
    if (btnCalculateWaste) {
        btnCalculateWaste.addEventListener('click', (e) => {
            e.preventDefault();
            calculateAll();
            showToastMsg('Waste recycling offsets calculated.', 'success');
        });
    }

    const btnRecalculateAll = document.getElementById('btn-recalculate-all');
    if (btnRecalculateAll) {
        btnRecalculateAll.addEventListener('click', (e) => {
            e.preventDefault();
            calculateAll();
            showToastMsg('Complete carbon model re-calculated successfully.', 'success');
        });
    }

    const btnCalculateFinal = document.getElementById('btn-calculate-final');
    if (btnCalculateFinal) {
        btnCalculateFinal.addEventListener('click', (e) => {
            e.preventDefault();
            calculateSummary();
            if (typeof window.processSubmissionAndGenerateReport === 'function') {
                window.processSubmissionAndGenerateReport();
            }
        });
    }

    /* ==========================================
       8. Exports System (CSV / Excel)
       ========================================== */
    function downloadCSV(csvContent, filename) {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        if (link.download !== undefined) {
            const url = URL.createObjectURL(blob);
            link.setAttribute('href', url);
            link.setAttribute('download', filename);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    }

    // Vehicle Table Exports
    function exportVehicleData(format = 'csv') {
        // Same columns as the vehicle entry (scope is part of the Ownership Allocation label)
        const rows = [['Vehicle Type', 'Fuel Type', 'Ownership Allocation', 'Reporting Month', 'Vehicle Count', 'Dist (km/day)', 'Operating Days / Month', 'Notes', 'Emission Factor', 'Emission/Day (kgCO2)', 'Emission/Month (kgCO2)', 'Emission/Month (tCO2e)']];
        const vRows = vehicleContainer.querySelectorAll('tr');

        if (vRows.length === 0) {
            showToastMsg('No vehicle data available to export.', 'error');
            return;
        }

        const label = (sel) => sel.options[sel.selectedIndex]?.text ?? sel.value;
        vRows.forEach(tr => {
            rows.push([
                label(tr.querySelector('.vehicle-type')),
                label(tr.querySelector('.fuel-type')),
                label(tr.querySelector('.vehicle-ownership')),
                label(tr.querySelector('.row-month')),
                tr.querySelector('.vehicle-count').value,
                tr.querySelector('.vehicle-distance').value,
                tr.querySelector('.vehicle-days').value,
                String(tr.querySelector('.row-notes').value).replace(/"/g, '""'),
                tr.querySelector('.vehicle-factor').value,
                tr.querySelector('.vehicle-day').textContent,
                tr.querySelector('.vehicle-month').textContent,
                tr.querySelector('.vehicle-month-tons').textContent
            ]);
        });

        const csvContent = rows.map(e => e.map(val => `"${val}"`).join(',')).join('\n');
        const filename = `Vehicle_Emissions_Report_${new Date().toISOString().slice(0, 10)}.${format}`;
        downloadCSV(csvContent, filename);
        showToastMsg(`Vehicle emissions exported to ${format.toUpperCase()}.`, 'success');
    }

    const btnExportVehicleCsv = document.getElementById('btn-export-vehicle-csv');
    if (btnExportVehicleCsv) {
        btnExportVehicleCsv.addEventListener('click', (e) => {
            e.preventDefault();
            exportVehicleData('csv');
        });
    }

    const btnExportVehicleExcel = document.getElementById('btn-export-vehicle-excel');
    if (btnExportVehicleExcel) {
        btnExportVehicleExcel.addEventListener('click', (e) => {
            e.preventDefault();
            exportVehicleData('xls'); // TSV renamed as xls
        });
    }

    // Summary Report Export
    const btnExportFullReport = document.getElementById('btn-export-full-report');
    if (btnExportFullReport) {
        btnExportFullReport.onclick = function (e) {
            e.preventDefault();
            e.stopPropagation();
            calculateSummary();
            if (typeof window.processSubmissionAndGenerateReport === 'function') {
                window.processSubmissionAndGenerateReport();
            } else {
                showToastMsg('Report generator engine is initializing...', 'info');
            }
        };
    }


    /* ==========================================
       Saving rows to the Flutter app's database
       Each row is one record in the module's *_activities table for the open institution
       and reporting period (activity_repository_base.dart). Rows load when the page opens
       or the period changes, "Add" saves the new row, edits save a moment after typing
       stops, and Delete removes the record. Totals are then recomputed on the server
       (recompute_calculation_snapshot), as the app does.
       ========================================== */
    const LEDGERS = [
        {
            key: 'vehicles', table: 'vehicle_activities', container: vehicleContainer, create: createVehicleRow, addBtn: btnAddVehicle, monthly: true,
            fields: [['.vehicle-type', 'vehicle_type', 'select'], ['.fuel-type', 'fuel_type', 'select'], ['.vehicle-ownership', 'ownership_type', 'select'],
                ['.vehicle-count', 'vehicle_count', 'int'], ['.vehicle-distance', 'distance_km_per_day', 'num'], ['.vehicle-days', 'operating_days_per_month', 'int']]
        },
        {
            key: 'energy', table: 'energy_activities', container: energyContainer, create: createEnergyRow, addBtn: btnAddEnergy, monthly: true,
            fields: [['.energy-type', 'energy_source', 'select'], ['.energy-source', 'meter_number', 'text'], ['.energy-consumption', 'monthly_consumption_kwh', 'num']],
            required: [['.energy-source', 'Meter number / name']]
        },
        {
            key: 'generators', table: 'generator_activities', container: generatorContainer, create: createGeneratorRow, addBtn: btnAddGenerator, monthly: true,
            fields: [['.generator-location', 'generator_type', 'text'], ['.generator-fuel', 'fuel_type', 'select'], ['.generator-liters', 'monthly_fuel_consumption_litres', 'num']],
            required: [['.generator-location', 'Generator location / name']]
        },
        {
            key: 'lpg', table: 'lpg_activities', container: lpgContainer, create: createLpgRow, addBtn: btnAddLpg, monthly: true,
            fields: [['.lpg-location', 'location_key', 'select'], ['.lpg-location-custom', 'custom_location', 'text'],
                ['.lpg-cylinders', 'cylinder_count', 'num'], ['.lpg-weight', 'cylinder_weight_kg', 'num']],
            check: tr => (tr.querySelector('.lpg-location').value === 'other' && !tr.querySelector('.lpg-location-custom').value.trim()
                ? 'Enter the custom dining facility name' : null)
        },
        {
            key: 'paper', table: 'paper_activities', container: paperContainer, create: createPaperRow, addBtn: btnAddPaper, monthly: true,
            fields: [['.paper-purpose', 'department_name', 'text'], ['.paper-reams', 'ream_count', 'num'], ['.paper-ream-weight', 'ream_weight_kg', 'num']],
            required: [['.paper-purpose', 'Department / office name']]
        },
        {
            key: 'solar', table: 'solar_activities', container: solarContainer, create: createSolarRow, addBtn: btnAddSolar, monthly: true,
            fields: [['.solar-name', 'array_name', 'text'], ['.solar-capacity', 'capacity_kw', 'num'], ['.solar-generation', 'monthly_generation_kwh', 'num']],
            required: [['.solar-name', 'Solar installation name']]
        },
        {
            key: 'trees', table: 'tree_activities', container: treesContainer, create: createTreeRow, addBtn: btnAddTree, monthly: false,
            fields: [['.tree-species', 'species_key', 'select'], ['.tree-custom-name', 'custom_species_name', 'text'], ['.tree-count', 'tree_count', 'int']],
            check: tr => (tr.querySelector('.tree-species').value === 'other' && !tr.querySelector('.tree-custom-name').value.trim()
                ? 'Enter the custom species name' : null),
            extra: tr => ({
                custom_absorption_rate_kg: tr.querySelector('.tree-species').value === 'other'
                    ? (num(tr, '.tree-factor') || CUSTOM_TREE_DEFAULT_RATE) : null
            }),
            fillExtra: (tr, rec) => {
                if (rec.species_key === 'other' && rec.custom_absorption_rate_kg != null) {
                    tr.querySelector('.tree-factor').value = Number(rec.custom_absorption_rate_kg).toFixed(1);
                }
            }
        },
        {
            key: 'waste', table: 'waste_activities', container: wasteContainer, create: createWasteRow, addBtn: btnAddWaste, monthly: true,
            fields: [['.waste-material', 'material_key', 'select'], ['.waste-qty', 'monthly_recycled_kg', 'num']]
        }
    ].filter(L => L.container);

    let loadingRows = false;
    let loadedKey = null;
    const saveTimers = new WeakMap();
    let snapshotTimer = null;

    function ledgerOf(row) {
        return LEDGERS.find(L => L.container === row.parentElement) || null;
    }

    function permsFor(L) {
        const p = ws()?.perms?.[L.key];
        return p || { canView: true, canCreate: false, canUpdate: false, canDelete: false };
    }

    // Same wording as ActivityRepositoryBase.mapErrorMessage
    function activityError(err) {
        const msg = String(err?.message || '');
        if (/row-level security/i.test(msg) || err?.code === '42501') return 'You do not have permission for this activity action.';
        if (/closed reporting period/i.test(msg)) return 'This reporting period is closed and cannot be modified.';
        if (/outside reporting period/i.test(msg)) return 'Selected month falls outside the active reporting period.';
        if (/failed to fetch|network/i.test(msg)) return 'Network error. Please check your internet connection.';
        return msg || 'Unable to complete activity operation. Please try again.';
    }

    function columnTitle(input) {
        const cell = input.closest('td');
        return cell.closest('table')?.tHead?.rows[0]?.cells[cell.cellIndex]?.textContent.trim() || 'Amount';
    }

    function rowProblem(L, tr) {
        for (const [sel, label] of (L.required || [])) {
            if (!tr.querySelector(sel).value.trim()) return `${label} is required`;
        }
        for (const [sel, , kind] of L.fields) {
            const input = tr.querySelector(sel);
            if ((kind === 'num' || kind === 'int') && !input.value.trim()) return `${columnTitle(input)} is required`;
        }
        return L.check ? L.check(tr) : null;
    }

    function markRow(tr, problem) {
        tr.classList.toggle('row-unsaved', !!problem);
        if (problem) tr.title = `Not saved: ${problem}`;
        else tr.removeAttribute('title');
    }

    function rowPayload(L, tr, w) {
        const payload = { institution_id: w.orgId, reporting_period_id: w.periodId, updated_by: w.userId };
        for (const [sel, col, kind] of L.fields) {
            const el = tr.querySelector(sel);
            if (kind === 'num') payload[col] = Math.max(0, parseFloat(el.value) || 0);
            else if (kind === 'int') payload[col] = Math.max(0, Math.round(parseFloat(el.value) || 0));
            else payload[col] = kind === 'text' ? el.value.trim() : el.value;
        }
        if (L.monthly) payload.reporting_month = tr.querySelector('.row-month').value;
        payload.notes = (tr.querySelector('.row-notes')?.value || '').trim();
        return L.extra ? { ...payload, ...L.extra(tr) } : payload;
    }

    function fillRow(L, tr, rec) {
        tr.dataset.id = rec.id;
        // Selects first: their change handlers set factors and show custom fields
        for (const [sel, col, kind] of L.fields) {
            if (kind !== 'select') continue;
            const el = tr.querySelector(sel);
            el.value = rec[col];
            el.dispatchEvent(new Event('change'));
        }
        for (const [sel, col, kind] of L.fields) {
            if (kind === 'select') continue;
            tr.querySelector(sel).value = rec[col] ?? '';
        }
        if (L.monthly && rec.reporting_month) {
            const month = tr.querySelector('.row-month');
            const key = String(rec.reporting_month).slice(0, 7) + '-01';
            if (![...month.options].some(o => o.value === key)) {
                month.insertAdjacentHTML('beforeend', `<option value="${key}">${MONTH_NAMES[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}</option>`);
            }
            month.value = key;
        }
        const notes = tr.querySelector('.row-notes');
        if (notes) notes.value = rec.notes || '';
        if (L.fillExtra) L.fillExtra(tr, rec);
    }

    function applyPermissions() {
        LEDGERS.forEach(L => {
            const p = permsFor(L);
            const hasPeriod = !!ws()?.periodId;
            if (L.addBtn) L.addBtn.style.display = p.canCreate && hasPeriod ? '' : 'none';
            L.container.querySelectorAll('tr').forEach(tr => {
                tr.querySelectorAll('input:not(.readonly-input), select').forEach(el => { el.disabled = !p.canUpdate; });
                const del = tr.querySelector('.btn-delete-row');
                if (del) del.style.display = p.canDelete ? '' : 'none';
            });
        });
    }

    async function loadLedgers() {
        const w = ws();
        const client = sb();
        const key = w && w.periodId && client ? `${w.orgId}:${w.periodId}` : null;
        if (key === loadedKey) { applyPermissions(); return; }
        loadedKey = key;
        loadingRows = true;
        LEDGERS.forEach(L => { L.container.innerHTML = ''; });
        loadingRows = false;
        calculateAll();
        applyPermissions();
        if (!key) return;

        const results = await Promise.all(LEDGERS.map(L => {
            let q = client.from(L.table).select('*').eq('institution_id', w.orgId).eq('reporting_period_id', w.periodId);
            if (L.monthly) q = q.order('reporting_month', { ascending: true });
            return q.order('created_at', { ascending: true });
        }));
        if (key !== loadedKey) return; // the period changed while loading

        loadingRows = true;
        try {
            results.forEach((res, i) => {
                const L = LEDGERS[i];
                if (res.error) {
                    showToastMsg(`Could not load ${L.key}: ${activityError(res.error)}`, 'error');
                    return;
                }
                (res.data || []).forEach(rec => {
                    L.create();
                    fillRow(L, L.container.lastElementChild, rec);
                });
            });
        } finally {
            loadingRows = false;
        }
        calculateAll();
        applyPermissions();
    }

    function scheduleSave(L, tr) {
        clearTimeout(saveTimers.get(tr));
        saveTimers.set(tr, setTimeout(() => saveRow(L, tr), 700));
    }

    async function saveRow(L, tr) {
        const w = ws();
        const client = sb();
        if (!w || !w.periodId || !client || !tr.isConnected) return;
        const problem = rowProblem(L, tr);
        markRow(tr, problem);
        if (problem) return;
        if (tr._saving) { tr._dirty = true; return; }
        tr._saving = true;
        tr._dirty = false;
        try {
            const payload = rowPayload(L, tr, w);
            const res = tr.dataset.id
                ? await client.from(L.table).update(payload).eq('id', tr.dataset.id).eq('institution_id', w.orgId).select('id').single()
                : await client.from(L.table).insert({ ...payload, created_by: w.userId }).select('id').single();
            if (res.error) throw res.error;
            tr.dataset.id = res.data.id;
            markRow(tr, null);
            // Deleted while the first save was on its way: remove the record it created
            if (!tr.isConnected) {
                await client.from(L.table).delete().eq('id', res.data.id).eq('institution_id', w.orgId);
                return;
            }
            scheduleSnapshot();
        } catch (err) {
            markRow(tr, activityError(err));
            showToastMsg(activityError(err), 'error');
        } finally {
            tr._saving = false;
            if (tr._dirty) scheduleSave(L, tr);
        }
    }

    async function deleteRecord(L, tr) {
        const w = ws();
        const client = sb();
        if (!w || !client) return false;
        const { error } = await client.from(L.table).delete().eq('id', tr.dataset.id).eq('institution_id', w.orgId);
        if (error) {
            showToastMsg(activityError(error), 'error');
            return false;
        }
        scheduleSnapshot();
        return true;
    }

    // Server-side totals for the app's dashboard (recompute_calculation_snapshot); viewers can't save them
    function scheduleSnapshot() {
        clearTimeout(snapshotTimer);
        snapshotTimer = setTimeout(async () => {
            const w = ws();
            const client = sb();
            if (!w || !w.periodId || !client || w.role === 'viewer') return;
            const { error } = await client.rpc('recompute_calculation_snapshot', {
                p_institution_id: w.orgId,
                p_reporting_period_id: w.periodId,
                p_include_student_baseline: includeStudentBaseline()
            });
            if (error) console.warn('Snapshot recompute failed:', error.message);
        }, 1500);
    }

    LEDGERS.forEach(L => {
        // Edits save a moment after typing stops
        const onEdit = (e) => {
            if (loadingRows) return;
            const tr = e.target.closest('tr');
            if (tr && tr.parentElement === L.container && !e.target.closest('.btn-delete-row')) scheduleSave(L, tr);
        };
        L.container.addEventListener('input', onEdit);
        L.container.addEventListener('change', onEdit);

        // A new row starts empty and is saved by onEdit once it is filled in (runs after the button's own handler created it)
        if (L.addBtn) {
            L.addBtn.addEventListener('click', () => {
                const tr = L.container.lastElementChild;
                if (!tr) return;
                if (!ws()?.periodId) {
                    tr.remove();
                    calculateAll();
                    showToastMsg('No active reporting period is selected for this institution. Create or select a reporting period first.', 'error');
                    return;
                }
                applyPermissions();
                markRow(tr, rowProblem(L, tr));
                [...tr.querySelectorAll('input:not([readonly])')].find(el => el.required || el.type === 'number')?.focus();
            });
        }
    });

    /* ==========================================
       9. Initialization
       ========================================== */
    // Rows come from the app's database (loadLedgers); no sample rows are invented.
    // Initial run
    calculateAll();
    loadLedgers();

    /* ==========================================
       10. Organization Logo & Photo Live Previews
       ========================================== */
    const logoInput = document.getElementById('org-logo-file');
    const logoPlaceholder = document.getElementById('logo-placeholder');
    const logoPreviewBox = document.getElementById('logo-preview-box');
    const logoPreviewImg = document.getElementById('logo-preview-img');
    const btnRemoveLogo = document.getElementById('btn-remove-logo');

    if (logoInput) {
        logoInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    logoPreviewImg.src = event.target.result;
                    logoPlaceholder.style.display = 'none';
                    logoPreviewBox.style.display = 'flex';
                    showToastMsg('Logo uploaded successfully.', 'success');
                };
                reader.readAsDataURL(file);
            }
        });
    }

    if (btnRemoveLogo) {
        btnRemoveLogo.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            logoInput.value = '';
            logoPreviewImg.removeAttribute('src');
            logoPreviewBox.style.display = 'none';
            logoPlaceholder.style.display = 'flex';
            showToastMsg('Logo removed.', 'info');
        });
    }

    const photoInput = document.getElementById('org-photo-file');
    const photoPlaceholder = document.getElementById('photo-placeholder');
    const photoPreviewBox = document.getElementById('photo-preview-box');
    const photoPreviewImg = document.getElementById('photo-preview-img');
    const btnRemovePhoto = document.getElementById('btn-remove-photo');

    if (photoInput) {
        photoInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    photoPreviewImg.src = event.target.result;
                    photoPlaceholder.style.display = 'none';
                    photoPreviewBox.style.display = 'flex';
                    showToastMsg('College photo uploaded successfully.', 'success');
                };
                reader.readAsDataURL(file);
            }
        });
    }

    if (btnRemovePhoto) {
        btnRemovePhoto.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            photoInput.value = '';
            photoPreviewImg.removeAttribute('src');
            photoPreviewBox.style.display = 'none';
            photoPlaceholder.style.display = 'flex';
            showToastMsg('College photo removed.', 'info');
        });
    }

    const layoutInput = document.getElementById('org-layout-file');
    const layoutPlaceholder = document.getElementById('layout-placeholder');
    const layoutPreviewBox = document.getElementById('layout-preview-box');
    const layoutFileName = document.getElementById('layout-file-name');
    const btnRemoveLayout = document.getElementById('btn-remove-layout');

    if (layoutInput) {
        layoutInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                layoutFileName.textContent = file.name;
                layoutPlaceholder.style.display = 'none';
                layoutPreviewBox.style.display = 'flex';
                showToastMsg('Layout plan file loaded.', 'success');
            }
        });
    }

    if (btnRemoveLayout) {
        btnRemoveLayout.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            layoutInput.value = '';
            layoutFileName.textContent = '';
            layoutPreviewBox.style.display = 'none';
            layoutPlaceholder.style.display = 'flex';
            showToastMsg('Layout plan removed.', 'info');
        });
    }

    // Electricity Bill Upload Preview
    const elecInput = document.getElementById('electricity-bill-file');
    const elecPlaceholder = document.getElementById('electricity-placeholder');
    const elecPreviewBox = document.getElementById('electricity-preview-box');
    const elecFileName = document.getElementById('electricity-file-name');
    const btnRemoveElec = document.getElementById('btn-remove-electricity');

    if (elecInput) {
        elecInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                elecFileName.textContent = file.name;
                elecPlaceholder.style.display = 'none';
                elecPreviewBox.style.display = 'flex';
                showToastMsg('Electricity bill file loaded.', 'success');
            }
        });
    }

    if (btnRemoveElec) {
        btnRemoveElec.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            elecInput.value = '';
            elecFileName.textContent = '';
            elecPreviewBox.style.display = 'none';
            elecPlaceholder.style.display = 'flex';
            showToastMsg('Electricity bill removed.', 'info');
        });
    }

    // Generator Bill Upload Preview
    const genInput = document.getElementById('generator-bill-file');
    const genPlaceholder = document.getElementById('generator-placeholder');
    const genPreviewBox = document.getElementById('generator-preview-box');
    const genFileName = document.getElementById('generator-file-name');
    const btnRemoveGen = document.getElementById('btn-remove-generator-bill');

    if (genInput) {
        genInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                genFileName.textContent = file.name;
                genPlaceholder.style.display = 'none';
                genPreviewBox.style.display = 'flex';
                showToastMsg('Generator bill file loaded.', 'success');
            }
        });
    }

    if (btnRemoveGen) {
        btnRemoveGen.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            genInput.value = '';
            genFileName.textContent = '';
            genPreviewBox.style.display = 'none';
            genPlaceholder.style.display = 'flex';
            showToastMsg('Generator bill removed.', 'info');
        });
    }

    // Solar Photo Upload Preview
    const solarPhotoInput = document.getElementById('solar-photo-file');
    const solarPlaceholder = document.getElementById('solar-placeholder');
    const solarPreviewBox = document.getElementById('solar-preview-box');
    const solarPreviewImg = document.getElementById('solar-preview-img');
    const btnRemoveSolarPhoto = document.getElementById('btn-remove-solar-photo');

    if (solarPhotoInput) {
        solarPhotoInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    solarPreviewImg.src = event.target.result;
                    solarPlaceholder.style.display = 'none';
                    solarPreviewBox.style.display = 'flex';
                    showToastMsg('Solar photo loaded.', 'success');
                };
                reader.readAsDataURL(file);
            }
        });
    }

    if (btnRemoveSolarPhoto) {
        btnRemoveSolarPhoto.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            solarPhotoInput.value = '';
            solarPreviewImg.removeAttribute('src');
            solarPreviewBox.style.display = 'none';
            solarPlaceholder.style.display = 'flex';
            showToastMsg('Solar photo removed.', 'info');
        });
    }

    // Trees Photo Upload Preview
    const treesPhotoInput = document.getElementById('trees-photo-file');
    const treesPlaceholder = document.getElementById('trees-placeholder');
    const treesPreviewBox = document.getElementById('trees-preview-box');
    const treesPreviewImg = document.getElementById('trees-preview-img');
    const btnRemoveTreesPhoto = document.getElementById('btn-remove-trees-photo');

    if (treesPhotoInput) {
        treesPhotoInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    treesPreviewImg.src = event.target.result;
                    treesPlaceholder.style.display = 'none';
                    treesPreviewBox.style.display = 'flex';
                    showToastMsg('Trees photo loaded.', 'success');
                };
                reader.readAsDataURL(file);
            }
        });
    }

    if (btnRemoveTreesPhoto) {
        btnRemoveTreesPhoto.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            treesPhotoInput.value = '';
            treesPreviewImg.removeAttribute('src');
            treesPreviewBox.style.display = 'none';
            treesPlaceholder.style.display = 'flex';
            showToastMsg('Trees photo removed.', 'info');
        });
    }

    /* ==========================================
       11. Calculator Sub-Navigation Logic
       ========================================== */
    const subnavLinks = document.querySelectorAll('.subnav-link');
    const navSections = ['sec-vehicle', 'sec-energy', 'sec-generator', 'sec-lpg', 'sec-paper', 'sec-solar', 'sec-trees', 'sec-waste', 'sec-final'];

    if (subnavLinks.length > 0) {
        let isClickScrolling = false;

        // Smooth scroll trigger
        subnavLinks.forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const targetId = link.getAttribute('href');
                const targetSec = document.querySelector(targetId);
                if (targetSec) {
                    isClickScrolling = true;

                    // Update active tab styling immediately on click
                    subnavLinks.forEach(l => l.classList.remove('active'));
                    link.classList.add('active');

                    // Offset for main fixed header (~72px) + sticky subnav bar (~60px) + buffer
                    const offset = 145;
                    const bodyRect = document.body.getBoundingClientRect().top;
                    const elementRect = targetSec.getBoundingClientRect().top;
                    const elementPosition = elementRect - bodyRect;
                    const offsetPosition = elementPosition - offset;

                    window.scrollTo({
                        top: offsetPosition,
                        behavior: 'smooth'
                    });

                    setTimeout(() => {
                        isClickScrolling = false;
                        currentId = null;
                        updateActiveFromScroll();
                    }, 900);
                }
            });
        });

        // Scrollspy: the active tab is the last section whose top has passed the sticky bar.
        // Works for sections of any height (a ratio-based observer misses very tall ones).
        const sectionElements = navSections.map(id => document.getElementById(id)).filter(Boolean);
        const subnav = document.getElementById('calc-subnav');
        let currentId = null;

        const setActive = (activeId) => {
            if (activeId === currentId) return;
            currentId = activeId;
            subnavLinks.forEach(l => {
                const isActive = l.getAttribute('href')?.substring(1) === activeId;
                l.classList.toggle('active', isActive);
                // Keep the active tab visible inside the bar without scrolling the page
                if (isActive && subnav && subnav.scrollWidth > subnav.clientWidth) {
                    const left = l.offsetLeft - (subnav.clientWidth - l.offsetWidth) / 2;
                    subnav.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
                }
            });
        };

        const updateActiveFromScroll = () => {
            if (isClickScrolling || sectionElements.length === 0) return;
            const line = 160; // fixed header + sticky sub-nav + a little buffer
            let activeId = sectionElements[0].id;
            sectionElements.forEach(sec => {
                if (sec.offsetParent !== null && sec.getBoundingClientRect().top - line <= 0) activeId = sec.id;
            });
            // At the very bottom of the page the last section is active
            if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
                activeId = sectionElements[sectionElements.length - 1].id;
            }
            setActive(activeId);
        };

        let spyTicking = false;
        window.addEventListener('scroll', () => {
            if (spyTicking) return;
            spyTicking = true;
            requestAnimationFrame(() => {
                spyTicking = false;
                updateActiveFromScroll();
            });
        }, { passive: true });
        window.addEventListener('resize', updateActiveFromScroll);
        updateActiveFromScroll();
    }
}

document.addEventListener('DOMContentLoaded', initCode2CarbonCalculator);
if (document.readyState !== 'loading') {
    initCode2CarbonCalculator();
}
