// src/pages/documents/DocumentListPage.jsx
import React, { useEffect, useState } from 'react';
import { apiDocumentService } from '../../services/api/apiDocumentService';
import { apiCaseService } from '../../services/api/apiCaseService';
import { FolderOpen, Eye, X, Printer, Upload, Edit, FileText, CheckCircle2, Trash2, FileSpreadsheet, Download } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { UnifiedPacketViewer } from '../../components/packets/UnifiedPacketViewer';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { ROLES } from '../../constants/rolePermissions';
import { ExportDataModal } from '../../components/common/ExportDataModal';
import { triggerPrint } from '../../utils/exportUtils';

const isCounselingDoc = (doc) => {
  const pId = (doc?.providerId || '').toLowerCase();
  const pName = (doc?.providerName || '').toLowerCase();
  const dName = (doc?.name || '').toLowerCase();
  const dType = (doc?.type || doc?.documentType || '').toLowerCase();
  return (
    pId === 'prov-counselor' ||
    pName.includes('counselor') ||
    pName.includes('counseling') ||
    pName.includes('behavioral') ||
    pName.includes('hope') ||
    dName.includes('counselor') ||
    dName.includes('counseling') ||
    dName.includes('behavioral health') ||
    dType.includes('counselor') ||
    dType.includes('counseling')
  );
};

