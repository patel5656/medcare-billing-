import React, { useState, useEffect, useCallback } from 'react';
import { Modal } from './Modal';
import { apiBillingService } from '../../services/api/apiBillingService';
import { apiCaseService } from '../../services/api/apiCaseService';
import { apiProviderService } from '../../services/api/apiProviderService';
import { apiModalityService } from '../../services/api/apiModalityService';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { ROLES } from '../../constants/rolePermissions';
import { formatCurrency } from '../../utils/billingCalculations';
import { cleanNumericFee } from '../../utils/cptFeeSchedule';
import { Save, Receipt, Calendar, CheckCircle2, AlertTriangle, Lock, Ban, RefreshCw } from 'lucide-react';

const inputCls = 'w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:border-teal-600 focus:ring-1 focus:ring-teal-600 outline-none transition';
const labelCls = 'block text-xs font-bold text-slate-800 mb-1';

export const CreateBillModal = ({
  isOpen,
  onClose,
  selectedCaseId,
  onBillCreated,
  initialProviderId = '',
  initialBillId = '',
  defaultBillingMode = 'appointment'
}) => {
  const { addToast, activeProviderFilter } = useUIStore();
  const { currentUser } = useAuthStore();
  const isCounselorRole = currentUser?.role === ROLES.COUNSELOR;

  const [isLoading, setIsLoading] = useState(false);
  const [billingMode, setBillingMode] = useState(defaultBillingMode || 'appointment'); // 'appointment' | 'manual'
  const [casesList, setCasesList] = useState([]);
  const [providersList, setProvidersList] = useState([]);
  const [modalitiesList, setModalitiesList] = useState([]);

  // Appointment import state
  const [loadingAppointments, setLoadingAppointments] = useState(false);
  const [appointmentData, setAppointmentData] = useState(null);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState('');
  const [importedLines, setImportedLines] = useState([]);

  const [formData, setFormData] = useState({
    providerId: '',
    caseId: selectedCaseId || '',
    patientName: '',
    dos: new Date().toISOString().split('T')[0],
    cptCode: '',
    description: '',
    modifier1: '',
    modifier2: '',
    modifier3: '',
    modifier4: '',
    diagPointer: 'A',
    charge: '',
    diagnosisCodes: ''
  });

  const set = (field, val) => setFormData(p => ({ ...p, [field]: val }));

  const handleProviderChange = (pid, pList = providersList, mList = modalitiesList) => {
    const prov = pList.find(p => p.id === pid);

    let cpt = '';
    let desc = '';
    let fee = '';
    let diagnoses = '';

    if (prov) {
      const assignedModality = mList.find(m => m.providerId === pid);
      if (assignedModality) {
        cpt = assignedModality.cptCode ? assignedModality.cptCode.split('/')[0].trim() : '';
        desc = assignedModality.name || '';
        const rawFee = assignedModality.fee ? assignedModality.fee.split('-')[0].trim().replace(/[^0-9.]/g, '') : '';
        fee = rawFee || '';
      }

      if (!cpt && prov.availableServices && prov.availableServices.length > 0) {
        cpt = prov.availableServices[0].code || '';
        desc = prov.availableServices[0].description || prov.name || '';
        fee = prov.availableServices[0].defaultCharge ? String(prov.availableServices[0].defaultCharge) : '';
      } else if (!cpt && prov.providerServices && prov.providerServices.length > 0) {
        cpt = prov.providerServices[0].cptCode || '';
        desc = prov.providerServices[0].billingDescription || prov.name || '';
        fee = prov.providerServices[0].price ? String(prov.providerServices[0].price) : '';
      }

      if (prov.availableDiagnoses && prov.availableDiagnoses.length > 0) {
        diagnoses = prov.availableDiagnoses.map(d => d.code).join(', ');
      }
    }

    setFormData(p => ({
      ...p,
      providerId: pid,
      cptCode: cpt,
      description: desc,
      charge: fee,
      diagnosisCodes: diagnoses,
      modifier1: '',
      modifier2: '',
      modifier3: '',
      modifier4: ''
    }));
  };

  // Load cases, modalities, and providers on modal open
  useEffect(() => {
    if (isOpen) {
      setBillingMode(defaultBillingMode || 'appointment');
      setSelectedAppointmentId('');
      setImportedLines([]);
      setAppointmentData(null);

      apiCaseService.getCases().then(res => {
        if (res && res.length > 0) {
          setCasesList(res);
          const initialCase = selectedCaseId
            ? res.find(c => c.id === selectedCaseId || c.caseId === selectedCaseId)
            : null;
          if (initialCase) {
            setFormData(prev => ({
              ...prev,
              caseId: initialCase.id || initialCase.caseId,
              patientName: initialCase.patientName || `${initialCase.patient?.firstName || ''} ${initialCase.patient?.lastName || ''}`.trim() || 'Accident Patient'
            }));
          } else if (selectedCaseId) {
            setFormData(prev => ({ ...prev, caseId: selectedCaseId }));
          } else {
            setFormData(prev => ({ ...prev, caseId: '', patientName: '' }));
          }
        }
      }).catch(() => {});

      apiModalityService.getModalities().then(mRes => {
        if (mRes) {
          setModalitiesList(mRes);
          apiProviderService.getProviders().then(res => {
            if (res) {
              const allList = Object.values(res);
              const filteredList = isCounselorRole
                ? allList.filter(p => p.id === 'prov-counselor')
                : allList.filter(p => p.id !== 'usr-sa');
              setProvidersList(filteredList);

              if (filteredList.length > 0) {
                const preferred = initialProviderId ||
                  (isCounselorRole ? 'prov-counselor' : '') ||
                  ((activeProviderFilter && activeProviderFilter !== 'ALL') ? activeProviderFilter : '') ||
                  filteredList[0].id;
                const resolvedProv = filteredList.find(p => p.id === preferred) ? preferred : filteredList[0].id;
                handleProviderChange(resolvedProv, filteredList, mRes);
              }
            }
          }).catch(() => {});
        }
      }).catch(() => {});
    }
  }, [isOpen, selectedCaseId, activeProviderFilter, initialProviderId, defaultBillingMode, isCounselorRole]);

  const loadCaseAppointments = useCallback(async (cId, pId) => {
    if (!cId || !pId) {
      setAppointmentData(null);
      setSelectedAppointmentId('');
      setImportedLines([]);
      return;
    }
    setLoadingAppointments(true);
    try {
      const res = await apiBillingService.getCaseAppointmentsForBilling(cId, pId);
      setAppointmentData(res);
      setSelectedAppointmentId('');
      setImportedLines([]);
    } catch (err) {
      console.error('Error loading case appointments:', err);
      setAppointmentData(null);
    } finally {
      setLoadingAppointments(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && formData.caseId && formData.providerId) {
      loadCaseAppointments(formData.caseId, formData.providerId);
    }
  }, [isOpen, formData.caseId, formData.providerId, loadCaseAppointments]);

  const handleSelectAppointment = (apt) => {
    if (!apt || !apt.isEligible) return;
    setSelectedAppointmentId(apt.id);
    const cloned = (apt.serviceLines || []).map((l, idx) => {
      const lineIdx = l.appointmentLineIndex !== undefined && l.appointmentLineIndex !== null ? l.appointmentLineIndex : idx;
      const isBilled = Boolean(l.isBilled);
      return {
        ...l,
        appointmentLineIndex: lineIdx,
        isBilled,
        isSelected: !isBilled,
        lineKey: `${apt.id}-${lineIdx}`,
        units: Math.max(1, parseInt(l.units, 10) || 1),
        charge: cleanNumericFee(l.charge)
      };
    });
    setImportedLines(cloned);
  };

  const handleToggleLineSelection = (idx) => {
    setImportedLines(prev => prev.map((line, i) => {
      if (i !== idx || line.isBilled) return line;
      return { ...line, isSelected: !line.isSelected };
    }));
  };

  const handleToggleSelectAllLines = (selectAll) => {
    setImportedLines(prev => prev.map(line => (
      line.isBilled ? line : { ...line, isSelected: selectAll }
    )));
  };

  const handleUpdateImportedLine = (idx, field, val) => {
    setImportedLines(prev => prev.map((line, i) => {
      if (i !== idx || line.isBilled) return line;
      if (field === 'units') {
        const parsedUnits = Math.max(1, parseInt(val, 10) || 1);
        return { ...line, units: parsedUnits, lineTotal: Number((cleanNumericFee(line.charge) * parsedUnits).toFixed(2)) };
      }
      if (field === 'charge') {
        const numeric = val === '' ? '' : cleanNumericFee(val);
        const calcFee = val === '' ? 0 : numeric;
        return { ...line, charge: numeric, lineTotal: Number((calcFee * (line.units || 1)).toFixed(2)) };
      }
      return { ...line, [field]: val };
    }));
  };

  const eligibleImportedLines = importedLines.filter(l => !l.isBilled);
  const billedImportedLines = importedLines.filter(l => l.isBilled);
  const selectedImportedLines = eligibleImportedLines.filter(l => l.isSelected);
  const allEligibleSelected = eligibleImportedLines.length > 0 && selectedImportedLines.length === eligibleImportedLines.length;

  const importedAppointmentTotal = selectedImportedLines.reduce((sum, l) => {
    const units = Math.max(1, parseInt(l.units, 10) || 1);
    const charge = cleanNumericFee(l.charge);
    return sum + Number((charge * units).toFixed(2));
  }, 0);

  const existingPostedTotal = Number(appointmentData?.existingBill?.existingTotalCharges || 0);
  const existingBillIsFinalized = Boolean(appointmentData?.existingBill?.isFinalized);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.caseId) {
      addToast('Please select a valid clinical patient case before initializing a bill.', 'warning');
      return;
    }
    if (!formData.providerId) {
      addToast('Please select a practice provider / service modality.', 'warning');
      return;
    }

    if (billingMode === 'appointment') {
      if (existingBillIsFinalized) {
        addToast('Existing statement is finalized and locked. Cannot import additional appointments.', 'warning');
        return;
      }
      if (!selectedAppointmentId) {
        addToast('Please select one eligible COMPLETED appointment to import.', 'warning');
        return;
      }
      if (importedLines.length === 0 || eligibleImportedLines.length === 0) {
        addToast('All CPT billing lines from this appointment have already been billed.', 'warning');
        return;
      }
      if (selectedImportedLines.length === 0) {
        addToast('Please select at least one CPT line to import.', 'warning');
        return;
      }

      setIsLoading(true);
      try {
        const payloadLines = selectedImportedLines.map(l => ({
          appointmentLineIndex: l.appointmentLineIndex,
          cptCode: l.cptCode,
          description: l.description,
          modifier1: l.modifier1 || '',
          modifier2: l.modifier2 || '',
          modifier3: l.modifier3 || '',
          modifier4: l.modifier4 || '',
          diagnosisPointer: l.diagnosisPointer || l.diagPointer || 'A',
          placeOfService: l.placeOfService || '11',
          units: Math.max(1, parseInt(l.units, 10) || 1),
          charge: cleanNumericFee(l.charge)
        }));

        const res = await apiBillingService.importAppointmentToBill({
          caseId: formData.caseId,
          providerId: formData.providerId,
          appointmentId: selectedAppointmentId,
          billId: initialBillId || appointmentData?.existingBill?.id || undefined,
          selectedLineIndices: selectedImportedLines.map(l => l.appointmentLineIndex),
          diagnosisCodes: formData.diagnosisCodes,
          serviceLines: payloadLines
        });

        addToast(res?.message || 'Completed appointment CPT billing lines imported to Provider Bill Ledger!', 'success');
        if (onBillCreated) onBillCreated(res?.bill || res);
        onClose();
      } catch (err) {
        console.error('Error importing appointment to bill:', err);
        addToast(err.message || 'Failed to import appointment billing lines.', 'error');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Standalone Manual Charge Entry Mode (unchanged existing behavior)
    const chargeVal = parseFloat(formData.charge);
    if (isNaN(chargeVal) || chargeVal < 0) {
      addToast('Please enter a valid charge amount.', 'warning');
      return;
    }
    if (!formData.cptCode) {
      addToast('Please specify a CPT code.', 'warning');
      return;
    }

    setIsLoading(true);
    try {
      const lineCharge = parseFloat(formData.charge) || 0.00;
      const formattedDos = formData.dos || new Date().toISOString().split('T')[0];
      const unitsCount = 1;
      const serviceLine = {
        dos: formattedDos,
        dateOfService: formattedDos,
        cptCode: formData.cptCode.trim(),
        description: formData.description || 'Treatment Service',
        modifier1: formData.modifier1 || '',
        modifier2: formData.modifier2 || '',
        modifier3: formData.modifier3 || '',
        modifier4: formData.modifier4 || '',
        diagPointer: formData.diagPointer || 'A',
        diagnosisPointer: formData.diagPointer || 'A',
        units: unitsCount,
        charge: lineCharge,
        balance: lineCharge * unitsCount,
        lineBalance: lineCharge * unitsCount,
        insurancePayment: 0.00,
        patientPayment: 0.00,
        otherPayment: 0.00,
        adjustments: 0.00
      };

      const targetBillId = initialBillId || `bill-${formData.providerId.replace('prov-', '')}-${formData.caseId}`;

      const createdBill = await apiBillingService.createBill({
        id: targetBillId,
        caseId: formData.caseId,
        providerId: formData.providerId,
        diagnosisCodes: formData.diagnosisCodes,
        billToName: 'OJ LAW FIRM & ASSOCIATES',
        billToAddress: '11711 Bedford St. Suite 01, Houston TX 77031',
        serviceLines: [serviceLine]
      });

      addToast('Provider bill statement & service line posted directly to database!', 'success');
      if (onBillCreated) onBillCreated(createdBill);
      onClose();
    } catch (err) {
      console.error('Error posting bill:', err);
      addToast(err.message || 'Failed to post bill statement.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const allCaseApts = appointmentData?.appointments || [];
  const matchedProviderApts = allCaseApts.filter(a => a.providerId === formData.providerId || a.providerId === 'usr-sa');
  const unmatchedProviderApts = allCaseApts.filter(a => a.providerId !== formData.providerId && a.providerId !== 'usr-sa');
  const eligibleCount = matchedProviderApts.filter(a => a.isEligible).length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Provider Bill Statement &amp; Service Line"
      subtitle="Import CPT lines from completed appointments or post standalone manual service lines"
      icon={Receipt}
      size="2xl"
      belowNavbar
      iconColor="text-teal-600"
      iconBg="bg-teal-50"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isLoading || (billingMode === 'appointment' && (!selectedAppointmentId || existingBillIsFinalized || selectedImportedLines.length === 0))}
            className="w-full sm:w-auto px-5 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {isLoading
              ? 'Posting to Backend...'
              : billingMode === 'appointment'
                ? `Import Selected (${selectedImportedLines.length} Line${selectedImportedLines.length === 1 ? '' : 's'})`
                : 'Post Bill Statement'}
          </button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 min-w-0">
        {/* Practice Care Provider & Case Binding */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Practice Provider / Modality *</label>
            <select
              value={formData.providerId}
              onChange={e => handleProviderChange(e.target.value)}
              className={inputCls}
              required
              disabled={Boolean(initialProviderId)}
            >
              <option value="">-- Select Provider --</option>
              {providersList.map(prov => (
                <option key={prov.id} value={prov.id}>
                  {prov.name} {prov.serviceCategory ? `(${prov.serviceCategory})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>Patient Accident Case *</label>
            <select
              value={formData.caseId}
              onChange={e => {
                const c = casesList.find(x => x.id === e.target.value);
                setFormData(p => ({
                  ...p,
                  caseId: e.target.value,
                  patientName: c?.patientName || p.patientName
                }));
              }}
              className={inputCls}
              required
              disabled={Boolean(initialBillId)}
            >
              <option value="">-- Select Patient Accident Case --</option>
              {casesList.map(c => (
                <option key={c.id} value={c.id}>
                  {c.caseId || c.id} — {c.patientName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>Patient Full Name</label>
            <input className={inputCls} value={formData.patientName} onChange={e => set('patientName', e.target.value)} placeholder="Patient Name" />
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setBillingMode('appointment')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              billingMode === 'appointment'
                ? 'bg-white text-teal-800 shadow-xs border border-teal-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-teal-600" />
            <span>Import Completed Appointment</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-teal-100 text-teal-800">
              {eligibleCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setBillingMode('manual')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              billingMode === 'manual'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-300'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt className="w-3.5 h-3.5 text-slate-600" />
            <span>Manual Charge Entry (Standalone)</span>
          </button>
        </div>

        {billingMode === 'appointment' ? (
          <div className="space-y-3">
            {/* Reference Price & Existing Ledger Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-500">Provider Default CPT Reference Rate</div>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="font-mono font-extrabold text-slate-900 text-sm">
                    {formatCurrency(appointmentData?.providerReference?.referenceCharge ?? (parseFloat(formData.charge) || 0))}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {appointmentData?.providerReference?.cptCode ? `Default CPT ${appointmentData.providerReference.cptCode}` : 'Reference only'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  Reference pricing only — NOT added on top of appointment CPT line charges.
                </p>
              </div>

              <div className={`p-3 rounded-xl border ${existingBillIsFinalized ? 'bg-rose-50 border-rose-200' : 'bg-teal-50/50 border-teal-200'}`}>
                <div className="text-[10px] font-bold uppercase text-slate-500">Current Provider Bill Statement</div>
                {appointmentData?.existingBill ? (
                  <>
                    <div className="flex items-baseline justify-between mt-1">
                      <span className="font-mono font-extrabold text-slate-900 text-sm">
                        {formatCurrency(existingPostedTotal)}
                      </span>
                      <span className="text-[10px] font-bold text-slate-600">
                        Stmt #{appointmentData.existingBill.statementNumber} ({appointmentData.existingBill.existingLinesCount} lines)
                      </span>
                    </div>
                    <p className="text-[10px] mt-1 font-semibold flex items-center gap-1">
                      {existingBillIsFinalized ? (
                        <span className="text-rose-700 flex items-center gap-1"><Lock className="w-3 h-3" /> Finalized statement cannot accept new imports.</span>
                      ) : (
                        <span className="text-teal-700">Open bill: newly imported CPT lines will append without overwriting existing lines.</span>
                      )}
                    </p>
                  </>
                ) : (appointmentData?.finalizedStatementsCount || 0) > 0 ? (
                  <>
                    <div className="font-bold text-teal-800 text-sm mt-1">
                      New Sequential Statement (#{appointmentData.nextStatementSequence || (appointmentData.finalizedStatementsCount + 1)})
                    </div>
                    <p className="text-[10px] text-teal-700 mt-1 font-medium">
                      {appointmentData.finalizedStatementsCount} prior statement(s) finalized &amp; locked. Importing will create a new sequential statement without modifying finalized records.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="font-bold text-slate-800 text-sm mt-1">No Open Statement Yet</div>
                    <p className="text-[10px] text-slate-500 mt-1">Selecting an appointment will initialize this provider statement.</p>
                  </>
                )}
              </div>
            </div>

            {/* Appointments List for Selected Case & Provider */}
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  Appointments for Selected Case &amp; Provider ({matchedProviderApts.length})
                </span>
                <button
                  type="button"
                  onClick={() => loadCaseAppointments(formData.caseId, formData.providerId)}
                  disabled={loadingAppointments || !formData.caseId || !formData.providerId}
                  className="text-[11px] font-bold text-teal-700 hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingAppointments ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>

              {loadingAppointments ? (
                <div className="p-6 text-center text-xs text-slate-500">Loading appointments and checking eligibility...</div>
              ) : !formData.caseId || !formData.providerId ? (
                <div className="p-6 text-center text-xs text-slate-500">Select both a Clinical Case and Practice Provider above.</div>
              ) : matchedProviderApts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-1">
                  <p className="font-bold text-slate-700">No appointments booked under this provider for the selected case.</p>
                  <p className="text-[11px] text-slate-400">Strict provider matching is active (Appointment.providerId must equal {formData.providerId}).</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {matchedProviderApts.map(apt => {
                    const isSelected = selectedAppointmentId === apt.id;
                    return (
                      <label
                        key={apt.id}
                        className={`flex items-start gap-3 p-3 text-xs transition ${
                          apt.isEligible
                            ? (isSelected ? 'bg-teal-50/70 cursor-pointer' : 'hover:bg-slate-50 cursor-pointer')
                            : 'bg-slate-50/60 opacity-75 cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="radio"
                          name="selectedCompletedAppointment"
                          checked={isSelected}
                          disabled={!apt.isEligible || existingBillIsFinalized}
                          onChange={() => handleSelectAppointment(apt)}
                          className="mt-1 text-teal-600 focus:ring-teal-600 cursor-pointer disabled:cursor-not-allowed"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-slate-900">{apt.date || 'No DOS'}</span>
                              <span className="text-[11px] text-slate-500">{apt.startTime}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                apt.status === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : apt.status === 'CANCELLED' || apt.status === 'NO_SHOW'
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-100 text-amber-800'
                              }`}>
                                {apt.status}
                              </span>
                              {apt.isPartiallyBilled ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> Partially Billed ({apt.billedLinesCount}/{apt.serviceLines?.length || 0})
                                </span>
                              ) : apt.isEligible ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> Eligible
                                </span>
                              ) : apt.isBilled ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700">
                                  Already Billed
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700 flex items-center gap-1">
                                  <Ban className="w-3 h-3" /> Not Eligible
                                </span>
                              )}
                            </div>
                            <span className="font-mono font-extrabold text-slate-900">
                              {formatCurrency(apt.calculatedTotalCharge || 0)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>Type: <strong>{apt.appointmentType || 'Clinical Visit'}</strong></span>
                            <span>CPTs: <strong className="font-mono">{(apt.serviceLines || []).map(l => l.cptCode).join(', ') || apt.cptCode || 'None'}</strong></span>
                            <span>{(apt.serviceLines || []).length} line(s)</span>
                          </div>
                          {!apt.isEligible && (
                            <p className="text-[10px] text-slate-500 mt-0.5">{apt.eligibilityReason}</p>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Unmatched / usr-sa / Other Provider Appointments Notice (Read-Only) */}
            {unmatchedProviderApts.length > 0 && (
              <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>{unmatchedProviderApts.length} Case Appointment(s) Excluded by Strict Provider Matching</span>
                </div>
                <div className="space-y-0.5 text-[10px] text-amber-800">
                  {unmatchedProviderApts.slice(0, 4).map(u => (
                    <div key={u.id} className="flex items-center justify-between font-mono">
                      <span>{u.date} • {u.providerId} ({u.status}) • CPT: {u.cptCode || 'N/A'}</span>
                      <span>{u.eligibilityCode === 'UNMATCHED_USR_SA' ? 'Unmatched (usr-sa)' : 'Different Provider'}</span>
                    </div>
                  ))}
                  {unmatchedProviderApts.length > 4 && (
                    <div>...and {unmatchedProviderApts.length - 4} additional unmatched appointment(s).</div>
                  )}
                </div>
              </div>
            )}

            {/* Selected Appointment CPT Preview & Line-Level Selection */}
            {selectedAppointmentId && importedLines.length > 0 && (
              <div className="border border-teal-200 rounded-xl overflow-hidden bg-white space-y-2.5 p-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <span className="text-xs font-bold text-teal-900 block">
                      CPT Lines to Import (Select Lines &amp; Review Charges Before Posting)
                    </span>
                    <span className="text-[11px] text-slate-600">
                      <strong>{selectedImportedLines.length}</strong> of <strong>{eligibleImportedLines.length}</strong> eligible line(s) selected
                      {billedImportedLines.length > 0 ? ` • ${billedImportedLines.length} already billed` : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {eligibleImportedLines.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleToggleSelectAllLines(!allEligibleSelected)}
                        className="px-2.5 py-1 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-bold transition cursor-pointer"
                      >
                        {allEligibleSelected ? 'Deselect All' : 'Select All Eligible'}
                      </button>
                    )}
                    <span className="text-[10px] font-mono text-slate-500">Appt ID: {selectedAppointmentId}</span>
                  </div>
                </div>
                <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-lg touch-scroll">
                  <table className="w-full min-w-[780px] text-left text-[11px]">
                    <thead className="bg-slate-50 text-slate-600 uppercase font-bold text-[10px]">
                      <tr>
                        <th className="p-2 text-center w-10">
                          <input
                            type="checkbox"
                            checked={allEligibleSelected}
                            disabled={eligibleImportedLines.length === 0}
                            onChange={e => handleToggleSelectAllLines(e.target.checked)}
                            title={allEligibleSelected ? 'Deselect all eligible CPT lines' : 'Select all eligible CPT lines'}
                            className="rounded text-teal-600 focus:ring-teal-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                        </th>
                        <th className="p-2">DOS</th>
                        <th className="p-2">CPT</th>
                        <th className="p-2">Description</th>
                        <th className="p-2">Mods 1–4</th>
                        <th className="p-2 text-center">Ptr</th>
                        <th className="p-2 text-center w-16">Units</th>
                        <th className="p-2 text-right w-24">Charge ($)</th>
                        <th className="p-2 text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importedLines.map((line, idx) => {
                        const units = Math.max(1, parseInt(line.units, 10) || 1);
                        const charge = cleanNumericFee(line.charge);
                        const mods = [line.modifier1, line.modifier2, line.modifier3, line.modifier4].filter(Boolean).join(', ') || '--';
                        const lineDisabled = Boolean(line.isBilled);
                        return (
                          <tr
                            key={line.lineKey || idx}
                            className={
                              lineDisabled
                                ? 'bg-slate-50/80 text-slate-400'
                                : line.isSelected
                                  ? 'bg-teal-50/30'
                                  : 'bg-white'
                            }
                          >
                            <td className="p-2 text-center">
                              <input
                                type="checkbox"
                                checked={Boolean(line.isSelected) && !lineDisabled}
                                disabled={lineDisabled}
                                onChange={() => handleToggleLineSelection(idx)}
                                title={lineDisabled ? 'Already billed and locked' : 'Include this CPT line in import'}
                                className="rounded text-teal-600 focus:ring-teal-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              />
                            </td>
                            <td className="p-2 font-mono text-slate-600">{line.dos}</td>
                            <td className="p-2 font-mono font-bold">
                              <span className={lineDisabled ? 'text-slate-500' : 'text-teal-800'}>{line.cptCode}</span>
                              {lineDisabled && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[9px] font-bold whitespace-nowrap">
                                  Already Billed{line.billedStatementNumber ? ` #${line.billedStatementNumber}` : ''}
                                </span>
                              )}
                            </td>
                            <td className="p-2">{line.description}</td>
                            <td className="p-2 font-mono">{mods}</td>
                            <td className="p-2 text-center font-mono">{line.diagnosisPointer || 'A'}</td>
                            <td className="p-2 text-center">
                              <input
                                type="number"
                                min="1"
                                max="99"
                                disabled={lineDisabled}
                                value={line.units}
                                onChange={e => handleUpdateImportedLine(idx, 'units', e.target.value)}
                                className="w-14 px-1.5 py-1 text-center font-mono font-bold border border-slate-200 rounded bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed"
                              />
                            </td>
                            <td className="p-2 text-right">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                disabled={lineDisabled}
                                value={line.charge}
                                onChange={e => handleUpdateImportedLine(idx, 'charge', e.target.value)}
                                className="w-24 px-2 py-1 text-right font-mono font-bold border border-slate-200 rounded bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed"
                              />
                            </td>
                            <td className="p-2 text-right font-mono font-bold text-slate-900">
                              {formatCurrency(units * charge)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Final Calculation Breakdown (No Double Billing) */}
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between text-slate-600">
                    <span>Existing Posted Bill Charges:</span>
                    <span className="font-mono font-bold">{formatCurrency(existingPostedTotal)}</span>
                  </div>
                  <div className="flex justify-between text-teal-800">
                    <span>Selected Lines Total ({selectedImportedLines.length} line{selectedImportedLines.length === 1 ? '' : 's'} • SUM Charge × Units):</span>
                    <span className="font-mono font-bold">{formatCurrency(importedAppointmentTotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-900 font-extrabold border-t border-slate-200 pt-1.5 text-sm">
                    <span>Final Statement Total After Import:</span>
                    <span className="font-mono text-teal-700">{formatCurrency(existingPostedTotal + importedAppointmentTotal)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Standalone Manual Charge Entry Mode (Existing Behavior Preserved) */
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Date of Service (DOS) *</label>
                <input type="date" required className={inputCls} value={formData.dos} onChange={e => set('dos', e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>CPT Procedure Code *</label>
                <input required className={inputCls} value={formData.cptCode} onChange={e => set('cptCode', e.target.value)} placeholder="e.g. 99204" />
              </div>
              <div>
                <label className={labelCls}>Charge Amount ($) *</label>
                <input type="number" step="0.01" required className={inputCls} value={formData.charge} onChange={e => set('charge', e.target.value)} placeholder="0.00" />
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              <div>
                <label className={labelCls}>Mod 1</label>
                <input className={inputCls} value={formData.modifier1} onChange={e => set('modifier1', e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>Mod 2</label>
                <input className={inputCls} value={formData.modifier2} onChange={e => set('modifier2', e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>Mod 3</label>
                <input className={inputCls} value={formData.modifier3} onChange={e => set('modifier3', e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>Mod 4</label>
                <input className={inputCls} value={formData.modifier4} onChange={e => set('modifier4', e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>ICD Pointer</label>
                <input className={inputCls} value={formData.diagPointer} onChange={e => set('diagPointer', e.target.value)} placeholder="A" />
              </div>
            </div>

            <div>
              <label className={labelCls}>Service Line Description *</label>
              <input required className={inputCls} value={formData.description} onChange={e => set('description', e.target.value)} placeholder="Procedure description" />
            </div>
          </div>
        )}

        <div>
          <label className={labelCls}>ICD-10 Diagnostic Codes (CMS Box 21)</label>
          <input className={inputCls} value={formData.diagnosisCodes} onChange={e => set('diagnosisCodes', e.target.value)} placeholder="e.g. M54.50, F43.10" />
        </div>
      </form>
    </Modal>
  );
};
