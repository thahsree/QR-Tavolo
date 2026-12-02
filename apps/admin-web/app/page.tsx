'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  MessageSquare,
  Activity,
  LogOut,
  Plus,
  Search,
  ExternalLink,
  ShieldCheck,
  TrendingUp,
  IndianRupee,
  Globe,
  ShoppingBag,
  Download,
  SlidersHorizontal,
  X,
  UserPlus,
} from 'lucide-react';
import {
  adminApi,
  clearAdminSession,
  getAdminSession,
  saveAdminSession,
} from '@/lib/api';
import { WhatsappMarketingHub } from '@/components/WhatsappMarketingHub';

type AdminTab = 'OVERVIEW' | 'TENANTS' | 'BILLING' | 'WHATSAPP' | 'SYSTEM';

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) =>
    `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function PlatformAdminPage() {
  const [session, setSession] = useState<{ token: string; user: any } | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // OTP Login state
  const [phone, setPhone] = useState('+919900000001');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('OVERVIEW');
  const [overview, setOverview] = useState<any>(null);
  const [tenants, setTenants] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [whatsappData, setWhatsappData] = useState<any>(null);
  const [systemHealth, setSystemHealth] = useState<any>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Tenant filters & onboarding
  const [tenantSearch, setTenantSearch] = useState('');
  const [tenantStatusFilter, setTenantStatusFilter] = useState('');
  const [tenantModuleFilter, setTenantModuleFilter] = useState('');
  const [showCreateTenant, setShowCreateTenant] = useState(false);
  const [newTenant, setNewTenant] = useState({
    name: '',
    slug: '',
    ownerName: '',
    ownerPhone: '',
    contactPhone: '',
    taxGstPercentage: 5,
    currency: 'INR',
    planCode: 'GROWTH',
    billingCycle: 'MONTHLY' as 'MONTHLY' | 'ANNUAL',
    enableRooms: false,
    initialTablesCount: 4,
    initialRoomsCount: 2,
  });

  // Tenant 360 modal
  const [selectedTenant, setSelectedTenant] = useState<any | null>(null);
  const [ownerPhoneInput, setOwnerPhoneInput] = useState('');
  const [creditDeltaInput, setCreditDeltaInput] = useState('500');
  const [creditReasonInput, setCreditReasonInput] = useState('Admin Promotional Top-up');

  // Plan editor
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [planForm, setPlanForm] = useState({
    code: '',
    name: '',
    description: '',
    monthlyPriceInr: 2499,
    monthlyPriceUsd: 49,
    maxTables: 50,
    maxRooms: 10,
    includedWhatsappCredits: 1000,
  });

  // System & Audit state
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminPhone, setNewAdminPhone] = useState('');

  const [actionBanner, setActionBanner] = useState<string | null>(null);

  useEffect(() => {
    setSession(getAdminSession());
    setAuthReady(true);
  }, []);

  const refreshAll = useCallback(async () => {
    if (!getAdminSession()) return;
    setLoadingData(true);
    try {
      const [ov, tn, pl, inv, wa, sys] = await Promise.all([
        adminApi.getOverview(),
        adminApi.listTenants(tenantSearch, tenantStatusFilter, tenantModuleFilter),
        adminApi.listPlans(),
        adminApi.listInvoices(),
        adminApi.getWhatsappOverview(),
        adminApi.getSystemHealth(auditActionFilter),
      ]);
      setOverview(ov);
      setTenants(tn);
      setPlans(pl);
      setInvoices(inv);
      setWhatsappData(wa);
      setSystemHealth(sys);
      setSelectedTenant((curr: any) =>
        curr ? tn.find((item: any) => item.id === curr.id) || null : null,
      );
    } catch (err: any) {
      if (String(err?.message).toLowerCase().includes('token')) {
        clearAdminSession();
        setSession(null);
      }
    } finally {
      setLoadingData(false);
    }
  }, [tenantSearch, tenantStatusFilter, tenantModuleFilter, auditActionFilter]);

  useEffect(() => {
    if (session) {
      refreshAll();
    }
  }, [session, refreshAll]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await adminApi.sendOtp(phone);
      setOtpSent(true);
      if (res.demoOtp) setOtp(res.demoOtp);
    } catch (err: any) {
      setAuthError(err?.message || 'Could not send OTP.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await adminApi.verifyOtp(phone, otp);
      if (res.user?.role !== 'PLATFORM_ADMIN') {
        throw new Error('Access denied: This account does not have PLATFORM_ADMIN privileges.');
      }
      saveAdminSession(res.accessToken, res.user);
      setSession({ token: res.accessToken, user: res.user });
    } catch (err: any) {
      setAuthError(err?.message || 'OTP verification failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBanner(null);
    try {
      const res = await adminApi.createTenant(newTenant);
      setShowCreateTenant(false);
      setNewTenant({
        name: '',
        slug: '',
        ownerName: '',
        ownerPhone: '',
        contactPhone: '',
        taxGstPercentage: 5,
        currency: 'INR',
        planCode: 'GROWTH',
        billingCycle: 'MONTHLY',
        enableRooms: false,
        initialTablesCount: 4,
        initialRoomsCount: 2,
      });
      setActionBanner(
        `Tenant onboarded with ${res.spacesCreated ?? 0} starter QR spaces and 14-day trial.`,
      );
      await refreshAll();
    } catch (err: any) {
      setActionBanner(err?.message || 'Failed to create tenant.');
    }
  };

  const handleToggleStatus = async (t: any) => {
    const nextStatus = t.isActive ? 'SUSPENDED' : 'ACTIVE';
    await adminApi.updateTenantStatus(t.id, nextStatus);
    setActionBanner(`${t.name} status updated to ${nextStatus}.`);
    await refreshAll();
  };

  const handlePlanChange = async (tenantId: string, planCode: string) => {
    await adminApi.updateTenantPlan(tenantId, planCode, 'MONTHLY');
    setActionBanner(`Plan updated to ${planCode} and SaaS invoice generated.`);
    await refreshAll();
  };

  const handleToggleFeature = async (
    tenantId: string,
    featureKey: string,
    enabled: boolean,
  ) => {
    await adminApi.toggleTenantFeature(tenantId, featureKey, enabled);
    await refreshAll();
  };

  const handleImpersonate = async (tenant: any) => {
    const res = await adminApi.impersonateOwner(tenant.id);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(res.accessToken).catch(() => {});
    }
    setActionBanner(
      `Audited 2h support token issued & copied for ${res.user.name} (${res.user.restaurantName}).`,
    );
  };

  const handleExtendTrial = async (tenantId: string, days: number) => {
    await adminApi.extendTenantTrial(tenantId, days);
    setActionBanner(`Trial extended by ${days} days.`);
    await refreshAll();
  };

  const handleUpdateOwnerPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant || !ownerPhoneInput.trim()) return;
    try {
      await adminApi.updateOwnerPhone(selectedTenant.id, ownerPhoneInput.trim());
      setActionBanner(`Owner OTP phone updated to ${ownerPhoneInput.trim()}.`);
      await refreshAll();
    } catch (err: any) {
      setActionBanner(err?.message || 'Could not update owner phone.');
    }
  };

  const handleAdjustCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant) return;
    await adminApi.adjustWhatsappCredits(
      selectedTenant.id,
      Number(creditDeltaInput),
      creditReasonInput,
    );
    setActionBanner(`Adjusted WhatsApp credits by ${creditDeltaInput}.`);
    await refreshAll();
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminApi.upsertPlan(planForm);
    setShowPlanForm(false);
    setActionBanner(`Subscription plan "${planForm.name}" saved.`);
    await refreshAll();
  };

  const handleInvoiceStatus = async (
    invoiceId: string,
    status: 'PAID' | 'OPEN' | 'FAILED' | 'VOID',
  ) => {
    await adminApi.updateInvoiceStatus(invoiceId, status);
    setActionBanner(`Invoice marked as ${status}.`);
    await refreshAll();
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminName.trim() || !newAdminPhone.trim()) return;
    try {
      await adminApi.addPlatformAdmin(newAdminName.trim(), newAdminPhone.trim());
      setNewAdminName('');
      setNewAdminPhone('');
      setActionBanner('New Platform Admin added (OTP login enabled).');
      await refreshAll();
    } catch (err: any) {
      setActionBanner(err?.message || 'Could not add platform admin.');
    }
  };

  if (!authReady) return null;

  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#111111] px-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E11D23] text-lg font-black text-white">
              T
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-zinc-900">
                Tavolo Platform Admin
              </h1>
              <p className="text-xs text-zinc-500">
                SaaS Control Plane • OTP Authentication
              </p>
            </div>
          </div>

          {authError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {authError}
            </div>
          )}

          {!otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-zinc-600">
                  Admin Mobile Number
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 px-4 py-3 text-sm font-medium outline-none focus:border-[#E11D23]"
                />
                <p className="mt-1.5 text-[11px] text-zinc-400">
                  Seeded Super Admin: +919900000001 (Demo OTP: 1234)
                </p>
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-[#E11D23] py-3 text-sm font-bold text-white hover:bg-[#C5161B] disabled:opacity-60"
              >
                {authLoading ? 'Sending OTP...' : 'Send Verification OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-zinc-600">
                  Enter OTP sent to {phone}
                </label>
                <input
                  type="text"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="1234"
                  className="w-full rounded-xl border border-zinc-200 px-4 py-3 text-center text-lg font-bold tracking-[0.4em] outline-none focus:border-[#E11D23]"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-[#111111] py-3 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                {authLoading ? 'Verifying...' : 'Verify & Enter Control Plane'}
              </button>
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="w-full text-xs font-semibold text-zinc-500 hover:text-zinc-800"
              >
                Change Phone Number
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: any }> = [
    { id: 'OVERVIEW', label: 'SaaS Overview', icon: LayoutDashboard },
    { id: 'TENANTS', label: 'Tenants & Rooms', icon: Building2 },
    { id: 'BILLING', label: 'Plans & Invoices', icon: CreditCard },
    { id: 'WHATSAPP', label: 'WhatsApp Marketing', icon: MessageSquare },
    { id: 'SYSTEM', label: 'Health & Audit Logs', icon: Activity },
  ];

  const kpis = overview?.kpis || {};

  return (
    <div className="flex min-h-screen bg-[#F8F9FA]">
      {/* Sidebar */}
      <aside className="hidden w-64 flex-col justify-between border-r border-[#E4E4E7] bg-[#111111] p-5 text-white lg:flex">
        <div>
          <div className="mb-8 flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E11D23] font-black text-white">
              T
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight">TAVOLO ADMIN</p>
              <p className="text-[11px] text-zinc-400">SaaS Control Plane</p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? 'bg-[#E11D23] text-white'
                      : 'text-zinc-400 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-white/10 pt-4">
          <div className="mb-3">
            <p className="text-xs font-bold text-white">{session.user?.name}</p>
            <p className="text-[11px] text-zinc-400">{session.user?.phone}</p>
          </div>
          <button
            onClick={() => {
              clearAdminSession();
              setSession(null);
            }}
            className="flex w-full items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6 lg:p-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
            <p className="text-xs text-zinc-500">
              Multi-tenant SaaS operations, India GST + global billing, and WhatsApp Marketing
            </p>
          </div>

          <div className="flex items-center gap-2">
            {loadingData && (
              <span className="text-xs font-medium text-zinc-400">Syncing...</span>
            )}
            <button
              onClick={() => {
                setActiveTab('TENANTS');
                setShowCreateTenant(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E11D23] px-4 py-2 text-xs font-bold text-white hover:bg-[#C5161B]"
            >
              <Plus className="h-4 w-4" />
              Onboard Restaurant / Hotel
            </button>
          </div>
        </header>

        {/* Mobile Tab Strip */}
        <div className="mb-6 flex gap-2 overflow-x-auto pb-1 lg:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold ${
                activeTab === item.id
                  ? 'bg-[#111111] text-white'
                  : 'bg-white border border-zinc-200 text-zinc-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {actionBanner && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900">
            <span>{actionBanner}</span>
            <button onClick={() => setActionBanner(null)} className="text-xs font-bold">
              ✕
            </button>
          </div>
        )}

        {/* ================= TAB 1: OVERVIEW ================= */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-zinc-500">
                  <span>Monthly Recurring Rev (INR)</span>
                  <IndianRupee className="h-4 w-4 text-[#E11D23]" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-zinc-900">
                  ₹{Number(kpis.mrrInr || 0).toLocaleString('en-IN')}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  ARR: ₹{Number(kpis.arrInr || 0).toLocaleString('en-IN')} • ARPU: ₹
                  {Number(kpis.arpuInr || 0).toLocaleString('en-IN')}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-zinc-500">
                  <span>Retention & Global MRR</span>
                  <Globe className="h-4 w-4 text-blue-600" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-zinc-900">
                  ${Number(kpis.mrrUsd || 0).toLocaleString('en-US')}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  NRR: {kpis.nrrPercent ?? 100}% • Churn: {kpis.churnPercent ?? 0}% • Conv:{' '}
                  {kpis.trialConversionPercent ?? 0}%
                </p>
              </div>

              <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-zinc-500">
                  <span>Platform GMV Processed</span>
                  <ShoppingBag className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-zinc-900">
                  ₹{Number(kpis.gmvInr || 0).toLocaleString('en-IN')}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  30d GMV: ₹{Number(kpis.gmv30dInr || 0).toLocaleString('en-IN')} •{' '}
                  {kpis.totalOrdersProcessed || 0} orders
                </p>
              </div>

              <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-zinc-500">
                  <span>WhatsApp Marketing Reach</span>
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-zinc-900">
                  {kpis.whatsappMessagesSent || 0} msgs
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Avg Read Rate: {kpis.whatsappReadRatePercent || 0}%
                </p>
              </div>
            </div>

            {/* Tenant Health Breakdown */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Active Paid', val: kpis.paidSubscriptions || 0, cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
                { label: 'Free Trials', val: kpis.trialSubscriptions || 0, cls: 'text-blue-700 bg-blue-50 border-blue-200' },
                { label: 'Expiring <7d', val: kpis.expiringTrialsCount || 0, cls: 'text-amber-700 bg-amber-50 border-amber-200' },
                { label: 'Past Due', val: kpis.pastDueSubscriptions || 0, cls: 'text-orange-700 bg-orange-50 border-orange-200' },
                { label: 'Suspended', val: kpis.suspendedSubscriptions || 0, cls: 'text-red-700 bg-red-50 border-red-200' },
              ].map((h) => (
                <div key={h.label} className={`rounded-2xl border p-4 ${h.cls}`}>
                  <p className="text-[11px] font-bold uppercase tracking-wider">{h.label}</p>
                  <p className="mt-1 text-2xl font-black">{h.val}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
                <h3 className="mb-4 text-sm font-bold text-zinc-900">
                  Recent SaaS Invoices
                </h3>
                <div className="space-y-3">
                  {(overview?.recentInvoices || []).slice(0, 5).map((inv: any) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between rounded-xl border border-zinc-100 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-zinc-900">{inv.restaurant?.name}</p>
                        <p className="text-zinc-500">
                          {inv.invoiceNumber} • SAC {inv.sacCode}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-zinc-900">
                          {inv.currency === 'INR'
                            ? `₹${(inv.totalMinor / 100).toFixed(2)}`
                            : `$${(inv.totalMinor / 100).toFixed(2)}`}
                        </p>
                        <span className="text-[10px] font-bold text-emerald-600">
                          {inv.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
                <h3 className="mb-4 text-sm font-bold text-zinc-900">
                  Recent Admin Audit Activity
                </h3>
                <div className="space-y-3">
                  {(overview?.recentAuditLogs || []).slice(0, 5).map((log: any) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between rounded-xl border border-zinc-100 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-zinc-900">{log.action}</p>
                        <p className="text-zinc-500">
                          {log.restaurant?.name} • {log.entity}
                        </p>
                      </div>
                      <span className="text-[11px] text-zinc-400">
                        {new Date(log.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: TENANTS ================= */}
        {activeTab === 'TENANTS' && (
          <div className="space-y-5">
            {showCreateTenant && (
              <form
                onSubmit={handleCreateTenant}
                className="rounded-2xl border border-[#E4E4E7] bg-white p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-zinc-900">
                    Onboarding Wizard — New Restaurant or Hotel
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowCreateTenant(false)}
                    className="text-xs font-semibold text-zinc-500"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <input
                    required
                    placeholder="Property Name"
                    value={newTenant.name}
                    onChange={(e) => setNewTenant({ ...newTenant, name: e.target.value })}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <input
                    required
                    placeholder="URL Slug (e.g. sea-breeze)"
                    value={newTenant.slug}
                    onChange={(e) => setNewTenant({ ...newTenant, slug: e.target.value })}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <input
                    required
                    placeholder="Owner Name"
                    value={newTenant.ownerName}
                    onChange={(e) => setNewTenant({ ...newTenant, ownerName: e.target.value })}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <input
                    required
                    placeholder="Owner OTP Phone (+91...)"
                    value={newTenant.ownerPhone}
                    onChange={(e) => setNewTenant({ ...newTenant, ownerPhone: e.target.value })}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <input
                    placeholder="Restaurant Contact Phone"
                    value={newTenant.contactPhone}
                    onChange={(e) => setNewTenant({ ...newTenant, contactPhone: e.target.value })}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Tax GST %"
                    value={newTenant.taxGstPercentage}
                    onChange={(e) =>
                      setNewTenant({ ...newTenant, taxGstPercentage: Number(e.target.value) })
                    }
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <select
                    value={newTenant.currency}
                    onChange={(e) => setNewTenant({ ...newTenant, currency: e.target.value })}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  >
                    <option value="INR">INR (India + GST)</option>
                    <option value="USD">USD (International)</option>
                    <option value="AED">AED (UAE)</option>
                    <option value="EUR">EUR (Europe)</option>
                    <option value="GBP">GBP (UK)</option>
                  </select>
                  <select
                    value={newTenant.planCode}
                    onChange={(e) => setNewTenant({ ...newTenant, planCode: e.target.value })}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  >
                    <option value="STARTER">Starter Dining</option>
                    <option value="GROWTH">Growth POS & KDS</option>
                    <option value="ENTERPRISE">Hotel & Enterprise</option>
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={newTenant.initialTablesCount}
                      onChange={(e) =>
                        setNewTenant({
                          ...newTenant,
                          initialTablesCount: Number(e.target.value),
                        })
                      }
                      placeholder="Starter Tables"
                      title="Starter QR Tables"
                      className="w-1/2 rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      max={50}
                      disabled={!newTenant.enableRooms}
                      value={newTenant.initialRoomsCount}
                      onChange={(e) =>
                        setNewTenant({
                          ...newTenant,
                          initialRoomsCount: Number(e.target.value),
                        })
                      }
                      placeholder="Starter Rooms"
                      title="Starter QR Rooms"
                      className="w-1/2 rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none disabled:bg-zinc-100"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
                    <input
                      type="checkbox"
                      checked={newTenant.enableRooms}
                      onChange={(e) =>
                        setNewTenant({ ...newTenant, enableRooms: e.target.checked })
                      }
                    />
                    Enable Hotel Rooms + WhatsApp OTP Verification
                  </label>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#E11D23] px-5 py-2 text-xs font-bold text-white hover:bg-[#C5161B]"
                  >
                    Create Tenant & Starter QR Spaces
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                <input
                  value={tenantSearch}
                  onChange={(e) => setTenantSearch(e.target.value)}
                  placeholder="Search restaurants, slugs, or phone..."
                  className="w-full rounded-xl border border-zinc-200 bg-white pl-9 pr-3 py-2 text-sm outline-none"
                />
              </div>
              <select
                value={tenantStatusFilter}
                onChange={(e) => setTenantStatusFilter(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none"
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="TRIALING">Trialing</option>
                <option value="PAST_DUE">Past Due</option>
                <option value="SUSPENDED">Suspended</option>
              </select>
              <select
                value={tenantModuleFilter}
                onChange={(e) => setTenantModuleFilter(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none"
              >
                <option value="">All Property Types</option>
                <option value="WITH_ROOMS">Hotels / With Rooms</option>
                <option value="TABLE_ONLY">Dining Tables Only</option>
              </select>
            </div>

            <div className="space-y-3">
              {tenants.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-[#E4E4E7] bg-white p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-zinc-900">{t.name}</h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            t.isActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {t.subscription?.status || (t.isActive ? 'ACTIVE' : 'SUSPENDED')}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Slug: <span className="font-mono">{t.slug}</span> • Owner:{' '}
                        {t.owner?.name || '—'} ({t.owner?.phone || t.contactPhone}) •{' '}
                        {t.counts?.tableCount ?? 0} tables / {t.counts?.roomCount ?? 0} rooms •
                        30d GMV ₹{Number(t.gmv30dInr || 0).toLocaleString('en-IN')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={t.subscription?.planCode || 'GROWTH'}
                        onChange={(e) => handlePlanChange(t.id, e.target.value)}
                        className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold"
                      >
                        {plans.map((p) => (
                          <option key={p.id} value={p.code}>
                            {p.name}
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={() => {
                          setSelectedTenant(t);
                          setOwnerPhoneInput(t.owner?.phone || '');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        360° Controls
                      </button>

                      <button
                        onClick={() => handleImpersonate(t)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Impersonate
                      </button>

                      <button
                        onClick={() => handleToggleStatus(t)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                          t.isActive
                            ? 'bg-red-50 text-red-700 hover:bg-red-100'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {t.isActive ? 'Suspend' : 'Reactivate'}
                      </button>
                    </div>
                  </div>

                  {/* Feature Flags */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
                    <span className="text-[11px] font-bold uppercase text-zinc-400">
                      Entitlements:
                    </span>
                    {[
                      'ROOMS_MODULE',
                      'WHATSAPP_OTP',
                      'WHATSAPP_MARKETING',
                      'KDS_DISPLAY',
                    ].map((fk) => {
                      const enabled = Boolean(t.featureFlags?.[fk]);
                      return (
                        <button
                          key={fk}
                          onClick={() => handleToggleFeature(t.id, fk, !enabled)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            enabled
                              ? 'bg-zinc-900 text-white'
                              : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'
                          }`}
                        >
                          {fk}: {enabled ? 'ON' : 'OFF'}
                        </button>
                      );
                    })}
                    <span className="ml-auto text-xs font-semibold text-emerald-700">
                      WA Credits: {t.whatsappCredits}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= TAB 3: PLANS & BILLING ================= */}
        {activeTab === 'BILLING' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-500">
                Subscription Plan Catalog
              </h2>
              <button
                onClick={() => setShowPlanForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-zinc-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Create / Edit Plan
              </button>
            </div>

            {showPlanForm && (
              <form
                onSubmit={handleSavePlan}
                className="rounded-2xl border border-[#E4E4E7] bg-white p-6 space-y-4"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <input
                    required
                    placeholder="Plan Code (e.g. GROWTH)"
                    value={planForm.code}
                    onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <input
                    required
                    placeholder="Plan Name"
                    value={planForm.name}
                    onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <input
                    placeholder="Description"
                    value={planForm.description}
                    onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Monthly INR (₹)"
                    value={planForm.monthlyPriceInr}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, monthlyPriceInr: Number(e.target.value) })
                    }
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Monthly USD ($)"
                    value={planForm.monthlyPriceUsd}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, monthlyPriceUsd: Number(e.target.value) })
                    }
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Included WA Credits"
                    value={planForm.includedWhatsappCredits}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        includedWhatsappCredits: Number(e.target.value),
                      })
                    }
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPlanForm(false)}
                    className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#E11D23] px-5 py-2 text-xs font-bold text-white"
                  >
                    Save Plan
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {plans.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setPlanForm({
                      code: p.code,
                      name: p.name,
                      description: p.description || '',
                      monthlyPriceInr: p.monthlyPriceInrPaise / 100,
                      monthlyPriceUsd: p.monthlyPriceUsdCents / 100,
                      maxTables: p.maxTables,
                      maxRooms: p.maxRooms,
                      includedWhatsappCredits: p.includedWhatsappCredits,
                    });
                    setShowPlanForm(true);
                  }}
                  className="cursor-pointer rounded-2xl border border-[#E4E4E7] bg-white p-6 space-y-3 hover:border-zinc-400 transition"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-zinc-900">{p.name}</h3>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-600">
                      {p.code}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500">{p.description}</p>
                  <div className="pt-2">
                    <p className="text-2xl font-black text-zinc-900">
                      ₹{(p.monthlyPriceInrPaise / 100).toLocaleString('en-IN')}
                      <span className="text-xs font-medium text-zinc-500"> / mo</span>
                    </p>
                    <p className="text-xs font-semibold text-zinc-500">
                      Global: ${(p.monthlyPriceUsdCents / 100).toFixed(0)}/mo •{' '}
                      {p.includedWhatsappCredits} WA credits
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-[#E4E4E7] bg-white overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#E4E4E7] px-6 py-4">
                <h3 className="text-sm font-bold text-zinc-900">
                  SaaS Tax Invoices (India 18% GST SAC 998314 + International)
                </h3>
                <button
                  onClick={() =>
                    downloadCsv(
                      'tavolo-saas-invoices.csv',
                      ['Invoice #', 'Tenant', 'Currency', 'Subtotal', 'Tax %', 'Tax', 'Total', 'Status'],
                      invoices.map((i) => [
                        i.invoiceNumber,
                        i.restaurant?.name || '',
                        i.currency,
                        (i.subtotalMinor / 100).toFixed(2),
                        i.taxRatePercent,
                        (i.taxAmountMinor / 100).toFixed(2),
                        (i.totalMinor / 100).toFixed(2),
                        i.status,
                      ]),
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export GST CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-zinc-50 text-xs font-semibold uppercase text-zinc-500">
                    <tr>
                      <th className="px-6 py-3">Invoice #</th>
                      <th className="px-6 py-3">Tenant</th>
                      <th className="px-6 py-3">Subtotal</th>
                      <th className="px-6 py-3">Tax</th>
                      <th className="px-6 py-3">Total</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Dunning</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {invoices.map((inv) => {
                      const sym = inv.currency === 'INR' ? '₹' : '$';
                      return (
                        <tr key={inv.id}>
                          <td className="px-6 py-3 font-mono text-xs font-semibold">
                            {inv.invoiceNumber}
                          </td>
                          <td className="px-6 py-3 text-xs font-semibold text-zinc-900">
                            {inv.restaurant?.name}
                          </td>
                          <td className="px-6 py-3 text-xs">
                            {sym}
                            {(inv.subtotalMinor / 100).toFixed(2)}
                          </td>
                          <td className="px-6 py-3 text-xs">
                            {sym}
                            {(inv.taxAmountMinor / 100).toFixed(2)} ({inv.taxRatePercent}%)
                          </td>
                          <td className="px-6 py-3 text-xs font-bold text-zinc-900">
                            {sym}
                            {(inv.totalMinor / 100).toFixed(2)}
                          </td>
                          <td className="px-6 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                inv.status === 'PAID'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : inv.status === 'VOID'
                                    ? 'bg-zinc-100 text-zinc-500'
                                    : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="px-6 py-3 text-right space-x-2">
                            {inv.status !== 'PAID' && (
                              <button
                                onClick={() => handleInvoiceStatus(inv.id, 'PAID')}
                                className="text-xs font-semibold text-emerald-700 hover:underline"
                              >
                                Mark Paid
                              </button>
                            )}
                            {inv.status !== 'VOID' && (
                              <button
                                onClick={() => handleInvoiceStatus(inv.id, 'VOID')}
                                className="text-xs font-semibold text-zinc-500 hover:underline"
                              >
                                Void
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 4: WHATSAPP MARKETING ================= */}
        {activeTab === 'WHATSAPP' && (
          <WhatsappMarketingHub
            data={whatsappData}
            tenants={tenants}
            onRefresh={refreshAll}
          />
        )}

        {/* ================= TAB 5: SYSTEM & AUDIT LOGS ================= */}
        {activeTab === 'SYSTEM' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(systemHealth?.services || {}).map(([svc, state]) => (
                <div
                  key={svc}
                  className="rounded-2xl border border-[#E4E4E7] bg-white p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-zinc-500">
                      {svc}
                    </span>
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  </div>
                  <p className="mt-2 text-lg font-extrabold text-zinc-900">
                    {String(state)}
                  </p>
                </div>
              ))}
            </div>

            {/* Internal Platform Admin Team RBAC */}
            <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Internal Tavolo Team (PLATFORM_ADMIN)
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Internal admins log in using their registered mobile number via OTP.
                  </p>
                </div>
                <form onSubmit={handleAddAdmin} className="flex flex-wrap gap-2">
                  <input
                    required
                    placeholder="Admin Name"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs outline-none"
                  />
                  <input
                    required
                    placeholder="Phone (+91...)"
                    value={newAdminPhone}
                    onChange={(e) => setNewAdminPhone(e.target.value)}
                    className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Add Admin
                  </button>
                </form>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(systemHealth?.platformAdmins || []).map((adm: any) => (
                  <div
                    key={adm.id}
                    className="rounded-xl border border-zinc-100 bg-zinc-50 px-3.5 py-2.5 text-xs"
                  >
                    <p className="font-bold text-zinc-900">{adm.name}</p>
                    <p className="text-zinc-500">{adm.phone}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Immutable Audit Log Viewer */}
            <div className="rounded-2xl border border-[#E4E4E7] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] px-6 py-4">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Immutable Platform Audit Trail
                  </h3>
                  <span className="text-xs text-zinc-500">
                    API Uptime: {systemHealth?.uptimeSeconds || 0}s • RAM:{' '}
                    {systemHealth?.memoryMb || 0} MB
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={auditActionFilter}
                    onChange={(e) => setAuditActionFilter(e.target.value)}
                    placeholder="Filter by action..."
                    className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs outline-none"
                  />
                  <button
                    onClick={() =>
                      downloadCsv(
                        'tavolo-audit-logs.csv',
                        ['Timestamp', 'Action', 'Entity', 'Restaurant', 'Actor'],
                        (systemHealth?.auditLogs || []).map((l: any) => [
                          l.createdAt,
                          l.action,
                          l.entity,
                          l.restaurant?.name || '',
                          l.user?.name || 'System',
                        ]),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>
              </div>
              <div className="divide-y divide-zinc-100">
                {(systemHealth?.auditLogs || []).map((log: any) => (
                  <div key={log.id} className="px-6 py-3 text-xs">
                    <div
                      onClick={() =>
                        setExpandedAuditId(expandedAuditId === log.id ? null : log.id)
                      }
                      className="flex cursor-pointer flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-zinc-900">{log.action}</span>{' '}
                        <span className="text-zinc-500">
                          on {log.entity} ({log.restaurant?.name})
                        </span>
                      </div>
                      <span className="text-zinc-400">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {expandedAuditId === log.id && (
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-zinc-900 p-3 text-[11px] text-zinc-200">
                        {JSON.stringify(
                          { before: log.beforeState, after: log.afterState },
                          null,
                          2,
                        )}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= TENANT 360 CONTROLS MODAL ================= */}
        {selectedTenant && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <div>
                  <h3 className="text-lg font-extrabold text-zinc-900">
                    {selectedTenant.name} — 360° Controls
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {selectedTenant.counts?.orders30d ?? 0} orders (30d) • ₹
                    {Number(selectedTenant.gmv30dInr || 0).toLocaleString('en-IN')} 30d GMV •{' '}
                    {selectedTenant.counts?.users ?? 0} staff
                  </p>
                </div>
                <button
                  onClick={() => setSelectedTenant(null)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Extend Trial */}
              <div className="rounded-xl border border-zinc-200 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-zinc-600">
                    Trial & Subscription Window
                  </span>
                  <span className="text-xs text-zinc-500">
                    Ends:{' '}
                    {selectedTenant.subscription?.currentPeriodEnd
                      ? new Date(selectedTenant.subscription.currentPeriodEnd).toLocaleDateString()
                      : '—'}
                  </span>
                </div>
                <div className="flex gap-2">
                  {[7, 14, 30].map((d) => (
                    <button
                      key={d}
                      onClick={() => handleExtendTrial(selectedTenant.id, d)}
                      className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-50"
                    >
                      +{d} Days Trial
                    </button>
                  ))}
                </div>
              </div>

              {/* Update Owner OTP Phone */}
              <form
                onSubmit={handleUpdateOwnerPhone}
                className="rounded-xl border border-zinc-200 p-4 space-y-2"
              >
                <label className="block text-xs font-bold uppercase text-zinc-600">
                  Owner Verified Login Phone (OTP)
                </label>
                <div className="flex gap-2">
                  <input
                    required
                    value={ownerPhoneInput}
                    onChange={(e) => setOwnerPhoneInput(e.target.value)}
                    className="flex-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Update Phone
                  </button>
                </div>
              </form>

              {/* Adjust WhatsApp Credits */}
              <form
                onSubmit={handleAdjustCredits}
                className="rounded-xl border border-zinc-200 p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase text-zinc-600">
                    WhatsApp Credit Wallet
                  </label>
                  <span className="text-xs font-bold text-emerald-700">
                    Balance: {selectedTenant.whatsappCredits}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    required
                    value={creditDeltaInput}
                    onChange={(e) => setCreditDeltaInput(e.target.value)}
                    className="w-24 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    required
                    value={creditReasonInput}
                    onChange={(e) => setCreditReasonInput(e.target.value)}
                    placeholder="Reason"
                    className="flex-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Apply
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
