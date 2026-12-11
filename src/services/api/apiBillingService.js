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


export const apiBillingService = {
  async getAllCmsClaims() {
    try {
      const res = await fetch(`${API_BASE}/billing/cms-claims`);
      if (!res.ok) return null;
      return res.json();
    } catch (e) {
      return null;
    }
  },

  async getOverviewStats(providerId, dateFrom, dateTo) {
    const params = new URLSearchParams();
    if (providerId && providerId !== 'ALL') params.append('providerId', providerId);
    if (dateFrom) params.append('dateFrom', dateFrom);
    if (dateTo) params.append('dateTo', dateTo);
    const queryString = params.toString();
    const url = `${API_BASE}/billing/overview-stats${queryString ? `?${queryString}` : ''}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to retrieve billing overview stats.');
    return res.json();
  },

  async getFourBillsByCase(caseId) {
    if (!caseId) return { caseId: null, allBills: [] };
    const res = await fetch(`${API_BASE}/billing/cases/bills?caseId=${encodeURIComponent(caseId)}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) throw new Error('Failed to retrieve case bills.');
    const data = await res.json();
    if (data && Array.isArray(data.allBills)) {
      data.allBills = data.allBills.filter(b => {
        // Only exclude legacy automated test seeds if specifically matching seed-test criteria
        if (b.caseId?.startsWith('case-opt-policy-test') && (b.totals?.totalCharges === 14606 || b.totals?.totalCharges === 8000)) {
          return false;
        }
        return true;
      });
    }
    return data;
  },

  async getBillById(id) {
    if (!id) return null;
    const res = await fetch(`${API_BASE}/billing/bills/${encodeURIComponent(id)}`, {
      cache: 'no-store',
      headers: getAuthHeaders()
    });
    if (!res.ok) throw new Error(`Failed to retrieve bill ${id}`);
    return res.json();
  },

  async createBill(payload) {
    const res = await fetch(`${API_BASE}/billing/bills`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create bill');
    }
    return res.json();
  },

  async getCaseAppointmentsForBilling(caseId, providerId = '') {
    if (!caseId) return { appointments: [], existingBill: null, providerReference: null, summary: {} };
    const params = new URLSearchParams({ caseId });
    if (providerId) params.append('providerId', providerId);
    const res = await fetch(`${API_BASE}/billing/case-appointments?${params.toString()}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to load case appointments for billing');
    }
    return res.json();
  },

  async importAppointmentToBill(payload) {
    const res = await fetch(`${API_BASE}/billing/appointments/import`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to import appointment CPT billing lines');
    }
    return res.json();
  },

  async addServiceLine(billId, payload) {
    const res = await fetch(`${API_BASE}/billing/bills/${encodeURIComponent(billId)}/service-lines`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to add service line');
    }
    return res.json();
  },

  async postPayment(billId, payload) {
    const res = await fetch(`${API_BASE}/billing/bills/${encodeURIComponent(billId)}/payments`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to post payment');
    }
    return res.json();
  },

  async postAdjustment(billId, payload) {
    const res = await fetch(`${API_BASE}/billing/bills/${encodeURIComponent(billId)}/adjustments`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to post adjustment');
    }
    return res.json();
  },

  async finaliseBill(billId) {
    const res = await fetch(`${API_BASE}/billing/bills/${encodeURIComponent(billId)}/finalise`, {
      method: 'POST',
      headers: getAuthHeaders(true)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to finalise bill');
    }
    return res.json();
  },

  async getAgingSummary(providerId) {
    const url = providerId && providerId !== 'ALL'
      ? `${API_BASE}/billing/aging?providerId=${encodeURIComponent(providerId)}`
      : `${API_BASE}/billing/aging`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to retrieve aging summary.');
    return res.json();
  },

  async getPaymentsList() {
    const res = await fetch(`${API_BASE}/billing/transactions`);
    if (!res.ok) throw new Error('Failed to retrieve payments list.');
    return res.json();
  },

  async getPracticeReports(providerId) {
    const url = providerId && providerId !== 'ALL'
      ? `${API_BASE}/billing/reports?providerId=${encodeURIComponent(providerId)}`
      : `${API_BASE}/billing/reports`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to retrieve practice reports.');
    return res.json();
  },

  async updateBill(billId, payload) {
    const res = await fetch(`${API_BASE}/billing/bills/${encodeURIComponent(billId)}`, {
      method: 'PUT',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update bill charges');
    }
    return res.json();
  },

  async updateServiceLine(billId, lineId, payload) {
    const res = await fetch(`${API_BASE}/billing/bills/${encodeURIComponent(billId)}/service-lines/${encodeURIComponent(lineId)}`, {
      method: 'PUT',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update service line');
    }
    return res.json();
  },

  async deleteBill(billId) {
    const res = await fetch(`${API_BASE}/billing/bills/${encodeURIComponent(billId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete bill statement');
    }
    return res.json();
  },

  async getCounselingVisits(patientId, caseId) {
    if (!patientId) return { visits: [], totalRecorded: 0, completedCount: 0, billableCount: 0 };
    const q = caseId ? `?caseId=${encodeURIComponent(caseId)}` : '';
    const res = await fetch(`${API_BASE}/billing/counseling-visits/${encodeURIComponent(patientId)}${q}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch counseling visits');
    return res.json();
  },

  async recordCounselingVisit(payload) {
    const res = await fetch(`${API_BASE}/billing/counseling-visits`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to record counseling visit');
    }
    return res.json();
  },

  async syncCounselingBill(payload) {
    const res = await fetch(`${API_BASE}/billing/counseling-visits/sync-bill`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to sync counseling bill statement');
    }
    return res.json();
  },

  async removeCounselingServiceLine(lineId) {
    const res = await fetch(`${API_BASE}/billing/counseling-visits/service-line/${encodeURIComponent(lineId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (!res.ok) throw new Error('Failed to remove counseling service line');
    return res.json();
  },

  async deleteServiceLine(billId, lineId) {
    const res = await fetch(`${API_BASE}/billing/bills/${encodeURIComponent(billId)}/service-lines/${encodeURIComponent(lineId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to remove service line');
    }
    return res.json();
  },

  async getPerformedServices(params = {}) {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_BASE}/billing/performed-services?${query}` : `${API_BASE}/billing/performed-services`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to retrieve performed services');
    return res.json();
  },

  async recordPerformedService(payload) {
    const res = await fetch(`${API_BASE}/billing/performed-services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to record service');
    }
    return res.json();
  },

  async updatePerformedService(id, payload) {
    const res = await fetch(`${API_BASE}/billing/performed-services/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update service');
    }
    return res.json();
  },

  async deletePerformedService(id) {
    const res = await fetch(`${API_BASE}/billing/performed-services/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete service');
    }
    return res.json();
  }
};
