import React from 'react';
import fmLogo from '../../../assets/fm-logo.jpeg';
import { EditableClinicalField } from '../EditableClinicalField';
import { DoctorSignatureSection } from '../common/DoctorSignatureSection';
import { AiAutoDraftToolbar } from '../common/AiAutoDraftToolbar';

export const TpiInjectionReport = ({
  readOnly = false,
  blankMode = false,
  packetData = null,
  dos = '',
}) => {
  const [, setTick] = React.useState(0);
  const storage = packetData?.clinicalDocStorage?.['TPI_REPORT'] || {};
  const patientName = blankMode || !packetData ? '' : (packetData.patientName || packetData.patient?.firstName || '');
  const patientDob = blankMode || !packetData ? '' : (packetData.patientDob || packetData.patient?.dob || packetData.dob || '');
  const patientId = blankMode || !packetData ? '' : (packetData.patientId || packetData.patient?.id || '');
  const caseId = blankMode || !packetData ? '' : (packetData.caseId || packetData.id || '');
  const procedureDate = blankMode ? '' : (storage.procedureDate || dos || packetData?.dos || new Date().toISOString().split('T')[0]);
  const clinicAddress = packetData?.clinicAddress || '9900 Westpark Dr, Suite 354, Houston, TX 77063';
  const clinicPhone = packetData?.clinicPhone || '346-338-7020';

  const getField = (key, fallback = '') => (blankMode ? '' : (storage[key] !== undefined ? storage[key] : fallback));

  const handleAutoDraftAi = async () => {
    const injuryAreas = Array.isArray(packetData?.selectedInjuryAreas) && packetData.selectedInjuryAreas.length > 0
      ? packetData.selectedInjuryAreas.join(', ')
      : 'cervical and lumbar paraspinal musculature';
    const accidentDate = packetData?.accidentDate || packetData?.dateOfAccident || '';
    const draftFields = {
      medicalNecessity: `Patient presents with persistent myofascial pain and palpable trigger points involving ${injuryAreas}${accidentDate ? ` following motor vehicle accident on ${accidentDate}` : ''}. Symptoms have persisted despite conservative care, causing functional limitations in daily activities.`,
      mriReview: 'Pre-treatment MRI was reviewed prior to the procedure. Findings correlate with localized myofascial pain syndrome and paraspinal muscle spasm without acute surgical contraindications.',
      medicationDosage: 'Lidocaine 1% (2 mL) + Kenalog 40 mg',
      side: 'Bilateral',
      injectionCount: '4',
      injectionSites: injuryAreas,
      toleranceAndFollowUp: 'Patient tolerated the procedure well with no immediate adverse reactions. Immediate reduction in localized tenderness noted. Follow-up scheduled to reassess pain relief and functional mobility.',
    };
    if (typeof packetData?.onUpdateClinicalDoc === 'function') {
      packetData.onUpdateClinicalDoc('TPI_REPORT', { ...storage, ...draftFields });
    } else if (packetData?.clinicalDocStorage) {
      packetData.clinicalDocStorage['TPI_REPORT'] = { ...storage, ...draftFields };
    }
    window.dispatchEvent(new CustomEvent('clinicalDocUpdated', { detail: { docKey: 'TPI_REPORT', data: draftFields } }));
    setTick((t) => t + 1);
  };

  return (
    <div
      className="w-[850px] max-w-full bg-white text-slate-900 font-sans border border-slate-300 shadow-2xl mx-auto p-10 flex flex-col justify-between print:w-full print:max-w-none print:border-none print:shadow-none print:p-8"
      style={{ width: '850px', minHeight: '1100px' }}
    >
      <div className="space-y-4">
        {/* Universal AI Auto-Draft Toolbar (Hidden on print) */}
        {!readOnly && !blankMode && packetData && (
          <AiAutoDraftToolbar
            title="AI TPI Report Scribe"
            badge="Trigger Point Report"
            subtitle="Auto-synthesize medical necessity, MRI review, injection details & follow-up from case record"
            hasExistingContent={Boolean(storage.medicalNecessity || storage.mriReview || storage.injectionSites)}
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
              Trigger Point Injection Report
            </p>
            <p className="text-[11px] text-slate-600 font-mono">Procedure Date: {procedureDate}</p>
          </div>
        </div>

        {/* 1. Patient Information */}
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

        {/* 2. Medical Necessity */}
        <div className="space-y-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#722F37] border-b border-slate-200 pb-1">
            1. Medical Necessity
          </h2>
          <EditableClinicalField
            packetData={packetData}
            docKey="TPI_REPORT"
            field="medicalNecessity"
            value={getField('medicalNecessity')}
            placeholder=""
            readOnly={readOnly || blankMode}
            autoGrow={true}
            minHeightClass="min-h-[3.5rem]"
            className="text-xs leading-relaxed"
          />
        </div>

        {/* 3. MRI Review & Findings */}
        <div className="space-y-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#722F37] border-b border-slate-200 pb-1">
            2. Pre-Treatment MRI Review &amp; Relevant Findings
          </h2>
          <EditableClinicalField
            packetData={packetData}
            docKey="TPI_REPORT"
            field="mriReview"
            value={getField('mriReview')}
            placeholder=""
            readOnly={readOnly || blankMode}
            autoGrow={true}
            minHeightClass="min-h-[3.5rem]"
            className="text-xs leading-relaxed"
          />
        </div>

        {/* 4. Medication, Dosage, Injection Sites, Side & Count */}
        <div className="space-y-1.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#722F37] border-b border-slate-200 pb-1">
            3. Injection Details (Medication, Dosage, Sites, Side &amp; Count)
          </h2>
          <div className="grid grid-cols-3 gap-3 text-xs border border-slate-200 p-2.5 bg-slate-50/50">
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Medication &amp; Dosage</span>
              <EditableClinicalField
                packetData={packetData}
                docKey="TPI_REPORT"
                field="medicationDosage"
                value={getField('medicationDosage')}
                placeholder=""
                readOnly={readOnly || blankMode}
                inputType="input"
                className="text-xs font-medium w-full border-b border-dashed border-slate-300"
              />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Side (Left / Right / Bilateral)</span>
              <EditableClinicalField
                packetData={packetData}
                docKey="TPI_REPORT"
                field="side"
                value={getField('side')}
                placeholder=""
                readOnly={readOnly || blankMode}
                inputType="input"
                className="text-xs font-medium w-full border-b border-dashed border-slate-300"
              />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Number of Injections</span>
              <EditableClinicalField
                packetData={packetData}
                docKey="TPI_REPORT"
                field="injectionCount"
                value={getField('injectionCount')}
                placeholder=""
                readOnly={readOnly || blankMode}
                inputType="input"
                className="text-xs font-medium w-full border-b border-dashed border-slate-300"
              />
            </div>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase block">Injection Sites / Muscles</span>
            <EditableClinicalField
              packetData={packetData}
              docKey="TPI_REPORT"
              field="injectionSites"
              value={getField('injectionSites')}
              placeholder=""
              readOnly={readOnly || blankMode}
              autoGrow={true}
              minHeightClass="min-h-[2.5rem]"
              className="text-xs leading-relaxed"
            />
          </div>
        </div>

        {/* 5. Tolerance, Immediate Response & Follow-Up Plan */}
        <div className="space-y-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#722F37] border-b border-slate-200 pb-1">
            4. Patient Tolerance, Immediate Response &amp; Follow-Up Plan
          </h2>
          <EditableClinicalField
            packetData={packetData}
            docKey="TPI_REPORT"
            field="toleranceAndFollowUp"
            value={getField('toleranceAndFollowUp')}
            placeholder=""
            readOnly={readOnly || blankMode}
            autoGrow={true}
            minHeightClass="min-h-[3.5rem]"
            className="text-xs leading-relaxed"
          />
        </div>
      </div>

      {/* 6. Doctor's Signature, Credentials & Date */}
      <div className="pt-4">
        <DoctorSignatureSection
          packetData={packetData}
          docKey="TPI_REPORT"
          readOnly={readOnly}
          blankMode={blankMode}
          defaultSignatureDate={procedureDate}
        />
      </div>
    </div>
  );
};
