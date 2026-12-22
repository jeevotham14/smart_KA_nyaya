import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

const aiApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000,
});

const authInterceptor = (config) => {
  const token = window.localStorage.getItem('smartNyayaToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
};
api.interceptors.request.use(authInterceptor);
aiApi.interceptors.request.use(authInterceptor);

api.interceptors.request.use((config) => {
  return config;
});

// Automatically handle 401 Unauthorized errors
const responseErrorInterceptor = (error) => {
  if (error.response && error.response.status === 401) {
    window.localStorage.removeItem('smartNyayaToken');
    window.localStorage.removeItem('user');
    window.localStorage.removeItem('role');
    
    // Redirect to login if not already there
    if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/register')) {
      window.location.href = '/citizen/login';
    }
  }
  return Promise.reject(error);
};
api.interceptors.response.use((response) => response, responseErrorInterceptor);
aiApi.interceptors.response.use((response) => response, responseErrorInterceptor);

export function getApiError(error) {
  return error?.response?.data?.detail || error?.message || 'Something went wrong. Please try again.';
}

function incomeToAnnualIncome(income) {
  if (income === 'Below Rs. 1 lakh') return 100000;
  if (income === 'Rs. 1-3 lakh') return 250000;
  if (income === 'Above Rs. 3 lakh') return 500000;
  return null;
}

function serviceTypeToBackend(value) {
  const legacy = {
    Court: 'court',
    DLSA: 'dlsa',
    'Police Station': 'police_station',
    'Women Police Station': 'women_police_station',
    NGO: 'ngo',
    'Shelter Home': 'shelter_home',
    Helpline: 'helpline',
    'Legal Aid': 'legal_aid',
    'One Stop Centre (Sakhi)': 'one_stop_centre',
  };
  return legacy[value] || value || undefined;
}

export const authApi = {
  register: async (values) => {
    const { data } = await api.post('/api/auth/register', {
      name: values.name,
      email: values.email,
      phone: values.phone || null,
      password: values.password,
      language_pref: values.language_pref || 'English',
      district: values.district || null,
      taluk: values.taluk || null,
    });
    return data;
  },
  login: async (values) => {
    const { data } = await api.post('/api/auth/login', {
      email: values.email,
      password: values.password,
    });
    window.localStorage.setItem('smartNyayaToken', data.access_token);
    try {
      const { data: me } = await api.get('/api/auth/me');
      window.localStorage.setItem('user', JSON.stringify(me));
      // Store exact role — do NOT default to 'citizen' to avoid masking lawyer_advisor
      if (me.role) window.localStorage.setItem('role', me.role);
    } catch {
      // ignore
    }
    return data;
  },
  me: async () => {
    const { data } = await api.get('/api/auth/me');
    window.localStorage.setItem('user', JSON.stringify(data));
    if (data.role) window.localStorage.setItem('role', data.role);
    return data;
  },
  logout: () => {
    window.localStorage.removeItem('smartNyayaToken');
    window.localStorage.removeItem('user');
    window.localStorage.removeItem('role');
  },
};

export const dashboardApi = {
  getMe: async () => {
    const { data } = await api.get('/api/dashboard/me');
    return data;
  },
  getAdvocateDashboard: async () => {
    const { data } = await api.get('/api/dashboard/advocate');
    return data;
  },
  getAdmin: async () => {
    const { data } = await api.get('/api/admin/dashboard');
    return data;
  },
};


