/*
 * report-print.js — "Download" dropdown with "Print / Save as PDF".
 *
 * Why this file exists: the html2pdf download produced white pages (html2pdf
 * photographs the report in the wrong place on screen). The browser's own
 * print dialog is reliable and can "Save as PDF", so we use that instead.
 *
 * It reuses report-generator.js as-is (window.openReportInNewTab builds the
 * report tab). It only:
 *   1. opens the new tab immediately on click, so the browser does not block it
 *      (before, the tab opened only after waiting up to 6.5 s for AI insights),
 *   2. turns each "Download PDF" button into a small dropdown menu,
 *   3. adds print settings to the report tab and opens the print dialog.
 *
 * Load it AFTER report-generator.js.
 */
(function () {
    'use strict';

    // Extra CSS for the report tab when printing.
    const PRINT_FIX_CSS = `
        @media print {
            /* Keep background colours (table headers, highlight boxes). */
            * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            /* Each report page = exactly one A4 sheet, no empty sheets in between. */
            .report-page {
                height: 297mm !important;
                min-height: 0 !important;
                overflow: hidden !important;
                break-inside: avoid !important;
                page-break-inside: avoid !important;
            }
            .report-page:last-child { break-after: auto !important; page-break-after: auto !important; }
            #report-container-root, .report-document { margin: 0 !important; padding: 0 !important; }
        }
    `;

    // Opens the report in a new tab. If print is true, also opens the print dialog.
    async function openReportTab(print) {
        if (typeof window.openReportInNewTab !== 'function') return;

        // Open the tab right now, while the browser still counts this as a click.
        const win = window.open('', '_blank');
        if (!win) {
            alert('Pop-up blocked! Please allow pop-ups for this website to view the report.');
            return;
        }
        win.document.write('<p style="font-family: Arial, sans-serif; padding: 40px; text-align: center;">🌱 Preparing your report…</p>');

        // report-generator.js calls window.open itself, after waiting for the AI
        // insights. Hand it the tab we already opened instead.
        const realOpen = window.open;
        window.open = function () { return win; };
        try {
            await window.openReportInNewTab();
        } finally {
            window.open = realOpen;
        }

        if (win.closed) return;
        const style = win.document.createElement('style');
        style.textContent = PRINT_FIX_CSS;
        win.document.head.appendChild(style);

        if (print) {
            // Wait for fonts (max 3 s) so the printed text looks right.
            try {
                await Promise.race([win.document.fonts.ready, new Promise(r => setTimeout(r, 3000))]);
            } catch (e) { /* ignore */ }
            win.focus();
            win.print();
        }
    }

    // ---- Dropdown menu ----------------------------------------------------
    const MENU_CSS = `
        .ct-dl-wrap { position: relative; display: inline-block; }
        .ct-dl-menu {
            display: none; position: absolute; right: 0; top: calc(100% + 6px);
            min-width: 230px; background: #ffffff; border: 1px solid #d1fae5;
            border-radius: 12px; box-shadow: 0 12px 30px rgba(0,0,0,0.15);
            padding: 6px; z-index: 1000; text-align: left;
        }
        .ct-dl-menu.open-up { top: auto; bottom: calc(100% + 6px); }
        .ct-dl-wrap.open .ct-dl-menu { display: block; }
        .ct-dl-menu button {
            display: block; width: 100%; background: none; border: none; text-align: left;
            padding: 10px 12px; border-radius: 8px; font-size: 0.88rem; font-weight: 600;
            color: #064e3b; cursor: pointer; font-family: inherit;
        }
        .ct-dl-menu button:hover, .ct-dl-menu button:focus { background: #ecfdf5; outline: none; }
        .ct-dl-menu small { display: block; font-weight: 400; color: #64748b; font-size: 0.75rem; margin-top: 2px; }
    `;

    function closeAllMenus() {
        document.querySelectorAll('.ct-dl-wrap.open').forEach(w => w.classList.remove('open'));
    }

    // Turns an existing button into "button + dropdown menu".
    function makeDropdown(btn) {
        if (!btn || btn.dataset.ctDropdown) return;
        btn.dataset.ctDropdown = '1';
        btn.textContent = btn.textContent.trim() + ' ▾';
        btn.setAttribute('aria-haspopup', 'true');
        btn.setAttribute('aria-expanded', 'false');

        const wrap = document.createElement('span');
        wrap.className = 'ct-dl-wrap';
        btn.parentNode.insertBefore(wrap, btn);
        wrap.appendChild(btn);

        const menu = document.createElement('div');
        menu.className = 'ct-dl-menu';
        menu.setAttribute('role', 'menu');
        menu.innerHTML = `
            <button type="button" role="menuitem" data-action="print">🖨️ Print / Save as PDF
                <small>In the print window, choose "Save as PDF"</small></button>
            <button type="button" role="menuitem" data-action="view">👁️ Open report in new tab</button>
        `;
        wrap.appendChild(menu);

        // Replaces the old html2pdf click handler.
        btn.onclick = function (e) {
            e.preventDefault();
            e.stopPropagation();
            const wasOpen = wrap.classList.contains('open');
            closeAllMenus();
            if (!wasOpen) {
                // Open upwards if there is not enough room below the button.
                const spaceBelow = window.innerHeight - btn.getBoundingClientRect().bottom;
                menu.classList.toggle('open-up', spaceBelow < 140);
                wrap.classList.add('open');
            }
            btn.setAttribute('aria-expanded', String(!wasOpen));
        };

        menu.addEventListener('click', function (e) {
            const item = e.target.closest('button[data-action]');
            if (!item) return;
            e.preventDefault();
            closeAllMenus();
            btn.setAttribute('aria-expanded', 'false');
            openReportTab(item.dataset.action === 'print');
        });
    }

    function init() {
        const style = document.createElement('style');
        style.textContent = MENU_CSS;
        document.head.appendChild(style);

        ['btn-direct-download-pdf', 'btn-direct-download-pdf-sticky', 'btn-modal-download-pdf-report']
            .forEach(id => makeDropdown(document.getElementById(id)));

        // "View Summary" buttons: same report tab, opened without the pop-up blocker problem.
        ['btn-view-summary-report', 'btn-view-summary-report-sticky'].forEach(id => {
            const b = document.getElementById(id);
            if (b) b.onclick = function (e) { e.preventDefault(); openReportTab(false); };
        });

        // The preview window's "Print / Save PDF" button prints directly.
        const modalPrint = document.getElementById('btn-modal-print-report');
        if (modalPrint) modalPrint.onclick = function (e) { e.preventDefault(); openReportTab(true); };

        document.addEventListener('click', closeAllMenus);
        document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAllMenus(); });
    }

    window.openReportPrintTab = openReportTab;

    // report-generator.js sets its button handlers on DOMContentLoaded; ours are
    // registered later, so they run after and replace them.
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
