// src/components/packets/UnifiedPacketViewer.jsx
import React, { useState, useEffect } from 'react';
import { PACKET_MANIFESTS } from '../../constants/packetManifests';
import { resolveClinicAddress } from '../../constants/clinicLocations';
import { apiBillingService } from '../../services/api/apiBillingService';
import { apiClinicalNoteService } from '../../services/api/apiClinicalNoteService';
import { apiCaseService } from '../../services/api/apiCaseService';
import { apiAppointmentService } from '../../services/api/apiAppointmentService';
import { filterAndSortCounselingVisits } from './counselor/CounselorTreatmentSummaryForm';
import { 
  filterAndSortMdConsultationVisits, 
  buildMdConsultationStatementRows 
} from '../../utils/mdConsultationBillingHelper';
import { mapBillToCms1500Claims } from '../../utils/cmsMapper';
import { matchesProviderFilter } from '../../utils/providerFilterUtils';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { ROLES } from '../../constants/rolePermissions';

// Common Components
import { PrintableBillingStatement } from './common/PrintableBillingStatement';
import { BillingCoverPage } from './common/BillingCoverPage';
import { CmsRedGridForm } from '../cms/CmsRedGridForm';

// ANIK Components
import { AnikCoverPage } from './anik/AnikCoverPage';
import { AnikBillingStatement } from './anik/AnikBillingStatement';
import { AnikTherapyAssessmentForm } from './anik/AnikTherapyAssessmentForm';
import { AnikLaserProcedureForm } from './anik/AnikLaserProcedureForm';
import { AnikNarrativeReport } from './anik/AnikNarrativeReport';
import { AnikFinalReport } from './anik/AnikFinalReport';

// DAV'S Components
import { DavCoverPage } from './davs/DavCoverPage';
import { DavEswtProcedureForm } from './davs/DavEswtProcedureForm';
import { DavProgressNote } from './davs/DavProgressNote';
import { DavFinalNarrative } from './davs/DavFinalNarrative';

// JOSMIC Components
import { JosmicCoverPage } from './josmic/JosmicCoverPage';
import { JosmicBillingStatement } from './josmic/JosmicBillingStatement';
import { JosmicPainManagementReport } from './josmic/JosmicPainManagementReport';

// Counselor Components
import { CounselorCoverPage } from './counselor/CounselorCoverPage';
import { CounselorTreatmentSummaryForm } from './counselor/CounselorTreatmentSummaryForm';
import { CounselorPsychiatricReportForm } from './counselor/CounselorPsychiatricReportForm';
import { CounselorDiagnosticImpressionForm } from './counselor/CounselorDiagnosticImpressionForm';
import { CounselorCourseOfCareForm } from './counselor/CounselorCourseOfCareForm';
import { CounselorSessionNotesPart1Form } from './counselor/CounselorSessionNotesPart1Form';
import { CounselorSessionNotesPart2Form } from './counselor/CounselorSessionNotesPart2Form';
import { CounselorDischargePlanForm } from './counselor/CounselorDischargePlanForm';
import { CounselorBillingStatementPart1Form } from './counselor/CounselorBillingStatementPart1Form';
import { CounselorBillingStatementPart2Form } from './counselor/CounselorBillingStatementPart2Form';
import { CounselorAssessmentForm } from './counselor/CounselorAssessmentForm';

// TPI Components
import { TpiCoverPage } from './tpi/TpiCoverPage';
import { TpiAssessmentForm } from './tpi/TpiAssessmentForm';
import { TpiProcedureForm } from './tpi/TpiProcedureForm';
import { TpiInjectionReport } from './tpi/TpiInjectionReport';

// TECAR Components
import { TecarCoverPage } from './tecar/TecarCoverPage';
import { TecarAssessmentForm } from './tecar/TecarAssessmentForm';
import { TecarProcedureForm } from './tecar/TecarProcedureForm';
import { TecarDoctorReport } from './tecar/TecarDoctorReport';

import { PatientFinalTreatmentReport } from './general/PatientFinalTreatmentReport';

// AI Doctor's Note Workspace
import { AiDoctorsNoteWorkspace } from './ai/AiDoctorsNoteWorkspace';

import { 
  Printer, Download, Eye, Edit3, Lock, Unlock, ZoomIn, ZoomOut, 
  Maximize2, ChevronLeft, ChevronRight, FileCheck, AlertCircle, Sparkles, FileText, RotateCcw, User, ShieldAlert
} from 'lucide-react';
import { triggerPrint, exportPacketToPDF } from '../../utils/exportUtils';

const getInitialZoom = () => {
  if (typeof window === 'undefined') return 0.9;
  const w = window.innerWidth;
  if (w < 480) return 0.38; // Small phones (iPhone/Galaxy S)
  if (w < 640) return 0.44; // Larger phones
  if (w < 1024) return 0.7;  // Tablets
  return 0.9;               // Desktop
};

