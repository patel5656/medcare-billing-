// src/components/packets/davs/DavFinalNarrative.jsx
import React, { useState } from 'react';
import { EditableClinicalField } from '../EditableClinicalField';
import { DoctorSignatureSection } from '../common/DoctorSignatureSection';
import { AiAutoDraftToolbar } from '../common/AiAutoDraftToolbar';
import { apiClinicalNoteService } from '../../../services/api/apiClinicalNoteService';
import { apiCaseService } from '../../../services/api/apiCaseService';
import { useUIStore } from '../../../store/uiStore';

export const DavFinalNarrative = ({ reportPage = 1, readOnly = false, blankMode = false, packetData = null }) => {
  const [, setLocalVersion] = useState(0);
  const { addToast } = useUIStore ? useUIStore() : { addToast: () => {} };
  const narrative = packetData?.narrativeReport || packetData?.finalNarrative || packetData?.finalReport || {};

  // Patient Name
  const patientName = blankMode || !packetData
    ? ''
    : (packetData.patientName || (packetData.patient ? `${packetData.patient.firstName || ''} ${packetData.patient.lastName || ''}`.trim() : '') || packetData.patient?.name || '');

  // Discharge DOS
  const dischargeDos = blankMode || !packetData
    ? ''
    : (packetData.dischargeDos || packetData.dischargeDate || narrative.dischargeDos || narrative.dischargeDate || narrative.dos || '');

  // Total ESWT Sessions & Amounts
  const getEswtSessionsInfo = () => {
    if (blankMode || !packetData) return '';
    const totalSessions = packetData.totalSessions || packetData.eswtSessions || narrative.totalSessions || narrative.eswtSessions || packetData.completedSessions || narrative.completedSessions || '';
    const totalAmount = packetData.totalAmount || packetData.eswtTotalAmount || narrative.totalAmount || narrative.eswtTotalAmount || '';
    
    if (!totalSessions && !totalAmount) return '';
    
    let result = '';
    if (totalSessions) {
      result += `${totalSessions} COMPLETED`;
    }
    if (totalAmount) {
      result += result ? ` (${totalAmount} TOTAL)` : `${totalAmount} TOTAL`;
    }
    return result;
  };
  const eswtSessionsText = getEswtSessionsInfo();

  // Discharge Summary & Outcomes Clinical Text
  const getDischargeSummaryText = () => {
    if (blankMode || !packetData) return '';
    const storage = packetData?.clinicalDocStorage?.['DAVS_FINAL'] || {};
    
    if (reportPage === 1) {
      return storage.page1Summary || narrative.page1Summary || narrative.dischargeSummary || narrative.outcomes || narrative.summaryOfTreatment || packetData.dischargeSummary || packetData.outcomes || packetData.summaryOfTreatment || '';
    }
    if (reportPage === 2) {
      return storage.page2Summary || narrative.page2Summary || narrative.dischargeSummaryPage2 || narrative.secondaryOutcomes || narrative.dischargeSummary || narrative.outcomes || packetData.dischargeSummaryPage2 || packetData.dischargeSummary || packetData.outcomes || '';
    }
    if (reportPage === 3) {
      return storage.page3Summary || narrative.page3Summary || narrative.dischargeSummaryPage3 || narrative.tertiaryOutcomes || narrative.dischargeSummary || narrative.outcomes || packetData.dischargeSummaryPage3 || packetData.dischargeSummary || packetData.outcomes || '';
    }
    return '';
  };
  const dischargeSummaryText = getDischargeSummaryText();

  // Discharging Physician Signature
  const physicianName = blankMode || !packetData
    ? ''
    : (packetData.dischargingPhysician || packetData.physicianName || packetData.providerName || narrative.dischargingPhysician || narrative.physicianName || narrative.providerName || '');

  // Facility and Date Signed
  const getFooterDetails = () => {
    if (blankMode || !packetData) return '';
    const facility = packetData.facilityName || packetData.facility || narrative.facilityName || narrative.facility || '';
    const dateSigned = packetData.signatureDate || packetData.dateSigned || packetData.signedAt || narrative.signatureDate || narrative.dateSigned || narrative.signedAt || '';
    
    const parts = [];
    if (facility) parts.push(facility);
    if (dateSigned) parts.push(`Date Signed: ${dateSigned}`);
    return parts.join(' - ');
  };
  const footerDetails = getFooterDetails();

  const handleAutoDraftAi = async () => {
    if (!packetData || !packetData.id) return;
    const inputData = {
      patientName,
      dos: dischargeDos || new Date().toLocaleDateString(),
      accidentDate: packetData.accidentDate || '',
      accidentType: packetData.accidentType || 'Motor Vehicle Collision',
      complaints: packetData.chiefComplaint || packetData.painDescription || 'Musculoskeletal pain following collision',
      painLocations: packetData.selectedInjuryAreas || packetData.injuryBodyParts || 'Cervical Spine, Lumbar Spine',
      diagnosisCodes: packetData.diagnosisCodes || ['M54.50', 'M54.2'],
      compiledDocumentation: `SHOCKWAVE (ESWT) NARRATIVE DISCHARGE REPORT.
Total ESWT Sessions: ${eswtSessionsText || 'Completed'}.
Discharge DOS: ${dischargeDos || 'Current'}.
Patient presents following collision on ${packetData.accidentDate || 'recent date'}.`
    };

    const res = await apiClinicalNoteService.generateAiDraft('DOCTOR_NOTE', inputData);
    let parsed = {};
    try {
      const text = res.draftText || '';
      const match = text.match(/\{[\s\S]*\}/);
      if (match) parsed = JSON.parse(match[0]);
      else parsed = { chiefComplaint: text };
    } catch (e) {
      parsed = { chiefComplaint: res.draftText };
    }

    const newFinal = {
      ...(packetData.clinicalDocStorage?.DAVS_FINAL || {}),
      page1Summary: parsed.treatmentsAdministered || `Completed documented course of Extracorporeal Shockwave Therapy (ESWT) (${eswtSessionsText || 'prescribed sessions'}) targeting affected musculoskeletal regions.`,
      page2Summary: parsed.objectiveFindings || 'Re-examination demonstrates clinically significant improvement in active range of motion, reduced myofascial trigger point tenderness, and decreased pain intensity.',
      page3Summary: parsed.clinicalAssessment || 'Maximum Medical Improvement (MMI) achieved with respect to ESWT care. Patient discharged with home exercise program and follow-up instructions.'
    };

    const currentStorage = packetData.clinicalDocStorage || {};
    const updatedStorage = { ...currentStorage, DAVS_FINAL: newFinal };
    await apiCaseService.updateCase(packetData.id, { clinicalDocStorage: updatedStorage });
    packetData.clinicalDocStorage = updatedStorage;
    if (addToast) addToast('AI Shockwave Narrative generated successfully!', 'success');
    setLocalVersion(v => v + 1);
  };

  return (
    <div className="w-[850px] max-w-full relative bg-white text-slate-900 font-sans shadow-2xl mx-auto border border-slate-300 p-8 space-y-6 flex flex-col print:w-full print:max-w-none print:h-auto print:min-h-0 print:p-0 print:m-0 print:border-none print:shadow-none" style={{ width: '850px', minHeight: '1100px' }}>
      {!readOnly && !blankMode && packetData && (
        <AiAutoDraftToolbar
          title="AI Shockwave (ESWT) Narrative Scribe"
          badge="Pages 1–3"
          subtitle="Auto-synthesize ESWT discharge summary, outcomes & clinical response"
          hasExistingContent={Boolean(packetData?.clinicalDocStorage?.DAVS_FINAL?.[`page${reportPage}Summary`])}
          readOnly={readOnly || blankMode}
          onDraft={handleAutoDraftAi}
        />
      )}
      <div className="flex justify-between items-start border-b border-slate-300 pb-4">
        <div>
          <h1 className="text-lg font-black text-[#722F37] uppercase italic">SHOCKWAVE</h1>
          <p className="text-[10px] text-slate-600">SHOCKWAVE THERAPY NARRATIVE DISCHARGE REPORT</p>
        </div>
        <div className="text-right font-mono text-[10px]">
          <p>PAGE {reportPage} OF 3</p>
          <p>DISCHARGE DOS: {dischargeDos}</p>
        </div>
      </div>

      <div className="bg-[#F9ECEC] p-4 border border-[#E8D3D3] text-xs font-mono grid grid-cols-2 gap-2">
        <div>PATIENT: {blankMode ? <span className="border-b border-slate-400 inline-block w-28">&nbsp;</span> : <strong>{patientName}</strong>}</div>
        <div>TOTAL ESWT SESSIONS: {blankMode ? <span className="border-b border-slate-400 inline-block w-28">&nbsp;</span> : <strong>{eswtSessionsText}</strong>}</div>
      </div>

      <div className="flex-1 space-y-4 text-xs leading-relaxed text-slate-800 flex flex-col justify-between pt-2">
        <div>
          <h2 className="font-bold border-b border-[#E8D3D3] pb-1 text-[#722F37]">DISCHARGE SUMMARY & OUTCOMES</h2>
          <EditableClinicalField 
            packetData={packetData}
            docKey="DAVS_FINAL"
            field={`page${reportPage}Summary`}
            value={dischargeSummaryText} 
            readOnly={blankMode || !packetData} 
            minHeightClass="min-h-[20rem]" 
            className="hover:bg-[#F9ECEC] focus:bg-[#F9ECEC] focus:ring-[#722F37]"
          />
        </div>

        <DoctorSignatureSection
          packetData={packetData}
          docKey="DAVS_FINAL"
          readOnly={readOnly}
          blankMode={blankMode}
          defaultProviderName={physicianName}
          defaultSignatureDate={dischargeDos}
        />
      </div>
    </div>
  );
};

