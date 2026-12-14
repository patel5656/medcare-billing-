// src/components/packets/tecar/TecarAssessmentForm.jsx
import React, { useState, useEffect } from 'react';
import { EditableClinicalField } from '../EditableClinicalField';
import { AiAutoDraftToolbar } from '../common/AiAutoDraftToolbar';
import { apiClinicalNoteService } from '../../../services/api/apiClinicalNoteService';
import { apiCaseService } from '../../../services/api/apiCaseService';
import { useUIStore } from '../../../store/uiStore';

const getPainScore = (packetData) => {
  if (!packetData) return null;
  const score = packetData.painScore ?? packetData.painScale ?? packetData.painCurrent ?? packetData.vasPainScale;
  if (score !== undefined && score !== null && score !== '') {
    const num = Number(score);
    return isNaN(num) ? null : num;
  }
  return null;
};

const isTissueStatusChecked = (label, packetData) => {
  if (!packetData) return false;
  const status = packetData.tissueStatus || packetData.tecarTissueStatus;
  const key = label.split(' ')[0].toLowerCase();
  if (Array.isArray(status)) {
    return status.some(s => String(s).toLowerCase().includes(key));
  }
  if (typeof status === 'string') {
    return status.toLowerCase().includes(key);
  }
  return false;
};

const TISSUE_ITEMS = [
  'Edema / Swelling',
  'Muscle Spasm / Hypertonicity',
  'Fibrotic Tissue / Adhesions',
  'Localized Inflammation',
  'Trigger Points',
  'Ischemia / Poor Perfusion'
];