export const UnifiedPacketViewer = ({ providerId = 'prov-anik', initialBlank = false, selectedCase = null }) => {
  const manifest = PACKET_MANIFESTS[providerId] || PACKET_MANIFESTS['prov-anik'];
  const [internalCases, setInternalCases] = useState([]);
  const [internalSelectedCaseId, setInternalSelectedCaseId] = useState('');
  
  const [bill, setBill] = useState(null);
  const [cmsClaims, setCmsClaims] = useState([]);
  const [latestNote, setLatestNote] = useState(null);
  const [counselingVisits, setCounselingVisits] = useState([]);
  const [mdConsultVisits, setMdConsultVisits] = useState([]);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState({ current: 0, total: 0 });
  
  const [activeTabFilter, setActiveTabFilter] = useState('ALL');
  const [zoomLevel, setZoomLevel] = useState(getInitialZoom);
  const [isLocked, setIsLocked] = useState(false);
  const [blankPracticeMode, setBlankPracticeMode] = useState(initialBlank);
  const [qaMode, setQaMode] = useState(false);

  const { addToast } = useUIStore();
  const { currentUser } = useAuthStore();
  const isDoctor = currentUser?.role === ROLES.DOCTOR;
  const isTherapist = currentUser?.role === ROLES.THERAPIST;
  const isBlockedProviderForDoctor = isDoctor && providerId !== 'prov-josmic';
  const isBlockedProviderForTherapist = isTherapist && providerId !== 'prov-counselor';
  const isBlockedProviderForRole = isBlockedProviderForDoctor || isBlockedProviderForTherapist;

  const visiblePages = React.useMemo(() => {
    if (isBlockedProviderForRole) return [];
    if (isDoctor && providerId === 'prov-josmic') {
      return manifest.pages.filter(
        (p) => p.pageNumber >= 4 && !['COVER', 'BILLING', 'CMS-1500'].includes(p.type)
      );
    }

    // Dynamically match CMS-1500 pages to the number of claims (1 completed visit = 1 claim = 1 CMS-1500 form)
    const claimCount = !blankPracticeMode && Array.isArray(cmsClaims) ? cmsClaims.length : 0;
    if (claimCount <= 0) {
      return manifest.pages;
    }

    const result = [];
    let insertedCms = false;
    let insertedAnikProc = false;
    for (const p of manifest.pages) {
      if (p.type === 'CMS-1500') {
        if (!insertedCms) {
          insertedCms = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `${providerId}-cms-${i + 1}`,
              title: `CMS-1500 Claim (Claim ${i + 1})`,
              claimIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'AnikLaserProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `anik-proc-${i + 1}`,
              title: `Laser Procedure Form (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'TecarProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `tecar-proc-${i + 1}`,
              title: `FM TECAR Procedure Log (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'DavEswtProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `dav-proc-${i + 1}`,
              title: `Shockwave Procedure Form (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'TpiProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `tpi-proc-${i + 1}`,
              title: `FM Trigger Point Procedure (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else {
        result.push(p);
      }
    }
    return result.map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
  }, [isBlockedProviderForRole, isDoctor, providerId, manifest.pages, cmsClaims, blankPracticeMode]);

  // Load cases from DB if none provided
  useEffect(() => {
    if (isBlockedProviderForRole) return;
    if (!selectedCase) {
      apiCaseService.getCases().then(res => {
        setInternalCases(res || []);
        if (res && res.length > 0) {
          setInternalSelectedCaseId(res[0].id);
        }
      }).catch(err => {
        console.error('Failed to load DB cases in UnifiedPacketViewer:', err);
      });
    }
  }, [selectedCase, isBlockedProviderForRole]);

  // Determine active effective case
  const baseEffectiveCase = selectedCase || internalCases.find(c => c.id === internalSelectedCaseId) || internalCases[0] || null;
  const effectiveCase = React.useMemo(() => {
    if (!baseEffectiveCase) return null;
    return {
      ...baseEffectiveCase,
      clinicAddress: resolveClinicAddress(baseEffectiveCase),
    };
  }, [baseEffectiveCase]);

  const billMap = { 
    'prov-anik': 'bill-anik-001', 
    'prov-davs': 'bill-davs-001', 
    'prov-josmic': 'bill-josmic-001',
    'prov-counselor': 'bill-counselor-001',
    'prov-tpi': 'bill-tpi-001',
    'prov-tecar': 'bill-tecar-001'
  };
  const targetBillId = billMap[providerId] || 'bill-anik-001';

  useEffect(() => {
    setBlankPracticeMode(initialBlank);
  }, [initialBlank]);

  useEffect(() => {
    const fetchBillAndClaims = async () => {
      try {
        if (isBlockedProviderForRole) return;
        if (!effectiveCase) return;
        const caseIdentifier = effectiveCase.id || effectiveCase.caseId;

        if (isDoctor) {
          setBill(null);
          setCmsClaims([]);
        } else if (p.type === 'PROCEDURE' && p.componentKey === 'TecarProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `tecar-proc-${i + 1}`,
              title: `FM TECAR Procedure Log (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'DavEswtProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `dav-proc-${i + 1}`,
              title: `Shockwave Procedure Form (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'TpiProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `tpi-proc-${i + 1}`,
              title: `FM Trigger Point Procedure (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else {
          const res = await apiBillingService.getFourBillsByCase(caseIdentifier).catch(() => null);
          
          let providerBill = res?.allBills?.find(b => matchesProviderFilter(b.providerId, b.providerName, providerId));
          if (!providerBill && effectiveCase?.bills && Array.isArray(effectiveCase.bills)) {
            providerBill = effectiveCase.bills.find(b => matchesProviderFilter(b.providerId, b.providerName, providerId)) || null;
          }

          if (providerBill) {
            const lines = providerBill.serviceLines || providerBill.lineItems || [];
            providerBill.serviceLines = lines;
            providerBill.lineItems = lines;
            setBill(providerBill);
            const providerConfig = {
              id: providerId,
              identifiers: providerBill.identifiers || { 
                taxId: providerBill.providerTaxId || providerBill.provider?.identifiers?.taxId || '',
                npi: providerBill.providerNpi || providerBill.provider?.identifiers?.npi || '',
                ssnOrEin: providerBill.providerSsnOrEin || providerBill.provider?.identifiers?.ssnOrEin || 'EIN'
              },
              renderingProvider: providerBill.renderingProvider || {},
              serviceFacility: providerBill.serviceFacility || {},
              billingProvider: providerBill.billingProvider || {},
              defaultPlaceOfService: '11',
            };
            const claims = mapBillToCms1500Claims(providerBill, effectiveCase, providerConfig);
            setCmsClaims(claims);
          } else if (p.type === 'PROCEDURE' && p.componentKey === 'TecarProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `tecar-proc-${i + 1}`,
              title: `FM TECAR Procedure Log (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'DavEswtProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `dav-proc-${i + 1}`,
              title: `Shockwave Procedure Form (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'TpiProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `tpi-proc-${i + 1}`,
              title: `FM Trigger Point Procedure (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else {
            setBill(null);
            setCmsClaims([]);
          }
        }

        // Fetch latest clinical note for this case & provider
        try {
          const notes = await apiClinicalNoteService.getNotes({ caseId: caseIdentifier, providerId });
          if (notes && notes.length > 0) {
            const sorted = notes.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
            setLatestNote(sorted[0].content || sorted[0]);
          } else if (effectiveCase?.clinicalNotes && effectiveCase.clinicalNotes.length > 0) {
            const cNotes = effectiveCase.clinicalNotes.filter(n => n.providerId === providerId || providerId === 'prov-counselor');
            if (cNotes.length > 0) {
              setLatestNote(cNotes[0].content || cNotes[0]);
            } else if (p.type === 'PROCEDURE' && p.componentKey === 'TecarProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `tecar-proc-${i + 1}`,
              title: `FM TECAR Procedure Log (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'DavEswtProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `dav-proc-${i + 1}`,
              title: `Shockwave Procedure Form (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'TpiProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `tpi-proc-${i + 1}`,
              title: `FM Trigger Point Procedure (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else {
              setLatestNote(null);
            }
          } else if (p.type === 'PROCEDURE' && p.componentKey === 'TecarProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `tecar-proc-${i + 1}`,
              title: `FM TECAR Procedure Log (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'DavEswtProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `dav-proc-${i + 1}`,
              title: `Shockwave Procedure Form (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else if (p.type === 'PROCEDURE' && p.componentKey === 'TpiProcedureForm') {
        if (!insertedAnikProc) {
          insertedAnikProc = true;
          for (let i = 0; i < claimCount; i++) {
            result.push({
              ...p,
              id: `tpi-proc-${i + 1}`,
              title: `FM Trigger Point Procedure (Session ${i + 1})`,
              pageIndex: i,
            });
          }
        }
      } else {
            setLatestNote(null);
          }
        } catch (e) {
          console.error('Failed to fetch clinical note data:', e);
        }
      } catch (err) {
        console.error('Failed to fetch DB billing data:', err);
      }
    };
    fetchBillAndClaims();
  }, [effectiveCase?.id, effectiveCase?.caseId, providerId, isDoctor, isBlockedProviderForRole]);

  // Fetch real-time counseling visits for provider prov-counselor (blocked for Doctor)
  useEffect(() => {
    if (!isBlockedProviderForRole && !isDoctor && providerId === 'prov-counselor' && effectiveCase) {
      const patientId = effectiveCase.patientId || effectiveCase.patient?.id;
      if (patientId) {
        apiAppointmentService.getAllAppointments({ patientId })
          .then(res => {
            const list = Array.isArray(res) ? res : (res?.appointments || []);
            const filtered = filterAndSortCounselingVisits(list, effectiveCase.id, effectiveCase.caseId);
            setCounselingVisits(filtered);
          })
          .catch(err => {
            console.error('Failed to load counseling visits in UnifiedPacketViewer:', err);
          });
      }
    }
  }, [isDoctor, providerId, effectiveCase?.id, effectiveCase?.caseId, effectiveCase?.patientId, effectiveCase?.patient?.id]);

  // Fetch real-time MD consultation visits for provider prov-josmic (not needed for Doctor's pages 4-7)
  useEffect(() => {
    if (!isDoctor && providerId === 'prov-josmic' && effectiveCase) {
      const patientId = effectiveCase.patientId || effectiveCase.patient?.id;
      if (patientId) {
        apiAppointmentService.getAllAppointments({ patientId })
          .then(res => {
            const list = Array.isArray(res) ? res : (res?.appointments || []);
            const filtered = filterAndSortMdConsultationVisits(
              list, 
              effectiveCase.id, 
              effectiveCase.caseId, 
              patientId
            );
            setMdConsultVisits(filtered);
          })
          .catch(err => {
            console.error('Failed to load MD consultation visits in UnifiedPacketViewer:', err);
          });
      }
    }
  }, [isDoctor, providerId, effectiveCase?.id, effectiveCase?.caseId, effectiveCase?.patientId, effectiveCase?.patient?.id]);

  // Adjust zoom on screen resize
  useEffect(() => {
    const handleResize = () => {
      const targetZoom = getInitialZoom();
      if (window.innerWidth < 640 && zoomLevel > 0.6) {
        setZoomLevel(targetZoom);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [zoomLevel]);

  const totalVisiblePages = visiblePages.length;

  const handlePrint = async () => {
    if (isBlockedProviderForRole || totalVisiblePages === 0) return;
    if (activeTabFilter !== 'ALL') {
      setActiveTabFilter('ALL');
      await new Promise(r => setTimeout(r, 100));
    }
    triggerPrint('printable-packet');
    addToast(`Opening print dialog for ${manifest.providerName} packet (${totalVisiblePages} pages)...`, 'info');
  };

  const handleDownloadPdf = async () => {
    if (isBlockedProviderForRole || totalVisiblePages === 0) return;
    if (isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    setIsExportingPdf(true);
    setDownloadProgress({ current: 0, total: totalVisiblePages });

    const prevFilter = activeTabFilter;
    if (prevFilter !== 'ALL') {
      setActiveTabFilter('ALL');
      await new Promise(r => setTimeout(r, 150));
    }

    // Two animation frames to allow React to paint the unscaled, clean 1:1 layout
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

    try {
      const patientNameSafe = (effectiveCase?.patientName || effectiveCase?.patient?.firstName || 'Patient')
        .replace(/[^a-zA-Z0-9_-]/g, '_');
      const caseNumSafe = (effectiveCase?.caseId || effectiveCase?.id || 'Report')
        .replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `${patientNameSafe}_MD_Consultation_Packet_${caseNumSafe}.pdf`;

      addToast(`Generating complete ${totalVisiblePages}-page PDF for direct download...`, 'info');
      await exportPacketToPDF('printable-packet', filename, (prog) => {
        setDownloadProgress(prog);
      });
      addToast(`Downloaded ${filename} (${totalVisiblePages} pages)!`, 'success');
    } catch (err) {
      console.error('Failed to download PDF packet:', err);
      addToast(err?.message || 'Failed to download PDF', 'error');
    } finally {
      if (prevFilter !== 'ALL') {
        setActiveTabFilter(prevFilter);
      }
      setIsExportingPdf(false);
      setIsDownloadingPdf(false);
      setDownloadProgress({ current: 0, total: 0 });
    }
  };

  const handleFinaliseLock = () => {
    setIsLocked(!isLocked);
    addToast(isLocked ? 'Document unlocked for editing.' : 'Document finalized & locked read-only.', isLocked ? 'info' : 'success');
  };

  const toggleBlankPracticeMode = () => {
    setBlankPracticeMode(!blankPracticeMode);
    addToast(
      !blankPracticeMode ? 'Switched to Blank Practice Form (All fields empty for custom typing/printing).' : `Loaded Real Database Case Data (${effectiveCase ? effectiveCase.patientName : 'DB Case'}).`,
      'info'
    );
  };

  const handleFitScreen = () => {
    setZoomLevel(getInitialZoom());
  };

  const handleCmsClaimChange = async (updatedClaim) => {
    if (!bill || !bill.id) return;
    try {
      const existingSignatures = typeof bill.cmsSignatures === 'string'
        ? JSON.parse(bill.cmsSignatures)
        : (bill.cmsSignatures || {});

      const newSignatures = {
        ...existingSignatures,
        box1: updatedClaim.box1 !== undefined ? updatedClaim.box1 : existingSignatures.box1,
        box3Sex: updatedClaim.box3Sex !== undefined ? updatedClaim.box3Sex : existingSignatures.box3Sex,
        box6Relation: updatedClaim.box6Relation !== undefined ? updatedClaim.box6Relation : existingSignatures.box6Relation,
        box8Status: updatedClaim.box8Status !== undefined ? updatedClaim.box8Status : existingSignatures.box8Status,
        box8EmploymentStatus: updatedClaim.box8EmploymentStatus !== undefined ? updatedClaim.box8EmploymentStatus : existingSignatures.box8EmploymentStatus,
        box10Employment: updatedClaim.box10Employment !== undefined ? updatedClaim.box10Employment : existingSignatures.box10Employment,
        box10AutoAccident: updatedClaim.box10AutoAccident !== undefined ? updatedClaim.box10AutoAccident : existingSignatures.box10AutoAccident,
        box10OtherAccident: updatedClaim.box10OtherAccident !== undefined ? updatedClaim.box10OtherAccident : existingSignatures.box10OtherAccident,
        box10State: updatedClaim.box10State !== undefined ? updatedClaim.box10State : existingSignatures.box10State,
        box11InsuredSex: updatedClaim.box11InsuredSex !== undefined ? updatedClaim.box11InsuredSex : existingSignatures.box11InsuredSex,
        box11d: updatedClaim.box11d !== undefined ? updatedClaim.box11d : existingSignatures.box11d,
        box20OutsideLab: updatedClaim.box20OutsideLab !== undefined ? updatedClaim.box20OutsideLab : existingSignatures.box20OutsideLab,
        box20Charges: updatedClaim.box20Charges !== undefined ? updatedClaim.box20Charges : existingSignatures.box20Charges,
        box25Type: updatedClaim.box25Type !== undefined ? updatedClaim.box25Type : existingSignatures.box25Type,
        box27AcceptAssignment: updatedClaim.box27AcceptAssignment !== undefined ? updatedClaim.box27AcceptAssignment : existingSignatures.box27AcceptAssignment,
      };

      await apiBillingService.updateBill(bill.id, {
        cmsSignatures: newSignatures
      });

      setBill(prev => prev ? { ...prev, cmsSignatures: newSignatures } : prev);
      setCmsClaims(prev => (prev || []).map(c => c.claimId === updatedClaim.claimId ? { ...c, ...updatedClaim } : c));
      addToast('CMS-1500 updated & saved to database!', 'success');
    } catch (e) {
      console.error('Failed to update Outside Lab on bill:', e);
      addToast('Failed to save Outside Lab selection', 'error');
    }
  };

  const renderPageComponent = (pageDef) => {
    const key = pageDef.componentKey;
    if (key === 'PrintableBillingStatement') {
      return <PrintableBillingStatement bill={blankPracticeMode ? null : bill} pageIndex={pageDef.pageIndex || 0} selectedCase={effectiveCase} providerId={providerId} />;
    }
    if (key === 'CmsRedGridForm') {
      const idx = pageDef.claimIndex !== undefined ? pageDef.claimIndex : 0;
      const claim = cmsClaims && cmsClaims.length > idx ? cmsClaims[idx] : null;
      return <CmsRedGridForm claim={claim} blankMode={blankPracticeMode} readOnly={isLocked || isExportingPdf} isExporting={isExportingPdf} onClaimChange={handleCmsClaimChange} />;
    }
    
    // ANIK Components
    if (key === 'AnikCoverPage') return <AnikCoverPage readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} bill={bill} serviceLines={bill ? (bill.serviceLines || bill.items) : []} cmsClaims={cmsClaims} />;
    if (key === 'AnikBillingStatement') return <AnikBillingStatement statementPage={pageDef.statementPage || 1} bill={blankPracticeMode ? null : bill} selectedCase={effectiveCase} readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} />;
    if (key === 'AnikTherapyAssessmentForm') return <AnikTherapyAssessmentForm readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} serviceLines={bill ? bill.serviceLines : []} />;
    if (key === 'AnikLaserProcedureForm') {
      const pIdx = pageDef.pageIndex !== undefined ? pageDef.pageIndex : (pageDef.pageNumber ? pageDef.pageNumber - 8 : 0);
      const completedAnikApts = (effectiveCase?.appointments || []).filter(
        a => a.providerId === 'prov-anik' && String(a.status || '').toUpperCase() === 'COMPLETED'
      );
      const procData = effectiveCase?.procedures?.[pIdx] || completedAnikApts[pIdx] || null;
      return <AnikLaserProcedureForm dos={blankPracticeMode ? '' : (pageDef.dos || procData?.date || '')} pageIndex={pIdx} readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} serviceLines={bill ? (bill.serviceLines || bill.items) : []} procedureData={procData} bill={bill} />;
    }
    if (key === 'AnikNarrativeReport') return <AnikNarrativeReport reportPage={pageDef.reportPage} readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} dos={blankPracticeMode ? '' : pageDef.dos} serviceLines={bill ? (bill.serviceLines || bill.items) : []} />;
    if (key === 'AnikFinalReport') return <AnikFinalReport reportPage={pageDef.reportPage} readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} dos={blankPracticeMode ? '' : pageDef.dos} serviceLines={bill ? (bill.serviceLines || bill.items) : []} bill={bill} />;

    // DAV'S Components
    if (key === 'DavCoverPage') return <DavCoverPage readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} bill={bill} serviceLines={bill ? (bill.serviceLines || bill.items) : []} cmsClaims={cmsClaims} />;
    if (key === 'DavEswtProcedureForm') {
      const pIdx = pageDef.pageIndex !== undefined ? pageDef.pageIndex : (pageDef.pageNumber ? pageDef.pageNumber - 8 : 0);
      const completedDavApts = (effectiveCase?.appointments || []).filter(
        a => a.providerId === 'prov-davs' && String(a.status || '').toUpperCase() === 'COMPLETED'
      );
      const procData = effectiveCase?.procedures?.[pIdx] || completedDavApts[pIdx] || null;
      return <DavEswtProcedureForm pageIndex={pIdx} formPage={pageDef.formPage || (pageDef.pageIndex !== undefined ? pageDef.pageIndex + 1 : (pageDef.pageNumber ? pageDef.pageNumber - 7 : 1))} dos={blankPracticeMode ? '' : (pageDef.dos || procData?.date || '')} readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} procedureData={procData} serviceLines={bill ? (bill.serviceLines || bill.items) : []} bill={bill} />;
    }
    if (key === 'DavProgressNote') return <DavProgressNote notePage={pageDef.notePage} blankMode={blankPracticeMode} packetData={effectiveCase} dos={blankPracticeMode ? '' : pageDef.dos} serviceLines={bill ? (bill.serviceLines || bill.items) : []} />;
    if (key === 'DavFinalNarrative') return <DavFinalNarrative reportPage={pageDef.reportPage} readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} />;

    // JOSMIC Components
    if (key === 'JosmicCoverPage') {
      const activeLines = (bill && bill.serviceLines && bill.serviceLines.length > 0)
        ? bill.serviceLines
        : (mdConsultVisits.length > 0 ? buildMdConsultationStatementRows(mdConsultVisits, bill) : []);
      return (
        <JosmicCoverPage
          readOnly={isLocked || isExportingPdf}
          isExporting={isExportingPdf}
          blankMode={blankPracticeMode}
          packetData={effectiveCase}
          bill={bill}
          serviceLines={activeLines}
          appointments={mdConsultVisits}
        />
      );
    }
    if (key === 'JosmicBillingStatement') {
      return (
        <JosmicBillingStatement
          bill={blankPracticeMode ? null : bill}
          selectedCase={effectiveCase}
          readOnly={isLocked || isExportingPdf}
          isExporting={isExportingPdf}
          blankMode={blankPracticeMode}
          providerId={providerId}
          appointments={mdConsultVisits}
        />
      );
    }
    if (key === 'JosmicPainManagementReport') {
      return (
        <JosmicPainManagementReport
          reportPage={pageDef.reportPage}
          readOnly={isLocked || isExportingPdf}
          isExporting={isExportingPdf}
          blankMode={blankPracticeMode}
          packetData={effectiveCase}
        />
      );
    }

    // Counselor Components
    if (key === 'CounselorCoverPage') return <CounselorCoverPage readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase || latestNote} bill={bill} counselingVisits={counselingVisits} />;
    if (key === 'CounselorTreatmentSummaryForm') return <CounselorTreatmentSummaryForm readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase || latestNote} bill={bill} counselingVisits={counselingVisits} />;
    if (key === 'CounselorPsychiatricReportForm') return <CounselorPsychiatricReportForm readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase || latestNote} bill={bill} />;
    if (key === 'CounselorDiagnosticImpressionForm') return <CounselorDiagnosticImpressionForm readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase || latestNote} bill={bill} />;
    if (key === 'CounselorCourseOfCareForm') return <CounselorCourseOfCareForm readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase || latestNote} bill={bill} counselingVisits={counselingVisits} />;
    if (key === 'CounselorSessionNotesPart1Form') return <CounselorSessionNotesPart1Form readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase || latestNote} bill={bill} />;
    if (key === 'CounselorSessionNotesPart2Form') return <CounselorSessionNotesPart2Form readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase || latestNote} bill={bill} />;
    if (key === 'CounselorDischargePlanForm') return <CounselorDischargePlanForm readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase || latestNote} bill={bill} counselingVisits={counselingVisits} />;
    if (key === 'CounselorBillingStatementPart1Form') return <CounselorBillingStatementPart1Form readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase || latestNote} bill={bill} counselingVisits={counselingVisits} />;
    if (key === 'CounselorBillingStatementPart2Form') return <CounselorBillingStatementPart2Form readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase || latestNote} bill={bill} counselingVisits={counselingVisits} />;
    if (key === 'CounselorAssessmentForm') return <CounselorAssessmentForm blankMode={blankPracticeMode} packetData={latestNote || effectiveCase} bill={bill} />;

    // TPI Components
    if (key === 'TpiCoverPage') return <TpiCoverPage readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase} bill={bill} serviceLines={bill ? bill.serviceLines : []} />;
    if (key === 'TpiAssessmentForm') return <TpiAssessmentForm readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase} serviceLines={bill ? bill.serviceLines : []} />;
    if (key === 'TpiProcedureForm') return <TpiProcedureForm dos={blankPracticeMode ? '' : pageDef.dos} readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase} serviceLines={bill ? (bill.serviceLines || bill.items) : []} bill={bill} />;
    if (key === 'TpiInjectionReport') return <TpiInjectionReport readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} dos={blankPracticeMode ? '' : pageDef.dos} />;

    // TECAR Components
    if (key === 'TecarCoverPage') return <TecarCoverPage readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase} bill={bill} serviceLines={bill ? bill.serviceLines : []} />;
    if (key === 'TecarAssessmentForm') return <TecarAssessmentForm readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase} serviceLines={bill ? bill.serviceLines : []} />;
    if (key === 'TecarProcedureForm') {
      const pIdx = pageDef.pageIndex !== undefined ? pageDef.pageIndex : 0;
      const completedTecarApts = (effectiveCase?.appointments || []).filter(
        a => a.providerId === 'prov-tecar' && String(a.status || '').toUpperCase() === 'COMPLETED'
      );
      const procData = effectiveCase?.procedures?.[pIdx] || completedTecarApts[pIdx] || null;
      return <TecarProcedureForm pageIndex={pIdx} dos={blankPracticeMode ? '' : (pageDef.dos || procData?.date || '')} readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} procedureData={procData} serviceLines={bill ? (bill.serviceLines || bill.items) : []} bill={bill} />;
    }
    if (key === 'TecarDoctorReport') return <TecarDoctorReport readOnly={isLocked || isExportingPdf} blankMode={blankPracticeMode} packetData={effectiveCase} dos={blankPracticeMode ? '' : pageDef.dos} />;

    // General Component
    if (key === 'PatientFinalTreatmentReport') return <PatientFinalTreatmentReport reportPage={pageDef.reportPage} readOnly={isLocked} blankMode={blankPracticeMode} packetData={effectiveCase} serviceLines={bill ? (bill.serviceLines || bill.items) : []} bill={bill} />;

    return <div className="p-12 text-center text-xs text-slate-400">Component {key} placeholder</div>;
  };

  const filteredPages = visiblePages.filter(p => {
    if (activeTabFilter === 'ALL') return true;
    return p.type === activeTabFilter;
  });

  if (isBlockedProviderForRole) {
    return (
      <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3 shadow-sm max-w-md mx-auto my-8">
        <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900">403 - Access Forbidden</h2>
        <p className="text-xs text-slate-500">
          {isTherapist
            ? `Counselor accounts are restricted to FM Counseling Center forms only. Access to ${manifest.providerName} packet forms is restricted.`
            : `Doctor accounts are restricted to MD Consultation clinical reports (Pages 4-7) only. Access to ${manifest.providerName} packet forms is restricted.`}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 relative">
      
      {/* TOOLBAR CONTROLS (Hidden during printing) */}
      {activeTabFilter !== 'AI DOCTOR NOTE' && (
      <div className="sticky top-0 z-20 print:hidden pt-0 pb-1">
        {/* Solid background blocker extending above sticky top-0 to cover scroll container padding */}
        <div className="absolute -top-8 bottom-0 -inset-x-2 bg-[#f8fafc] z-[-1] pointer-events-none"></div>
        <div className="bg-slate-900 text-white p-3 sm:p-4 rounded-xl border border-slate-800 shadow-xl space-y-3">
        
        {/* Top Header Line */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xs sm:text-base font-extrabold text-white flex items-center gap-2 truncate">
              <FileCheck className="w-4 h-4 text-teal-400 flex-shrink-0" />
              <span className="truncate">{manifest.providerName}</span>
            </h2>
            <div className="text-[11px] text-slate-400 truncate mt-0.5 flex items-center gap-2 flex-wrap">
              <span>{totalVisiblePages} Pages</span>
              <span>|</span>
              {blankPracticeMode ? (
                <span className="text-amber-400 font-bold">UNFILLED BLANK PRACTICE FORM</span>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span>Case DB:</span>
                  <strong className="text-teal-300 font-bold">{effectiveCase ? `${effectiveCase.patientName} (${effectiveCase.caseId})` : 'No Case Selected'}</strong>
                  {internalCases.length > 0 && !selectedCase && (
                    <select
                      value={internalSelectedCaseId}
                      onChange={(e) => setInternalSelectedCaseId(e.target.value)}
                      className="ml-2 bg-slate-800 text-teal-300 text-[10px] font-bold border border-slate-700 rounded px-1.5 py-0.5 outline-none cursor-pointer"
                    >
                      {internalCases.map(c => (
                        <option key={c.id} value={c.id}>{c.patientName} ({c.caseId})</option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons - Responsive row on mobile */}
          <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
            <button
              onClick={toggleBlankPracticeMode}
              className={`px-2.5 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1 transition ${
                blankPracticeMode ? 'bg-amber-500 text-slate-950 font-black' : 'bg-slate-800 text-amber-300 border border-amber-500/30 hover:bg-slate-700'
              }`}
            >
              {blankPracticeMode ? <RotateCcw className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5 text-amber-400" />}
              <span className="hidden sm:inline">{blankPracticeMode ? `Load Patient Case Data (${selectedCase?.patientName || 'DB'})` : 'Clear to Unfilled Blank Form'}</span>
              <span className="sm:hidden">{blankPracticeMode ? 'Load Case Data' : 'Blank Form'}</span>
            </button>

            <button
              onClick={handleFinaliseLock}
              className={`px-2.5 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1 transition ${
                isLocked ? 'bg-slate-700 text-slate-300' : 'bg-teal-600 hover:bg-teal-700 text-white'
              }`}
            >
              {isLocked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
              <span>{isLocked ? 'Locked' : 'Finalise'}</span>
            </button>

            <button
              onClick={() => setActiveTabFilter(activeTabFilter === 'AI DOCTOR NOTE' ? 'ALL' : 'AI DOCTOR NOTE')}
              className={`px-2.5 py-1.5 text-xs font-bold rounded-lg flex items-center gap-1 transition ${
                activeTabFilter === 'AI DOCTOR NOTE' ? 'bg-indigo-500 text-white shadow-[0_0_10px_rgba(99,102,241,0.5)]' : 'bg-slate-800 text-indigo-400 border border-indigo-500/30 hover:bg-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Doctor Note</span>
            </button>

            <button
              onClick={handlePrint}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 active:scale-95 text-white text-xs font-bold rounded-lg transition flex items-center gap-1 border border-slate-700 cursor-pointer"
              title="Open browser print dialog for packet"
            >
              <Printer className="w-3.5 h-3.5 text-teal-400" />
              <span className="hidden sm:inline">Print Complete Packet ({totalVisiblePages} Pages)</span>
              <span className="sm:hidden">Print ({totalVisiblePages}p)</span>
            </button>

            <button
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              className={`px-3 py-1.5 bg-teal-600 hover:bg-teal-700 active:scale-95 text-white text-xs font-bold rounded-lg transition flex items-center gap-1.5 shadow-sm border border-teal-500 cursor-pointer ${
                isDownloadingPdf ? 'opacity-70 cursor-wait' : ''
              }`}
              title={`Directly generate and download complete ${totalVisiblePages}-page PDF`}
            >
              <Download className={`w-3.5 h-3.5 text-white ${isDownloadingPdf ? 'animate-bounce' : ''}`} />
              <span className="hidden sm:inline">
                {isDownloadingPdf 
                  ? `Downloading (${downloadProgress.current || 1}/${downloadProgress.total || totalVisiblePages})...` 
                  : 'Download PDF'}
              </span>
              <span className="sm:hidden">
                {isDownloadingPdf ? 'Downloading...' : 'PDF'}
              </span>
            </button>
          </div>
        </div>

        {/* Viewing Modes & Category Tabs Toolbar */}
        <div className="flex flex-col gap-2.5 border-t border-slate-800 pt-3">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            {/* Zoom & Fit Controls */}
            <div className="flex items-center justify-between sm:justify-end gap-2 text-xs font-mono text-slate-300 w-full sm:w-auto">
              <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg border border-slate-700">
                <button onClick={() => setZoomLevel(prev => Math.max(prev - 0.05, 0.25))} className="p-0.5 hover:text-white" title="Zoom Out"><ZoomOut className="w-3.5 h-3.5" /></button>
                <span className="w-10 text-center font-bold text-teal-300 text-[11px]">{Math.round(zoomLevel * 100)}%</span>
                <button onClick={() => setZoomLevel(prev => Math.min(prev + 0.05, 1.3))} className="p-0.5 hover:text-white" title="Zoom In"><ZoomIn className="w-3.5 h-3.5" /></button>
              </div>
              <button
                onClick={handleFitScreen}
                className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 rounded-lg text-xs font-bold text-white flex items-center gap-1"
                title="Fit sheet to screen width"
              >
                <Maximize2 className="w-3 h-3" /> Fit
              </button>
            </div>
          </div>

          {/* Section Category Tabs - Horizontal Touch Scroll */}
          <div className="flex items-center gap-1 overflow-x-auto text-[11px] font-semibold text-slate-300 py-1 scrollbar-none">
            {['ALL', 'COVER', 'BILLING', 'CMS-1500', 'ASSESSMENT', 'PROCEDURE', 'NARRATIVE']
              .filter(tab => tab === 'ALL' || new Set(visiblePages.map(p => p.type)).has(tab))
              .map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTabFilter(tab)}
                className={`px-2.5 py-1 rounded-md transition flex-shrink-0 ${
                  activeTabFilter === tab ? 'bg-slate-700 text-teal-300 font-bold border border-slate-600' : 'hover:bg-slate-800 text-slate-400'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>
      </div>
      )}

      {qaMode && (
        <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs font-bold text-amber-900 flex items-center gap-2 print:hidden">
          <AlertCircle className="w-4 h-4 text-amber-600" />
          <span>Reference Sample - Displaying sample reference PDF overlays.</span>
        </div>
      )}

      {/* CANVAS RENDERING CONTAINER - Fully Responsive Wrapper */}
      <div className={`overflow-x-auto p-2 sm:p-6 rounded-2xl border flex justify-center print:bg-white print:p-0 print:border-none print:min-h-0 print:h-auto print:shadow-none print:m-0 min-h-[450px] ${activeTabFilter === 'AI DOCTOR NOTE' ? 'bg-slate-100 border-slate-300' : 'bg-slate-950 border-slate-800'}`}>
        
        {activeTabFilter === 'AI DOCTOR NOTE' ? (
          <AiDoctorsNoteWorkspace 
            packetData={selectedCase} 
            isLocked={isLocked} 
            zoomLevel={zoomLevel} 
            onBack={() => setActiveTabFilter('ALL')} 
          />
        ) : (
          <div 
            id="printable-packet" 
            data-exporting-pdf={isExportingPdf ? "true" : undefined}
            className={`w-full flex flex-col items-center ${isExportingPdf ? 'space-y-0' : 'space-y-6'} print:space-y-0 print:m-0 print:p-0 print:block`}
          >
            {(activeTabFilter === 'ALL' || activeTabFilter === 'BILLING') && (
              <div
                key="billing-cover-page"
                className={`relative group w-full flex flex-col items-center print-page-item ${isExportingPdf ? 'm-0 p-0' : ''}`}
              >
                {!isExportingPdf && (
                  <div className="text-[10px] font-mono text-slate-400 font-bold mb-1 print:hidden self-center">
                    PAGE 1 - Billing Cover Page
                  </div>
                )}
                <div
                  className={`w-full flex justify-center print-page-sheet-wrapper print:min-h-0 print:h-auto print:m-0 print:p-0 ${
                    isExportingPdf ? 'overflow-visible m-0 p-0' : 'overflow-x-auto'
                  }`}
                  style={{
                    minHeight: isExportingPdf ? '1100px' : `${1100 * zoomLevel + 20}px`,
                    height: isExportingPdf ? 'auto' : undefined,
                  }}
                >
                  <div
                    className="print-page-sheet print:w-full print:max-w-none print:m-0 print:p-0"
                    style={{
                      transform: isExportingPdf ? 'none' : `scale(${zoomLevel})`,
                      transformOrigin: 'top center',
                      transition: isExportingPdf ? 'none' : 'transform 0.2s ease',
                      marginBottom: isExportingPdf ? '0px' : `${(1 - zoomLevel) * -1100}px`,
                    }}
                  >
                    <BillingCoverPage
                      bill={blankPracticeMode ? null : bill}
                      selectedCase={effectiveCase}
                      providerId={providerId}
                      manifest={manifest}
                      mdConsultRows={
                        !blankPracticeMode && providerId === 'prov-josmic' && mdConsultVisits.length > 0
                          ? buildMdConsultationStatementRows(mdConsultVisits, bill)
                          : []
                      }
                    />
                  </div>
                </div>
              </div>
            )}
            {filteredPages.map((pageDef, idx) => (
              <div 
                key={pageDef.id} 
                className={`relative group w-full flex flex-col items-center print-page-item ${isExportingPdf ? 'm-0 p-0' : ''}`}
              >
                {!isExportingPdf && (
                  <div className="text-[10px] font-mono text-slate-400 font-bold mb-1 print:hidden self-center">
                    PAGE {isDoctor ? idx + 1 : pageDef.pageNumber} OF {totalVisiblePages} - {pageDef.title}
                  </div>
                )}
                
                {/* Scaled Sheet Container */}
                <div
                  className={`w-full flex justify-center print-page-sheet-wrapper print:min-h-0 print:h-auto print:m-0 print:p-0 ${
                    isExportingPdf ? 'overflow-visible m-0 p-0' : 'overflow-x-auto'
                  }`}
                  style={{ 
                    minHeight: isExportingPdf ? '1100px' : `${1100 * zoomLevel + 20}px`,
                    height: isExportingPdf ? 'auto' : undefined
                  }}
                >
                  <div
                    className="print-page-sheet print:w-full print:max-w-none print:m-0 print:p-0"
                    style={{
                      transform: isExportingPdf ? 'none' : `scale(${zoomLevel})`,
                      transformOrigin: 'top center',
                      transition: isExportingPdf ? 'none' : 'transform 0.2s ease',
                      marginBottom: isExportingPdf ? '0px' : `${(1 - zoomLevel) * -1100}px`
                    }}
                  >
                    {renderPageComponent(pageDef)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>

    </div>
  );
};
