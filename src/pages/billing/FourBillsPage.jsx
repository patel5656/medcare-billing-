// src/pages/billing/FourBillsPage.jsx
import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { apiBillingService } from '../../services/api/apiBillingService';
import { apiCaseService } from '../../services/api/apiCaseService';
import { apiProviderService } from '../../services/api/apiProviderService';
import { formatCurrency, calculateLineTotal, calculateBillLedgerTotals } from '../../utils/billingCalculations';
import { formatStatus } from '../../utils/formatters';
import { useUIStore } from '../../store/uiStore';
import { Receipt, PlusCircle, AlertTriangle, ChevronRight, User, Shield, FileText, Lock, ArrowLeft, Building, Stethoscope, DollarSign, Calendar, Layers, Edit3, Trash2, FileSpreadsheet, Filter, X } from 'lucide-react';
import { CreateBillModal } from '../../components/modals/CreateBillModal';
import { ExportDataModal } from '../../components/common/ExportDataModal';
import { getProviderDisplayName, matchesProviderFilter } from '../../utils/providerFilterUtils';

export const FourBillsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [casesList, setCasesList] = useState([]);
  const [selectedCaseId, setSelectedCaseId] = useState(searchParams.get('caseId') || '');
  const [caseData, setCaseData] = useState(null);
  const [bills, setBills] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateBillModal, setShowCreateBillModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [editingBill, setEditingBill] = useState(null);
  const [editingLines, setEditingLines] = useState([]);
  const [originalLinesSnapshot, setOriginalLinesSnapshot] = useState({});
  const [isSavingLineEdits, setIsSavingLineEdits] = useState(false);
  const [providersMap, setProvidersMap] = useState({});
  const { addToast, activeProviderFilter, setProviderFilter } = useUIStore();
  const navigate = useNavigate();

  useEffect(() => {
    apiProviderService.getProviders().then(data => {
      if (data) setProvidersMap(data);
    }).catch(() => {});
  }, []);


  // 1. Initial Load: Fetch all cases from backend
  useEffect(() => {
    apiCaseService.getCases().then(res => {
      if (res && res.length > 0) {
        setCasesList(res);
        const queryId = searchParams.get('caseId');
        const matched = res.find(c => c.id === queryId || c.caseId === queryId);
        if (matched) {
          setSelectedCaseId(matched.id || matched.caseId);
          setCaseData(matched);
        } else {
          setSelectedCaseId('');
          setCaseData(null);
          setIsLoading(false);
        }
      } else {
        setIsLoading(false);
      }
    }).catch(err => {
      console.error('Failed to fetch cases list:', err);
      setIsLoading(false);
    });
  }, []);

  // 2. Load bills whenever selectedCaseId changes
  const loadBills = async (targetId) => {
    const idToUse = targetId || selectedCaseId;
    if (!idToUse) return;
    setIsLoading(true);
    try {
      const [cData, bData] = await Promise.all([
        apiCaseService.getCaseById(idToUse).catch(() => null),
        apiBillingService.getFourBillsByCase(idToUse).catch(() => ({ allBills: [] }))
      ]);

      if (cData) {
        setCaseData(cData);
      } else {
        const found = casesList.find(c => c.id === idToUse || c.caseId === idToUse);
        if (found) setCaseData(found);
      }

      // Retain all saved bills for this case that have service lines or billed amounts
      const rawBills = bData?.allBills || [];
      const validBills = rawBills.filter(b => {
        if (!b) return false;
        const lines = b.serviceLines || b.lineItems || [];
        const hasCharges = (b.totals?.totalCharges && Number(b.totals?.totalCharges) > 0) || (b.totalAmount && Number(b.totalAmount) > 0);
        return lines.length > 0 || hasCharges;
      });

      setBills(validBills);
    } catch (err) {
      console.error('Failed to load bills:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (selectedCaseId) {
      loadBills(selectedCaseId);
    }
  }, [selectedCaseId]);

  // 3. Dropdown case change handler
  const handleCaseChange = (newCaseId) => {
    setSelectedCaseId(newCaseId);
    setSearchParams({ caseId: newCaseId });
    const localMatch = casesList.find(c => c.id === newCaseId || c.caseId === newCaseId);
    if (localMatch) {
      setCaseData(localMatch);
    }
  };

  const handleDeleteBill = async (bill) => {
    const confirmMsg = `Are you sure you want to delete ${bill.providerName} statement (#${bill.statementNumber})?\n\nThis will remove the provider bill and its service lines from the database.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      await apiBillingService.deleteBill(bill.id);
      addToast(`Bill statement for ${bill.providerName} deleted successfully!`, 'success');
      loadBills(selectedCaseId);
    } catch (err) {
      console.error('Error deleting bill:', err);
      addToast('Failed to delete bill statement', 'error');
    }
  };

  const handleOpenEditModal = (bill) => {
    const isFinalized = ['FINALIZED', 'FINALISED', 'FINALISED_DEMO'].includes(bill.status);
    if (isFinalized) {
      addToast('Finalized statements are locked and cannot be edited.', 'warning');
      return;
    }

    const sourceLines = Array.isArray(bill.lineItems) && bill.lineItems.length > 0
      ? bill.lineItems
      : (Array.isArray(bill.serviceLines) ? bill.serviceLines : []);

    if (sourceLines.length === 0) {
      addToast('No service lines found on this statement to edit. Import an appointment or open the ledger.', 'warning');
      return;
    }

    const mapped = sourceLines.map(l => ({
      id: l.id,
      dos: l.dos || l.dateOfService || '',
      cptCode: l.cptCode || '',
      description: l.description || '',
      modifier1: l.modifier1 || '',
      modifier2: l.modifier2 || '',
      modifier3: l.modifier3 || '',
      modifier4: l.modifier4 || '',
      diagPointer: l.diagPointer || l.diagnosisPointer || 'A',
      placeOfService: l.placeOfService || '11',
      units: Math.max(1, parseInt(l.units, 10) || 1),
      charge: Number(l.charge ?? 0),
      appointmentId: l.appointmentId || null,
      appointmentLineIndex: l.appointmentLineIndex ?? null,
      payments: l.payments || { insurance: 0, patient: 0, other: 0 },
      adjustments: Number(l.adjustments) || 0
    }));

    const snap = {};
    mapped.forEach(m => { snap[m.id] = JSON.stringify(m); });
    setOriginalLinesSnapshot(snap);
    setEditingLines(mapped);
    setEditingBill(bill);
  };

  const handleUpdateEditingLineField = (idx, field, value) => {
    setEditingLines(prev => prev.map((line, i) => {
      if (i !== idx) return line;
      if (field === 'units') {
        const parsed = value === '' ? '' : Math.max(1, parseInt(value, 10) || 1);
        return { ...line, units: parsed };
      }
      return { ...line, [field]: value };
    }));
  };

  const handleSaveEditCharges = async (e) => {
    e.preventDefault();
    if (!editingBill || editingLines.length === 0) return;

    for (let i = 0; i < editingLines.length; i++) {
      const l = editingLines[i];
      if (!String(l.cptCode || '').trim()) {
        addToast(`Line ${i + 1}: CPT code is required.`, 'warning');
        return;
      }
      const u = parseInt(l.units, 10);
      if (!Number.isFinite(u) || u < 1) {
        addToast(`Line ${i + 1} (${l.cptCode}): Units must be at least 1.`, 'warning');
        return;
      }
      const c = Number(l.charge);
      if (!Number.isFinite(c) || c < 0) {
        addToast(`Line ${i + 1} (${l.cptCode}): Charge must be 0 or greater.`, 'warning');
        return;
      }
    }

    const changedLines = editingLines.filter(l => {
      const normalized = { ...l, units: Math.max(1, parseInt(l.units, 10) || 1), charge: Number(l.charge) };
      return JSON.stringify(normalized) !== originalLinesSnapshot[l.id];
    });

    if (changedLines.length === 0) {
      addToast('No changes detected on any CPT service line.', 'info');
      setEditingBill(null);
      return;
    }

    setIsSavingLineEdits(true);
    try {
      let latestBill = null;
      for (const line of changedLines) {
        latestBill = await apiBillingService.updateServiceLine(editingBill.id, line.id, {
          dos: line.dos,
          cptCode: String(line.cptCode).trim(),
          description: String(line.description || '').trim(),
          modifier1: String(line.modifier1 || '').trim(),
          modifier2: String(line.modifier2 || '').trim(),
          modifier3: String(line.modifier3 || '').trim(),
          modifier4: String(line.modifier4 || '').trim(),
          diagPointer: String(line.diagPointer || 'A').trim(),
          units: Math.max(1, parseInt(line.units, 10) || 1),
          charge: Number(line.charge)
        });
      }
      const updatedTotal = latestBill?.totals?.totalCharges ?? calculateBillLedgerTotals(editingLines).totalCharges;
      addToast(
        `Updated ${changedLines.length} CPT line(s) for ${editingBill.providerName} (New Total: ${formatCurrency(updatedTotal)})`,
        'success'
      );
      setEditingBill(null);
      setEditingLines([]);
      loadBills(selectedCaseId);
    } catch (err) {
      console.error('Error updating service line(s):', err);
      addToast(err?.message || 'Failed to update service line', 'error');
    } finally {
      setIsSavingLineEdits(false);
    }
  };

  // Filter bills by activeProviderFilter while preserving case and patient data
  const displayedBills = bills.filter(b => matchesProviderFilter(b.providerId, b.providerName, activeProviderFilter));

  // Grand totals across displayed provider statements for this case
  const grandTotalCharges = displayedBills.reduce((acc, b) => acc + (b.totals?.totalCharges || 0), 0);
  const grandTotalPayments = displayedBills.reduce((acc, b) => acc + (b.totals?.totalPayments || 0), 0);
  const grandTotalAdjustments = displayedBills.reduce((acc, b) => acc + (b.totals?.totalAdjustments || 0), 0);
  const grandBalanceDue = displayedBills.reduce((acc, b) => acc + (b.totals?.balanceDue || 0), 0);

  return (
    <div className="space-y-5">
      {/* -- Top Navigation & Breadcrumb -- */}
      <div className="flex items-center gap-2 flex-wrap">
        <button 
          onClick={() => navigate(-1)} 
          className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold rounded-xl shadow-2xs transition flex items-center gap-1.5 cursor-pointer group"
          title="Go back"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-600 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back</span>
        </button>

        <button 
          onClick={() => navigate('/billing/overview')} 
          className="px-3 py-1.5 text-xs font-bold text-teal-700 hover:text-teal-900 hover:bg-teal-50 rounded-xl transition cursor-pointer"
        >
          Billing Overview
        </button>

        <button 
          onClick={() => navigate('/cases')} 
          className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition cursor-pointer hidden sm:inline-block"
        >
          Clinical Cases
        </button>

        <button 
          onClick={() => navigate('/cms-1500')} 
          className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition cursor-pointer hidden md:inline-block"
        >
          CMS-1500 Queue
        </button>
      </div>

      {/* -- Header Title & Dynamic Case Selector -- */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Provider Bills Ledger</h1>
          <p className="text-xs text-slate-500">Connected practice provider statements &amp; itemized clinical ledgers tied to patient clinical cases</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          {/* Dynamic Backend Case Dropdown */}
          <select
            value={selectedCaseId}
            onChange={(e) => handleCaseChange(e.target.value)}
            className="px-3 py-2 bg-white text-slate-900 text-xs font-bold rounded-xl border border-slate-200 shadow-sm min-w-[220px] max-w-full truncate cursor-pointer outline-none focus:border-teal-600"
          >
            <option value="">-- Select Patient Case --</option>
            {casesList.length > 0 ? (
              casesList.map((c) => (
                <option key={c.id || c.caseId} value={c.id || c.caseId}>
                  {c.caseId || c.id} — {c.patientName || 'Clinical Patient'}
                </option>
              ))
            ) : (
              <option value="" disabled>No cases found in database</option>
            )}
          </select>

          <button
            onClick={() => setShowExportModal(true)}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold rounded-xl shadow-2xs transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            title="Export Case Provider Bills to CSV / JSON"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-600" /> Export Case Bills
          </button>
          <button
            onClick={() => {
              if (!selectedCaseId) {
                addToast('Please select a clinical patient case first.', 'warning');
                return;
              }
              setShowCreateBillModal(true);
            }}
            className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <PlusCircle className="w-4 h-4" /> Create Provider Bill
          </button>
        </div>
      </div>

      {/* Patient & Case Context Banner */}
      {caseData && (
        <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl border border-slate-800 shadow-sm space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-white">{caseData.patientName}</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/20 text-teal-300 border border-teal-500/30 font-mono">
                  {caseData.caseId || caseData.id}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                  {caseData.accidentType || 'CLINICAL_VISIT'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Incident Date: <strong className="text-white font-mono">{caseData.accidentDate || 'N/A'}</strong>
                {caseData.initialDate && <> • Admission: <strong className="text-white font-mono">{caseData.initialDate}</strong></>}
              </p>
            </div>
            <div>
              <span className="px-2.5 py-1 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold inline-block border border-slate-700">
                Status: {formatStatus(caseData.status)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-300">
            <div className="bg-slate-800/60 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Attorney &amp; Law Firm:</span>
              <strong className="text-white text-xs">{caseData.attorneyName || 'Self-Represented (Direct)'}</strong>
              <p className="text-[10px] text-slate-400">{caseData.lawFirm || 'Personal Injury Law'}</p>
            </div>
            <div className="bg-slate-800/60 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Auto Insurance Carrier:</span>
              <strong className="text-white text-xs">{caseData.insuranceCompany || 'Auto Insurance Claim'}</strong>
              <p className="text-[10px] text-slate-400">Policy: {caseData.insurancePolicyNumber || 'POL-PENDING'}</p>
            </div>
            <div className="bg-slate-800/60 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Case Financials:</span>
              <div className="flex items-center justify-between text-xs mt-0.5">
                <span className="text-slate-400">Total Statements:</span>
                <strong className="text-teal-300 font-mono">
                  {activeProviderFilter && activeProviderFilter !== 'ALL'
                    ? `${displayedBills.length} of ${bills.length} Bills (Filtered)`
                    : `${bills.length} Bills`}
                </strong>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Balance Due:</span>
                <strong className="text-emerald-400 font-mono font-bold">
                  {formatCurrency(grandBalanceDue)}
                  {activeProviderFilter && activeProviderFilter !== 'ALL' && displayedBills.length !== bills.length && (
                    <span className="text-[10px] text-slate-400 font-normal ml-1">(Filtered)</span>
                  )}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Provider Filter Banner */}
      {activeProviderFilter && activeProviderFilter !== 'ALL' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-teal-50/90 border border-teal-200 px-4 py-2.5 rounded-2xl text-xs shadow-2xs">
          <div className="flex items-center gap-2 text-teal-900 font-medium">
            <Filter className="w-4 h-4 text-teal-600 shrink-0" />
            <span>
              Active Provider Filter: <strong className="font-bold text-teal-950">{getProviderDisplayName(activeProviderFilter, providersMap)}</strong>
            </span>
            <span className="text-[11px] bg-teal-100 text-teal-800 font-semibold px-2 py-0.5 rounded-full">
              {displayedBills.length} of {bills.length} statement{bills.length === 1 ? '' : 's'} shown
            </span>
          </div>
          <button
            onClick={() => setProviderFilter('ALL')}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-teal-100 text-teal-700 hover:text-teal-900 border border-teal-200 rounded-xl font-bold text-xs shadow-2xs transition cursor-pointer self-start sm:self-auto"
            title="Clear filter and view all provider statements"
          >
            <X className="w-3.5 h-3.5" />
            <span>Show All Practice Providers</span>
          </button>
        </div>
      )}

      {/* -- Dynamic Provider Bill Statements -- */}
      {!selectedCaseId ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto border border-teal-100">
            <User className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Select a Clinical Patient Case</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
              Please select an active clinical patient case from the dropdown menu above to view or generate provider billing statements.
            </p>
          </div>
        </div>
      ) : bills.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto border border-teal-100">
            <Receipt className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">No Provider Bills Found for This Case</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
              There are currently no provider billing statements generated for case {caseData?.caseId || selectedCaseId}. You can create one dynamically using the button below.
            </p>
          </div>
          <button
            onClick={() => setShowCreateBillModal(true)}
            className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-sm inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" /> Create First Provider Bill
          </button>
        </div>
      ) : displayedBills.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">No Provider Bills Match Filter</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
              No billing statements for <strong className="text-slate-800">{getProviderDisplayName(activeProviderFilter, providersMap)}</strong> exist under case {caseData?.caseId || selectedCaseId}. There are {bills.length} statement(s) for other practice providers.
            </p>
          </div>
          <button
            onClick={() => setProviderFilter('ALL')}
            className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-sm inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <X className="w-4 h-4" /> Clear Filter / Show All Practice Providers
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {displayedBills.map((bill) => (
            <div key={bill.id} className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between space-y-4 hover:border-teal-300 hover:shadow-md transition">
              <div>
                <div className="flex items-center justify-between mb-2 gap-1">
                  <span className="text-[11px] font-extrabold text-teal-700 truncate">{bill.serviceCategory || 'Clinical Practice Modality'}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                      bill.status === 'FINALISED_DEMO' || bill.status === 'FINALIZED' ? 'bg-slate-100 text-slate-700 border border-slate-200' :
                      bill.status === 'CONFIGURATION_PENDING' ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                      'bg-teal-50 text-teal-700 border border-teal-200'
                    }`}>
                      {formatStatus(bill.status || 'ISSUED')}
                    </span>
                    <button
                      onClick={() => handleDeleteBill(bill)}
                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      title="Delete Provider Bill Statement"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">{bill.providerName}</h3>
                <p className="text-xs text-slate-500 font-mono">Statement #{bill.statementNumber || 'N/A'}</p>

                <div className="border-t border-slate-100 pt-3 mt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Charges:</span>
                    <span className="font-bold text-slate-900 font-tabular font-mono">{formatCurrency(bill.totals?.totalCharges || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payments:</span>
                    <span className="font-semibold text-emerald-600 font-tabular font-mono">{formatCurrency(bill.totals?.totalPayments || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Adjustments:</span>
                    <span className="font-semibold text-amber-600 font-tabular font-mono">{formatCurrency(bill.totals?.totalAdjustments || 0)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-2 font-bold text-xs sm:text-sm">
                    <span className="text-slate-900">Balance Due:</span>
                    <span className="text-teal-700 font-tabular font-mono">{formatCurrency(bill.totals?.balanceDue || 0)}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                <button
                  onClick={() => navigate(`/billing/bills/${bill.id}`)}
                  className="flex-1 py-2 bg-teal-600 hover:bg-teal-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-xs transition text-center cursor-pointer"
                >
                  Open Ledger
                </button>
                <button
                  onClick={() => navigate(`/cms-1500/${bill.id}/preview`)}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-800 text-xs font-bold rounded-xl transition text-center cursor-pointer border border-slate-200"
                >
                  CMS-1500
                </button>
                {!['FINALIZED', 'FINALISED', 'FINALISED_DEMO'].includes(bill.status) ? (
                  <button
                    onClick={() => handleOpenEditModal(bill)}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-800 text-xs font-bold rounded-xl transition flex items-center gap-1 cursor-pointer border border-slate-200"
                    title="Edit Individual CPT Service Lines"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-teal-600" /> Edit
                  </button>
                ) : (
                  <span
                    className="px-2.5 py-2 bg-slate-100 text-slate-400 text-xs font-bold rounded-xl flex items-center gap-1 border border-slate-200 cursor-not-allowed"
                    title="Finalized statement is locked"
                  >
                    <Lock className="w-3.5 h-3.5" /> Locked
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* -- Interactive Create Bill Modal -- */}
      <CreateBillModal
        isOpen={showCreateBillModal}
        onClose={() => setShowCreateBillModal(false)}
        selectedCaseId={selectedCaseId}
        onBillCreated={() => loadBills(selectedCaseId)}
      />

      {/* -- Interactive Line-Level CPT Edit Modal -- */}
      {editingBill && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveEditCharges} className="bg-white p-6 rounded-3xl shadow-2xl max-w-3xl w-full border border-slate-200 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-teal-600" /> Edit CPT Service Lines
                </h3>
                <p className="text-xs text-slate-500">
                  {editingBill.providerName} • Statement #{editingBill.statementNumber} • {editingLines.length} line(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBill(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-3 pr-1 flex-1">
              {editingLines.map((line, idx) => {
                const lineTotal = calculateLineTotal(line);
                return (
                  <div key={line.id || idx} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-extrabold text-slate-700 uppercase">Line #{idx + 1}</span>
                        {line.appointmentId && (
                          <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-bold">
                            Appt Linked • Index {(line.appointmentLineIndex ?? 0) + 1}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono font-extrabold text-teal-700">
                        Line Total: {formatCurrency(lineTotal)} ({Math.max(1, parseInt(line.units, 10) || 1)} × {formatCurrency(Number(line.charge) || 0)})
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">DOS</label>
                        <input
                          type="text"
                          value={line.dos}
                          onChange={(e) => handleUpdateEditingLineField(idx, 'dos', e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">CPT *</label>
                        <input
                          type="text"
                          required
                          value={line.cptCode}
                          onChange={(e) => handleUpdateEditingLineField(idx, 'cptCode', e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Description</label>
                        <input
                          type="text"
                          value={line.description}
                          onChange={(e) => handleUpdateEditingLineField(idx, 'description', e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Units *</label>
                        <input
                          type="number"
                          min="1"
                          required
                          value={line.units}
                          onChange={(e) => handleUpdateEditingLineField(idx, 'units', e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-lg border border-slate-200 bg-white text-right"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Unit Charge ($) *</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          value={line.charge}
                          onChange={(e) => handleUpdateEditingLineField(idx, 'charge', e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-lg border border-slate-200 bg-white text-right"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-2 text-xs">
                      {['modifier1', 'modifier2', 'modifier3', 'modifier4'].map((modField, mIdx) => (
                        <div key={modField}>
                          <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Mod {mIdx + 1}</label>
                          <input
                            type="text"
                            maxLength={5}
                            value={line[modField]}
                            onChange={(e) => handleUpdateEditingLineField(idx, modField, e.target.value)}
                            className="w-full px-2 py-1 text-xs font-mono rounded-lg border border-slate-200 bg-white"
                            placeholder="-"
                          />
                        </div>
                      ))}
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Dx Ptr</label>
                        <input
                          type="text"
                          maxLength={10}
                          value={line.diagPointer}
                          onChange={(e) => handleUpdateEditingLineField(idx, 'diagPointer', e.target.value)}
                          className="w-full px-2 py-1 text-xs font-mono rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200 flex-wrap gap-3">
              <div className="text-xs">
                <span className="text-slate-500 font-semibold">Updated Bill Total: </span>
                <span className="font-mono font-extrabold text-teal-700 text-sm">
                  {formatCurrency(calculateBillLedgerTotals(editingLines).totalCharges)}
                </span>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBill(null)}
                  disabled={isSavingLineEdits}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingLineEdits}
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer disabled:opacity-50"
                >
                  {isSavingLineEdits ? 'Saving Lines...' : 'Save Line Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* PRINT-ONLY PROVIDER BILLING SUMMARY REPORT */}
      <div id="printable-provider-bills-report" className="hidden print:block printable-area space-y-4 bg-white text-slate-900 p-2">
        <div className="border-b-2 border-slate-900 pb-3">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-xl font-black text-slate-900 uppercase tracking-tight">F&amp;M HEALTH &amp; WELLNESS</h1>
              <h2 className="text-xs font-bold text-slate-700 uppercase mt-0.5">Four Practice Modality Provider Bills Ledger</h2>
            </div>
            <div className="text-right font-mono text-[10px] text-slate-600">
              <p>Case ID: <strong>{caseData?.caseId || selectedCaseId}</strong></p>
              <p>Patient: <strong>{caseData?.patientName || 'Patient Record'}</strong></p>
              <p>Generated: <strong>{new Date().toLocaleString()}</strong></p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 p-2 bg-slate-100 rounded text-xs font-mono border border-slate-300">
          <div>Total Charges: <strong>{formatCurrency(grandTotalCharges)}</strong></div>
          <div>Payments: <strong>{formatCurrency(grandTotalPayments)}</strong></div>
          <div>Adjustments: <strong>{formatCurrency(grandTotalAdjustments)}</strong></div>
          <div>Balance Due: <strong className="text-emerald-800">{formatCurrency(grandBalanceDue)}</strong></div>
        </div>

        <table className="w-full text-left text-xs border-collapse border border-slate-300">
          <thead className="bg-slate-200 text-slate-900 font-bold uppercase text-[9px] border-b border-slate-400">
            <tr>
              <th className="p-2 border-r border-slate-300">Practice Provider</th>
              <th className="p-2 border-r border-slate-300">Statement #</th>
              <th className="p-2 border-r border-slate-300">Statement Date</th>
              <th className="p-2 text-right border-r border-slate-300">Total Billed</th>
              <th className="p-2 text-right border-r border-slate-300">Payments</th>
              <th className="p-2 text-right border-r border-slate-300">Adjustments</th>
              <th className="p-2 text-right border-r border-slate-300">Balance Due</th>
              <th className="p-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-300">
            {bills.map((b) => (
              <tr key={b.id || b.statementNumber} className="font-mono text-[11px] print-avoid-break">
                <td className="p-2 border-r border-slate-200 font-bold">{b.providerName}</td>
                <td className="p-2 border-r border-slate-200">{b.statementNumber}</td>
                <td className="p-2 border-r border-slate-200">{b.statementDate}</td>
                <td className="p-2 text-right border-r border-slate-200">{formatCurrency(b.totals?.totalCharges || 0)}</td>
                <td className="p-2 text-right border-r border-slate-200">{formatCurrency(b.totals?.totalPayments || 0)}</td>
                <td className="p-2 text-right border-r border-slate-200">{formatCurrency(b.totals?.totalAdjustments || 0)}</td>
                <td className="p-2 text-right border-r border-slate-200 font-bold">{formatCurrency(b.totals?.balanceDue || 0)}</td>
                <td className="p-2 text-center text-emerald-800 font-bold">{b.status || 'ISSUED'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Export Provider Bills Modal */}
      <ExportDataModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        title="Export Provider Billing Statements"
        subtitle={`Exporting ${bills.length} provider bills for case ${caseData?.caseId || selectedCaseId}`}
        data={bills.map(b => ({
          providerName: b.providerName,
          statementNumber: b.statementNumber,
          statementDate: b.statementDate,
          serviceCategory: b.serviceCategory || 'Clinical Practice Modality',
          totalCharges: b.totals?.totalCharges || 0,
          totalPayments: b.totals?.totalPayments || 0,
          totalAdjustments: b.totals?.totalAdjustments || 0,
          balanceDue: b.totals?.balanceDue || 0,
          status: b.status || 'ISSUED',
        }))}
        availableColumns={[
          { key: 'providerName', label: 'Practice Provider' },
          { key: 'statementNumber', label: 'Statement Number' },
          { key: 'statementDate', label: 'Statement Date' },
          { key: 'serviceCategory', label: 'Modality Category' },
          { key: 'totalCharges', label: 'Total Charges ($)', formatter: (v) => formatCurrency(v) },
          { key: 'totalPayments', label: 'Payments ($)', formatter: (v) => formatCurrency(v) },
          { key: 'totalAdjustments', label: 'Adjustments ($)', formatter: (v) => formatCurrency(v) },
          { key: 'balanceDue', label: 'Balance Due ($)', formatter: (v) => formatCurrency(v) },
          { key: 'status', label: 'Statement Status' },
        ]}
        defaultFilename={`case_bills_${caseData?.caseId || 'export'}`}
        printableContainerId="printable-provider-bills-report"
      />
    </div>
  );
};

