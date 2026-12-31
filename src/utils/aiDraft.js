import { apiClinicalNoteService } from '../services/api/apiClinicalNoteService';
import { apiCaseService } from '../services/api/apiCaseService';
import { useUIStore } from '../store/uiStore';
import { parseDoctorNoteDraft } from './parseDoctorNoteDraft';

const NOT_DOCUMENTED = 'Information not documented in selected records.';

/** Case facts and real records only. No defaults: a missing value stays empty. */
export const buildDraftInput = (packetData, { exclude = [], extra = {} } = {}) => {
  const records = Object.fromEntries(
    Object.entries(packetData.clinicalDocStorage || {})
      .filter(([key]) => !key.startsWith('AI_DOCTORS_NOTE') && !exclude.includes(key))
  );
  (packetData.clinicalNotes || []).forEach((note, i) => {
    records[`CLINICAL_NOTE_${i + 1}`] = note;
  });
  return {
    patientName: packetData.patientName ||
      `${packetData.patient?.firstName || ''} ${packetData.patient?.lastName || ''}`.trim(),
    accidentDate: packetData.accidentDate || '',
    accidentType: packetData.accidentType || '',
    complaints: packetData.chiefComplaint || packetData.painDescription || packetData.mechanismOfInjury || '',
    painLocations: packetData.selectedInjuryAreas || packetData.injuryBodyParts || '',
    diagnosisCodes: packetData.diagnosisCodes || [],
    ...extra,
    context: records
  };
};

const hasValue = (v) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== '' && v !== NOT_DOCUMENTED);

/** Drops everything the records did not document */
export const filled = (fields) => Object.fromEntries(Object.entries(fields).filter(([, v]) => hasValue(v)));

/**
 * Generates a draft, saves only documented fields and reports the result.
 * map(draft) turns the AI keys into the form's fields. Returns the saved fields, or null.
 */
export const runDraft = async ({ packetData, type, docKey, exclude = [], extra, map = (d) => d }) => {
  const { addToast } = useUIStore.getState();
  const id = packetData?.id || packetData?._id;
  if (!id) return null;

  try {
    const input = buildDraftInput(packetData, { exclude: [docKey, ...exclude], extra });
    const res = await apiClinicalNoteService.generateAiDraft(type, input);
    const fields = filled(map(parseDoctorNoteDraft(res)));
    if (Object.keys(fields).length === 0) {
      addToast('The records do not document anything for this form. Nothing was filled.', 'warning');
      return null;
    }

    await apiCaseService.updateCase(id, { clinicalDocStorage: { [docKey]: fields } });
    const storage = packetData.clinicalDocStorage || {};
    packetData.clinicalDocStorage = { ...storage, [docKey]: { ...(storage[docKey] || {}), ...fields } };

    addToast(res.warning || 'Draft created from documented records. Please review it.', res.warning ? 'warning' : 'success');
    return fields;
  } catch (err) {
    console.error(`Failed to draft ${docKey}:`, err);
    addToast(err.message || 'Failed to generate AI draft', 'error');
    return null;
  }
};
