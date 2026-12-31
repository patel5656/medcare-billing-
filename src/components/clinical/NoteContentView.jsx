import React from 'react';
import { stripApptMetadata } from '../../utils/stripApptMetadata';

// Internal ids and flags: not part of the clinical record a reader needs
const HIDDEN = new Set(['appointmentId', 'patientId', 'caseId', 'providerId', 'isSigned', 'isApproved', 'aiModelUsed', 'aiGeneratedAt']);

const LABELS = {
  cptCode: 'CPT Code', counselorName: 'Counselor', counselorNpi: 'Counselor NPI', sessionType: 'Session Type',
  diagnosisCodes: 'Diagnosis Codes', customDiagnosis: 'Other Diagnosis', mse: 'Mental Status Exam',
  fullNoteText: 'Full Note', aiGeneratedDraft: 'AI Draft', hpiText: 'History of Present Illness'
};

const toLabel = (key) => LABELS[key]
  || key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const clean = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return stripApptMetadata(value);
  if (Array.isArray(value)) {
    return value.map((v) => (typeof v === 'object' && v ? Object.values(v).filter(Boolean).join(' - ') : clean(v)))
      .filter(Boolean).join(', ');
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value).map(([k, v]) => [k, clean(v)]).filter(([, v]) => v !== '');
    return entries.length ? entries : '';
  }
  return String(value);
};

const WRAP = 'whitespace-pre-wrap break-words [overflow-wrap:anywhere]';

const Value = ({ value }) => Array.isArray(value) ? (
  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
    {value.map(([k, v]) => (
      <div key={k} className="min-w-0">
        <dt className="text-[10px] font-bold text-slate-500">{toLabel(k)}</dt>
        <dd className={`text-slate-800 font-medium ${WRAP}`}><Value value={v} /></dd>
      </div>
    ))}
  </dl>
) : value;

export const NoteContentView = ({ content }) => {
  if (typeof content === 'string') {
    return <p className={`text-xs text-slate-700 leading-relaxed ${WRAP}`}>{stripApptMetadata(content)}</p>;
  }

  const fields = Object.entries(content || {})
    .filter(([key]) => !HIDDEN.has(key))
    .map(([key, val]) => [key, clean(val)])
    .filter(([key, val]) => val !== '' && !(key === 'aiGeneratedDraft' && val === stripApptMetadata(content.fullNoteText)));

  if (!fields.length) return <p className="text-xs text-slate-500">No clinical content has been documented.</p>;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
      {fields.map(([key, val]) => {
        const wide = Array.isArray(val) || val.length > 60 || val.includes('\n');
        return (
          <div key={key} className={`min-w-0 p-3.5 bg-slate-50/70 rounded-xl border border-slate-200 ${wide ? 'sm:col-span-2' : ''}`}>
            <span className="font-bold text-teal-800 uppercase tracking-wider text-[10px] block mb-1">{toLabel(key)}</span>
            <div className={`text-slate-800 font-medium leading-relaxed ${WRAP}`}><Value value={val} /></div>
          </div>
        );
      })}
    </div>
  );
};
