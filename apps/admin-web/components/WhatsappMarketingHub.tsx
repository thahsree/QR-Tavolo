'use client';

import React, { useState } from 'react';
import {
  MessageSquare,
  Send,
  Users,
  CheckCheck,
  ShieldAlert,
  Plus,
  Sparkles,
  Calendar,
  Eye,
  X,
} from 'lucide-react';
import { adminApi } from '@/lib/api';

interface WhatsappMarketingHubProps {
  data: {
    templates: any[];
    campaigns: any[];
    audienceStats: {
      ROOM_GUESTS: number;
      B2C_DINERS: number;
      REPEAT_DINERS?: number;
      LAPSED_DINERS?: number;
      B2B_OWNERS: number;
      OPTED_OUT: number;
    };
  } | null;
  tenants: any[];
  onRefresh: () => Promise<void>;
}

export function WhatsappMarketingHub({
  data,
  tenants,
  onRefresh,
}: WhatsappMarketingHubProps) {
  const [campaignName, setCampaignName] = useState('');
  const [audienceScope, setAudienceScope] = useState<
    'B2C_DINERS' | 'ROOM_GUESTS' | 'REPEAT_DINERS' | 'LAPSED_DINERS' | 'B2B_OWNERS'
  >('ROOM_GUESTS');
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    data?.templates?.[0]?.id || '',
  );
  const [targetRestaurantId, setTargetRestaurantId] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [launching, setLaunching] = useState(false);

  const [showNewTemplate, setShowNewTemplate] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<'MARKETING' | 'UTILITY'>('MARKETING');
  const [tplHeader, setTplHeader] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplFooter, setTplFooter] = useState('Reply STOP to unsubscribe');
  const [tplCtaLabel, setTplCtaLabel] = useState('');
  const [tplCtaUrl, setTplCtaUrl] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);

  const [optOutPhone, setOptOutPhone] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const [inspectingCampaign, setInspectingCampaign] = useState<any | null>(null);
  const [campaignLogs, setCampaignLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const templates = data?.templates || [];
  const campaigns = data?.campaigns || [];
  const activeTemplate =
    templates.find((t) => t.id === selectedTemplateId) || templates[0];

  const handleLaunchCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignName.trim() || !activeTemplate?.id) return;
    setLaunching(true);
    setFeedback(null);
    try {
      const created = await adminApi.launchWhatsappCampaign({
        name: campaignName.trim(),
        audienceScope,
        templateId: activeTemplate.id,
        targetRestaurantId: targetRestaurantId || undefined,
        testPhone: testPhone.trim() || undefined,
        scheduledAt: scheduledAt || undefined,
      });
      setCampaignName('');
      setTestPhone('');
      setScheduledAt('');
      setFeedback(
        created.status === 'SCHEDULED'
          ? `Campaign "${created.name}" scheduled for ${new Date(created.scheduledAt).toLocaleString()} (${created.totalRecipients} recipients).`
          : `Campaign "${created.name}" dispatched to ${created.sentCount} recipient(s).`,
      );
      await onRefresh();
    } catch (err: any) {
      setFeedback(err?.message || 'Failed to launch campaign.');
    } finally {
      setLaunching(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplBody.trim()) return;
    setSavingTpl(true);
    try {
      const created = await adminApi.createWhatsappTemplate({
        name: tplName.trim(),
        category: tplCategory,
        headerText: tplHeader.trim() || undefined,
        bodyText: tplBody.trim(),
        footerText: tplFooter.trim() || undefined,
        ctaLabel: tplCtaLabel.trim() || undefined,
        ctaUrl: tplCtaUrl.trim() || undefined,
      });
      setSelectedTemplateId(created.id);
      setTplName('');
      setTplHeader('');
      setTplBody('');
      setTplCtaLabel('');
      setTplCtaUrl('');
      setShowNewTemplate(false);
      await onRefresh();
    } catch (err: any) {
      setFeedback(err?.message || 'Failed to create template.');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleInspectLogs = async (campaign: any) => {
    setInspectingCampaign(campaign);
    setLoadingLogs(true);
    try {
      const logs = await adminApi.getCampaignLogs(campaign.id);
      setCampaignLogs(logs);
    } catch {
      setCampaignLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleRecordOptOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!optOutPhone.trim()) return;
    try {
      await adminApi.recordOptOut(optOutPhone.trim());
      setOptOutPhone('');
      setFeedback('Phone number added to WhatsApp STOP opt-out registry.');
      await onRefresh();
    } catch (err: any) {
      setFeedback(err?.message || 'Failed to record opt-out.');
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Audience Reach KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <span>Room Guests</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-900">
            {data?.audienceStats?.ROOM_GUESTS ?? 0}
          </p>
          <p className="mt-1 text-xs text-zinc-500">OTP verified guests</p>
        </div>

        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <span>Repeat Diners</span>
            <CheckCheck className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-900">
            {data?.audienceStats?.REPEAT_DINERS ?? 0}
          </p>
          <p className="mt-1 text-xs text-zinc-500">2+ orders / visits</p>
        </div>

        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <span>Lapsed (30d+)</span>
            <Calendar className="h-4 w-4 text-purple-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-900">
            {data?.audienceStats?.LAPSED_DINERS ?? 0}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Win-back candidates</p>
        </div>

        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <span>B2B Owners</span>
            <Sparkles className="h-4 w-4 text-[#E11D23]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-900">
            {data?.audienceStats?.B2B_OWNERS ?? 0}
          </p>
          <p className="mt-1 text-xs text-zinc-500">SaaS partner owners</p>
        </div>

        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <span>Opted-Out</span>
            <ShieldAlert className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-900">
            {data?.audienceStats?.OPTED_OUT ?? 0}
          </p>
          <p className="mt-1 text-xs text-zinc-500">STOP suppressed</p>
        </div>
      </div>

      {/* Campaign Builder + Live Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleLaunchCampaign}
          className="rounded-2xl border border-[#E4E4E7] bg-white p-6 lg:col-span-2 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-zinc-900">
                Launch WhatsApp Broadcast Campaign
              </h3>
              <p className="text-xs text-zinc-500">
                Send targeted B2C diner promos or B2B SaaS owner nudges via Meta Cloud API.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewTemplate((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <Plus className="h-3.5 w-3.5" />
              New Template
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Campaign Name
              </label>
              <input
                type="text"
                required
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder="e.g. Weekend Coastal Brunch Promo"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D23]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Audience Segment
              </label>
              <select
                value={audienceScope}
                onChange={(e) => setAudienceScope(e.target.value as any)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D23]"
              >
                <option value="ROOM_GUESTS">Verified Room Guests (B2C)</option>
                <option value="B2C_DINERS">All Verified Diners (B2C)</option>
                <option value="REPEAT_DINERS">Repeat Diners 2+ Visits (B2C)</option>
                <option value="LAPSED_DINERS">Lapsed Diners 30d+ (Win-Back)</option>
                <option value="B2B_OWNERS">Restaurant / Hotel Owners (B2B SaaS)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Meta Approved Template
              </label>
              <select
                value={activeTemplate?.id || ''}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D23]"
              >
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Scope to Tenant (Optional)
              </label>
              <select
                value={targetRestaurantId}
                onChange={(e) => setTargetRestaurantId(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D23]"
              >
                <option value="">All Platform Tenants</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.whatsappCredits} WA credits)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Test Phone Override (Optional)
              </label>
              <input
                type="text"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="+919820000001"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D23]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Schedule Send (Optional — blank = immediate)
              </label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-[#E11D23]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={launching || !activeTemplate}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E11D23] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#C5161B] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {launching
                ? 'Dispatching...'
                : scheduledAt
                  ? 'Schedule Campaign'
                  : 'Launch Campaign'}
            </button>
          </div>
        </form>

        {/* Live WhatsApp Bubble Preview */}
        <div className="rounded-2xl border border-[#E4E4E7] bg-[#ECE5DD] p-5 flex flex-col justify-between">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-600">
              WhatsApp Preview
            </p>
            {activeTemplate ? (
              <div className="rounded-2xl rounded-tl-none bg-white p-4 shadow-sm space-y-2">
                {activeTemplate.headerText && (
                  <p className="text-xs font-bold text-zinc-900">
                    {activeTemplate.headerText}
                  </p>
                )}
                <p className="text-sm leading-relaxed text-zinc-800">
                  {activeTemplate.bodyText}
                </p>
                {activeTemplate.footerText && (
                  <p className="text-[11px] text-zinc-400">
                    {activeTemplate.footerText}
                  </p>
                )}
                {activeTemplate.ctaLabel && (
                  <div className="border-t border-zinc-100 pt-2 text-center text-xs font-semibold text-sky-600">
                    {activeTemplate.ctaLabel}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">No template selected.</p>
            )}
          </div>

          <form onSubmit={handleRecordOptOut} className="mt-4 border-t border-black/10 pt-3">
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-zinc-700">
              Compliance Opt-Out (STOP)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={optOutPhone}
                onChange={(e) => setOptOutPhone(e.target.value)}
                placeholder="+91..."
                className="flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                Block
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Inline New Template Panel */}
      {showNewTemplate && (
        <form
          onSubmit={handleCreateTemplate}
          className="rounded-2xl border border-[#E4E4E7] bg-white p-6 space-y-4"
        >
          <h4 className="text-sm font-bold text-zinc-900">
            Register New WhatsApp Template
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <input
              type="text"
              required
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="template_name_snake_case"
              className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
            />
            <select
              value={tplCategory}
              onChange={(e) => setTplCategory(e.target.value as any)}
              className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
            >
              <option value="MARKETING">MARKETING</option>
              <option value="UTILITY">UTILITY</option>
            </select>
            <input
              type="text"
              value={tplHeader}
              onChange={(e) => setTplHeader(e.target.value)}
              placeholder="Header (optional)"
              className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
            />
          </div>
          <textarea
            required
            rows={3}
            value={tplBody}
            onChange={(e) => setTplBody(e.target.value)}
            placeholder="Hi {{1}}, enjoy 15% OFF on your next room order..."
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <input
              type="text"
              value={tplFooter}
              onChange={(e) => setTplFooter(e.target.value)}
              placeholder="Footer text"
              className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
            />
            <input
              type="text"
              value={tplCtaLabel}
              onChange={(e) => setTplCtaLabel(e.target.value)}
              placeholder="CTA Button Label (e.g. Order Now)"
              className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
            />
            <input
              type="text"
              value={tplCtaUrl}
              onChange={(e) => setTplCtaUrl(e.target.value)}
              placeholder="CTA URL (https://...)"
              className="rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingTpl}
              className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800"
            >
              {savingTpl ? 'Saving...' : 'Save Template'}
            </button>
          </div>
        </form>
      )}

      {/* Campaign Delivery History */}
      <div className="rounded-2xl border border-[#E4E4E7] bg-white overflow-hidden">
        <div className="border-b border-[#E4E4E7] px-6 py-4">
          <h3 className="text-sm font-bold text-zinc-900">
            Campaign Delivery & Read Funnel
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs font-semibold uppercase text-zinc-500">
              <tr>
                <th className="px-6 py-3">Campaign</th>
                <th className="px-6 py-3">Audience</th>
                <th className="px-6 py-3">Template</th>
                <th className="px-6 py-3">Sent / Delivered</th>
                <th className="px-6 py-3">Read Rate</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Logs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {campaigns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-xs text-zinc-500">
                    No campaigns launched yet. Create your first broadcast above.
                  </td>
                </tr>
              ) : (
                campaigns.map((c) => {
                  const readPct =
                    c.sentCount > 0 ? Math.round((c.readCount / c.sentCount) * 100) : 0;
                  return (
                    <tr key={c.id} className="hover:bg-zinc-50/60">
                      <td className="px-6 py-3.5 font-semibold text-zinc-900">{c.name}</td>
                      <td className="px-6 py-3.5 text-xs text-zinc-600">{c.audienceScope}</td>
                      <td className="px-6 py-3.5 text-xs font-mono text-zinc-600">
                        {c.template?.name}
                      </td>
                      <td className="px-6 py-3.5 text-xs text-zinc-700">
                        {c.sentCount} / {c.deliveredCount}
                      </td>
                      <td className="px-6 py-3.5 text-xs font-semibold text-emerald-700">
                        <span className="inline-flex items-center gap-1">
                          <CheckCheck className="h-3.5 w-3.5" /> {readPct}% ({c.readCount})
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            c.status === 'SCHEDULED'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          onClick={() => handleInspectLogs(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                        >
                          <Eye className="h-3.5 w-3.5" /> Logs
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Message Logs Modal */}
      {inspectingCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h4 className="text-base font-bold text-zinc-900">
                  Message Logs: {inspectingCampaign.name}
                </h4>
                <p className="text-xs text-zinc-500">
                  {inspectingCampaign.totalRecipients} recipient(s) • {inspectingCampaign.audienceScope}
                </p>
              </div>
              <button
                onClick={() => setInspectingCampaign(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-zinc-100">
              {loadingLogs ? (
                <p className="py-6 text-center text-xs text-zinc-500">Loading message logs...</p>
              ) : campaignLogs.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">No recipient logs recorded.</p>
              ) : (
                campaignLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-zinc-900">{log.recipientPhone}</p>
                      <p className="text-zinc-400">{log.providerMessageId || 'Queued'}</p>
                    </div>
                    <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-bold text-zinc-700">
                      {log.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