export const TecarAssessmentForm = ({ readOnly = false, blankMode = false, packetData = null, serviceLines = [] }) => {
  const [, setLocalVersion] = useState(0);
  const { addToast } = useUIStore ? useUIStore() : { addToast: () => {} };
  const storage = packetData?.clinicalDocStorage?.['TECAR_ASSESSMENT'] || {};
  const patientNameVal = blankMode || !packetData ? '' : (packetData.patientName || '');
  const evalDateVal = blankMode || !packetData ? '' : (packetData.initialDate || packetData.evalDate || packetData.assessmentDate || '');
  const signatureDateVal = blankMode || !packetData ? '' : (packetData.signatureDate || packetData.signedAt || packetData.dischargeDate || '');
  const providerNameVal = blankMode || !packetData ? '' : (packetData.referringProviderName || packetData.providerName || packetData.attendingProviderName || '');

  const defaultPainScore = blankMode ? null : getPainScore(packetData);
  const [selectedPainScore, setSelectedPainScore] = useState(storage.painScore !== undefined ? storage.painScore : defaultPainScore);

  const [tissueStatusState, setTissueStatusState] = useState(() => {
    const overrides = storage.tissueStatusOverrides || {};
    const init = {};
    TISSUE_ITEMS.forEach(item => {
      init[item] = overrides[item] !== undefined ? overrides[item] : isTissueStatusChecked(item, packetData);
    });
    return init;
  });

  useEffect(() => {
    const overrides = storage.tissueStatusOverrides || {};
    const updated = {};
    TISSUE_ITEMS.forEach(item => {
      updated[item] = overrides[item] !== undefined ? overrides[item] : isTissueStatusChecked(item, packetData);
    });
    setTissueStatusState(updated);
    if (storage.painScore !== undefined) {
      setSelectedPainScore(storage.painScore);
    } else {
      setSelectedPainScore(defaultPainScore);
    }
  }, [packetData?.id, JSON.stringify(storage.tissueStatusOverrides), storage.painScore]);

  const toggleTissueStatus = async (item) => {
    if (readOnly || blankMode) return;
    const nextVal = !tissueStatusState[item];
    const updated = { ...tissueStatusState, [item]: nextVal };
    setTissueStatusState(updated);

    if (!packetData?.id) return;
    try {
      const currentStorage = packetData.clinicalDocStorage || {};
      const docNamespace = currentStorage['TECAR_ASSESSMENT'] || {};
      const currentOverrides = docNamespace.tissueStatusOverrides || {};
      const updatedOverrides = { ...currentOverrides, [item]: nextVal };
      const updatedDoc = { ...docNamespace, tissueStatusOverrides: updatedOverrides };
      const updatedStorage = { ...currentStorage, ['TECAR_ASSESSMENT']: updatedDoc };
      await apiCaseService.updateCase(packetData.id, { clinicalDocStorage: updatedStorage });
      packetData.clinicalDocStorage = updatedStorage;
    } catch (err) {
      console.error('Failed to update tissue status', err);
    }
  };

  const handleSelectPainScore = async (n) => {
    if (readOnly || blankMode) return;
    const nextScore = selectedPainScore === n ? null : n;
    setSelectedPainScore(nextScore);

    if (!packetData?.id) return;
    try {
      const currentStorage = packetData.clinicalDocStorage || {};
      const docNamespace = currentStorage['TECAR_ASSESSMENT'] || {};
      const updatedDoc = { ...docNamespace, painScore: nextScore };
      const updatedStorage = { ...currentStorage, ['TECAR_ASSESSMENT']: updatedDoc };
      await apiCaseService.updateCase(packetData.id, { clinicalDocStorage: updatedStorage });
      packetData.clinicalDocStorage = updatedStorage;
    } catch (err) {
      console.error('Failed to update pain score', err);
    }
  };

  const painScore = blankMode ? null : selectedPainScore;
  const painLocationQualityText = blankMode || !packetData ? '' : (storage.painLocationQuality || packetData.painLocationQuality || packetData.painLocation || packetData.painDescription || '');
  const palpationRomText = blankMode || !packetData ? '' : (storage.palpationRom || packetData.palpationRom || packetData.palpationFindings || packetData.romFindings || packetData.physicalExam?.rom || '');
  const treatmentPlanText = blankMode || !packetData ? '' : (storage.treatmentPlan || packetData.tecarTreatmentPlan || packetData.treatmentPlan || packetData.plan || '');

  const handleAutoDraftAi = async () => {
    if (!packetData || !packetData.id) return;
    const inputData = {
      patientName: patientNameVal,
      dos: evalDateVal || new Date().toLocaleDateString(),
      accidentDate: packetData.accidentDate || '',
      accidentType: packetData.accidentType || 'Motor Vehicle Collision',
      complaints: packetData.chiefComplaint || packetData.painDescription || 'Musculoskeletal pain and tissue restriction',
      painLocations: packetData.selectedInjuryAreas || packetData.injuryBodyParts || 'Cervical Spine, Lumbar Spine',
      diagnosisCodes: packetData.diagnosisCodes || ['M54.50', 'M54.2'],
      compiledDocumentation: `FM TECAR THERAPY ASSESSMENT (Capacitive & Resistive Energy Transfer).
Patient: ${patientNameVal}. Eval Date: ${evalDateVal || 'Current'}.
Pain Score: ${painScore !== null ? painScore : 'Not recorded'}/10.`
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

    const newAssessment = {
      ...(packetData.clinicalDocStorage?.TECAR_ASSESSMENT || {}),
      painLocationQuality: parsed.chiefComplaint || 'Localized aching and myofascial tightness in affected cervical/lumbar musculature, aggravated by movement.',
      palpationRom: parsed.objectiveFindings || 'Palpation reveals hypertonicity, localized edema, and myofascial trigger points with restricted active range of motion.',
      treatmentPlan: parsed.treatmentPlan || 'Initiate Capacitive (CET) and Resistive (RET) TECAR therapy targeting deep and superficial tissue layers to reduce spasm and improve perfusion.'
    };

    const currentStorage = packetData.clinicalDocStorage || {};
    const updatedStorage = { ...currentStorage, TECAR_ASSESSMENT: newAssessment };
    await apiCaseService.updateCase(packetData.id, { clinicalDocStorage: updatedStorage });
    packetData.clinicalDocStorage = updatedStorage;
    if (addToast) addToast('AI TECAR Assessment generated successfully!', 'success');
    setLocalVersion(v => v + 1);
  };

  return (
    <div className="w-[850px] max-w-full relative bg-white text-slate-900 font-sans shadow-2xl mx-auto border border-slate-300 p-8 space-y-6 flex flex-col print:w-full print:max-w-none print:h-auto print:min-h-0 print:p-0 print:m-0 print:border-none print:shadow-none" style={{ width: '850px', minHeight: '1100px' }}>
      {!readOnly && !blankMode && packetData && (
        <AiAutoDraftToolbar
          title="AI TECAR Assessment Scribe"
          badge="Clinical Eval"
          subtitle="Auto-synthesize subjective complaints, palpation/ROM & TECAR treatment plan"
          hasExistingContent={Boolean(storage.painLocationQuality || storage.palpationRom || storage.treatmentPlan)}
          readOnly={readOnly || blankMode}
          onDraft={handleAutoDraftAi}
        />
      )}
      {/* Header */}
      <div className="border-b-2 border-[#722F37] pb-4 mb-6 text-center">
        <h1 className="text-2xl font-black uppercase text-slate-900 tracking-tight" style={{ fontFamily: 'serif' }}>FM TECAR THERAPY ASSESSMENT</h1>
        <p className="text-xs font-bold text-slate-600 mt-1">CLINICAL EVALUATION &amp; TISSUE STATUS</p>
      </div>

      {/* Patient Info */}
      <div className="grid grid-cols-2 gap-4 text-xs font-mono mb-6">
        <div className="flex border-b border-slate-300 pb-1">
          <span className="font-bold w-24">Patient Name:</span>
          <span className="flex-1 text-slate-700">{patientNameVal}&nbsp;</span>
        </div>
        <div className="flex border-b border-slate-300 pb-1">
          <span className="font-bold w-24">Date of Eval:</span>
          <span className="flex-1 text-slate-700">{evalDateVal}&nbsp;</span>
        </div>
      </div>

      {/* Subjective */}
      <div className="mb-6">
        <h2 className="text-sm font-bold bg-slate-100 p-2 border border-slate-300 mb-3 uppercase">1. Subjective Findings</h2>
        <div className="space-y-4 text-xs font-mono px-2">
          <div className="flex items-center gap-4">
            <span className="font-bold">VAS Pain Scale (0-10):</span>
            <div className="flex gap-2">
              {[0,1,2,3,4,5,6,7,8,9,10].map(n => (
                <div 
                  key={n} 
                  onClick={() => handleSelectPainScore(n)}
                  className={`w-6 h-6 border flex items-center justify-center transition select-none ${!readOnly && !blankMode ? 'cursor-pointer hover:border-rose-400' : ''} ${painScore === n ? 'bg-[#F9ECEC] border-rose-500 font-bold text-slate-900' : 'border-slate-300 text-slate-400'}`}
                >
                  {n}
                </div>
              ))}
            </div>
          </div>
          <div>
            <span className="font-bold block mb-1">Pain Location &amp; Quality:</span>
            <EditableClinicalField 
              packetData={packetData}
              docKey="TECAR_ASSESSMENT"
              field="painLocationQuality"
              value={painLocationQualityText} 
              readOnly={readOnly || blankMode || !packetData}
              minHeightClass="min-h-[60px]"
              className="border border-slate-300 p-2 text-slate-700 bg-slate-50 focus:ring-[#722F37]"
            />
          </div>
        </div>
      </div>

      {/* Objective */}
      <div className="mb-6">
        <h2 className="text-sm font-bold bg-slate-100 p-2 border border-slate-300 mb-3 uppercase">2. Objective Assessment</h2>
        <div className="space-y-4 text-xs font-mono px-2">
          <div>
            <span className="font-bold block mb-2">Tissue Status Checklist:</span>
            <div className="grid grid-cols-3 gap-2 border border-slate-300 p-3 bg-slate-50">
              {TISSUE_ITEMS.map((item) => {
                const checked = !blankMode && Boolean(tissueStatusState[item]);
                return (
                  <div 
                    key={item} 
                    onClick={() => toggleTissueStatus(item)}
                    className={`flex items-center gap-2 select-none ${readOnly || blankMode ? 'cursor-default' : 'cursor-pointer hover:opacity-80'}`}
                  >
                    <div className="w-4 h-4 border border-slate-400 rounded bg-white flex items-center justify-center text-xs font-bold text-slate-900 flex-shrink-0 leading-none">
                      {checked ? '✓' : ''}
                    </div>
                    <span className="text-[11px] text-slate-800">{item}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div>
            <span className="font-bold block mb-1">Palpation &amp; ROM Findings:</span>
            <EditableClinicalField 
              packetData={packetData}
              docKey="TECAR_ASSESSMENT"
              field="palpationRom"
              value={palpationRomText} 
              readOnly={readOnly || blankMode || !packetData}
              minHeightClass="min-h-[60px]"
              className="border border-slate-300 p-2 text-slate-700 bg-slate-50 focus:ring-[#722F37]"
            />
          </div>
        </div>
      </div>

      {/* Plan */}
      <div className="mb-6">
        <h2 className="text-sm font-bold bg-slate-100 p-2 border border-slate-300 mb-3 uppercase">3. Plan of Care</h2>
        <div className="text-xs font-mono px-2">
          <span className="font-bold block mb-1">TECAR Protocol &amp; Frequency:</span>
          <EditableClinicalField 
            packetData={packetData}
            docKey="TECAR_ASSESSMENT"
            field="treatmentPlan"
            value={treatmentPlanText} 
            readOnly={readOnly || blankMode || !packetData}
            minHeightClass="min-h-[60px]"
            className="border border-slate-300 p-2 text-slate-700 bg-slate-50 focus:ring-[#722F37]"
          />
        </div>
      </div>

      {/* Signature */}
      <div className="border-t border-slate-300 pt-4 font-mono text-xs mt-auto">
        <div className="flex justify-between items-end">
          <div>
            <p className="font-bold text-slate-900">Evaluated By: <span className="underline ml-1">{providerNameVal}</span></p>
            <p className="text-[10px] text-slate-500 mt-1">TECAR Therapy Center</p>
          </div>
          <div className="text-right">
            <p className="font-bold text-slate-900">Date: <span className="underline ml-1">{signatureDateVal}</span></p>
          </div>
        </div>
      </div>
    </div>
  );
};
