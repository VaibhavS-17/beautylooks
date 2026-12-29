'use client';

import React, { useState } from 'react';
import {
  MessageCircle,
  Settings,
  ScrollText,
  ShoppingCart,
  Send,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Save,
  RefreshCw,
} from 'lucide-react';
import { WhatsAppSettings } from '@/lib/whatsapp/config';
import { ALL_EVENT_TYPES, TEMPLATE_REGISTRY, WhatsAppEventType } from '@/lib/whatsapp/templates';
import {
  sendManualAbandonedCartReminder,
  sendWhatsAppTestMessage,
  updateWhatsAppSettings,
} from '@/app/actions/whatsappActions';

interface WhatsAppLog {
  id: string;
  event_type: string;
  template_name: string | null;
  recipient_phone: string;
  meta_message_id: string | null;
  status: string;
  error_code: string | null;
  error_message: string | null;
  order_id: string | null;
  triggered_by: string;
  created_at: string;
}

interface AbandonedCartLead {
  id: string;
  customer_name: string | null;
  email: string | null;
  phone: string | null;
  cart_items: Array<{ name?: string; quantity?: number; unitPrice?: number }>;
  status: string;
  whatsapp_opt_in: boolean;
  whatsapp_status: string;
  reminder_sent_at: string | null;
  created_at: string;
}

interface Props {
  initialSettings: WhatsAppSettings;
  initialSupportNumber: string;
  envStatus: Record<string, boolean>;
  initialLogs: WhatsAppLog[];
  initialAbandonedCarts: AbandonedCartLead[];
}

type TabKey = 'settings' | 'logs' | 'abandoned' | 'test';

