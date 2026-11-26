export function normalizeName(str) {
  return (str || '')
    .toLowerCase()
    .replace(/[‘’`ʻʼ']/g, '')
    .replace(/í/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/w/g, 'v')
    .replace(/\s+/g, ' ')
    .trim();
}

async function request(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `Xatolik (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore non-json
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  return res.json();
}

export const api = {
  getPublicInit: () => request('/api/public/init'),
  startAttempt: (payload) =>
    request('/api/attempt/start', { method: 'POST', body: JSON.stringify(payload) }),
  saveAnswer: (payload) =>
    request('/api/attempt/answer', { method: 'POST', body: JSON.stringify(payload) }),
  submitAttempt: (payload) =>
    request('/api/attempt/submit', { method: 'POST', body: JSON.stringify(payload) }),

  adminLogin: (password) =>
    request('/api/admin/login', {
      method: 'POST',
      headers: { 'x-admin-password': password },
    }),
  adminDashboard: (password) =>
    request('/api/admin/dashboard', {
      headers: { 'x-admin-password': password },
    }),
  adminUpdateSettings: (password, settings) =>
    request('/api/admin/settings', {
      method: 'PUT',
      headers: { 'x-admin-password': password },
      body: JSON.stringify(settings),
    }),
  adminResetStudent: (password, studentId) =>
    request(`/api/admin/attempt/${studentId}`, {
      method: 'DELETE',
      headers: { 'x-admin-password': password },
    }),
  adminResetAll: (password) =>
    request('/api/admin/attempts', {
      method: 'DELETE',
      headers: { 'x-admin-password': password },
    }),
  adminGetVariant: (password, studentId) =>
    request(`/api/admin/variants/${studentId}`, {
      headers: { 'x-admin-password': password },
    }),
};