export const DocumentListPage = () => {
  const [docs, setDocs] = useState([]);
  const [casesList, setCasesList] = useState([]);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const { addToast } = useUIStore();
  const { currentUser } = useAuthStore();
  const isDoctor = currentUser?.role === ROLES.DOCTOR;
  const navigate = useNavigate();

  // Import form states
  const [newDocCaseId, setNewDocCaseId] = useState('');
  const [newDocProvider, setNewDocProvider] = useState('FM Health and Wellness Center (Pain Consult)');
  const [newDocType, setNewDocType] = useState('Cover Page');
  const [newDocStatus, setNewDocStatus] = useState('COMPLETED');
  const [selectedFile, setSelectedFile] = useState(null);
  const [isUploadingCloud, setIsUploadingCloud] = useState(false);

  useEffect(() => {
    apiDocumentService.getDocuments().then(setDocs).catch(console.error);
    apiCaseService.getCases().then(res => {
      if (res && res.length > 0) {
        setCasesList(res);
        setNewDocCaseId(res[0].id || res[0].caseId);
      }
    }).catch(console.error);
  }, []);

  const handleDeleteDoc = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete "${name}" from the repository?`)) return;
    try {
      await apiDocumentService.deleteDocument(id);
      addToast(`Document "${name}" removed from repository.`, 'info');
      setDocs(prev => prev.filter(d => d.id !== id));
    } catch (err) {
      console.error(err);
      addToast('Failed to delete document', 'error');
    }
  };

  const getProviderId = (providerName) => {
    if (providerName?.includes('Laser') || providerName?.includes('ANIK')) return 'prov-anik';
    if (providerName?.includes('DAV')) return 'prov-davs';
    if (providerName?.includes('FM Health') || providerName?.includes('JOSMIC')) return 'prov-josmic';
    if (providerName?.includes('Counselor')) return 'prov-counselor';
    return 'prov-anik';
  };

  const docExportColumns = [
    { key: 'name', label: 'Document Name' },
    { key: 'providerName', label: 'Practice Provider' },
    { key: 'type', label: 'Document Category' },
    { key: 'date', label: 'Attached / Upload Date' },
    { key: 'size', label: 'File Size' },
    { key: 'status', label: 'Verification Status' },
  ];

  const getEditPath = (doc) => {
    const provider = doc.providerName || '';
    const type = doc.type || '';
    
    if (provider.includes('JOSMIC')) {
      if (type.includes('Bill') || type.includes('Statement')) return '/billing/provider-bills';
      return '/clinical-notes/josmic-pain';
    }
    if (provider.includes('DAV')) {
      if (type.includes('Bill') || type.includes('Statement')) return '/billing/provider-bills';
      return '/clinical-notes/davs-eswt';
    }
    if (provider.includes('ANIK')) {
      if (type.includes('Bill') || type.includes('Statement')) return '/billing/provider-bills';
      return '/clinical-notes/anik-laser';
    }
    if (provider.includes('Counselor')) {
      if (isDoctor) return null;
      if (type.includes('Bill') || type.includes('Statement')) return '/billing/provider-bills';
      return '/clinical-notes/counselor-session';
    }
    return '/clinical-notes';
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      addToast('Please select a PDF file to upload', 'error');
      return;
    }

    try {
      setIsUploadingCloud(true);
      
      // Convert file to Base64 string
      const toBase64 = (file) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result);
        reader.onerror = error => reject(error);
      });

      const base64String = await toBase64(selectedFile);
      const realFileName = selectedFile.name;
      const realFileSize = selectedFile.size < 1024 * 1024 
        ? `${(selectedFile.size / 1024).toFixed(2)} KB` 
        : `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB`;

      // Save metadata + base64 string to our own backend
      const payload = {
        name: realFileName,
        providerName: newDocProvider,
        type: newDocType,
        date: new Date().toISOString().split('T')[0],
        size: realFileSize,
        status: newDocStatus,
        caseId: newDocCaseId,
        base64File: base64String
      };
      
      await apiDocumentService.uploadDocument(payload);
      addToast(`Document "${payload.name}" imported and attached to case!`, 'success');
      setIsUploadModalOpen(false);
      setSelectedFile(null);
      // Refresh documents list
      const updatedDocs = await apiDocumentService.getDocuments();
      setDocs(updatedDocs);
    } catch (err) {
      console.error(err);
      addToast('Failed to import document', 'error');
    } finally {
      setIsUploadingCloud(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Document Management Repository</h1>
          <p className="text-xs text-slate-500">Centralized medical reports, cover pages, billing statements &amp; CMS claim attachments</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <button
            onClick={() => setShowExportModal(true)}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-2xs transition flex items-center justify-center gap-1.5 cursor-pointer"
            title="Export Document Index to CSV / JSON"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-600" /> Export Register
          </button>
          <button
            onClick={() => setIsUploadModalOpen(true)}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl shadow flex items-center justify-center gap-1.5 self-start sm:self-auto border border-slate-700 transition cursor-pointer"
          >
            <Upload className="w-4 h-4" /> Import Document
          </button>
          <button onClick={() => navigate('/documents/packet-builder')} className="px-3.5 py-2 bg-teal-600 text-white text-xs font-bold rounded-xl shadow hover:bg-teal-700 flex items-center justify-center gap-1.5 self-start sm:self-auto transition cursor-pointer">
            <FolderOpen className="w-4 h-4" /> Packet Builder
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden p-3 sm:p-6 space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[600px]">
            <thead className="bg-slate-100 text-slate-600 uppercase font-bold text-[10px]">
              <tr>
                <th className="p-3">Document Name</th>
                <th className="p-3">Provider Category</th>
                <th className="p-3">Document Type</th>
                <th className="p-3">Date</th>
                <th className="p-3">File Size</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(isDoctor ? docs.filter(d => !isCounselingDoc(d)) : docs).map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50">
                  <td className="p-3 font-bold text-teal-700">{doc.name}</td>
                  <td className="p-3 font-semibold text-slate-800">{doc.providerName}</td>
                  <td className="p-3 text-slate-600">{doc.type}</td>
                  <td className="p-3 font-mono text-slate-500">{doc.date}</td>
                  <td className="p-3 font-mono text-slate-500">{doc.size}</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                      {doc.status}
                    </span>
                  </td>
                  <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      onClick={() => setPreviewDoc(doc)}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg inline-flex items-center gap-1 transition shadow-sm text-[11px]"
                    >
                      <Eye className="w-3.5 h-3.5 text-teal-600" /> Preview
                    </button>
                    {!( (doc.type?.includes('Bill') || doc.type?.includes('Statement')) && currentUser?.role !== 'Super Admin' && currentUser?.role !== 'Billing Staff' ) && getEditPath(doc) && (
                      <button
                        onClick={() => navigate(getEditPath(doc))}
                        className="px-2.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg inline-flex items-center gap-1 transition shadow-sm text-[11px]"
                      >
                        <Edit className="w-3.5 h-3.5" /> Fill / Edit
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteDoc(doc.id, doc.name)}
                      className="px-2 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg inline-flex items-center gap-1 transition text-[11px]"
                      title="Delete from repository"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Full Blank Practice Form Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 printable-modal">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-6xl h-[95vh] flex flex-col shadow-2xl overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-3 sm:p-4 border-b border-slate-800 bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase bg-teal-500/20 text-teal-300 rounded border border-teal-500/30 flex-shrink-0">
                  REAL DOCUMENT VIEWER
                </span>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-slate-100 truncate">{previewDoc.name}</h2>
                  <p className="text-[10px] text-slate-400 truncate">{previewDoc.providerName}</p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 border-t sm:border-t-0 border-slate-800 pt-2 sm:pt-0">
                <a href={previewDoc.url} target="_blank" rel="noreferrer" className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-lg flex items-center gap-1 border border-slate-700">
                  <span className="hidden sm:inline">Open in New Tab</span><span className="sm:hidden">Open</span>
                </a>
                <button onClick={() => setPreviewDoc(null)} className="p-1 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800" title="Close">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body — Real PDF Viewer */}
            <div className="flex-1 bg-slate-200">
              {previewDoc.url && previewDoc.url !== '#' ? (
                <iframe 
                  src={previewDoc.url} 
                  className="w-full h-full border-0"
                  title="Document Preview"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-500 text-sm font-bold">
                  No valid document URL found.
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3 border-t border-slate-800 bg-slate-900 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs text-slate-400">
              <p className="text-[10px] sm:text-xs leading-tight">Viewing live document from secure cloud storage.</p>
              <button onClick={() => setPreviewDoc(null)} className="w-full sm:w-auto px-4 py-1.5 bg-teal-600 text-white text-xs font-bold rounded-lg hover:bg-teal-700 flex-shrink-0">
                Close Preview
              </button>
            </div>

          </div>
        </div>
      )}

      {/* IMPORT / UPLOAD DOCUMENT MODAL */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md flex flex-col shadow-2xl overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-teal-600" /> Import New Document
              </h2>
              <button onClick={() => setIsUploadModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleUploadSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Target Patient Accident Case *</label>
                <select
                  value={newDocCaseId}
                  onChange={(e) => setNewDocCaseId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500 focus:border-teal-500 focus:outline-none"
                >
                  {casesList.map(c => (
                    <option key={c.id || c.caseId} value={c.id || c.caseId}>
                      {c.caseId || c.id} — {c.patientName || 'Accident Patient'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Select PDF Document *</label>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => setSelectedFile(e.target.files[0])}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500 focus:border-teal-500 focus:outline-none file:mr-4 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-[10px] file:font-bold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Practice Provider Category</label>
                <select
                  value={newDocProvider}
                  onChange={(e) => setNewDocProvider(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500 focus:border-teal-500 focus:outline-none"
                >
                  <option value="FM Health and Wellness Center">FM Health and Wellness Center (Pain Consult)</option>
                  <option value="Shockwave">Shockwave (ESWT Shockwave)</option>
                  <option value="FM Laser Therapy">FM Laser Therapy (Laser Therapy)</option>
                  {!isDoctor && <option value="FM Counselor Practice">FM Counselor Practice (Hope Behavioral)</option>}
                  <option value="General Clinic Records">General Clinic Records</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Document Type</label>
                <select
                  value={newDocType}
                  onChange={(e) => setNewDocType(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500 focus:border-teal-500 focus:outline-none"
                >
                  <option value="Cover Page">Cover Page</option>
                  <option value="Billing Statement">Billing Statement</option>
                  <option value="Narrative Report">Narrative Report</option>
                  <option value="Medical Report">Medical Report</option>
                  <option value="Procedure Form">Procedure Form</option>
                  <option value="CMS-1500 Claim">CMS-1500 Claim</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Document Status</label>
                  <select
                    value={newDocStatus}
                    onChange={(e) => setNewDocStatus(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-teal-500 focus:border-teal-500 focus:outline-none"
                  >
                    <option value="SIGNED">SIGNED</option>
                    <option value="UNSIGNED">UNSIGNED</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="FINALISED">FINALISED</option>
                    <option value="UPLOADED">UPLOADED</option>
                    <option value="DRAFT">DRAFT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">File Size</label>
                  <input
                    type="text"
                    value={
                      selectedFile 
                        ? selectedFile.size < 1024 * 1024 
                          ? `${(selectedFile.size / 1024).toFixed(2)} KB` 
                          : `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB`
                        : '0.00 MB'
                    }
                    disabled
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-50 text-slate-500 rounded-lg text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploadingCloud}
                  className="px-6 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-sm transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center min-w-[140px]"
                >
                  {isUploadingCloud ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                      Uploading...
                    </>
                  ) : (
                    'Upload & Import'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Export Document Index Modal */}
      <ExportDataModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        title="Export Document Repository Index"
        subtitle={`Exporting ${(isDoctor ? docs.filter(d => !isCounselingDoc(d)) : docs).length} document metadata records`}
        data={isDoctor ? docs.filter(d => !isCounselingDoc(d)) : docs}
        availableColumns={docExportColumns}
        defaultFilename="document_repository_index"
      />
    </div>
  );
};