export const legalApi = {
  askAssistant: async ({ query, language, history = [] }) => {
    const { data } = await aiApi.post('/api/ai/chat', {
      message: query,
      language,
      history,
      consent_to_store: true,
    });
    return {
      answer: data.answer,
      steps: [],
      category: data.category,
      urgency: data.urgency,
      provider: data.provider,
      model: data.model,
      action_widgets: data.action_widgets || [],
      applicable_statutes: data.applicable_statutes || [],
      diagnostic_score: data.diagnostic_score || null,
      quick_replies: data.quick_replies || [],
      live_draft: data.live_draft || null,
      disclaimer: data.disclaimer,
      raw: data,
    };
  },
  diagnoseQuiz: async (payload) => {
    const { data } = await aiApi.post('/api/ai/diagnose', payload);
    return data;
  },
  translate: async ({ text, sourceLang, targetLang }) => {
    const { data } = await aiApi.post('/api/ai/translate', {
      text,
      source_language: sourceLang,
      target_language: targetLang,
    });
    return data;
  },
  textToSpeech: async ({ text, language }) => {
    // Map friendly language strings to Sarvam language codes
    const langMap = {
      'Kannada': 'kn-IN',
      'English': 'en-IN',
      'Kannada + English': 'kn-IN',
      'kn-IN': 'kn-IN',
      'en-IN': 'en-IN',
    };
    const target_language_code = langMap[language] || 'en-IN';
    const { data } = await aiApi.post('/api/ai/tts', {
      text,
      target_language_code,
      speaker: 'meera'
    });
    return data;
  },
  classifyIssue: async ({ text, language }) => {
    const { data } = await api.post('/api/ai/classify-issue', { text, language });
    return data;
  },
  calculateCourtFee: async (payload) => {
    const { data } = await api.post('/api/tools/court-fee', payload);
    return data;
  },
  checkLimitationPeriod: async (payload) => {
    const { data } = await api.post('/api/tools/limitation-period', payload);
    return data;
  },
  explainRights: async (payload) => {
    const { data } = await api.post('/api/tools/rights-explainer', payload);
    return data;
  },
  checkEligibility: async (values) => {
    const { data } = await api.post('/api/legal-aid/check-eligibility', {
      gender: values.gender,
      category: values.category,
      annual_income: incomeToAnnualIncome(values.income),
      disability: values.disability === 'Yes',
      case_type: values.case_type,
      urgent_safety_concern: values.urgent_safety_concern || false,
      district: values.district || null,
    });
    return data;
  },
  submitComplaint: async (values) => {
    const { data } = await api.post('/api/complaints', {
      complaint_type: values.complaint_type,
      description: values.description,
      district: values.district,
      taluk: values.taluk || null,
      uploaded_documents: [],
      contact_email: values.contact || null,
    });
    return data;
  },
  generateDocument: async (values) => {
    const { data } = await api.post('/api/documents/generate', {
      doc_type: values.type,
      facts: {
        name: values.name,
        issue: values.facts,
        authority: values.respondent,
        district: values.district,
        issue_date: values.issueDate,
        relief: values.relief,
      },
    });
    return data;
  },
  classifyDocument: async (payload) => {
    const { data } = await api.post('/api/documents/classify', payload);
    return data;
  },
  speechToText: async (audioBlob, language = 'kn-IN') => {
    const formData = new FormData();
    formData.append('file', audioBlob, 'recording.webm');
    formData.append('language', language);
    const { data } = await aiApi.post('/api/ai/asr', formData);
    return data; // { transcript, language }
  },
  searchDirectory: async ({ district, taluk, serviceType, q }) => {
    const { data } = await api.get('/api/directory/search', {
      params: {
        district: district || undefined,
        taluk: taluk || undefined,
        service_type: serviceTypeToBackend(serviceType),
        q: q || undefined,
      },
    });
    return data;
  },
  predictCaseOutcome: async (caseText) => {
    const { data } = await api.post('/api/predict', { case_text: caseText });
    return data;
  },
  getCaseStatus: async (trackingId, district) => {
    const { data } = await api.get(`/api/tracker/${encodeURIComponent(trackingId)}`, {
      params: { district: district || undefined }
    });
    return data;
  },
  trackCase: async (trackingId, district) => {
    const { data } = await api.get(`/api/tracker/${encodeURIComponent(trackingId)}`, {
      params: { district: district || undefined }
    });
    return data;
  },
  getCaseTimeline: async (caseId) => {
    const { data } = await api.get(`/api/timeline/${encodeURIComponent(caseId)}`);
    return data;
  },
  uploadEvidence: async (caseId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post(`/api/evidence/${caseId}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  listEvidence: async (caseId) => {
    const { data } = await api.get(`/api/evidence/${caseId}`);
    return data;
  },
  bundleEvidence: async (caseId) => {
    const { data } = await api.post(`/api/evidence/${caseId}/bundle`);
    return data;
  },
  uploadCaseDocument: async (caseId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post(`/api/tracker/${encodeURIComponent(caseId)}/upload-document`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  listCaseDocuments: async (caseId) => {
    const { data } = await api.get(`/api/tracker/${encodeURIComponent(caseId)}/documents`);
    return data;
  },
  submitIntake: async (payload) => {
    const { data } = await aiApi.post('/api/ai/guided-intake', payload);
    return data;
  },
  getLegalHealthScore: async (payload) => {
    const { data } = await aiApi.post('/api/ai/legal-health-score', payload);
    return data;
  },
  getWorkspaceNotes: async (caseId) => {
    const { data } = await api.get(`/api/workspace/${caseId}/notes`);
    return data;
  },
  saveWorkspaceNote: async (caseId, payload) => {
    const { data } = await api.post(`/api/workspace/${caseId}/notes`, payload);
    return data;
  },
  getWorkspaceTasks: async (caseId) => {
    const { data } = await api.get(`/api/workspace/${caseId}/tasks`);
    return data;
  },
  createWorkspaceTask: async (caseId, payload) => {
    const { data } = await api.post(`/api/workspace/${caseId}/tasks`, payload);
    return data;
  },
  updateWorkspaceTask: async (caseId, taskId, payload) => {
    const { data } = await api.patch(`/api/workspace/${caseId}/tasks/${taskId}`, payload);
    return data;
  },
  getEmergencyResources: async (category) => {
    const { data } = await api.get(`/api/emergency/resources/${category}`);
    return data;
  },
  triggerEmergencyAlert: async (payload) => {
    const { data } = await api.post('/api/emergency/alert', payload);
    return data;
  },
  globalSearch: async (q) => {
    const { data } = await api.get('/api/search', { params: { q } });
    return data;
  },
  getPublicConfig: async () => {
    const response = await api.get('/api/config/public');
    return response;
  },
};

export const notificationApi = {
  getNotifications: async (limit = 50) => {
    const { data } = await api.get('/api/notifications', { params: { limit } });
    return data;
  },
  getUnreadCount: async () => {
    const { data } = await api.get('/api/notifications/unread-count');
    return data;
  },
  markRead: async (notificationId) => {
    const { data } = await api.patch(`/api/notifications/${notificationId}/read`);
    return data;
  },
  markAllRead: async () => {
    const { data } = await api.patch('/api/notifications/read-all');
    return data;
  },
  fetchForUser: async (userId) => {
    try {
      const { data } = await api.get('/api/notifications');
      return data;
    } catch {
      const { data } = await api.get(`/api/notifications/user/${userId}`);
      return data;
    }
  },
};

export const advocateApi = {
  getAdvocates: async (params) => {
    const { data } = await api.get('/api/advocates', { params });
    return data;
  },
  getAdvocate: async (id) => {
    const { data } = await api.get(`/api/advocates/${id}`);
    return data;
  },
  getMyProfile: async () => {
    const { data } = await api.get('/api/advocates/me/profile');
    return data;
  },
    createProfile: async (profile) => {
    const { data } = await api.post('/api/advocates/profile', profile);
    return data;
  },
  updateProfile: async (profile) => {
    const { data } = await api.put('/api/advocates/profile', profile);
    return data;
  },
  getAvailability: async (advocateId) => {
    const { data } = await api.get(`/api/advocates/${advocateId}/availability`);
    return data;
  },
  createAvailability: async (avail) => {
    const { data } = await api.post('/api/advocates/availability', avail);
    return data;
  },
  deleteAvailability: async (slotId) => {
    await api.delete(`/api/advocates/availability/${slotId}`);
  },
};

export const consultationApi = {
  listAdvocates: async (params) => {
    const { data } = await api.get('/api/advocates', { params });
    return data;
  },
  createAppointment: async (payload) => {
    const { data } = await api.post('/api/consultations', payload);
    return data;
  },
  bookConsultation: async (appointment) => {
    const { data } = await api.post('/api/consultations', appointment);
    return data;
  },
  listAppointments: async () => {
    const { data } = await api.get('/api/consultations/my');
    return data;
  },
  getMyConsultations: async () => {
    const { data } = await api.get('/api/consultations/my');
    return data;
  },
  getAppointment: async (id) => {
    const { data } = await api.get(`/api/consultations/${id}`);
    return data;
  },
  updateAppointmentStatus: async (appointmentId, payload) => {
    const { data } = await api.patch(`/api/consultations/${appointmentId}/status`, payload);
    return data;
  },
  updateStatus: async (id, action) => {
    const { data } = await api.patch(`/api/consultations/${id}/${action}`);
    return data;
  },
  rescheduleAppointment: async (id, payload) => {
    const { data } = await api.patch(`/api/consultations/${id}/reschedule`, payload);
    return data;
  },
  createBroadcast: async (payload) => {
    const { data } = await api.post('/api/consultation-broadcasts', payload);
    return data;
  },
  listBroadcasts: async () => {
    const { data } = await api.get('/api/consultation-broadcasts/my');
    return data;
  },
  uploadDocument: async (appointmentId, formData) => {
    const { data } = await api.post(`/api/consultations/${appointmentId}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  listDocuments: async (appointmentId) => {
    const { data } = await api.get(`/api/consultations/${appointmentId}/documents`);
    return data;
  },
  downloadDocument: async (appointmentId, documentId, filename = 'document.pdf') => {
    const response = await api.get(`/api/consultations/${appointmentId}/documents/${documentId}/download`, {
      responseType: 'blob',
    });
    const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: response.headers['content-type'] }));
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
    return true;
  },
  deleteDocument: async (appointmentId, documentId) => {
    const { data } = await api.delete(`/api/consultations/${appointmentId}/documents/${documentId}`);
    return data;
  },
  // ── Persistent Citizen ↔ Advocate Chat ──
  listMessages: async (appointmentId) => {
    const { data } = await api.get(`/api/consultations/${appointmentId}/messages`);
    return data;
  },
  sendMessage: async (appointmentId, messageText) => {
    const { data } = await api.post(`/api/consultations/${appointmentId}/messages`, {
      message_text: messageText,
    });
    return data;
  },
  exportChatTranscript: async (appointmentId) => {
    const response = await api.get(`/api/consultations/${appointmentId}/messages/export`, {
      responseType: 'blob',
    });
    const shortId = String(appointmentId).split('-')[0];
    const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', `consultation-chat-${shortId}.txt`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
    return true;
  },
  exportChatPdf: async (appointmentId) => {
    const response = await api.get(`/api/consultations/${appointmentId}/messages/export-pdf`, {
      responseType: 'blob',
    });
    const shortId = String(appointmentId).split('-')[0];
    const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', `consultation-chat-${shortId}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
    return true;
  },
  getUnreadCounts: async () => {
    const { data } = await api.get('/api/consultations/unread-counts');
    return data;
  },
  summarizeChat: async (appointmentId, language = 'English') => {
    const { data } = await aiApi.post(`/api/consultations/${appointmentId}/messages/ai-summarize`, { language });
    return data;
  },
  extractChatTasks: async (appointmentId, language = 'English') => {
    const { data } = await aiApi.post(`/api/consultations/${appointmentId}/messages/ai-tasks`, { language });
    return data;
  },
  suggestChatReplies: async (appointmentId, language = 'English') => {
    const { data } = await aiApi.post(`/api/consultations/${appointmentId}/messages/ai-suggest-replies`, { language });
    return data;
  },
  // ── Reschedule citizen responses ──
  acceptReschedule: async (appointmentId) => {
    const { data } = await api.patch(`/api/consultations/${appointmentId}/reschedule/accept`);
    return data;
  },
  declineReschedule: async (appointmentId) => {
    const { data } = await api.patch(`/api/consultations/${appointmentId}/reschedule/decline`);
    return data;
  },
  // ── Broadcast methods ──
  getMatchedBroadcasts: async () => {
    const { data } = await api.get('/api/consultation-broadcasts/matched');
    return data;
  },
  getBroadcastResponses: async (broadcastId) => {
    const { data } = await api.get(`/api/consultation-broadcasts/${broadcastId}/responses`);
    return data;
  },
  selectBroadcastAdvocate: async (broadcastId, advocateId) => {
    const { data } = await api.post(`/api/consultation-broadcasts/${broadcastId}/select/${advocateId}`);
    return data;
  },
  expressInterest: async (broadcastId, payload) => {
    const { data } = await api.post(`/api/consultation-broadcasts/${broadcastId}/interest`, payload);
    return data;
  },
  declineBroadcast: async (broadcastId) => {
    const { data } = await api.post(`/api/consultation-broadcasts/${broadcastId}/decline`);
    return data;
  },
  cancelBroadcast: async (broadcastId) => {
    const { data } = await api.patch(`/api/consultation-broadcasts/${broadcastId}/cancel`);
    return data;
  },
};


export const adminApi = {
  getDashboard: async () => {
    const { data } = await api.get('/api/admin/dashboard');
    return data;
  },
  getPendingAdvocates: async () => {
    const { data } = await api.get('/api/admin/advocates/pending');
    return data;
  },
  updateAdvocateStatus: async (id, statusData) => {
    const { data } = await api.patch(`/api/admin/advocates/${id}/status`, statusData);
    return data;
  }
};

api.dashboard = dashboardApi;

export default api;
