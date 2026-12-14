// src/utils/counselingBillingHelper.js

/**
 * Filter and sort real patient appointments for Counseling / Behavioral Health.
 * Single source of truth across all FM Counseling packet forms.
 */
export const filterAndSortCounselingVisits = (appointments, targetCaseId, targetCaseNum) => {
  if (!appointments || !Array.isArray(appointments)) return [];

  const filtered = appointments.filter(a => {
    // 1. Provider / modality check
    const provId = (a.providerId || '').toLowerCase();
    const provName = (a.providerName || '').toLowerCase();
    const apptType = (a.appointmentType || '').toLowerCase();
    const cpt = (a.cptCode || '').toLowerCase();
    const reason = (a.reasonForVisit || '').toLowerCase();

    const isCounseling = 
      provId === 'prov-counselor' ||
      provId === 'usr-cou' ||
      provName.includes('counsel') ||
      provName.includes('hope behavioral') ||
      apptType.includes('counsel') ||
      apptType.includes('psych') ||
      cpt.includes('90791') ||
      cpt.includes('90834') ||
      cpt.includes('90837') ||
      cpt.includes('90832') ||
      reason.includes('counsel') ||
      reason.includes('psych');

    if (!isCounseling) return false;

    // 2. Case filtering: If appointment explicitly has a different caseId, exclude it
    if (a.caseId && targetCaseId && a.caseId !== targetCaseId && a.caseId !== targetCaseNum) {
      return false;
    }

    // 3. Exclude cancelled or no-show visits
    const status = (a.status || '').toUpperCase();
    if (status === 'CANCELLED' || status === 'NO_SHOW') {
      return false;
    }

    return true;
  });

  // 4. Chronological order: earliest to latest
  filtered.sort((a, b) => {
    const dateA = a.date || '';
    const dateB = b.date || '';
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    return (a.startTime || '').localeCompare(b.startTime || '');
  });

  return filtered;
};

/**
 * Filter for visits eligible for statement billing under clinic billing rules.
 * Completed prov-counselor visits are billable. Scheduled, cancelled, no-show, or other providers are excluded.
 */
export const getEligibleCounselingVisits = (visits) => {
  if (!visits || !Array.isArray(visits)) return [];
  return visits.filter(v => {
    const status = (v.status || '').toUpperCase();
    const providerId = (v.providerId || '').toLowerCase();
    return status === 'COMPLETED' && providerId === 'prov-counselor';
  });
};

/**
 * Resolve billing row(s) (dos, cpt, desc, units, unitCharge, chargeNum, charge) for a single counseling visit.
 * Supports multiple CPT lines per appointment.
 */
