// src/components/packets/counselor/CounselorTreatmentSummaryForm.jsx
import React, { useState, useEffect, useCallback } from 'react';
import { apiCaseService } from '../../../services/api/apiCaseService';
import { apiAppointmentService } from '../../../services/api/apiAppointmentService';
import fmCounselingLogo from '../../../assets/fm_counseling_logo.png';

export { filterAndSortCounselingVisits } from '../../../utils/counselingBillingHelper';
import { filterAndSortCounselingVisits, getEligibleCounselingVisits, resolveVisitBillingRows } from '../../../utils/counselingBillingHelper';

export const CounselorTreatmentSummaryForm = ({ 
  blankMode = false, 
  packetData = null, 
  bill = null, 
  readOnly = false,
  counselingVisits: propCounselingVisits = null 
}) => {
  const docKey = 'FM_COUNSELING_FORM_2';
  const storage = packetData?.clinicalDocStorage?.[docKey] || {};

  // Database defaults & dynamic fallbacks from DB
  const dbPatientName = packetData?.patientName || 
    (packetData?.patient ? `${packetData.patient.firstName || ''} ${packetData.patient.lastName || ''}`.trim() : '') || 
    '';

  const dbDob = packetData?.patient?.dob || packetData?.dob || packetData?.patientDob || '';
  const dbAccidentDate = packetData?.accidentDate || packetData?.doa || packetData?.dateOfAccident || '';
  const dbAccidentType = packetData?.accidentType || 'Motor-Vehicle Accident';
  const dbTreatingProvider = packetData?.treatingProvider || bill?.renderingProvider?.name || 'Jordan Miller, LCSW, BCD';
  
  // Real patient-specific counseling visits state
  const [counselingVisits, setCounselingVisits] = useState(() => {
    if (propCounselingVisits && Array.isArray(propCounselingVisits)) {
      return filterAndSortCounselingVisits(propCounselingVisits, packetData?.id, packetData?.caseId);
    }
    if (packetData?.appointments && Array.isArray(packetData.appointments)) {
      return filterAndSortCounselingVisits(packetData.appointments, packetData?.id, packetData?.caseId);
    }
    return [];
  });

  // Fetch real patient appointments from API on mount, patient change, or window focus
  const loadVisitsFromApi = useCallback(() => {
    const patientId = packetData?.patientId || packetData?.patient?.id;
    if (!patientId) return;

    apiAppointmentService.getAllAppointments({ patientId })
      .then(res => {
        const list = Array.isArray(res) ? res : (res?.appointments || []);
        const filtered = filterAndSortCounselingVisits(list, packetData?.id, packetData?.caseId);
        setCounselingVisits(filtered);
      })
      .catch(err => {
        console.error('Failed to load patient counseling appointments:', err);
      });
  }, [packetData?.patientId, packetData?.patient?.id, packetData?.id, packetData?.caseId]);

  useEffect(() => {
    if (propCounselingVisits && Array.isArray(propCounselingVisits)) {
      setCounselingVisits(filterAndSortCounselingVisits(propCounselingVisits, packetData?.id, packetData?.caseId));
    } else {
      loadVisitsFromApi();
    }

    // Refetch when returning to tab/window to immediately pick up appointment changes
    window.addEventListener('focus', loadVisitsFromApi);
    return () => {
      window.removeEventListener('focus', loadVisitsFromApi);
    };
  }, [propCounselingVisits, loadVisitsFromApi]);

  // Check for selected sessions from Statement Form 9 or local storage
  const selectedSessionIds = storage.selectedVisitIds || 
    packetData?.clinicalDocStorage?.['FM_COUNSELING_FORM_9']?.selectedVisitIds || 
    null;

  const completedVisits = getEligibleCounselingVisits(counselingVisits);
  const effectiveCounselingVisits = Array.isArray(selectedSessionIds) && selectedSessionIds.length > 0
    ? completedVisits.filter(v => selectedSessionIds.includes(v.id))
    : completedVisits;

  // Dynamic calculations based strictly on real counseling visits
  const visitCount = effectiveCounselingVisits.length;
  const earliestDate = effectiveCounselingVisits[0]?.date || '';
  const latestDate = effectiveCounselingVisits[effectiveCounselingVisits.length - 1]?.date || '';

  // Determine chronological treatment period
  let dynamicTreatmentPeriod = '';
  if (visitCount === 1) {
    dynamicTreatmentPeriod = earliestDate;
  } else if (visitCount > 1) {
    dynamicTreatmentPeriod = (earliestDate === latestDate) ? earliestDate : `${earliestDate} - ${latestDate}`;
  } else {
    dynamicTreatmentPeriod = '';
  }

  // Determine initial evaluation date
  const evalVisit = effectiveCounselingVisits.find(v => 
    (v.cptCode || '').includes('90791') || 
    (v.appointmentType || '').toLowerCase().includes('evaluation') ||
    (v.appointmentType || '').toLowerCase().includes('initial')
  );
  const evalDate = evalVisit?.date || earliestDate || '';

  const dynamicEvalDetail = evalDate 
    ? `Psychiatric diagnostic evaluation - ${evalDate}` 
    : 'Psychiatric diagnostic evaluation';

  const dynamicPsychotherapyDetail = visitCount > 0 
    ? `${visitCount} Psychotherapy ${visitCount === 1 ? 'visit' : 'visits'} through ${latestDate}` 
    : '0 Psychotherapy visits';

  const dynamicFinalReview = latestDate || (visitCount === 0 ? '' : '');
  const dynamicTotalVisitsStr = String(visitCount);

  const effectiveTotalVisits = (storage.totalVisitsManual && storage.totalVisits !== undefined)
    ? storage.totalVisits
    : dynamicTotalVisitsStr;

  const dbNpi = packetData?.providerNpi || bill?.identifiers?.npi || bill?.renderingProvider?.npi || '1487965213';
  const dbTaxId = packetData?.taxId || bill?.identifiers?.taxId || bill?.billingProvider?.taxId || '84-7891234';
  
  const effectiveTreatmentPeriod = (storage.treatmentPeriodManual && storage.treatmentPeriod !== undefined)
    ? storage.treatmentPeriod
    : (dynamicTreatmentPeriod || storage.treatmentPeriod || '');
  
  const dbTotalCharges = bill?.totals?.totalCharges !== undefined
    ? `$${parseFloat(bill.totals.totalCharges).toFixed(2)}` 
    : (packetData?.caseTotalBilling !== undefined ? `$${parseFloat(packetData.caseTotalBilling).toFixed(2)}` : '$0.00');

  // Dynamic lines from DB bill
  const billLines = bill?.serviceLines || bill?.lineItems || bill?.items || [];
  const evalLine = billLines.find(l => (l.cptCode || l.cpt || '').includes('90791') || (l.cptCode || l.cpt || '').includes('9920')) || (billLines.length === 1 ? billLines[0] : null);
  const therapyLines = billLines.filter(l => (l.cptCode || l.cpt || '').includes('9083') || (l.cptCode || l.cpt || '').includes('9084') || (l.cptCode || l.cpt || '').includes('97'));

  const defaultEvalUnits = evalLine?.units ? String(evalLine.units) : (evalLine ? '1' : '');
  const defaultEvalRate = evalLine?.charge ? `$${parseFloat(evalLine.charge).toFixed(2)}` : (evalLine ? '$0.00' : '');
  const defaultEvalTotal = evalLine?.charge ? `$${parseFloat(evalLine.charge).toFixed(2)}` : (evalLine ? '$0.00' : '');

  const defaultTherapyUnits = therapyLines.length > 0 ? String(therapyLines.length) : '';
  const defaultTherapyRate = therapyLines[0]?.charge ? `$${parseFloat(therapyLines[0].charge).toFixed(2)}` : '';
  const defaultTherapyTotal = therapyLines.length > 0 
    ? `$${therapyLines.reduce((sum, l) => sum + (parseFloat(l.charge) || 0), 0).toFixed(2)}`
    : '';

  // Form State
  const [formData, setFormData] = useState({
    patientName: storage.patientName !== undefined ? storage.patientName : dbPatientName,
    dob: storage.dob !== undefined ? storage.dob : dbDob,
    accidentDate: storage.accidentDate !== undefined ? storage.accidentDate : dbAccidentDate,
    accidentType: storage.accidentType !== undefined ? storage.accidentType : dbAccidentType,
    treatingProvider: storage.treatingProvider !== undefined ? storage.treatingProvider : dbTreatingProvider,
    totalVisits: effectiveTotalVisits,
    npi: storage.npi !== undefined ? storage.npi : dbNpi,
    taxId: storage.taxId !== undefined ? storage.taxId : dbTaxId,
    treatmentPeriod: effectiveTreatmentPeriod,
    totalCharges: storage.totalCharges !== undefined ? storage.totalCharges : dbTotalCharges,
    
    // Overview details
    initialEvaluationDetail: storage.initialEvaluationDetail !== undefined ? storage.initialEvaluationDetail : dynamicEvalDetail,
    psychotherapyDetail: storage.psychotherapyDetail !== undefined ? storage.psychotherapyDetail : dynamicPsychotherapyDetail,
    progressNotesDetail: storage.progressNotesDetail !== undefined ? storage.progressNotesDetail : 'Progress notes associated with the documented treatment visits',
    finalTreatmentReviewDetail: storage.finalTreatmentReviewDetail !== undefined ? storage.finalTreatmentReviewDetail : dynamicFinalReview,
    
    // Billing Lines
    evalUnits: storage.evalUnits !== undefined ? storage.evalUnits : defaultEvalUnits,
    evalRate: storage.evalRate !== undefined ? storage.evalRate : defaultEvalRate,
    evalTotal: storage.evalTotal !== undefined ? storage.evalTotal : defaultEvalTotal,
    
    therapyUnits: storage.therapyUnits !== undefined ? storage.therapyUnits : defaultTherapyUnits,
    therapyRate: storage.therapyRate !== undefined ? storage.therapyRate : defaultTherapyRate,
    therapyTotal: storage.therapyTotal !== undefined ? storage.therapyTotal : defaultTherapyTotal,
  });

  useEffect(() => {
    if (!blankMode) {
      const s = packetData?.clinicalDocStorage?.[docKey] || {};
      const currentTotalVisits = (s.totalVisitsManual && s.totalVisits !== undefined)
        ? s.totalVisits
        : dynamicTotalVisitsStr;

      setFormData(prev => ({
        ...prev,
        patientName: s.patientName !== undefined ? s.patientName : dbPatientName,
        dob: s.dob !== undefined ? s.dob : dbDob,
        accidentDate: s.accidentDate !== undefined ? s.accidentDate : dbAccidentDate,
        accidentType: s.accidentType !== undefined ? s.accidentType : dbAccidentType,
        treatingProvider: s.treatingProvider !== undefined ? s.treatingProvider : dbTreatingProvider,
        totalVisits: currentTotalVisits,
        npi: s.npi !== undefined ? s.npi : dbNpi,
        taxId: s.taxId !== undefined ? s.taxId : dbTaxId,
        treatmentPeriod: (s.treatmentPeriodManual && s.treatmentPeriod !== undefined) ? s.treatmentPeriod : (dynamicTreatmentPeriod || s.treatmentPeriod || ''),
        totalCharges: s.totalCharges !== undefined ? s.totalCharges : dbTotalCharges,
        
        initialEvaluationDetail: s.initialEvaluationDetail !== undefined ? s.initialEvaluationDetail : dynamicEvalDetail,
        psychotherapyDetail: s.psychotherapyDetail !== undefined ? s.psychotherapyDetail : dynamicPsychotherapyDetail,
        progressNotesDetail: s.progressNotesDetail !== undefined ? s.progressNotesDetail : 'Progress notes associated with the documented treatment visits',
        finalTreatmentReviewDetail: s.finalTreatmentReviewDetail !== undefined ? s.finalTreatmentReviewDetail : dynamicFinalReview,
        
        evalUnits: s.evalUnits !== undefined ? s.evalUnits : defaultEvalUnits,
        evalRate: s.evalRate !== undefined ? s.evalRate : defaultEvalRate,
        evalTotal: s.evalTotal !== undefined ? s.evalTotal : defaultEvalTotal,
        
        therapyUnits: s.therapyUnits !== undefined ? s.therapyUnits : defaultTherapyUnits,
        therapyRate: s.therapyRate !== undefined ? s.therapyRate : defaultTherapyRate,
        therapyTotal: s.therapyTotal !== undefined ? s.therapyTotal : defaultTherapyTotal,
      }));
    }
  }, [
    packetData?.id, 
    packetData?.caseId, 
    packetData?.patientName, 
    bill?.id, 
    blankMode, 
    dynamicTotalVisitsStr,
    dynamicTreatmentPeriod,
    dynamicEvalDetail,
    dynamicPsychotherapyDetail,
    dynamicFinalReview
  ]);

  const handleChange = async (field, value) => {
    if (readOnly || blankMode) return;
    const updated = { ...formData, [field]: value };
    setFormData(updated);

    if (packetData?.id) {
      try {
        const currentStorage = packetData.clinicalDocStorage || {};
        const updatedDoc = { 
          ...(currentStorage[docKey] || {}), 
          [field]: value,
          ...(field === 'totalVisits' ? { totalVisitsManual: true } : {}),
          ...(field === 'treatmentPeriod' ? { treatmentPeriodManual: true } : {})
        };
        const updatedStorage = { ...currentStorage, [docKey]: updatedDoc };
        await apiCaseService.updateCase(packetData.id, { clinicalDocStorage: updatedStorage });
        packetData.clinicalDocStorage = updatedStorage;
      } catch (err) {
        console.error('Failed to save FM Counseling Center Form 2 to DB:', err);
      }
    }
  };

  return (
    <div className="w-[800px] max-w-full relative bg-white text-slate-900 font-sans mx-auto border border-slate-300 shadow-md p-10 sm:p-14 flex flex-col min-h-[1050px] print:w-full print:max-w-none print:h-auto print:min-h-0 print:p-8 print:m-0 print:border-none print:shadow-none">
      
      {/* Top Header with FM Counseling Center Logo */}
      <div className="text-center mb-3">
        <div className="flex justify-center mb-1">
          <img 
            src={fmCounselingLogo} 
            alt="FM Counseling Center Logo" 
            className="h-24 w-auto object-contain mx-auto" 
          />
        </div>
        <h1 className="text-2xl font-black text-slate-950 tracking-tight">FM COUNSELING CENTER</h1>
        <p className="text-[11px] text-slate-600 mt-1">9900 Westpark Drive, Suite 354 | Houston, Texas 77063</p>
      </div>

      {/* Patient / Case Information Grid */}
      <div className="border border-slate-300 overflow-hidden shadow-sm mt-2 mb-4">
        {/* Row 1: Header + Patient / DOB */}
        <div className="grid grid-cols-4 text-xs">
          <div className="bg-[#722F37] text-white px-3 py-2 font-bold uppercase tracking-wider flex items-center">
            Patient
          </div>
          <div className="px-3 py-2 font-bold text-slate-950 border-r border-slate-300 flex items-center bg-white">
            {readOnly ? (blankMode ? '' : formData.patientName) : (
              <input
                type="text"
                value={blankMode ? '' : formData.patientName}
                onChange={(e) => handleChange('patientName', e.target.value)}
                placeholder={blankMode ? '' : 'Patient Name'}
                className="w-full font-bold text-slate-950 bg-transparent outline-none"
              />
            )}
          </div>
          <div className="bg-[#722F37] text-white px-3 py-2 font-bold uppercase tracking-wider flex items-center">
            DOB
          </div>
          <div className="px-3 py-2 font-bold text-slate-950 flex items-center bg-white">
            {readOnly ? (blankMode ? '' : formData.dob) : (
              <input
                type="text"
                value={blankMode ? '' : formData.dob}
                onChange={(e) => handleChange('dob', e.target.value)}
                placeholder={blankMode ? '' : 'MM/DD/YYYY'}
                className="w-full font-bold text-slate-950 bg-transparent outline-none"
              />
            )}
          </div>
        </div>

        {/* Row 2: Date of Accident / Accident type */}
        <div className="grid grid-cols-4 text-xs border-t border-slate-300">
          <div className="px-3 py-2 text-slate-600 font-medium bg-slate-50/50 flex items-center">
            Date of Accident
          </div>
          <div className="px-3 py-2 text-slate-900 font-medium border-r border-slate-300 flex items-center bg-white">
            {readOnly ? (blankMode ? '' : formData.accidentDate) : (
              <input
                type="text"
                value={blankMode ? '' : formData.accidentDate}
                onChange={(e) => handleChange('accidentDate', e.target.value)}
                placeholder={blankMode ? '' : 'MM/DD/YYYY'}
                className="w-full text-slate-900 bg-transparent outline-none"
              />
            )}
          </div>
          <div className="px-3 py-2 text-slate-600 font-medium bg-slate-50/50 flex items-center">
            Accident type
          </div>
          <div className="px-3 py-2 text-slate-900 font-medium flex items-center bg-white">
            {readOnly ? (blankMode ? '' : formData.accidentType) : (
              <input
                type="text"
                value={blankMode ? '' : formData.accidentType}
                onChange={(e) => handleChange('accidentType', e.target.value)}
                placeholder={blankMode ? '' : 'Accident type'}
                className="w-full text-slate-900 bg-transparent outline-none"
              />
            )}
          </div>
        </div>

        {/* Row 3: Treating Provider / Total Visits */}
        <div className="grid grid-cols-4 text-xs border-t border-slate-300">
          <div className="px-3 py-2 text-slate-600 font-medium bg-slate-50/50 flex items-center">
            Treating Provider
          </div>
          <div className="px-3 py-2 text-slate-900 font-medium border-r border-slate-300 flex items-center bg-white">
            {readOnly ? (blankMode ? '' : formData.treatingProvider) : (
              <input
                type="text"
                value={blankMode ? '' : formData.treatingProvider}
                onChange={(e) => handleChange('treatingProvider', e.target.value)}
                placeholder={blankMode ? '' : 'Provider Name, Creds'}
                className="w-full text-slate-900 bg-transparent outline-none"
              />
            )}
          </div>
          <div className="px-3 py-2 text-slate-600 font-medium bg-slate-50/50 flex items-center">
            Total Visits
          </div>
          <div className="px-3 py-2 text-slate-900 font-medium flex items-center bg-white">
            {readOnly ? (blankMode ? '' : formData.totalVisits) : (
              <input
                type="text"
                value={blankMode ? '' : formData.totalVisits}
                onChange={(e) => handleChange('totalVisits', e.target.value)}
                placeholder=""
                className="w-full text-slate-900 bg-transparent outline-none"
              />
            )}
          </div>
        </div>

        {/* Row 4: NPI / Tax ID */}
        <div className="grid grid-cols-4 text-xs border-t border-slate-300">
          <div className="px-3 py-2 text-slate-600 font-medium bg-slate-50/50 flex items-center">
            NPI
          </div>
          <div className="px-3 py-2 text-slate-900 font-medium border-r border-slate-300 flex items-center bg-white">
            {readOnly ? (blankMode ? '' : formData.npi) : (
              <input
                type="text"
                value={blankMode ? '' : formData.npi}
                onChange={(e) => handleChange('npi', e.target.value)}
                placeholder={blankMode ? '' : '10-digit NPI'}
                className="w-full text-slate-900 bg-transparent outline-none"
              />
            )}
          </div>
          <div className="px-3 py-2 text-slate-600 font-medium bg-slate-50/50 flex items-center">
            Tax ID
          </div>
          <div className="px-3 py-2 text-slate-900 font-medium flex items-center bg-white">
            {readOnly ? (blankMode ? '' : formData.taxId) : (
              <input
                type="text"
                value={blankMode ? '' : formData.taxId}
                onChange={(e) => handleChange('taxId', e.target.value)}
                placeholder={blankMode ? '' : 'XX-XXXXXXX'}
                className="w-full text-slate-900 bg-transparent outline-none"
              />
            )}
          </div>
        </div>

        {/* Row 5: Treatment Period / Total Charges */}
        <div className="grid grid-cols-4 text-xs border-t border-slate-300">
          <div className="px-3 py-2 text-slate-600 font-medium bg-slate-50/50 flex items-center">
            Treatment Period
          </div>
          <div className="px-3 py-2 text-slate-900 font-medium border-r border-slate-300 flex items-center bg-white">
            {readOnly ? (blankMode ? '' : formData.treatmentPeriod) : (
              <input
                type="text"
                value={blankMode ? '' : formData.treatmentPeriod}
                onChange={(e) => handleChange('treatmentPeriod', e.target.value)}
                placeholder={blankMode ? '' : 'MM/DD/YYYY - MM/DD/YYYY'}
                className="w-full text-slate-900 bg-transparent outline-none"
              />
            )}
          </div>
          <div className="px-3 py-2 text-slate-600 font-medium bg-slate-50/50 flex items-center">
            Total Charges
          </div>
          <div className="px-3 py-2 font-bold text-slate-950 flex items-center bg-white">
            {readOnly ? (blankMode ? '' : formData.totalCharges) : (
              <input
                type="text"
                value={blankMode ? '' : formData.totalCharges}
                onChange={(e) => handleChange('totalCharges', e.target.value)}
                placeholder={blankMode ? '' : '$0.00'}
                className="w-full font-bold text-slate-950 bg-transparent outline-none"
              />
            )}
          </div>
        </div>
      </div>

      {/* Summary Narrative Header & Paragraph */}
      <div className="mt-3 mb-3">
        <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 mb-1">
          Summary of Counseling / Post-Accident Emotional Recovery Services
        </h3>
        <p className="text-[11px] leading-relaxed text-slate-700 text-justify">
          {blankMode ? '' : `${formData.patientName} received behavioral-health services beginning August 4, 2026, following a ${formData.accidentType.toLowerCase()} dated ${formData.accidentDate}. The course of care included an initial psychiatric diagnostic evaluation followed by individual psychotherapy visits. Progress notes were prepared for the documented visits to reflect the counseling services, therapeutic interventions, and treatment review recorded during the course of care.`}
        </p>
      </div>

      {/* Table 2: Service Overview */}
      <div className="border border-slate-300 overflow-hidden shadow-sm mb-4">
        <div className="grid grid-cols-12 bg-[#722F37] text-white text-xs font-bold py-2 px-3">
          <div className="col-span-4 uppercase tracking-wider">Service Overview</div>
          <div className="col-span-8 uppercase tracking-wider">Details</div>
        </div>
        <div className="divide-y divide-slate-200 text-xs">
          <div className="grid grid-cols-12 px-3 py-2 bg-white">
            <div className="col-span-4 text-slate-700 font-medium">Initial Evaluation</div>
            <div className="col-span-8 text-slate-900">
              {readOnly ? (blankMode ? '' : formData.initialEvaluationDetail) : (
                <input
                  type="text"
                  value={blankMode ? '' : formData.initialEvaluationDetail}
                  onChange={(e) => handleChange('initialEvaluationDetail', e.target.value)}
                  className="w-full bg-transparent outline-none"
                />
              )}
            </div>
          </div>
          <div className="grid grid-cols-12 px-3 py-2 bg-white">
            <div className="col-span-4 text-slate-700 font-medium">Individual Psychotherapy</div>
            <div className="col-span-8 text-slate-900">
              {readOnly ? (blankMode ? '' : formData.psychotherapyDetail) : (
                <input
                  type="text"
                  value={blankMode ? '' : formData.psychotherapyDetail}
                  onChange={(e) => handleChange('psychotherapyDetail', e.target.value)}
                  className="w-full bg-transparent outline-none"
                />
              )}
            </div>
          </div>
          <div className="grid grid-cols-12 px-3 py-2 bg-white">
            <div className="col-span-4 text-slate-700 font-medium">Progress Notes</div>
            <div className="col-span-8 text-slate-900">
              {readOnly ? (blankMode ? '' : formData.progressNotesDetail) : (
                <input
                  type="text"
                  value={blankMode ? '' : formData.progressNotesDetail}
                  onChange={(e) => handleChange('progressNotesDetail', e.target.value)}
                  className="w-full bg-transparent outline-none"
                />
              )}
            </div>
          </div>
          <div className="grid grid-cols-12 px-3 py-2 bg-white">
            <div className="col-span-4 text-slate-700 font-medium">Final Treatment Review</div>
            <div className="col-span-8 text-slate-900">
              {readOnly ? (blankMode ? '' : formData.finalTreatmentReviewDetail) : (
                <input
                  type="text"
                  value={blankMode ? '' : formData.finalTreatmentReviewDetail}
                  onChange={(e) => handleChange('finalTreatmentReviewDetail', e.target.value)}
                  className="w-full bg-transparent outline-none"
                />
              )}
            </div>
          </div>
          {/* Highlighted Total Visits Footer */}
          <div className="grid grid-cols-12 px-3 py-2 bg-[#f8d7da] text-[#722F37] font-bold">
            <div className="col-span-4">Total Visits</div>
            <div className="col-span-8">{blankMode ? '' : formData.totalVisits}</div>
          </div>
        </div>
      </div>

      {/* Table 3: Billing & CPT Codes Breakdown */}
      <div className="border border-slate-300 overflow-hidden shadow-sm mb-3">
        <div className="grid grid-cols-12 bg-[#722F37] text-white text-xs font-bold py-2 px-3">
          <div className="col-span-2 uppercase tracking-wider">Code</div>
          <div className="col-span-5 uppercase tracking-wider">Service</div>
          <div className="col-span-1 text-center uppercase tracking-wider">Units</div>
          <div className="col-span-2 text-center uppercase tracking-wider">Rate</div>
          <div className="col-span-2 text-center uppercase tracking-wider">Total</div>
        </div>
        <div className="divide-y divide-slate-200 text-xs">
          {(() => {
            const cptRows = blankMode ? [] : effectiveCounselingVisits.flatMap(v => resolveVisitBillingRows(v, bill));
            const totalUnits = cptRows.reduce((s, r) => s + (Number(r.units) || 1), 0);
            const totalAmt = cptRows.reduce((s, r) => s + (Number(r.chargeNum) || 0), 0);
            return (
              <>
                {cptRows.length === 0 ? (
                  <div className="grid grid-cols-12 px-3 py-2 bg-white items-center text-slate-400 italic">
                    <div className="col-span-12 text-center">
                      {blankMode ? '\u00A0' : 'No completed Counselor CPT billing lines'}
                    </div>
                  </div>
                ) : (
                  cptRows.map((row, idx) => (
                    <div key={`${row.dos}-${row.cpt}-${idx}`} className="grid grid-cols-12 px-3 py-2 bg-white items-center">
                      <div className="col-span-2 font-bold text-slate-900">{row.cpt}</div>
                      <div className="col-span-5 text-slate-800">{row.desc}</div>
                      <div className="col-span-1 text-center font-medium text-slate-900">{row.units || 1}</div>
                      <div className="col-span-2 text-center text-slate-900">${Number(row.unitCharge || 0).toFixed(2)}</div>
                      <div className="col-span-2 text-center font-bold text-slate-950">{row.charge}</div>
                    </div>
                  ))
                )}
                {/* Total Row */}
                <div className="grid grid-cols-12 px-3 py-2 bg-[#f8d7da] text-[#722F37] font-bold items-center">
                  <div className="col-span-7 tracking-wider">TOTAL</div>
                  <div className="col-span-1 text-center">{blankMode ? '' : totalUnits}</div>
                  <div className="col-span-2"></div>
                  <div className="col-span-2 text-center">{blankMode ? '' : `$${totalAmt.toFixed(2)}`}</div>
                </div>
              </>
            );
          })()}
        </div>
      </div>

      {/* Bottom Summary Narrative & Attestation */}
      <div className="mt-2 text-[11px] leading-relaxed text-slate-700 text-justify">
        <p>
          The counseling course addressed post-accident emotional concerns through evaluation, psychotherapy, coping-skills development, anxiety-management strategies, and treatment review. Continued use of learned coping and emotional-regulation strategies was encouraged, with additional behavioral-health evaluation recommended if emotional symptoms return, worsen, or substantially interfere with everyday functioning.
        </p>
      </div>

      <div className="mt-3 text-[11px] text-slate-800 space-y-1">
        <p>
          <strong className="text-slate-950">Supporting Documentation:</strong> Progress Notes • Evaluation • Billing Statement
        </p>
        <p>
          <strong className="text-slate-950">Provider:</strong> {blankMode ? '' : formData.treatingProvider}
        </p>
      </div>

    </div>
  );
};
