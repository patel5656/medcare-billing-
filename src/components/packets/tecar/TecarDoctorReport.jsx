import React from 'react';
import fmLogo from '../../../assets/fm-logo.jpeg';
import { EditableClinicalField } from '../EditableClinicalField';
import { DoctorSignatureSection } from '../common/DoctorSignatureSection';
import { AiAutoDraftToolbar } from '../common/AiAutoDraftToolbar';

export const TecarDoctorReport = ({
  readOnly = false,
  blankMode = false,
  packetData = null,
  dos = '',
}) => {
  const [, setTick] = React.useState(0);
  const storage = packetData?.clinicalDocStorage?.['TECAR_REPORT'] || {};
  const patientName = blankMode || !packetData ? '' : (packetData.patientName || packetData.patient?.firstName || '');
  const patientDob = blankMode || !packetData ? '' : (packetData.patientDob || packetData.patient?.dob || packetData.dob || '');
  const patientId = blankMode || !packetData ? '' : (packetData.patientId || packetData.patient?.id || '');
  const caseId = blankMode || !packetData ? '' : (packetData.caseId || packetData.id || '');
  const reportDate = blankMode ? '' : (storage.reportDate || dos || packetData?.dos || new Date().toISOString().split('T')[0]);
  const clinicAddress = packetData?.clinicAddress || '9900 Westpark Dr, Suite 354, Houston, TX 77063';
  const clinicPhone = packetData?.clinicPhone || '346-338-7020';

  const getField = (key, fallback = '') => (blankMode ? '' : (storage[key] !== undefined ? storage[key] : fallback));

  const handleAutoDraftAi = async () => {
    const injuryAreas = Array.isArray(packetData?.selectedInjuryAreas) && packetData.selectedInjuryAreas.length > 0
      ? packetData.selectedInjuryAreas.join(', ')
      : 'cervical and lumbar paraspinal regions';
    const accidentDate = packetData?.accidentDate || packetData?.dateOfAccident || '';
    const draftFields = {
      reasonAndSymptoms: `Patient presents for evaluation and TECAR therapy targeting ${injuryAreas}${accidentDate ? ` following motor vehicle accident on ${accidentDate}` : ''}. Patient reports persistent localized pain, stiffness, and restricted range of motion.`,
      examFindings: `Physical examination reveals localized tenderness, paraspinal muscle guarding, and decreased active range of motion in ${injuryAreas}.`,
      reasonForTecar: `TECAR (Capacitive and Resistive Energy Transfer) therapy is medically indicated to deliver deep-tissue thermal and non-thermal biostimulation, reduce myofascial inflammation, accelerate tissue repair, and restore joint mobility.`,
      treatmentPlan: `Initiate structured course of TECAR therapy targeting ${injuryAreas} (2-3 sessions per week), monitoring pain reduction, range of motion, and functional tolerance at each visit.`,
    };
    if (typeof packetData?.onUpdateClinicalDoc === 'function') {
      packetData.onUpdateClinicalDoc('TECAR_REPORT', { ...storage, ...draftFields });
    } else if (packetData?.clinicalDocStorage) {
      packetData.clinicalDocStorage['TECAR_REPORT'] = { ...storage, ...draftFields };
    }
    window.dispatchEvent(new CustomEvent('clinicalDocUpdated', { detail: { docKey: 'TECAR_REPORT', data: draftFields } }));
    setTick((t) => t + 1);
  };

  return (
    <div
      className="w-[850px] max-w-full bg-white text-slate-900 font-sans border border-slate-300 shadow-2xl mx-auto p-10 flex flex-col justify-between print:w-full print:max-w-none print:border-none print:shadow-none print:p-8"
      style={{ width: '850px', minHeight: '1100px' }}
    >
      <div className="space-y-4">
        {!readOnly && !blankMode && packetData && (
          <AiAutoDraftToolbar
            title="AI TECAR Report Scribe"
            badge="Doctor's Report"
            subtitle="Auto-synthesize symptoms, exam findings, TECAR rationale & treatment plan from case record"
            hasExistingContent={Boolean(storage.reasonAndSymptoms || storage.examFindings || storage.treatmentPlan)}
            readOnly={readOnly || blankMode}
            onDraft={handleAutoDraftAi}
          />
        )}

        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#722F37] pb-3">
          <div className="flex items-center gap-3">
            <img src={fmLogo} alt="FM Health and Wellness Center" className="h-12 w-12 object-contain" />
            <div>
              <h1 className="text-lg font-black text-slate-900 uppercase tracking-wide">
                FM HEALTH &amp; WELLNESS CENTER
              </h1>
              <p className="text-[11px] text-slate-600">{clinicAddress} | TEL: {clinicPhone}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-black text-[#722F37] uppercase tracking-wider">
              TECAR Therapy Doctor&apos;s Report
            </p>
            <p className="text-[11px] text-slate-600 font-mono">Date: {reportDate}</p>
          </div>
        </div>

        {/* Patient Info */}
        <div className="bg-slate-50 border border-slate-300 p-3 grid grid-cols-4 gap-3 text-xs">
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase block">Patient Name</span>
            <span className="font-bold text-slate-900">{patientName}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase block">Date of Birth</span>
            <span className="font-mono text-slate-900">{patientDob}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase block">Patient ID</span>
            <span className="font-mono text-slate-900">{patientId}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase block">Case ID</span>
            <span className="font-mono text-slate-900">{caseId}</span>
          </div>
        </div>

        <div className="space-y-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#722F37] border-b border-slate-200 pb-1">
            1. Reason for Visit &amp; Symptoms
          </h2>
          <EditableClinicalField
            packetData={packetData}
            docKey="TECAR_REPORT"
            field="reasonAndSymptoms"
            value={getField('reasonAndSymptoms')}
            placeholder=""
            readOnly={readOnly || blankMode}
            autoGrow={true}
            minHeightClass="min-h-[4rem]"
            className="text-xs leading-relaxed"
          />
        </div>

        <div className="space-y-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#722F37] border-b border-slate-200 pb-1">
            2. Examination Findings
          </h2>
          <EditableClinicalField
            packetData={packetData}
            docKey="TECAR_REPORT"
            field="examFindings"
            value={getField('examFindings')}
            placeholder=""
            readOnly={readOnly || blankMode}
            autoGrow={true}
            minHeightClass="min-h-[4rem]"
            className="text-xs leading-relaxed"
          />
        </div>

        <div className="space-y-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#722F37] border-b border-slate-200 pb-1">
            3. Medical Necessity &amp; Reason for TECAR Therapy
          </h2>
          <EditableClinicalField
            packetData={packetData}
            docKey="TECAR_REPORT"
            field="reasonForTecar"
            value={getField('reasonForTecar')}
            placeholder=""
            readOnly={readOnly || blankMode}
            autoGrow={true}
            minHeightClass="min-h-[4rem]"
            className="text-xs leading-relaxed"
          />
        </div>

        <div className="space-y-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#722F37] border-b border-slate-200 pb-1">
            4. Treatment Plan
          </h2>
          <EditableClinicalField
            packetData={packetData}
            docKey="TECAR_REPORT"
            field="treatmentPlan"
            value={getField('treatmentPlan')}
            placeholder=""
            readOnly={readOnly || blankMode}
            autoGrow={true}
            minHeightClass="min-h-[4rem]"
            className="text-xs leading-relaxed"
          />
        </div>
      </div>

      <div className="pt-4">
        <DoctorSignatureSection
          packetData={packetData}
          docKey="TECAR_REPORT"
          readOnly={readOnly}
          blankMode={blankMode}
          defaultSignatureDate={reportDate}
        />
      </div>
    </div>
  );
};