export const resolveVisitBillingRows = (visit, bill = null) => {
  const billLines = bill?.serviceLines || bill?.lineItems || bill?.items || [];
  const dos = visit.date || visit.dos || '';

  // Check if appointment itself has multiple CPT/service lines
  const explicitLines = Array.isArray(visit.serviceLines) && visit.serviceLines.length > 0
    ? visit.serviceLines
    : (Array.isArray(visit.cptLines) && visit.cptLines.length > 0 ? visit.cptLines : null);

  if (explicitLines) {
    return explicitLines.map(line => {
      const cpt = (line.cptCode || line.cpt || '').trim();
      const matchingBillLine = billLines.find(l => (l.cptCode || l.cpt || '').trim() === cpt && (!l.dos || l.dos === dos));
      const desc = (line.description || matchingBillLine?.description || visit.appointmentType || 'Behavioral Health Psychotherapy Session')
        .replace(/\s*\(\d+\s*Sessions?\)/i, '').trim();
      const units = Number(line.units || 1) || 1;
      const unitCharge = Number(line.unitCharge ?? line.rate ?? line.fee ?? line.charge ?? matchingBillLine?.unitCharge ?? matchingBillLine?.charge ?? 0);
      const chargeNum = units * unitCharge;
      return { dos, cpt, desc, units, unitCharge, chargeNum, charge: `$${chargeNum.toFixed(2)}` };
    });
  }

  // Fallback: single CPT or comma-separated CPTs on visit
  let rawCpt = (visit.cptCode || visit.cpt || '').trim();
  if (!rawCpt) {
    const type = (visit.appointmentType || '').toLowerCase();
    const reason = (visit.reasonForVisit || '').toLowerCase();
    rawCpt = (type.includes('eval') || type.includes('initial') || reason.includes('eval') || reason.includes('initial'))
      ? '90791'
      : '90834';
  }

  const cpts = rawCpt.split(',').map(c => c.trim()).filter(Boolean);
  const FEE_SCHEDULE = {
    '90791': 350.00,
    '90834': 180.00,
    '90837': 240.00,
    '90832': 120.00,
    '90847': 220.00,
    '90853': 95.00,
  };

  return cpts.map(cpt => {
    const matchingLine = billLines.find(l => (l.cptCode || l.cpt || '').trim() === cpt);
    let desc = '';
    if (matchingLine?.description) {
      desc = matchingLine.description.replace(/\s*\(\d+\s*Sessions?\)/i, '').trim();
    } else if (cpt === '90791') {
      desc = 'Psychiatric Diagnostic Evaluation & Motor Vehicle Accident Trauma Assessment';
    } else if (cpt === '90834') {
      desc = 'Individual Psychotherapy 45 min for Vehicular Phobia & Accident-Related PTSD';
    } else if (cpt === '90837') {
      desc = 'Individual Psychotherapy, 60 minutes';
    } else if (cpt === '90832') {
      desc = 'Individual Psychotherapy, 30 minutes';
    } else if (cpt === '90847') {
      desc = 'Family Psychotherapy with patient (50 minutes)';
    } else if (cpt === '90853') {
      desc = 'Group Psychotherapy';
    } else {
      desc = visit.appointmentType || visit.reasonForVisit || 'Behavioral Health Psychotherapy Session';
    }

    const units = Number(visit.units || 1) || 1;
    let unitCharge = 0;
    if (cpts.length === 1 && visit.fee !== undefined && visit.fee !== null && Number(visit.fee) > 0) {
      unitCharge = Number(visit.fee);
    } else if (matchingLine?.unitCharge !== undefined && Number(matchingLine.unitCharge) > 0) {
      unitCharge = Number(matchingLine.unitCharge);
    } else if (matchingLine?.charge !== undefined && matchingLine?.charge !== null && Number(matchingLine.charge) > 0) {
      const lineUnits = Number(matchingLine.units || 1) || 1;
      unitCharge = Number(matchingLine.charge) / lineUnits;
    } else {
      unitCharge = FEE_SCHEDULE[cpt] || 180.00;
    }

    const chargeNum = units * unitCharge;
    return { dos, cpt, desc, units, unitCharge, chargeNum, charge: `$${chargeNum.toFixed(2)}` };
  });
};

export const resolveVisitBillingRow = (visit, bill = null) => resolveVisitBillingRows(visit, bill)[0];

/**
 * Generate Part 1 statement rows (fixed 13-row layout).
 * Supports optional selectedVisitIds to allow users to select the number of sessions.
 */
export const buildPart1StatementRows = (counselingVisits, bill = null, selectedVisitIds = null) => {
  const eligible = getEligibleCounselingVisits(counselingVisits);
  const activeVisits = Array.isArray(selectedVisitIds)
    ? eligible.filter(v => selectedVisitIds.includes(v.id))
    : eligible;
  const generated = activeVisits.flatMap(v => resolveVisitBillingRows(v, bill));
  
  return Array.from({ length: 13 }).map((_, idx) => {
    if (generated[idx]) {
      return generated[idx];
    }
    return { dos: '', cpt: '', desc: '', charge: '' };
  });
};

/**
 * Generate Part 2 statement rows (continuation rows, min 4 rows).
 * Supports optional selectedVisitIds to allow users to select the number of sessions.
 */
export const buildPart2StatementRows = (counselingVisits, bill = null, selectedVisitIds = null) => {
  const eligible = getEligibleCounselingVisits(counselingVisits);
  const activeVisits = Array.isArray(selectedVisitIds)
    ? eligible.filter(v => selectedVisitIds.includes(v.id))
    : eligible;
  const generated = activeVisits.flatMap(v => resolveVisitBillingRows(v, bill));
  const continuation = generated.slice(13);
  const rowCount = Math.max(4, continuation.length);

  return Array.from({ length: rowCount }).map((_, idx) => {
    if (continuation[idx]) {
      return continuation[idx];
    }
    return { dos: '', cpt: '', desc: '', charge: '' };
  });
};

