import React from 'react';
import { EditableClinicalField } from '../EditableClinicalField';

/**
 * Reusable Doctor Manual Signature Section for the last page of clinical packets.
 * Matches the Trigger Point Injection (TPI) signature section layout and styling.
 * Persists independently per docKey via packetData.clinicalDocStorage[docKey].
 */
export const DoctorSignatureSection = ({
  packetData = null,
  docKey,
  readOnly = false,
  blankMode = false,
  defaultProviderName = '',
  defaultSignatureDate = '',
}) => {
  const storage = packetData?.clinicalDocStorage?.[docKey] || {};

  const savedName =
    storage.providerName && !storage.providerName.startsWith('data:image')
      ? storage.providerName
      : defaultProviderName;
  const providerName = blankMode ? '' : savedName;

  const savedSig =
    storage.providerSignature ||
    (storage.providerName && storage.providerName.startsWith('data:image')
      ? storage.providerName
      : '');
  const providerSigValue = blankMode ? '' : savedSig;
  const isSigned = Boolean(providerSigValue && providerSigValue.startsWith('data:image'));

  const signatureDate = blankMode
    ? ''
    : storage.signatureDate !== undefined
    ? storage.signatureDate
    : defaultSignatureDate;

  return (
    <div className="border-t border-slate-300 pt-4 text-xs font-mono flex justify-between items-end">
      <div>
        <div className="border-b border-slate-400 pb-1 mb-1 min-h-[50px] flex flex-col justify-end w-64">
          <EditableClinicalField
            packetData={packetData}
            docKey={docKey}
            field="providerSignature"
            value={providerSigValue}
            placeholder="Click to Sign"
            readOnly={readOnly || blankMode}
            inputType="signature"
            className="h-8 max-w-[240px]"
          />
          <EditableClinicalField
            packetData={packetData}
            docKey={docKey}
            field="providerName"
            value={providerName}
            placeholder="Operating Provider Name"
            readOnly={readOnly || blankMode}
            inputType="input"
            className="w-full font-mono text-xs text-slate-900 font-bold bg-transparent hover:bg-slate-200/50 focus:bg-white rounded px-1 outline-none mt-0.5"
          />
        </div>
        <div className="flex items-center gap-2">
          <p className="text-slate-600">Operating Provider Signature</p>
          {isSigned && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase tracking-wider">
              SIGNED / APPROVED
            </span>
          )}
        </div>
      </div>
      <div>
        <div className="border-b border-slate-400 pb-1 mb-1 min-h-[50px] flex flex-col justify-end w-40">
          <EditableClinicalField
            packetData={packetData}
            docKey={docKey}
            field="signatureDate"
            value={signatureDate}
            placeholder="YYYY-MM-DD"
            readOnly={readOnly || blankMode}
            inputType="input"
            className="w-full font-mono text-xs text-slate-900 bg-transparent hover:bg-slate-200/50 focus:bg-white rounded px-1 outline-none"
          />
        </div>
        <p className="text-slate-600">Date</p>
      </div>
    </div>
  );
};