const STATUS_BADGE: Record<string, string> = {
  sent: 'bg-blue-50 text-blue-700 border-blue-200',
  delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  read: 'bg-green-100 text-green-800 border-green-300',
  dry_run: 'bg-amber-50 text-amber-800 border-amber-200',
  skipped: 'bg-stone-100 text-stone-600 border-stone-200',
  queued: 'bg-sky-50 text-sky-700 border-sky-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  whatsapp_sent: 'bg-blue-50 text-blue-700 border-blue-200',
  recovered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export default function WhatsAppClient({
  initialSettings,
  initialSupportNumber,
  envStatus,
  initialLogs,
  initialAbandonedCarts,
}: Props) {
  const [activeTab, setActiveTab] = useState<TabKey>('settings');
  const [settings, setSettings] = useState<WhatsAppSettings>(initialSettings);
  const [supportNumber, setSupportNumber] = useState(initialSupportNumber);
  const [adminAlertsInput, setAdminAlertsInput] = useState(
    (initialSettings.admin_alert_numbers || []).join(', ')
  );
  const [saving, setSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Logs filter
  const [logs] = useState<WhatsAppLog[]>(initialLogs);
  const [logStatusFilter, setLogStatusFilter] = useState('all');
  const [logEventFilter, setLogEventFilter] = useState('all');

  // Abandoned carts
  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCartLead[]>(initialAbandonedCarts);
  const [sendingLeadId, setSendingLeadId] = useState<string | null>(null);

  // Test send
  const [testTo, setTestTo] = useState('');
  const [testMode, setTestMode] = useState<'hello_world' | 'template' | 'text'>('hello_world');
  const [testTemplateName, setTestTemplateName] = useState('bl_order_confirmed');
  const [testParamsInput, setTestParamsInput] = useState('Priya, TEST1234, ₹999, https://beautylooksmumbai.com');
  const [testText, setTestText] = useState('Hello from Beauty Looks Mumbai!');
  const [testSending, setTestSending] = useState(false);
  const [testResult, setTestResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const metaReady = envStatus.WHATSAPP_PHONE_NUMBER_ID && envStatus.WHATSAPP_ACCESS_TOKEN;

  const filteredLogs = logs.filter((log) => {
    const matchStatus = logStatusFilter === 'all' || log.status === logStatusFilter;
    const matchEvent = logEventFilter === 'all' || log.event_type === logEventFilter;
    return matchStatus && matchEvent;
  });

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveBanner(null);

    const parsedAlerts = adminAlertsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await updateWhatsAppSettings({
      ...settings,
      whatsapp_support_number: supportNumber,
      admin_alert_numbers: parsedAlerts,
    });

    setSaving(false);
    if (res.error) {
      setSaveBanner({ type: 'err', text: res.error });
    } else {
      setSaveBanner({ type: 'ok', text: 'WhatsApp settings saved successfully.' });
    }
  };

  const handleSendLeadReminder = async (leadId: string) => {
    setSendingLeadId(leadId);
    const res = await sendManualAbandonedCartReminder(leadId);
    setSendingLeadId(null);

    if (res.error) {
      alert(`Failed to send reminder: ${res.error}`);
      return;
    }

    setAbandonedCarts((prev) =>
      prev.map((lead) =>
        lead.id === leadId
          ? {
              ...lead,
              status: 'whatsapp_sent',
              whatsapp_status: 'sent',
              reminder_sent_at: new Date().toISOString(),
            }
          : lead
      )
    );
    alert(`Reminder processed (${res.status}).`);
  };

  const handleTestSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestSending(true);
    setTestResult(null);

    const params =
      testMode === 'template'
        ? testParamsInput
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean)
        : undefined;

    const res = await sendWhatsAppTestMessage({
      to: testTo,
      mode: testMode,
      templateName: testMode === 'template' ? testTemplateName : undefined,
      templateParams: params,
      text: testMode === 'text' ? testText : undefined,
    });

    setTestSending(false);
    if (res.error) {
      setTestResult({ type: 'err', text: res.error });
    } else {
      setTestResult({
        type: 'ok',
        text: `Processed with status: ${res.status}${res.metaMessageId ? ` (wamid: ${res.metaMessageId})` : ''}. Refresh page to see it in Message Logs.`,
      });
    }
  };

  const tabs: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ size?: number }>; count?: number }> = [
    { key: 'settings', label: 'Settings & Toggles', icon: Settings },
    { key: 'logs', label: 'Message Logs', icon: ScrollText, count: logs.length },
    { key: 'abandoned', label: 'Abandoned Carts', icon: ShoppingCart, count: abandonedCarts.length },
    { key: 'test', label: 'Test Send', icon: Send },
  ];

  return (
    <div className="space-y-6 text-left">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-semibold text-[#1C1917] flex items-center gap-2.5">
            <MessageCircle className="text-[#25D366]" size={26} />
            <span>WhatsApp Integration</span>
          </h1>
          <p className="text-xs text-[#8A8177] mt-1">
            Meta Cloud API notifications, delivery logs, abandoned cart recovery, and support settings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
              !metaReady || settings.dry_run_mode
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {!metaReady
              ? 'Dry-Run (Env Missing)'
              : settings.dry_run_mode
              ? 'Dry-Run Mode On'
              : 'Live Meta Cloud API'}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#EFECE6] pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
                active
                  ? 'bg-[#1C1917] text-white shadow-sm'
                  : 'bg-white text-[#8A8177] border border-[#EFECE6] hover:bg-stone-50 hover:text-[#1C1917]'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-[#FBF9F6] text-[#8A8177]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Settings */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSaveSettings} className="lg:col-span-2 space-y-6">
            {saveBanner && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                  saveBanner.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {saveBanner.type === 'ok' ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                <span>{saveBanner.text}</span>
              </div>
            )}

            <div className="bg-white border border-[#EFECE6] rounded-2xl p-6 space-y-5 shadow-2xs">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#1C1917]">
                Numbers &amp; Core Mode
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A8177] mb-1.5">
                    Public Support Number (wa.me)
                  </label>
                  <input
                    type="text"
                    value={supportNumber}
                    onChange={(e) => setSupportNumber(e.target.value)}
                    placeholder="918879655807"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#EFECE6] rounded-xl focus:outline-none focus:border-[#CA8A04]"
                  />
                  <p className="text-[10px] text-[#8A8177] mt-1">
                    Used on Floating Button, PDP &ldquo;Ask on WhatsApp&rdquo;, Checkout &amp; Order Detail links.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A8177] mb-1.5">
                    Cloud API Sender Number (Reference)
                  </label>
                  <input
                    type="text"
                    value={settings.api_sender_number || ''}
                    onChange={(e) => setSettings((s) => ({ ...s, api_sender_number: e.target.value }))}
                    placeholder="Optional display reference"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#EFECE6] rounded-xl focus:outline-none focus:border-[#CA8A04]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A8177] mb-1.5">
                    Admin Alert Numbers (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={adminAlertsInput}
                    onChange={(e) => setAdminAlertsInput(e.target.value)}
                    placeholder="918879655807, 9198XXXXXXXX"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#EFECE6] rounded-xl focus:outline-none focus:border-[#CA8A04]"
                  />
                  <p className="text-[10px] text-[#8A8177] mt-1">
                    Stored privately (admin-only RLS). Receives new order &amp; contact alerts.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A8177] mb-1.5">
                    Abandoned Cart Delay (minutes)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={1440}
                    value={settings.abandoned_cart_delay_minutes}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        abandoned_cart_delay_minutes: Number(e.target.value) || 60,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-[#EFECE6] rounded-xl focus:outline-none focus:border-[#CA8A04]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-2 border-t border-[#EFECE6]">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#1C1917] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.is_enabled}
                    onChange={(e) => setSettings((s) => ({ ...s, is_enabled: e.target.checked }))}
                    className="accent-[#25D366] w-4 h-4"
                  />
                  <span>Enable Automated WhatsApp Notifications</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#1C1917] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.dry_run_mode}
                    onChange={(e) => setSettings((s) => ({ ...s, dry_run_mode: e.target.checked }))}
                    className="accent-[#CA8A04] w-4 h-4"
                  />
                  <span>Dry-Run Mode (log payloads without calling Meta API)</span>
                </label>
              </div>
            </div>

            {/* Event Toggles & Template Overrides */}
            <div className="bg-white border border-[#EFECE6] rounded-2xl p-6 space-y-4 shadow-2xs">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#1C1917]">
                Event Toggles &amp; Meta Template Names
              </h2>

              <div className="divide-y divide-[#EFECE6]">
                {ALL_EVENT_TYPES.map((eventKey: WhatsAppEventType) => {
                  const def = TEMPLATE_REGISTRY[eventKey];
                  return (
                    <div
                      key={eventKey}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={Boolean(settings[def.settingsToggle])}
                          onChange={(e) =>
                            setSettings((s) => ({ ...s, [def.settingsToggle]: e.target.checked }))
                          }
                          className="mt-0.5 accent-[#25D366] w-4 h-4"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#1C1917]">{def.label}</span>
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#FBF9F6] border border-[#EFECE6] text-[#8A8177]">
                              {def.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#8A8177] mt-0.5">{def.description}</p>
                        </div>
                      </label>

                      <input
                        type="text"
                        value={settings.template_overrides?.[eventKey] || ''}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            template_overrides: {
                              ...(s.template_overrides || {}),
                              [eventKey]: e.target.value,
                            },
                          }))
                        }
                        placeholder={def.defaultName}
                        className="sm:w-52 px-3 py-1.5 text-xs font-mono border border-[#EFECE6] rounded-lg focus:outline-none focus:border-[#CA8A04]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#CA8A04] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#b07903] disabled:opacity-60 transition-colors"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>{saving ? 'Saving...' : 'Save Settings'}</span>
              </button>
            </div>
          </form>

          {/* Right sidebar: Env Status */}
          <div className="space-y-4">
            <div className="bg-white border border-[#EFECE6] rounded-2xl p-6 space-y-3 shadow-2xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1C1917]">
                Environment Configuration
              </h3>
              <p className="text-[11px] text-[#8A8177]">
                Read-only status indicators (values are never shown).
              </p>
              <div className="space-y-2 pt-2">
                {Object.entries(envStatus).map(([key, ok]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 text-[11px] py-1.5 border-b border-[#EFECE6] last:border-b-0"
                  >
                    <span className="font-mono text-[#1C1917] truncate">{key}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-bold shrink-0 ${
                        ok ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {ok ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                      {ok ? 'Set' : 'Missing'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#FBF9F6] border border-[#EFECE6] rounded-2xl p-5 text-[11px] text-[#4E463F] space-y-2">
              <p className="font-bold uppercase tracking-wider text-[#1C1917]">Endpoints</p>
              <p>
                <span className="font-semibold">Meta Webhook:</span>{' '}
                <span className="font-mono">/api/webhooks/whatsapp</span>
              </p>
              <p>
                <span className="font-semibold">Abandoned Cart Cron:</span>{' '}
                <span className="font-mono">/api/cron/abandoned-carts</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Message Logs */}
      {activeTab === 'logs' && (
        <div className="bg-white border border-[#EFECE6] rounded-2xl overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-[#EFECE6] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={logStatusFilter}
                onChange={(e) => setLogStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-[#EFECE6] rounded-lg bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="sent">Sent</option>
                <option value="delivered">Delivered</option>
                <option value="read">Read</option>
                <option value="dry_run">Dry-Run</option>
                <option value="skipped">Skipped</option>
                <option value="failed">Failed</option>
              </select>

              <select
                value={logEventFilter}
                onChange={(e) => setLogEventFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-[#EFECE6] rounded-lg bg-white"
              >
                <option value="all">All Events</option>
                {ALL_EVENT_TYPES.map((evt) => (
                  <option key={evt} value={evt}>
                    {TEMPLATE_REGISTRY[evt].label}
                  </option>
                ))}
                <option value="test_send">Test Template</option>
                <option value="test_text">Test Text</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#EFECE6] rounded-lg hover:bg-stone-50"
            >
              <RefreshCw size={12} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#FBF9F6] border-b border-[#EFECE6] text-[#8A8177] uppercase tracking-wider font-bold text-[10px]">
                  <th className="p-3 text-left">Time</th>
                  <th className="p-3 text-left">Recipient</th>
                  <th className="p-3 text-left">Event / Template</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3 text-left">Trigger</th>
                  <th className="p-3 text-left">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-[#8A8177]">
                      No WhatsApp log entries match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FBF9F6]/60">
                      <td className="p-3 whitespace-nowrap text-[#4E463F]">
                        {new Date(log.created_at).toLocaleString('en-IN', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="p-3 font-mono text-[#1C1917]">{log.recipient_phone}</td>
                      <td className="p-3">
                        <div className="font-semibold text-[#1C1917]">{log.event_type}</div>
                        {log.template_name && (
                          <div className="text-[10px] font-mono text-[#8A8177]">
                            {log.template_name}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            STATUS_BADGE[log.status] || 'bg-stone-100 text-stone-700 border-stone-200'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="p-3 uppercase text-[10px] font-semibold text-[#8A8177]">
                        {log.triggered_by}
                      </td>
                      <td className="p-3 max-w-xs">
                        {log.order_id && (
                          <div className="text-[10px] font-mono text-[#8A8177]">
                            Order #{log.order_id.slice(0, 8).toUpperCase()}
                          </div>
                        )}
                        {log.meta_message_id && (
                          <div className="text-[10px] font-mono text-emerald-700 truncate">
                            {log.meta_message_id}
                          </div>
                        )}
                        {log.error_message && (
                          <div className="text-[10px] text-amber-800 line-clamp-2">
                            {log.error_code ? `[${log.error_code}] ` : ''}
                            {log.error_message}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Abandoned Carts */}
      {activeTab === 'abandoned' && (
        <div className="bg-white border border-[#EFECE6] rounded-2xl overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-[#EFECE6] flex items-center justify-between">
            <p className="text-xs text-[#8A8177]">
              Opted-in checkout leads captured for 1-hour WhatsApp recovery reminders.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#FBF9F6] border-b border-[#EFECE6] text-[#8A8177] uppercase tracking-wider font-bold text-[10px]">
                  <th className="p-3 text-left">Captured</th>
                  <th className="p-3 text-left">Customer</th>
                  <th className="p-3 text-left">Items</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {abandonedCarts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-[#8A8177]">
                      No opted-in abandoned cart leads captured yet.
                    </td>
                  </tr>
                ) : (
                  abandonedCarts.map((lead) => {
                    const items = Array.isArray(lead.cart_items) ? lead.cart_items : [];
                    const total = items.reduce(
                      (sum, i) => sum + Number(i.unitPrice || 0) * Number(i.quantity || 1),
                      0
                    );
                    return (
                      <tr key={lead.id} className="hover:bg-[#FBF9F6]/60">
                        <td className="p-3 whitespace-nowrap text-[#4E463F]">
                          {new Date(lead.created_at).toLocaleString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-[#1C1917]">
                            {lead.customer_name || 'Guest'}
                          </div>
                          <div className="text-[10px] font-mono text-[#8A8177]">
                            {lead.phone || '—'}
                          </div>
                          {lead.email && (
                            <div className="text-[10px] text-[#8A8177]">{lead.email}</div>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="font-medium text-[#1C1917]">
                            {items.length} item(s) · ₹{Math.round(total).toLocaleString('en-IN')}
                          </div>
                          <div className="text-[10px] text-[#8A8177] truncate max-w-xs">
                            {items.map((i) => i.name).filter(Boolean).join(', ')}
                          </div>
                        </td>
                        <td className="p-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              STATUS_BADGE[lead.status] || 'bg-stone-100 text-stone-700 border-stone-200'
                            }`}
                          >
                            {lead.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            disabled={sendingLeadId === lead.id || lead.status === 'recovered'}
                            onClick={() => handleSendLeadReminder(lead.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] text-white text-[11px] font-semibold hover:bg-[#1fb858] disabled:opacity-40 transition-colors"
                          >
                            {sendingLeadId === lead.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Send size={12} />
                            )}
                            <span>Send Reminder</span>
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
      )}

      {/* Tab 4: Test Send */}
      {activeTab === 'test' && (
        <form
          onSubmit={handleTestSend}
          className="max-w-xl bg-white border border-[#EFECE6] rounded-2xl p-6 space-y-4 shadow-2xs"
        >
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#1C1917]">
            Send Test WhatsApp Message
          </h2>
          <p className="text-xs text-[#8A8177]">
            When Meta credentials are unset or dry-run mode is enabled, this logs the exact API payload into Message Logs without contacting Meta.
          </p>

          {testResult && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2 ${
                testResult.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {testResult.type === 'ok' ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
              <span>{testResult.text}</span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A8177] mb-1.5">
              Recipient Number
            </label>
            <input
              type="text"
              required
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="918879655807 or 8879655807"
              className="w-full px-3.5 py-2.5 text-sm border border-[#EFECE6] rounded-xl focus:outline-none focus:border-[#CA8A04]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A8177] mb-1.5">
              Message Mode
            </label>
            <select
              value={testMode}
              onChange={(e) => setTestMode(e.target.value as 'hello_world' | 'template' | 'text')}
              className="w-full px-3.5 py-2.5 text-sm border border-[#EFECE6] rounded-xl bg-white focus:outline-none focus:border-[#CA8A04]"
            >
              <option value="hello_world">Meta built-in hello_world (en_US)</option>
              <option value="template">Custom Approved Template</option>
              <option value="text">Plain Text (24-hour session window only)</option>
            </select>
          </div>

          {testMode === 'template' && (
            <>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A8177] mb-1.5">
                  Template Name
                </label>
                <input
                  type="text"
                  value={testTemplateName}
                  onChange={(e) => setTestTemplateName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-mono border border-[#EFECE6] rounded-xl focus:outline-none focus:border-[#CA8A04]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A8177] mb-1.5">
                  Body Parameters (comma-separated)
                </label>
                <input
                  type="text"
                  value={testParamsInput}
                  onChange={(e) => setTestParamsInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs border border-[#EFECE6] rounded-xl focus:outline-none focus:border-[#CA8A04]"
                />
              </div>
            </>
          )}

          {testMode === 'text' && (
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A8177] mb-1.5">
                Text Body
              </label>
              <textarea
                rows={3}
                value={testText}
                onChange={(e) => setTestText(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#EFECE6] rounded-xl focus:outline-none focus:border-[#CA8A04]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={testSending}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#25D366] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#1fb858] disabled:opacity-60 transition-colors"
          >
            {testSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            <span>{testSending ? 'Sending...' : 'Send Test'}</span>
          </button>
        </form>
      )}
    </div>
  );
}
