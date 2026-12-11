import { API_BASE_URL } from '../../config/api';

const API_BASE = API_BASE_URL;
const TOKEN_KEY = 'medpractice_auth_token';

const getAuthHeaders = (includeJson = false) => {
  const headers = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  const token = typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_KEY) : null;
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};

export const apiClinicalNoteService = {
  async getNotes(filters = {}) {
    const params = new URLSearchParams(filters);
    const res = await fetch(`${API_BASE}/clinical-notes?${params.toString()}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch clinical notes');
    }
    return res.json();
  },

  async getNoteById(id) {
    const res = await fetch(`${API_BASE}/clinical-notes/${id}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch clinical note');
    }
    return res.json();
  },

  async createNote(payload) {
    const res = await fetch(`${API_BASE}/clinical-notes`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create clinical note');
    }
    return res.json();
  },

  async signNote(id, signatureUrl, authorName) {
    const payload = (typeof signatureUrl === 'object' && signatureUrl !== null)
      ? signatureUrl
      : { signatureUrl, authorName };
    const res = await fetch(`${API_BASE}/clinical-notes/${id}/sign`, {
      method: 'PUT',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to sign clinical note');
    }
    return res.json();
  },

  async amendNote(id, addendumText, authorName) {
    const payload = (typeof addendumText === 'object' && addendumText !== null)
      ? addendumText
      : { addendumText, authorName };
    const res = await fetch(`${API_BASE}/clinical-notes/${id}/amend`, {
      method: 'PUT',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to amend clinical note');
    }
    return res.json();
  },

  async generateAiDraft(promptType, inputData) {
    const res = await fetch(`${API_BASE}/clinical-notes/ai-suggest`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ promptType, inputData })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate AI draft');
    }
    return res.json();
  },

  async deleteNote(id) {
    const res = await fetch(`${API_BASE}/clinical-notes/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete clinical note');
    }
    return res.json();
  }
};

