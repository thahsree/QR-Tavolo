const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

const TOKEN_KEY = 'tavolo_platform_admin_token';
const USER_KEY = 'tavolo_platform_admin_user';

export function getAdminSession(): { token: string; user: any } | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(TOKEN_KEY);
  const rawUser = localStorage.getItem(USER_KEY);
  if (!token || !rawUser) return null;
  try {
    return { token, user: JSON.parse(rawUser) };
  } catch {
    return null;
  }
}

export function saveAdminSession(token: string, user: any) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAdminSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = getAdminSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string>),
  };
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export const adminApi = {
  sendOtp: (phone: string) =>
    request<{ success: boolean; demoOtp?: string; message: string }>('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),

  verifyOtp: (phone: string, otp: string) =>
    request<{ accessToken: string; user: any }>('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, otp }),
    }),

  getOverview: () => request<any>('/platform-admin/overview'),

  listTenants: (search = '', status = '', moduleType = '') => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (status) qs.set('status', status);
    if (moduleType) qs.set('moduleType', moduleType);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<any[]>(`/platform-admin/tenants${suffix}`);
  },

  createTenant: (body: {
    name: string;
    slug: string;
    ownerName: string;
    ownerPhone: string;
    contactPhone?: string;
    taxGstPercentage?: number;
    currency: string;
    planCode: string;
    billingCycle: 'MONTHLY' | 'ANNUAL';
    enableRooms: boolean;
    initialTablesCount?: number;
    initialRoomsCount?: number;
  }) =>
    request<any>('/platform-admin/tenants', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateTenantStatus: (
    id: string,
    status: 'ACTIVE' | 'SUSPENDED' | 'TRIALING' | 'PAST_DUE',
  ) =>
    request<any>(`/platform-admin/tenants/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  extendTenantTrial: (id: string, days: number) =>
    request<any>(`/platform-admin/tenants/${id}/extend-trial`, {
      method: 'POST',
      body: JSON.stringify({ days }),
    }),

  updateOwnerPhone: (id: string, phone: string) =>
    request<any>(`/platform-admin/tenants/${id}/owner-phone`, {
      method: 'PATCH',
      body: JSON.stringify({ phone }),
    }),

  adjustWhatsappCredits: (id: string, delta: number, reason: string) =>
    request<any>(`/platform-admin/tenants/${id}/whatsapp-credits`, {
      method: 'POST',
      body: JSON.stringify({ delta, reason }),
    }),

  updateTenantPlan: (
    id: string,
    planCode: string,
    billingCycle: 'MONTHLY' | 'ANNUAL',
  ) =>
    request<any>(`/platform-admin/tenants/${id}/plan`, {
      method: 'PATCH',
      body: JSON.stringify({ planCode, billingCycle }),
    }),

  toggleTenantFeature: (id: string, featureKey: string, enabled: boolean) =>
    request<any>(`/platform-admin/tenants/${id}/features`, {
      method: 'PATCH',
      body: JSON.stringify({ featureKey, enabled }),
    }),

  impersonateOwner: (id: string) =>
    request<{ accessToken: string; user: any }>(`/platform-admin/tenants/${id}/impersonate`, {
      method: 'POST',
    }),

  listPlans: () => request<any[]>('/platform-admin/plans'),

  upsertPlan: (body: {
    code: string;
    name: string;
    description?: string;
    monthlyPriceInr: number;
    monthlyPriceUsd: number;
    maxTables: number;
    maxRooms: number;
    includedWhatsappCredits: number;
  }) =>
    request<any>('/platform-admin/plans', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listInvoices: () => request<any[]>('/platform-admin/invoices'),

  updateInvoiceStatus: (
    id: string,
    status: 'PAID' | 'OPEN' | 'FAILED' | 'VOID',
  ) =>
    request<any>(`/platform-admin/invoices/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  getWhatsappOverview: () => request<any>('/platform-admin/whatsapp/overview'),

  createWhatsappTemplate: (body: any) =>
    request<any>('/platform-admin/whatsapp/templates', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  launchWhatsappCampaign: (body: {
    name: string;
    audienceScope:
      | 'B2C_DINERS'
      | 'B2B_OWNERS'
      | 'ROOM_GUESTS'
      | 'REPEAT_DINERS'
      | 'LAPSED_DINERS';
    templateId: string;
    targetRestaurantId?: string;
    testPhone?: string;
    scheduledAt?: string;
  }) =>
    request<any>('/platform-admin/whatsapp/campaigns', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getCampaignLogs: (campaignId: string) =>
    request<any[]>(`/platform-admin/whatsapp/campaigns/${campaignId}/logs`),

  recordOptOut: (phone: string) =>
    request<any>('/platform-admin/whatsapp/opt-out', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),

  getSystemHealth: (actionFilter = '') => {
    const qs = actionFilter.trim()
      ? `?action=${encodeURIComponent(actionFilter.trim())}`
      : '';
    return request<any>(`/platform-admin/system/health${qs}`);
  },

  addPlatformAdmin: (name: string, phone: string) =>
    request<any>('/platform-admin/system/admins', {
      method: 'POST',
      body: JSON.stringify({ name, phone }),
    }),
};
