// src/utils/billingCalculations.js
import { getCachedSettings } from './settingsCache';

export const calculateLineTotal = (item) => {
  const charge = Number(item?.charge) || 0;
  const units = Math.max(1, parseInt(item?.units, 10) || 1);
  return Number((Math.round(charge * units * 100) / 100).toFixed(2));
};

export const calculateLineItemBalance = (item) => {
  const lineTotalCents = Math.round(calculateLineTotal(item) * 100);
  const insPayCents = Math.round((Number(item?.insurancePayment ?? item?.payments?.insurance) || 0) * 100);
  const patPayCents = Math.round((Number(item?.patientPayment ?? item?.payments?.patient) || 0) * 100);
  const othPayCents = Math.round((Number(item?.otherPayment ?? item?.payments?.other) || 0) * 100);
  const adjCents = Math.round((Number(item?.adjustment ?? item?.adjustments) || 0) * 100);

  const balanceCents = Math.max(0, lineTotalCents - (insPayCents + patPayCents + othPayCents + adjCents));
  return Number((balanceCents / 100).toFixed(2));
};

export const calculateBillLedgerTotals = (serviceLines = []) => {
  let totalChargesCents = 0;
  let totalInsurancePaymentsCents = 0;
  let totalPatientPaymentsCents = 0;
  let totalOtherPaymentsCents = 0;
  let totalAdjustmentsCents = 0;

  serviceLines.forEach(line => {
    if (line.status !== 'VOIDED') {
      const units = Math.max(1, parseInt(line?.units, 10) || 1);
      const unitCharge = Number(line?.charge) || 0;
      totalChargesCents += Math.round(unitCharge * units * 100);
      totalInsurancePaymentsCents += Math.round((Number(line?.insurancePayment ?? line?.payments?.insurance) || 0) * 100);
      totalPatientPaymentsCents += Math.round((Number(line?.patientPayment ?? line?.payments?.patient) || 0) * 100);
      totalOtherPaymentsCents += Math.round((Number(line?.otherPayment ?? line?.payments?.other) || 0) * 100);
      totalAdjustmentsCents += Math.round((Number(line?.adjustment ?? line?.adjustments) || 0) * 100);
    }
  });

  const totalPaymentsCents = totalInsurancePaymentsCents + totalPatientPaymentsCents + totalOtherPaymentsCents;
  const balanceDueCents = Math.max(0, totalChargesCents - (totalPaymentsCents + totalAdjustmentsCents));

  return {
    totalCharges: Number((totalChargesCents / 100).toFixed(2)),
    totalInsurancePayments: Number((totalInsurancePaymentsCents / 100).toFixed(2)),
    totalPatientPayments: Number((totalPatientPaymentsCents / 100).toFixed(2)),
    totalOtherPayments: Number((totalOtherPaymentsCents / 100).toFixed(2)),
    totalPayments: Number((totalPaymentsCents / 100).toFixed(2)),
    totalAdjustments: Number((totalAdjustmentsCents / 100).toFixed(2)),
    balanceDue: Number((balanceDueCents / 100).toFixed(2))
  };
};

export const getCurrencySymbol = () => {
  try {
    const settings = getCachedSettings();
    const code = settings?.currency || 'USD';
    return code === 'CAD' ? 'C$' : '$';
  } catch (e) {
    return '$';
  }
};

export const formatFeeString = (feeStr) => {
  if (feeStr === null || feeStr === undefined) return '';
  const symbol = getCurrencySymbol();
  return String(feeStr).replace(/\$/g, symbol);
};

export const formatCurrency = (amount) => {
  let currencyCode = 'USD';
  try {
    const settings = getCachedSettings();
    if (settings && settings.currency) {
      currencyCode = settings.currency;
    }
  } catch (e) {
    // fallback to USD
  }

  const num = Number(amount) || 0;
  const formattedNum = Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const prefix = num < 0 ? '-' : '';
  const symbol = currencyCode === 'CAD' ? 'C$' : '$';

  return `${prefix}${symbol}${formattedNum}`;
};

export const formatDateTime = (dateInput, options = {}) => {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return String(dateInput);

  const settings = getCachedSettings();
  const timezone = settings.timezone || 'America/Chicago';
  const timeFormat = settings.timeFormat || '12H';

  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hour12: timeFormat === '12H',
    ...options
  }).format(date);
};

export const formatDate = (dateInput, options = {}) => {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return String(dateInput);

  const settings = getCachedSettings();
  const timezone = settings.timezone || 'America/Chicago';

  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...options
  }).format(date);
};

