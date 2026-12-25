// src/components/packets/common/BillingCoverPage.jsx
import React from 'react';
import fmLogo from '../../../assets/fm-logo.jpeg';
import { formatCurrency } from '../../../utils/billingCalculations';
import { useSettings } from '../../../utils/settingsCache';
import { INITIAL_PROVIDER_CONFIGS } from '../../../constants/providerConfigs';

const SERVICE_TITLE_MAP = {
  'prov-anik': 'LASER THERAPY',
  'prov-counselor': 'PSYCHOLOGICAL SERVICES',
  'prov-josmic': 'MD CONSULTATION',
  'prov-davs': 'SHOCKWAVE THERAPY',
  'prov-tecar': 'SHOCKWAVE THERAPY',
  'prov-tpi': 'SHOCKWAVE THERAPY',
  'prov-shockwave': 'SHOCKWAVE THERAPY',
};

export const BillingCoverPage = ({
  bill = null,
  selectedCase = null,
  providerId = null,
  manifest = null,
  mdConsultRows = [],
}) => {
  const settings = useSettings();

  const pid = manifest?.providerId || providerId || bill?.providerId || selectedCase?.providerId || '';
  const key = pid ? String(pid).replace('prov-', '') : '';
  const cfg = (key && INITIAL_PROVIDER_CONFIGS[key]) || {};

  // Determine service title
  const serviceTitle =
    SERVICE_TITLE_MAP[pid] ||
    (bill?.serviceType || bill?.providerName || manifest?.providerName || cfg?.name || 'CLINICAL SERVICES').toUpperCase();

  // Clinic details (preferring existing config / settings)
  const clinicName = settings?.practiceName || 'FM HEALTH & WELLNESS CENTER';
  const cfgAddr = cfg?.address
    ? `${cfg.address.street}, ${cfg.address.city}, ${cfg.address.state} ${cfg.address.zipCode}`
    : '';
  const clinicAddress =
    bill?.providerAddress ||
    bill?.provider?.address ||
    cfgAddr ||
    settings?.address ||
    '9950 Westpark Dr, Suite 354, Houston, TX 77063';
  const clinicPhone =
    bill?.providerPhone ||
    bill?.provider?.phone ||
    cfg?.contact?.phone ||
    settings?.phone ||
    '346-338-7020';

  // Patient details
  const pt = selectedCase?.patient || bill?.patient || {};
  const patientName =
    bill?.patientName ||
    selectedCase?.patientName ||
    (pt.firstName ? `${pt.firstName || ''} ${pt.lastName || ''}`.trim() : '') ||
    pt.name ||
    'N/A';

  const patientId =
    bill?.patientSystemId ||
    pt.patientId ||
    selectedCase?.patient?.patientId ||
    selectedCase?.patientId ||
    selectedCase?.caseId ||
    bill?.caseId ||
    'N/A';

  // Insurance / Billed To
  const insuranceName =
    bill?.insuranceCompany ||
    pt.primaryInsuranceCompany ||
    selectedCase?.primaryInsuranceCompany ||
    '';
  const billedTo =
    bill?.billToName ||
    insuranceName ||
    (selectedCase?.attorneyName ? `${selectedCase.attorneyName}` : '') ||
    'NO INSURANCE';

  // Service Dates
  const rawLines = bill?.serviceLines || bill?.lineItems || bill?.items || [];
  const dates = rawLines
    .map((item) => item.dos || item.serviceDate || item.date)
    .filter(Boolean)
    .sort();
  const serviceDates =
    bill?.serviceDates ||
    (dates.length > 1
      ? `${dates[0]} - ${dates[dates.length - 1]}`
      : dates.length === 1
      ? dates[0]
      : bill?.accidentDate || selectedCase?.accidentDate || 'N/A');

  // Statement Number
  const statementNo =
    bill?.statementNo ||
    bill?.statementNumber ||
    bill?.billNumber ||
    bill?.id ||
    selectedCase?.caseId ||
    'N/A';

  // Total Balance (reuse MD Consultation rows when present, otherwise bill totals)
  const mdRowsBalance =
    Array.isArray(mdConsultRows) && mdConsultRows.length > 0
      ? mdConsultRows.reduce((sum, r) => {
          const bal =
            r.lineBalance !== undefined
              ? Number(r.lineBalance)
              : r.balance !== undefined
              ? Number(r.balance)
              : Number(r.charge || 0) -
                Number(r.insPay || r.payments?.insurance || 0) -
                Number(r.patPay || r.payments?.patient || 0) -
                Number(r.adjustments || 0);
          return sum + (Number.isFinite(bal) ? bal : 0);
        }, 0)
      : null;

  const totalBalance =
    mdRowsBalance !== null
      ? mdRowsBalance
      : bill?.currentBalanceDue ??
        bill?.totalBalance ??
        bill?.totals?.balanceDue ??
        bill?.totalCharges ??
        0;

  return (
    <div
      className="bg-white text-slate-900 shadow-lg mx-auto flex flex-col justify-between print:shadow-none"
      style={{
        width: '816px',
        minHeight: '1056px',
        padding: '0',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Top Clinic Header */}
      <div>
        <div
          className="px-10 py-7 flex items-center justify-between text-white"
          style={{ backgroundColor: '#722F37' }}
        >
          <div className="flex items-center gap-4">
            <img
              src={fmLogo}
              alt="FM Health & Wellness Center"
              className="h-16 w-16 object-contain rounded-lg bg-white p-1"
            />
            <div>
              <h1 className="text-2xl font-extrabold tracking-wide uppercase">
                {clinicName}
              </h1>
              <p className="text-xs text-rose-100 mt-1">{clinicAddress}</p>
              <p className="text-xs text-rose-100">TEL: {clinicPhone}</p>
            </div>
          </div>
          <div className="text-right text-xs text-rose-100 uppercase tracking-widest font-semibold">
            Official Billing Cover
          </div>
        </div>

        {/* Service Title */}
        <div className="px-10 pt-14 pb-8 text-center">
          <h2 className="text-3xl font-black tracking-wide text-slate-900 uppercase">
            {serviceTitle}
          </h2>
          <p
            className="text-lg font-bold tracking-widest uppercase mt-2"
            style={{ color: '#722F37' }}
          >
            BILLING STATEMENT
          </p>
          <div
            className="w-28 h-1 mx-auto mt-4 rounded-full"
            style={{ backgroundColor: '#722F37' }}
          />
        </div>

        {/* Billing Statement Information Card */}
        <div className="px-10">
          <div className="border-2 border-slate-200 rounded-2xl p-8 bg-slate-50/60 space-y-8">
            <div className="grid grid-cols-2 gap-8 border-b border-slate-200 pb-6">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#722F37] mb-1">
                  PATIENT
                </p>
                <p className="text-xl font-bold text-slate-900">{patientName}</p>
                <p className="text-xs text-slate-500 mt-1">
                  Patient ID: <span className="font-semibold text-slate-700">{patientId}</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#722F37] mb-1">
                  BILLED TO
                </p>
                <p className="text-xl font-bold text-slate-900">{billedTo}</p>
                {insuranceName && billedTo !== insuranceName && (
                  <p className="text-xs text-slate-500 mt-1">
                    Insurance: <span className="font-semibold text-slate-700">{insuranceName}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#722F37] mb-1">
                  SERVICE DATES
                </p>
                <p className="text-base font-bold text-slate-900">{serviceDates}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#722F37] mb-1">
                  STATEMENT NO.
                </p>
                <p className="text-base font-bold text-slate-900">{statementNo}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#722F37] mb-1">
                  TOTAL BALANCE
                </p>
                <p className="text-2xl font-black text-slate-900">
                  {formatCurrency(totalBalance)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-10 py-8 border-t border-slate-200 text-center text-xs text-slate-500">
        <p className="font-semibold text-slate-700">{clinicName}</p>
        <p className="mt-1">
          {clinicAddress} • Tel: {clinicPhone}
        </p>
        <p className="mt-2 text-[11px] text-slate-400">
          Please refer to the following pages for itemized billing details and supporting clinical documentation.
        </p>
      </div>
    </div>
  );
};
