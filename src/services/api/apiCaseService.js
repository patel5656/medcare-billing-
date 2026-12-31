import { API_BASE_URL } from '../../config/api';

const API_BASE = API_BASE_URL;


// Lets screens show save status and refresh their copy of a case
const emitSave = (detail) => window.dispatchEvent(new CustomEvent('case-save', { detail }));

export const apiCaseService = {
  async getCases(filters = {}) {
    const params = new URLSearchParams();
    if (filters.patientId) params.append('patientId', filters.patientId);
    if (filters.search) params.append('search', filters.search);
    if (filters.providerId) params.append('providerId', filters.providerId);

    const res = await fetch(`${API_BASE}/cases?${params.toString()}`);
    if (!res.ok) {
      throw new Error('Failed to retrieve cases.');
    }
    return res.json();
  },

  async getCaseById(id) {
    if (!id) return null;
    const res = await fetch(`${API_BASE}/cases/${id}`);
    if (!res.ok) {
      if (res.status === 404) return null;
      throw new Error(`Failed to retrieve case ${id}.`);
    }
    return res.json();
  },

  async createCase(payload) {
    const res = await fetch(`${API_BASE}/cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create accident case.');
    }
    return res.json();
  },

  async updateCase(id, payload) {
    emitSave({ id, status: 'saving' });
    try {
      const res = await fetch(`${API_BASE}/cases/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update case.');
      }
      const updated = await res.json();
      emitSave({ id, status: 'saved', case: updated });
      return updated;
    } catch (err) {
      emitSave({ id, status: 'failed' });
      throw err;
    }
  },

  async deleteCase(id) {
    const res = await fetch(`${API_BASE}/cases/${id}`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete accident case.');
    }
    return res.json();
  }
};
