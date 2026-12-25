// src/utils/exportUtils.js

/**
 * Cleanly escapes and converts an array of objects into CSV format and triggers download.
 * @param {string} filename - Output filename (e.g. "billing_report.csv")
 * @param {Array<Object>} data - Data rows to export
 * @param {Array<{ key: string, label: string, formatter?: (val: any, row: any) => string }>} columns - Column definitions
 */
export const exportToCSV = (filename, data = [], columns = []) => {
  if (!data || data.length === 0) {
    throw new Error('No data available to export');
  }

  // If columns are not specified, extract keys from the first object
  const activeCols = columns.length > 0
    ? columns
    : Object.keys(data[0] || {}).map(k => ({ key: k, label: k }));

  // Build CSV Header
  const headerRow = activeCols.map(col => `"${String(col.label || col.key).replace(/"/g, '""')}"`).join(',');

  // Build CSV Data Rows
  const dataRows = data.map(row => {
    return activeCols.map(col => {
      let val;
      if (typeof col.formatter === 'function') {
        val = col.formatter(row[col.key], row);
      } else {
        val = row[col.key];
      }

      if (val === null || val === undefined) {
        val = '';
      } else if (typeof val === 'object') {
        val = JSON.stringify(val);
      } else {
        val = String(val);
      }

      // Escape quotes
      return `"${val.replace(/"/g, '""')}"`;
    }).join(',');
  });

  const csvContent = '\uFEFF' + [headerRow, ...dataRows].join('\r\n'); // Add UTF-8 BOM for Excel compatibility
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Exports data as a formatted JSON file.
 * @param {string} filename - Output filename
 * @param {any} data - Data to export
 */
export const exportToJSON = (filename, data) => {
  const jsonContent = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename.endsWith('.json') ? filename : `${filename}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Triggers safe window printing with optional container focus.
 * @param {string} [containerId] - Optional element ID to scroll into view or mark
 */
export const triggerPrint = (containerId = null) => {
  if (containerId) {
    const el = document.getElementById(containerId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  setTimeout(() => {
    window.print();
  }, 100);
};

/**
 * Generates standard timestamped filename.
 * @param {string} prefix - e.g. "patient_roster"
 * @param {string} extension - e.g. "csv" or "pdf"
 */
export const getTimestampedFilename = (prefix, extension = 'csv') => {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const timeStr = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  return `${prefix}_${dateStr}_${timeStr}.${extension}`;
};

/**
 * Client-side automatic PDF generator for CMS-1500 forms using html2pdf.js.
 *
 * NOTE: The caller (CmsPreviewPage) is responsible for setting zoom to 1 and
 * waiting for the browser to repaint BEFORE calling this function. This ensures
 * the form element in the DOM has no CSS transform applied, so html2canvas
 * captures it at true 1:1 pixel dimensions with perfect alignment.
 *
 * @param {string|HTMLElement} elementOrId - Element or ID of element to convert
 * @param {string} filename - Target PDF filename
 */
export const exportToPDF = async (elementOrId, filename = 'cms1500_claim.pdf') => {
  let movedContainer = null;
  let origLeft     = null;
  let origZIndex   = null;

  try {
    // Lazy-load both libraries (they're in node_modules as standalone packages)
    const html2canvas = (await import('html2canvas')).default;
    const { jsPDF }   = await import('jspdf');

    const rootEl = typeof elementOrId === 'string'
      ? document.getElementById(elementOrId)
      : elementOrId;

    if (!rootEl) throw new Error('Target element for PDF generation not found');

    // ── Move hidden container into the capturable viewport area ──────────────
    // html2canvas virtual window spans x=0..windowWidth. position:fixed elements
    // at left:-9999px are OUTSIDE this range and captured as blank.
    // Temporarily bring the container to left:0 with sky-high z-index so:
    //   (a) It is within x=0..windowWidth
    //   (b) It is on top of the sidebar/navbar so nothing overlaps the form
    // ─────────────────────────────────────────────────────────────────────────
    movedContainer = rootEl;
    origLeft   = rootEl.style.left;
    origZIndex = rootEl.style.zIndex;
    rootEl.style.left   = '0px';
    rootEl.style.zIndex = '99999';

    // Two rAFs: first schedules the style change, second waits for the browser paint
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    // Locate the actual CMS form (direct .cms-claim-page child or the root itself)
    const targetEl = rootEl.querySelector('.cms-claim-page') || rootEl;

    // ── Capture the form element at 2× resolution ────────────────────────────
    const canvas = await html2canvas(targetEl, {
      scale       : 2,          // 2× sharpness (192dpi effective at 96dpi screen)
      useCORS     : true,
      allowTaint  : true,
      logging     : false,
      scrollY     : 0,          // form is position:fixed at top:0 — no scroll offset
      scrollX     : 0,
      windowWidth : window.innerWidth,  // real viewport so layout renders at natural size
    });

    // ── Build jsPDF page sized EXACTLY to the captured canvas ────────────────
    // canvas.width/height are at scale:2 (double the element's CSS pixels).
    // Dividing by (scale × 96dpi) converts back to inches.
    const pdfW = canvas.width  / (2 * 96);  // e.g. 1632 / 192 = 8.5 in
    const pdfH = canvas.height / (2 * 96);  // e.g. 2070 / 192 = 10.78 in

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit       : 'in',
      format     : [pdfW, pdfH],
    });

    const imgData = canvas.toDataURL('image/jpeg', 0.98);
    // Place the image to fill the whole page — no margin, no scaling artifact
    pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH);

    const safeFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    pdf.save(safeFilename);

  } catch (err) {
    console.error('Failed to generate PDF:', err);
    throw err;
  } finally {
    // ALWAYS restore the container to its off-screen position
    if (movedContainer && origLeft !== null) {
      movedContainer.style.left   = origLeft;
      movedContainer.style.zIndex = origZIndex;
    }
  }
};

/**
 * Direct client-side multi-page PDF exporter for full clinical packets (e.g. 7-page MD Consultation packet).
 * Captures each page cleanly at true 1:1 scale (850px width converted to US Letter 8.5in x 11in)
 * and generates a single downloadable PDF file without opening the browser print dialog.
 *
 * @param {string|HTMLElement} containerOrId - Container containing .print-page-sheet elements (e.g. "printable-packet")
 * @param {string} filename - Target PDF filename
 * @param {Function} [onProgress] - Optional callback function({ current, total })
 */
export const exportPacketToPDF = async (containerOrId, filename = 'clinical_packet.pdf', onProgress = null) => {
  const html2canvas = (await import('html2canvas')).default;
  const { jsPDF } = await import('jspdf');

  const container = typeof containerOrId === 'string'
    ? document.getElementById(containerOrId)
    : containerOrId;

  if (!container) {
    throw new Error('Target printable packet container not found');
  }

  // Find all page sheets in the packet
  const sheetElements = Array.from(container.querySelectorAll('.print-page-sheet'));
  if (!sheetElements || sheetElements.length === 0) {
    throw new Error('No printable pages found in packet to export');
  }

  // Scroll to top of window so coordinate calculations are pristine
  const origScrollX = window.scrollX || window.pageXOffset || 0;
  const origScrollY = window.scrollY || window.pageYOffset || 0;
  window.scrollTo(0, 0);

  // 1. Temporarily neutralize zoom transforms on all pages for pristine 1:1 rendering
  const origTransforms = [];
  sheetElements.forEach((el, idx) => {
    origTransforms[idx] = {
      transform: el.style.transform,
      marginBottom: el.style.marginBottom,
      transition: el.style.transition
    };
    el.style.transition = 'none';
    el.style.transform = 'none';
    el.style.marginBottom = '0px';
  });

  // Wait 2 animation frames for browser layout to repaint without transforms
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  try {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'in',
      format: 'letter' // 8.5 x 11 inches
    });

    const total = sheetElements.length;

    for (let i = 0; i < total; i++) {
      if (typeof onProgress === 'function') {
        onProgress({ current: i + 1, total });
      }

      // The actual page content is the first element child inside the sheet
      const pageEl = sheetElements[i].firstElementChild || sheetElements[i];

      const canvas = await html2canvas(pageEl, {
        scale: 3, // 3x sharpness for crisp text and CMS-1500 lines
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        scrollX: 0,
        scrollY: 0,
        windowWidth: 1280,
        ignoreElements: (el) => {
          if (!el || !el.classList) return false;
          return (
            el.classList.contains('print:hidden') ||
            el.classList.contains('no-print') ||
            el.classList.contains('ai-autodraft-toolbar') ||
            el.classList.contains('no-pdf') ||
            el.getAttribute?.('data-pdf-hide') === 'true'
          );
        },
        onclone: (clonedDoc) => {
          try {
            const hides = clonedDoc.querySelectorAll('.ai-autodraft-toolbar, [data-pdf-hide="true"], .no-pdf');
            hides.forEach((h) => h.remove());

            const inputs = clonedDoc.querySelectorAll('input');
            inputs.forEach((input) => {
              const type = (input.getAttribute('type') || 'text').toLowerCase();
              if (type === 'file' || type === 'hidden') return;
              if (input.classList.contains('print:hidden')) return;

              if (type === 'checkbox' || type === 'radio') {
                const box = clonedDoc.createElement('span');
                box.style.display = 'inline-flex';
                box.style.alignItems = 'center';
                box.style.justifyContent = 'center';
                box.style.width = '11px';
                box.style.height = '11px';
                box.style.minWidth = '11px';
                box.style.border = '1.2px solid #334155';
                box.style.borderRadius = type === 'radio' ? '9999px' : '2px';
                box.style.backgroundColor = input.checked ? '#0f172a' : '#ffffff';
                box.style.color = '#ffffff';
                box.style.fontSize = '9px';
                box.style.lineHeight = '1';
                box.style.fontWeight = 'bold';
                box.style.verticalAlign = 'middle';
                box.style.marginRight = '4px';
                box.style.flexShrink = '0';
                box.textContent = input.checked ? (type === 'radio' ? '●' : '✓') : '';
                if (input.parentNode) {
                  input.parentNode.replaceChild(box, input);
                }
                return;
              }

              const span = clonedDoc.createElement('span');
              span.className = input.className;
              span.style.cssText = input.style.cssText;
              span.style.display = 'inline-block';
              span.style.whiteSpace = 'pre-wrap';
              span.style.wordBreak = 'break-word';
              span.style.height = 'auto';
              span.style.overflow = 'visible';
              span.style.paddingBottom = '3px';
              span.style.lineHeight = '1.35';
              span.textContent = input.value || '';
              if (input.parentNode) {
                input.parentNode.replaceChild(span, input);
              }
            });

            const selects = clonedDoc.querySelectorAll('select');
            selects.forEach((select) => {
              if (select.classList.contains('print:hidden')) return;
              const span = clonedDoc.createElement('span');
              span.className = select.className;
              span.style.cssText = select.style.cssText;
              span.style.display = 'inline-block';
              span.style.whiteSpace = 'pre-wrap';
              span.style.wordBreak = 'break-word';
              span.style.height = 'auto';
              span.style.overflow = 'visible';
              const selectedOpt = select.options && select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
              span.textContent = selectedOpt ? selectedOpt.text : (select.value || '');
              if (select.parentNode) {
                select.parentNode.replaceChild(span, select);
              }
            });

            const textareas = clonedDoc.querySelectorAll('textarea');
            textareas.forEach((ta) => {
              if (ta.classList.contains('print:hidden')) return;
              const div = clonedDoc.createElement('div');
              div.className = ta.className;
              div.style.cssText = ta.style.cssText;
              div.style.whiteSpace = 'pre-wrap';
              div.style.wordBreak = 'break-word';
              div.style.height = 'auto';
              div.style.overflow = 'visible';
              div.textContent = ta.value || '';
              if (ta.parentNode) {
                ta.parentNode.replaceChild(div, ta);
              }
            });
          } catch (e) {
            console.warn('html2canvas onclone warning:', e);
          }
        }
      });

      const imgData = canvas.toDataURL('image/png');

      if (i > 0) {
        pdf.addPage('letter', 'portrait');
      }

      // Always render 1 sheet = 1 PDF page (preserve aspect ratio, zero extra blank pages)
      const pageWidth = 8.5;
      const pageHeight = 11;
      const imgHeight = (canvas.height * pageWidth) / canvas.width;

      if (imgHeight <= pageHeight) {
        pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, imgHeight, undefined, 'FAST');
      } else {
        const drawWidth = (canvas.width * pageHeight) / canvas.height;
        const offsetX = Math.max(0, (pageWidth - drawWidth) / 2);
        pdf.addImage(imgData, 'PNG', offsetX, 0, drawWidth, pageHeight, undefined, 'FAST');
      }
    }

    const safeFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    pdf.save(safeFilename);
    return safeFilename;
  } catch (err) {
    console.error('Failed to export multi-page PDF packet:', err);
    throw err;
  } finally {
    // 2. Restore all original zoom transforms
    sheetElements.forEach((el, idx) => {
      const orig = origTransforms[idx];
      if (orig) {
        el.style.transform = orig.transform;
        el.style.marginBottom = orig.marginBottom;
        el.style.transition = orig.transition;
      }
    });
    // Restore window scroll position
    window.scrollTo(origScrollX, origScrollY);
  }
};
