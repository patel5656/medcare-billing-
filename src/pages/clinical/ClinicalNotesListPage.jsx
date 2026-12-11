// src/pages/clinical/ClinicalNotesListPage.jsx
import React, { useEffect, useState, useMemo } from 'react';
import { apiClinicalNoteService } from '../../services/api/apiClinicalNoteService';
import { FileText, PlusCircle, Brain, Sparkles, ChevronRight, PenTool, User, Calendar, Search, Filter, Stethoscope, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CounselorSessionModal } from '../../components/modals/CounselorSessionModal';
import { DeleteConfirmModal } from '../../components/modals/DeleteConfirmModal';

import { useAuthStore } from '../../store/authStore';
import { ROLES } from '../../constants/rolePermissions';

const isCounselingNote = (note) => {
  const pId = (note?.providerId || '').toLowerCase();
  const nType = (note?.type || note?.noteType || '').toUpperCase();
  const pName = (note?.providerName || '').toLowerCase();
  return (
    pId === 'prov-counselor' ||
    nType.includes('COUNSEL') ||
    pName.includes('counselor') ||
    pName.includes('counseling') ||
    pName.includes('behavioral') ||
    pName.includes('hope behavioral')
  );
};

export const ClinicalNotesListPage = () => {
  const [notes, setNotes] = useState([]);
  const [showCounselorModal, setShowCounselorModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const navigate = useNavigate();
  const { currentUser } = useAuthStore();
  const isDoctor = currentUser?.role === ROLES.DOCTOR;

  const loadNotes = () => {
    const filterObj = {};
    const isFullAccess = [ROLES.SUPER_ADMIN, ROLES.RECEPTIONIST, ROLES.BILLING_STAFF].includes(currentUser?.role);
    const isTherapist = currentUser?.role === ROLES.THERAPIST;
    if (!isFullAccess && !isTherapist) {
      filterObj.providerId = currentUser?.providerId || currentUser?.id || `prov-${currentUser?.name || 'unknown'}`;
    }

    apiClinicalNoteService.getNotes(filterObj).then(res => {
      const raw = Array.isArray(res) ? res : (res?.notes || []);
      const visible = isDoctor ? raw.filter(n => !isCounselingNote(n)) : raw;
      setNotes(visible);
    }).catch(() => {});
  };

  useEffect(() => {
    loadNotes();
  }, [currentUser]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await apiClinicalNoteService.deleteNote(deleteTarget.id);
      setDeleteTarget(null);
      loadNotes();
    } catch (err) {
      alert('Error deleting note: ' + err.message);
    } finally {
      setIsDeleting(false);
    }
  };



  const filteredNotes = useMemo(() => {
    return notes.filter(n => {
      if (isDoctor && isCounselingNote(n)) return false;

      const matchSearch = searchTerm === '' || 
        n.patientName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        n.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        n.providerName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        n.author?.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchStatus = statusFilter === 'ALL' || n.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [notes, searchTerm, statusFilter, isDoctor]);

  const signedCount = notes.filter(n => n.status === 'SIGNED' || n.status === 'SIGNED_LOCKED').length;
  const draftCount = notes.filter(n => n.status === 'DRAFT').length;

  return (
    <div className="space-y-5">
      {/* -- Top Header & Actions -- */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Clinical Documentation Master Registry</h1>
          <p className="text-xs text-slate-500">Provider specialized notes, pain management forms, ESWT/Laser procedure forms &amp; AI draft generator</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {!isDoctor && (
            <>
              <button
                onClick={() => navigate('/clinical-notes/counselor-session')}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                <Brain className="w-4 h-4 text-emerald-200" /> Full Counselor Session
              </button>
              <button
                onClick={() => setShowCounselorModal(true)}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                <Brain className="w-4 h-4 text-indigo-200" /> Log Counseling Note
              </button>
            </>
          )}
          <button
            onClick={() => navigate('/clinical-notes/ai-assistant')}
            className="px-3.5 py-2 bg-gradient-to-r from-teal-600 to-blue-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-emerald-300" /> AI Note Assistant
          </button>
        </div>
      </div>

      {/* -- Search & Filter Controls -- */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search notes by patient name, title, provider..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 text-slate-900 text-xs font-medium rounded-xl outline-none focus:bg-white focus:border-teal-600 focus:ring-1 focus:ring-teal-600 transition"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-bold">
            <span className="px-2.5 py-1 bg-slate-100 rounded-lg text-[11px] text-slate-700">Total: {notes.length}</span>
            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[11px]">Signed: {signedCount}</span>
            <span className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-[11px]">Drafts: {draftCount}</span>
          </div>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold rounded-xl outline-none cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="SIGNED_LOCKED">SIGNED_LOCKED</option>
            <option value="DRAFT">DRAFT</option>
          </select>
        </div>
      </div>

      {/* -- Notes List (Mobile Cards + Desktop Table) -- */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {filteredNotes.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-900">No Clinical Notes Found</p>
            <p className="text-xs text-slate-500">
              {searchTerm || statusFilter !== 'ALL' ? 'No notes match your active search filters.' : 'No clinical records found in the database.'}
            </p>
          </div>
        ) : (
          <>
            {/* 1. Mobile Cards View (< 768px) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredNotes.map((note) => (
                <div key={note.id} className="p-4 space-y-3 hover:bg-slate-50/70 transition">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3
                        onClick={() => navigate(`/clinical-notes/${note.id}`)}
                        className="font-extrabold text-slate-900 text-sm hover:text-teal-700 cursor-pointer leading-tight"
                      >
                        {note.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Patient: <strong className="text-slate-800">{note.patientName}</strong>
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      note.status === 'SIGNED' || note.status === 'SIGNED_LOCKED'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}>
                      {note.status}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <p className="flex items-center justify-between">
                      <span className="text-slate-500">Provider:</span>
                      <strong className="text-slate-900">{note.providerName}</strong>
                    </p>
                    <p className="flex items-center justify-between">
                      <span className="text-slate-500">Author:</span>
                      <strong className="text-slate-900">{note.author}</strong>
                    </p>
                    <p className="flex items-center justify-between">
                      <span className="text-slate-500">Date of Service:</span>
                      <strong className="text-slate-900 font-mono">{note.date}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => navigate(`/clinical-notes/${note.id}`)}
                      className="flex-1 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
                    >
                      Open Clinical Note <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget({ id: note.id, title: note.title })}
                      className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold rounded-xl text-xs flex items-center justify-center gap-1 border border-rose-200 transition cursor-pointer"
                      title="Delete Document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* 2. Desktop High-Density Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">Date</th>
                    <th className="p-3.5">Patient</th>
                    <th className="p-3.5">Document Title &amp; Provider</th>
                    <th className="p-3.5">Author</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredNotes.map((note) => (
                    <tr key={note.id} className="hover:bg-slate-50/80 transition">
                      <td className="p-3.5 font-mono text-slate-600 font-bold">{note.date}</td>
                      <td className="p-3.5 font-bold text-teal-700">{note.patientName}</td>
                      <td className="p-3.5">
                        <p className="font-bold text-slate-900">{note.title}</p>
                        <p className="text-[10px] text-slate-400">{note.providerName}</p>
                      </td>
                      <td className="p-3.5 text-slate-600">{note.author}</td>
                      <td className="p-3.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          note.status === 'SIGNED' || note.status === 'SIGNED_LOCKED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}>
                          {note.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => navigate(`/clinical-notes/${note.id}`)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            Open Note <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget({ id: note.id, title: note.title })}
                            title="Delete Document"
                            className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold rounded-xl text-xs inline-flex items-center gap-1 border border-rose-200 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Counselor Session Modal */}
      {!isDoctor && (
        <CounselorSessionModal
          isOpen={showCounselorModal}
          onClose={() => setShowCounselorModal(false)}
          onNoteSaved={() => loadNotes()}
        />
      )}

      {/* React Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        itemName={deleteTarget?.title}
        isDeleting={isDeleting}
      />
    </div>
  );
};

