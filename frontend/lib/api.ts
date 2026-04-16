const API_BASE = '';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('nc_token');
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      localStorage.removeItem('nc_token');
      localStorage.removeItem('nc_user');
      window.location.href = '/login';
    }
    throw new Error('Nicht angemeldet');
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({ error: 'Unbekannter Fehler' }));
    throw new Error(data.error || `HTTP ${response.status}`);
  }

  // Handle file downloads
  const contentType = response.headers.get('content-type') || '';
  if (
    contentType.includes('application/vnd') ||
    contentType.includes('application/pdf')
  ) {
    return response.blob() as unknown as T;
  }

  return response.json();
}

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ token: string; user: any }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    me: () => request<any>('/api/auth/me'),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<{ message: string }>('/api/auth/change-password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    updateStatus: (status: string, statusFrom?: string | null, statusUntil?: string | null) =>
      request<any>('/api/auth/status', {
        method: 'PUT',
        body: JSON.stringify({ status, statusFrom, statusUntil }),
      }),
  },

  // ─── Users ────────────────────────────────────────────────────────────────
  users: {
    list: () => request<any[]>('/api/users'),
    get: (id: string) => request<any>(`/api/users/${id}`),
    create: (data: any) =>
      request<any>('/api/users', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<any>(`/api/users/${id}`, { method: 'DELETE' }),
    assignments: (id: string) => request<any[]>(`/api/users/${id}/assignments`),
    positions: () => request<any[]>('/api/users/positions'),
  },

  // ─── Availability ─────────────────────────────────────────────────────────
  availability: {
    mine: (from?: string, to?: string) => {
      const params = from && to ? `?from=${from}&to=${to}` : '';
      return request<any[]>(`/api/availability${params}`);
    },
    weekAdmin: (weekStart: string) =>
      request<any[]>(`/api/availability/week/${weekStart}`),
    set: (data: any) =>
      request<any>('/api/availability', { method: 'POST', body: JSON.stringify(data) }),
    setBulk: (entries: any[]) =>
      request<any[]>('/api/availability/bulk', {
        method: 'POST',
        body: JSON.stringify({ entries }),
      }),
    delete: (id: string) =>
      request<any>(`/api/availability/${id}`, { method: 'DELETE' }),
  },

  // ─── Schedules ────────────────────────────────────────────────────────────
  schedules: {
    list: () => request<any[]>('/api/schedules'),
    get: (id: string) => request<any>(`/api/schedules/${id}`),
    create: (data: any) =>
      request<any>('/api/schedules', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<any>(`/api/schedules/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<any>(`/api/schedules/${id}`, { method: 'DELETE' }),
    generate: (id: string) =>
      request<any>(`/api/schedules/${id}/generate`, { method: 'POST' }),
    generateWeek: (id: string) =>
      request<any>(`/api/schedules/${id}/generate-week`, { method: 'POST' }),
    generateDay: (id: string, date: string) =>
      request<{ assignmentsCreated: number; conflicts: any[] }>(
        `/api/schedules/${id}/generate-day`,
        { method: 'POST', body: JSON.stringify({ date }) }
      ),
    publish: (id: string) =>
      request<any>(`/api/schedules/${id}/publish`, { method: 'PUT' }),
    archive: (id: string) =>
      request<any>(`/api/schedules/${id}/archive`, { method: 'PUT' }),
    conflicts: (id: string) => request<any[]>(`/api/schedules/${id}/conflicts`),
    exportExcel: (id: string) =>
      request<Blob>(`/api/schedules/${id}/export/excel`),
    exportPDF: (id: string) =>
      request<Blob>(`/api/schedules/${id}/export/pdf`),
    dashboard: () => request<any>('/api/schedules/dashboard'),
  },

  // ─── Assignments ──────────────────────────────────────────────────────────
  assignments: {
    create: (data: { userId: string; shiftId: string; slotId: string }) =>
      request<any>('/api/schedules/assignments/create', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      request<any>(`/api/schedules/assignments/${id}`, { method: 'DELETE' }),
    move: (data: { assignmentId: string; newSlotId?: string; newShiftId?: string }) =>
      request<any>('/api/schedules/assignments/move', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  // ─── Plan 089 ─────────────────────────────────────────────────────────────
  plan089: {
    list: (from: string, to: string) =>
      request<any[]>(`/api/plan089/list?from=${from}&to=${to}`),
    get: (weekStart: string) =>
      request<any>(`/api/plan089?weekStart=${weekStart}`),
    assign: (planId: string, rowKey: string, dayIndex: number, userId: string) =>
      request<any>(`/api/plan089/${planId}/assign`, {
        method: 'PUT',
        body: JSON.stringify({ rowKey, dayIndex, userId }),
      }),
    assignCustom: (planId: string, rowKey: string, dayIndex: number, customName: string) =>
      request<any>(`/api/plan089/${planId}/assign`, {
        method: 'PUT',
        body: JSON.stringify({ rowKey, dayIndex, customName }),
      }),
    remove: (planId: string, rowKey: string, dayIndex: number) =>
      request<void>(`/api/plan089/${planId}/assign`, {
        method: 'DELETE',
        body: JSON.stringify({ rowKey, dayIndex }),
      }),
    updateNotes: (planId: string, data: Record<string, string | null>) =>
      request<any>(`/api/plan089/${planId}/notes`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    publish: (planId: string) =>
      request<any>(`/api/plan089/${planId}/publish`, { method: 'PUT' }),
    generate: (planId: string) =>
      request<any>(`/api/plan089/${planId}/generate`),
    applyPreview: (planId: string, assignments: Array<{ rowKey: string; dayIndex: number; userId: string }>) =>
      request<any>(`/api/plan089/${planId}/apply-preview`, {
        method: 'POST',
        body: JSON.stringify({ assignments }),
      }),
    userUpcoming: (userId: string) =>
      request<any[]>(`/api/plan089/user/${userId}/upcoming`),
    userMonthly: (userId: string, month?: string) =>
      request<any[]>(`/api/plan089/user/${userId}/monthly${month ? `?month=${month}` : ''}`),
  },

  // ─── Plan089 Swaps ────────────────────────────────────────────────────────
  plan089Swaps: {
    list: () => request<any[]>('/api/plan089-swaps'),
    eligible: (planId: string, rowKey: string, dayIndex: number, mode: string) =>
      request<any[]>(`/api/plan089-swaps/eligible?planId=${planId}&rowKey=${rowKey}&dayIndex=${dayIndex}&mode=${mode}`),
    create: (data: { planId: string; rowKey: string; dayIndex: number; mode: string; reason: string }) =>
      request<any>('/api/plan089-swaps', { method: 'POST', body: JSON.stringify(data) }),
    accept: (id: string) =>
      request<any>(`/api/plan089-swaps/${id}/accept`, { method: 'PUT' }),
    approve: (id: string, data?: { toUserId?: string; adminNote?: string }) =>
      request<any>(`/api/plan089-swaps/${id}/approve`, { method: 'PUT', body: JSON.stringify(data ?? {}) }),
    reject: (id: string, adminNote?: string) =>
      request<any>(`/api/plan089-swaps/${id}/reject`, { method: 'PUT', body: JSON.stringify({ adminNote }) }),
    cancel: (id: string) =>
      request<any>(`/api/plan089-swaps/${id}`, { method: 'DELETE' }),
  },

  // ─── Push Notifications ───────────────────────────────────────────────────
  push: {
    getPublicKey: () => request<{ publicKey: string | null }>('/api/push/vapid-public-key'),
    subscribe: (subscription: any) =>
      request<{ success: boolean }>('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify(subscription),
      }),
    unsubscribe: (endpoint: string) =>
      request<{ success: boolean }>('/api/push/unsubscribe', {
        method: 'POST',
        body: JSON.stringify({ endpoint }),
      }),
  },

  // ─── Vacations ────────────────────────────────────────────────────────────
  vacations: {
    list: (status?: string) => {
      const params = status ? `?status=${status}` : '';
      return request<any[]>(`/api/vacations${params}`);
    },
    create: (data: { startDate: string; endDate: string; note?: string }) =>
      request<any>('/api/vacations', { method: 'POST', body: JSON.stringify(data) }),
    approve: (id: string, adminNote?: string) =>
      request<any>(`/api/vacations/${id}/approve`, {
        method: 'PUT',
        body: JSON.stringify({ adminNote }),
      }),
    reject: (id: string, adminNote?: string) =>
      request<any>(`/api/vacations/${id}/reject`, {
        method: 'PUT',
        body: JSON.stringify({ adminNote }),
      }),
    cancel: (id: string) =>
      request<any>(`/api/vacations/${id}`, { method: 'DELETE' }),
  },

  // ─── Notifications ────────────────────────────────────────────────────────
  notifications: {
    list: () => request<any[]>('/api/notifications'),
    unreadCount: () => request<{ total: number; bySection: Record<string, number> }>('/api/notifications/unread-count'),
    readAll: () => request<{ success: boolean }>('/api/notifications/read-all', { method: 'PUT' }),
    readOne: (id: string) => request<{ success: boolean }>(`/api/notifications/${id}/read`, { method: 'PUT' }),
    readSection: (section: string) =>
      request<{ success: boolean }>('/api/notifications/read-section', {
        method: 'PUT',
        body: JSON.stringify({ section }),
      }),
  },

  // ─── Swaps ────────────────────────────────────────────────────────────────
  swaps: {
    list: () => request<any[]>('/api/swaps'),
    create: (data: { assignmentId: string; toUserId?: string; reason?: string }) =>
      request<any>('/api/swaps', { method: 'POST', body: JSON.stringify(data) }),
    approve: (id: string, adminNote?: string) =>
      request<any>(`/api/swaps/${id}/approve`, {
        method: 'PUT',
        body: JSON.stringify({ adminNote }),
      }),
    reject: (id: string, adminNote?: string) =>
      request<any>(`/api/swaps/${id}/reject`, {
        method: 'PUT',
        body: JSON.stringify({ adminNote }),
      }),
    cancel: (id: string) =>
      request<any>(`/api/swaps/${id}`, { method: 'DELETE' }),
  },
};

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
