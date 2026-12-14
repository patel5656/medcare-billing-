// src/pages/clinical/AssessmentsAndFormsPage.jsx
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { UnifiedPacketViewer } from '../../components/packets/UnifiedPacketViewer';
import { apiCaseService } from '../../services/api/apiCaseService';
import { useAuthStore } from '../../store/authStore';
import { Clock, User, ShieldAlert } from 'lucide-react';

const PROVIDER_TO_TAB = {
  'prov-josmic': 'JOSMIC',
  'prov-anik': 'ANIK',
  'prov-davs': 'DAVS',
  'prov-tpi': 'TPI',
  'prov-tecar': 'TECAR',
  'prov-counselor': 'COUNSELOR',
};

const VALID_TABS = ['JOSMIC', 'ANIK', 'DAVS', 'TPI', 'TECAR', 'COUNSELOR'];

export const AssessmentsAndFormsPage = () => {
  const { currentUser } = useAuthStore();
  const [searchParams] = useSearchParams();
  const isDoctor = currentUser?.role === 'Doctor';
  const isTherapist = currentUser?.role === 'Therapist';

  const getRequestedTab = () => {
    const paramTab = (searchParams.get('tab') || '').toUpperCase();
    const paramProvider = (searchParams.get('provider') || '').toLowerCase();
    if (VALID_TABS.includes(paramTab)) return paramTab;
    if (PROVIDER_TO_TAB[paramProvider]) return PROVIDER_TO_TAB[paramProvider];
    return '';
  };

  const getInitialTab = () => {
    const requestedTab = getRequestedTab();
    if (isDoctor) {
      if (requestedTab === 'COUNSELOR') return 'COUNSELOR';
      return 'JOSMIC';
    }
    if (isTherapist) {
      if (requestedTab) return requestedTab;
      return 'COUNSELOR';
    }
    if (requestedTab) return requestedTab;
    return 'ANIK';
  };

  const [activeTab, setActiveTab] = useState(getInitialTab);
  const [cases, setCases] = useState([]);
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [isCaseDropdownOpen, setIsCaseDropdownOpen] = useState(false);

  // Enforce role-based default tabs and capture direct URL/provider attempts cleanly
  useEffect(() => {
    const requestedTab = getRequestedTab();
    if (isDoctor) {
      if (requestedTab === 'COUNSELOR') {
        setActiveTab('COUNSELOR');
        return;
      }
      if (!['JOSMIC', 'COUNSELOR'].includes(activeTab)) {
        setActiveTab('JOSMIC');
      }
      return;
    }
    if (isTherapist) {
      if (requestedTab && requestedTab !== activeTab) {
        setActiveTab(requestedTab);
      } else if (!VALID_TABS.includes(activeTab)) {
        setActiveTab('COUNSELOR');
      }
    }
  }, [isDoctor, isTherapist, activeTab, searchParams]);

  useEffect(() => {
    apiCaseService.getCases().then(res => {
      setCases(res);
      if (res && res.length > 0) {
        setSelectedCaseId(res[0].id);
      }
    }).catch(console.error);
  }, []);

  const selectedCase = cases.find(c => c.id === selectedCaseId) || null;

  // Tab definitions: Doctor sees ONLY MD Consultation (JOSMIC); Therapist sees ONLY Counseling (COUNSELOR)
  const allTabs = [
    {
      id: 'JOSMIC',
      label: 'FM MD Consultation (MD Report)',
      activeCls: 'bg-teal-600 text-white shadow-sm',
      allowedForDoctor: true,
      allowedForTherapist: false,
    },
    {
      id: 'ANIK',
      label: 'FM Laser Therapy (Assessment & Procedure)',
      activeCls: 'bg-violet-600 text-white shadow-sm',
      allowedForDoctor: false,
      allowedForTherapist: false,
    },
    {
      id: 'DAVS',
      label: 'Shockwave (ESWT Shockwave Form)',
      activeCls: 'bg-blue-600 text-white shadow-sm',
      allowedForDoctor: false,
      allowedForTherapist: false,
    },
    {
      id: 'TPI',
      label: 'FM Trigger Point Injection (TPI Form)',
      activeCls: 'bg-amber-600 text-white shadow-sm',
      allowedForDoctor: false,
      allowedForTherapist: false,
    },
    {
      id: 'TECAR',
      label: 'FM TECAR Therapy (TECAR Form)',
      activeCls: 'bg-rose-600 text-white shadow-sm',
      allowedForDoctor: false,
      allowedForTherapist: false,
    },
    {
      id: 'COUNSELOR',
      label: 'FM Counseling Center (Forms 1-10)',
      activeCls: 'bg-indigo-600 text-white shadow-sm',
      allowedForDoctor: false,
      allowedForTherapist: true,
    },
  ];

  const visibleTabs = isDoctor
    ? allTabs.filter(t => t.allowedForDoctor)
    : (isTherapist ? allTabs.filter(t => t.allowedForTherapist) : allTabs);

  const renderForbiddenCard = (modalityLabel) => (
    <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3 shadow-sm">
      <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <h2 className="text-base font-bold text-slate-900">403 - Access Forbidden</h2>
      <p className="text-xs text-slate-500 max-w-md mx-auto">
        {isTherapist
          ? `Counselor accounts are restricted to Counseling assessment forms only. Access to ${modalityLabel} is restricted.`
          : `Doctor accounts are restricted to MD Consultation assessment forms only. Access to ${modalityLabel} is restricted.`}
      </p>
    </div>
  );

  return (
    <div className="space-y-4 print:space-y-0 print:m-0 print:p-0">
      <div className="assessments-page-header relative z-30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Assessments & Clinical Procedure Forms</h1>
          <p className="text-xs text-slate-500">Provider-specific specialized evaluation and therapy session documentation forms</p>
        </div>
        
        {/* Global Case Selector */}
        <div className="relative bg-white p-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-2 max-w-sm w-full">
          <User className="w-5 h-5 text-teal-600 shrink-0 ml-1" />
          <div className="flex-1 min-w-0 relative">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-0.5">Select Patient Case</label>
            <button
              onClick={() => setIsCaseDropdownOpen(!isCaseDropdownOpen)}
              className="w-full flex items-center justify-between text-left text-xs font-bold text-slate-900 bg-transparent outline-none cursor-pointer focus:outline-none"
            >
              <span className="block truncate pr-2">{selectedCase ? `${selectedCase.patientName} (${selectedCase.caseId})` : '-- Select a Patient Case --'}</span>
              <svg className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isCaseDropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
            </button>
            
            {isCaseDropdownOpen && (
              <div className="absolute top-full right-0 mt-4 w-80 bg-white border border-slate-200 rounded-lg shadow-xl z-[100] max-h-60 overflow-y-auto">
                <div 
                  className="px-3 py-2.5 text-xs text-slate-500 hover:bg-slate-50 cursor-pointer border-b border-slate-100"
                  onClick={() => { setSelectedCaseId(''); setIsCaseDropdownOpen(false); }}
                >
                  -- Select a Patient Case --
                </div>
                {cases.map(c => (
                  <div 
                    key={c.id} 
                    className={`px-3 py-2.5 text-xs font-bold cursor-pointer hover:bg-slate-50 transition-colors ${selectedCaseId === c.id ? 'bg-teal-50 text-teal-700 border-l-2 border-teal-500' : 'text-slate-800 border-l-2 border-transparent'}`}
                    onClick={() => { setSelectedCaseId(c.id); setIsCaseDropdownOpen(false); }}
                  >
                    {c.patientName} ({c.caseId})
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modality Tabs */}
      <div className="modality-tabs-bar relative z-20 flex items-center gap-2 bg-white p-1.5 pb-2 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto print:hidden [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-slate-100 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 hover:[&::-webkit-scrollbar-thumb]:bg-slate-400 [&::-webkit-scrollbar-thumb]:rounded-full">
        {visibleTabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === tab.id ? tab.activeCls : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content Rendering */}
      {activeTab === 'JOSMIC' && (
        isTherapist
          ? renderForbiddenCard('FM MD Consultation')
          : <UnifiedPacketViewer providerId="prov-josmic" selectedCase={selectedCase} />
      )}

      {activeTab === 'COUNSELOR' && (
        isDoctor
          ? renderForbiddenCard('FM Counseling Center')
          : <UnifiedPacketViewer providerId="prov-counselor" selectedCase={selectedCase} />
      )}

      {activeTab === 'ANIK' && (
        (isDoctor || isTherapist)
          ? renderForbiddenCard('FM Laser Therapy')
          : <UnifiedPacketViewer providerId="prov-anik" selectedCase={selectedCase} />
      )}

      {activeTab === 'DAVS' && (
        (isDoctor || isTherapist)
          ? renderForbiddenCard('Shockwave')
          : <UnifiedPacketViewer providerId="prov-davs" selectedCase={selectedCase} />
      )}

      {activeTab === 'TPI' && (
        (isDoctor || isTherapist)
          ? renderForbiddenCard('FM Trigger Point Injections')
          : <UnifiedPacketViewer providerId="prov-tpi" selectedCase={selectedCase} />
      )}

      {activeTab === 'TECAR' && (
        (isDoctor || isTherapist)
          ? renderForbiddenCard('FM TECAR Therapy')
          : <UnifiedPacketViewer providerId="prov-tecar" selectedCase={selectedCase} />
      )}
    </div>
  );
};