/**
 * Calculate reconciled financial totals for Counseling Billing Statement.
 * Supports optional selectedVisitIds to allow users to select the number of sessions.
 */
export const calculateReconciledStatementTotals = (counselingVisits, bill = null, selectedVisitIds = null) => {
  const eligible = getEligibleCounselingVisits(counselingVisits);
  const activeVisits = Array.isArray(selectedVisitIds)
    ? eligible.filter(v => selectedVisitIds.includes(v.id))
    : eligible;
  const generated = activeVisits.flatMap(v => resolveVisitBillingRows(v, bill));

  const billLines = bill?.serviceLines || bill?.lineItems || bill?.items || [];
  const hasOtherProviderInLines = billLines.some(
    l => l.providerId && l.providerId.toLowerCase() !== 'prov-counselor'
  );
  const isMultiProviderBill =
    Boolean(bill?.providerId && bill.providerId.toLowerCase() !== 'prov-counselor') ||
    hasOtherProviderInLines;

  const derivedChargesNum = generated.reduce((sum, r) => sum + (r.chargeNum || 0), 0);
  const counselorLines = billLines.filter(
    l => !l.providerId || l.providerId.toLowerCase() === 'prov-counselor'
  );
  const counselorLinesTotal = counselorLines.reduce((sum, l) => {
    const units = Number(l.units || 1) || 1;
    const rate = Number(l.unitCharge ?? l.rate ?? l.fee ?? l.charge ?? 0);
    return sum + (l.unitCharge !== undefined ? units * rate : Number(l.charge ?? 0));
  }, 0);

  let totalChargesNum = derivedChargesNum;
  let paymentsNum = 0;
  let adjustmentsNum = 0;
  let allocationLimitation = null;

  if (!isMultiProviderBill) {
    const postedCharges = bill?.totals?.totalCharges ?? bill?.totalCharges;
    totalChargesNum = (postedCharges !== undefined && postedCharges !== null && Number(postedCharges) > 0)
      ? Number(postedCharges)
      : derivedChargesNum;
    paymentsNum = Number(
      bill?.totals?.totalPayments !== undefined
        ? bill.totals.totalPayments
        : (bill?.totals?.payments ?? bill?.paidAmount ?? 0)
    );
    adjustmentsNum = Number(
      bill?.totals?.totalAdjustments !== undefined
        ? bill.totals.totalAdjustments
        : (bill?.totals?.adjustments ?? bill?.adjustments ?? 0)
    );
  } else {
    totalChargesNum = counselorLines.length > 0 ? counselorLinesTotal : derivedChargesNum;
    const txList = Array.isArray(bill?.transactions) ? bill.transactions : [];
    const counselorTx = txList.filter(t => t.providerId && t.providerId.toLowerCase() === 'prov-counselor');
    if (counselorTx.length > 0) {
      paymentsNum = counselorTx
        .filter(t => (t.type || '').toUpperCase() === 'PAYMENT')
        .reduce((s, t) => s + Number(t.amount || 0), 0);
      adjustmentsNum = counselorTx
        .filter(t => (t.type || '').toUpperCase() === 'ADJUSTMENT')
        .reduce((s, t) => s + Number(t.amount || 0), 0);
    } else if (Number(bill?.totals?.totalPayments || 0) > 0 || Number(bill?.totals?.totalAdjustments || 0) > 0) {
      allocationLimitation = 'Exact Counselor payment/adjustment allocation unavailable on multi-provider bill.';
    }
  }

  const balanceDueNum = Math.max(0, totalChargesNum - paymentsNum - adjustmentsNum);

  return {
    totalChargesNum,
    totalCharges: `$${totalChargesNum.toFixed(2)}`,
    paymentsNum,
    paymentsCredits: `$${paymentsNum.toFixed(2)}`,
    adjustmentsNum,
    adjustments: `$${adjustmentsNum.toFixed(2)}`,
    balanceDueNum,
    balanceDue: `$${balanceDueNum.toFixed(2)}`,
    totalVisitCount: activeVisits.length,
    allocationLimitation
  };
};
