'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import {
  Settings,
  ScrollText,
  ShoppingCart,
  Send,
  CheckCircle2,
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
import {
  AdminCard,
  AdminEmptyState,
  AdminPageHeader,
  AdminStatusBadge,
  CollapsibleSection,
} from '@/components/admin/ui';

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

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] bg-white text-[#1C1917] placeholder:text-[#9C948A]';
const LABEL_CLASS = 'block text-xs font-medium text-[#1C1917] mb-1';

function getStatusMeta(status: string): { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent' } {
  switch (status) {
    case 'sent':
    case 'whatsapp_sent':
      return { label: 'Sent', tone: 'info' };
    case 'delivered':
    case 'read':
    case 'recovered':
      return { label: status.charAt(0).toUpperCase() + status.slice(1), tone: 'success' };
    case 'dry_run':
      return { label: 'Test mode', tone: 'warning' };
    case 'pending':
      return { label: 'Pending', tone: 'warning' };
    case 'queued':
      return { label: 'Queued', tone: 'info' };
    case 'failed':
      return { label: 'Failed', tone: 'danger' };
    case 'skipped':
      return { label: 'Skipped', tone: 'neutral' };
    default:
      return { label: status.replace(/_/g, ' '), tone: 'neutral' };
  }
}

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

  const [logs] = useState<WhatsAppLog[]>(initialLogs);
  const [logStatusFilter, setLogStatusFilter] = useState('all');
  const [logEventFilter, setLogEventFilter] = useState('all');

  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCartLead[]>(initialAbandonedCarts);
  const [sendingLeadId, setSendingLeadId] = useState<string | null>(null);

  const [testTo, setTestTo] = useState('');
  const [testMode, setTestMode] = useState<'hello_world' | 'template' | 'text'>('hello_world');
  const [testTemplateName, setTestTemplateName] = useState('bl_order_confirmed');
  const [testParamsInput, setTestParamsInput] = useState('Priya, TEST1234, ₹999, https://beautylooksmumbai.in');
  const [testText, setTestText] = useState('Hello from Beauty Looks Mumbai!');
  const [testSending, setTestSending] = useState(false);

  const metaReady = envStatus.WHATSAPP_PHONE_NUMBER_ID && envStatus.WHATSAPP_ACCESS_TOKEN;

  const filteredLogs = logs.filter((log) => {
    const matchStatus = logStatusFilter === 'all' || log.status === logStatusFilter;
    const matchEvent = logEventFilter === 'all' || log.event_type === logEventFilter;
    return matchStatus && matchEvent;
  });

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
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
    if (res.error) toast.error(res.error);
    else toast.success('WhatsApp settings saved.');
  };

  const handleSendLeadReminder = async (leadId: string) => {
    setSendingLeadId(leadId);
    const res = await sendManualAbandonedCartReminder(leadId);
    setSendingLeadId(null);

    if (res.error) {
      toast.error(res.error);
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
    toast.success('Reminder sent.');
  };

  const handleTestSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestSending(true);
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
      toast.error(res.error);
    } else {
      toast.success('Test message processed. Refresh to see it in Recent messages.');
    }
  };

  const tabs: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ size?: number }>; count?: number }> = [
    { key: 'settings', label: 'Settings', icon: Settings },
    { key: 'logs', label: 'Message log', icon: ScrollText, count: logs.length },
    { key: 'abandoned', label: 'Cart reminders', icon: ShoppingCart, count: abandonedCarts.length },
    { key: 'test', label: 'Send test', icon: Send },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      <AdminPageHeader
        title="WhatsApp"
        description="Manage automated order updates, cart reminders, and your support number."
        actions={
          <AdminStatusBadge
            label={
              !metaReady
                ? 'Test mode (not connected)'
                : settings.dry_run_mode
                  ? 'Test mode on'
                  : 'Connected'
            }
            tone={!metaReady || settings.dry_run_mode ? 'warning' : 'success'}
          />
        }
      />

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[#E8E2DA]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3.5 py-2.5 text-sm font-medium whitespace-nowrap inline-flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#8F6E47] text-[#1C1917]'
                  : 'border-transparent text-[#68625B] hover:text-[#1C1917]'
              }`}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`text-xs px-1.5 py-0.5 rounded-full tabular-nums ${
                    active ? 'bg-[#F5EFE6] text-[#785B38]' : 'bg-[#F5F3EF] text-[#68625B]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSaveSettings} className="lg:col-span-2 space-y-4">
            <AdminCard padding="md" className="space-y-4">
              <h2 className="text-base font-semibold text-[#1C1917]">Phone numbers & mode</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Customer support WhatsApp number</label>
                  <input
                    type="text"
                    value={supportNumber}
                    onChange={(e) => setSupportNumber(e.target.value)}
                    placeholder="918879655807"
                    className={INPUT_CLASS}
                  />
                  <p className="text-xs text-[#68625B] mt-1">
                    Used on the WhatsApp button across your store.
                  </p>
                </div>

                <div>
                  <label className={LABEL_CLASS}>Sending number (optional reference)</label>
                  <input
                    type="text"
                    value={settings.api_sender_number || ''}
                    onChange={(e) => setSettings((s) => ({ ...s, api_sender_number: e.target.value }))}
                    placeholder="Optional"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className={LABEL_CLASS}>Alert phone numbers (comma-separated)</label>
                  <input
                    type="text"
                    value={adminAlertsInput}
                    onChange={(e) => setAdminAlertsInput(e.target.value)}
                    placeholder="918879655807"
                    className={INPUT_CLASS}
                  />
                  <p className="text-xs text-[#68625B] mt-1">Receives new order & contact alerts.</p>
                </div>

                <div>
                  <label className={LABEL_CLASS}>Cart reminder delay (minutes)</label>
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
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-3 border-t border-[#E8E2DA]">
                <label className="inline-flex items-center gap-2 text-sm text-[#1C1917] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.is_enabled}
                    onChange={(e) => setSettings((s) => ({ ...s, is_enabled: e.target.checked }))}
                    className="accent-[#8F6E47] w-4 h-4"
                  />
                  Turn on automatic messages
                </label>

                <label className="inline-flex items-center gap-2 text-sm text-[#1C1917] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.dry_run_mode}
                    onChange={(e) => setSettings((s) => ({ ...s, dry_run_mode: e.target.checked }))}
                    className="accent-[#8F6E47] w-4 h-4"
                  />
                  Test mode (save logs without sending)
                </label>
              </div>
            </AdminCard>

            <AdminCard padding="md" className="space-y-3">
              <div>
                <h2 className="text-base font-semibold text-[#1C1917]">Automatic messages</h2>
                <p className="text-xs text-[#68625B] mt-0.5">
                  Choose which updates customers receive automatically.
                </p>
              </div>

              <div className="divide-y divide-[#E8E2DA]">
                {ALL_EVENT_TYPES.map((eventKey: WhatsAppEventType) => {
                  const def = TEMPLATE_REGISTRY[eventKey];
                  return (
                    <div
                      key={eventKey}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={Boolean(settings[def.settingsToggle])}
                          onChange={(e) =>
                            setSettings((s) => ({ ...s, [def.settingsToggle]: e.target.checked }))
                          }
                          className="mt-0.5 accent-[#8F6E47] w-4 h-4"
                        />
                        <div>
                          <span className="text-sm font-medium text-[#1C1917]">{def.label}</span>
                          <p className="text-xs text-[#68625B] mt-0.5">{def.description}</p>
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
                        aria-label={`Template name for ${def.label}`}
                        className="sm:w-48 px-3 py-1.5 text-xs font-mono border border-[#E8E2DA] rounded-lg focus:outline-none focus:border-[#8F6E47] bg-white"
                      />
                    </div>
                  );
                })}
              </div>
            </AdminCard>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium disabled:opacity-60 cursor-pointer transition-colors"
              >
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                {saving ? 'Saving…' : 'Save settings'}
              </button>
            </div>
          </form>

          <div className="space-y-4">
            <CollapsibleSection
              title="Connection status"
              description="For developer setup only"
            >
              <div className="space-y-2">
                {Object.entries(envStatus).map(([key, ok]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-[#E8E2DA] last:border-b-0"
                  >
                    <span className="font-mono text-[#1C1917] truncate">{key}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium shrink-0 ${
                        ok ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {ok ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                      {ok ? 'Set' : 'Missing'}
                    </span>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          </div>
        </div>
      )}

      {activeTab === 'logs' && (
        <AdminCard>
          <div className="p-4 border-b border-[#E8E2DA] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={logStatusFilter}
                onChange={(e) => setLogStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-sm border border-[#E8E2DA] rounded-lg bg-white text-[#1C1917]"
              >
                <option value="all">All statuses</option>
                <option value="sent">Sent</option>
                <option value="delivered">Delivered</option>
                <option value="read">Read</option>
                <option value="dry_run">Test mode</option>
                <option value="skipped">Skipped</option>
                <option value="failed">Failed</option>
              </select>

              <select
                value={logEventFilter}
                onChange={(e) => setLogEventFilter(e.target.value)}
                className="px-3 py-1.5 text-sm border border-[#E8E2DA] rounded-lg bg-white text-[#1C1917]"
              >
                <option value="all">All message types</option>
                {ALL_EVENT_TYPES.map((evt) => (
                  <option key={evt} value={evt}>
                    {TEMPLATE_REGISTRY[evt].label}
                  </option>
                ))}
                <option value="test_send">Test template</option>
                <option value="test_text">Test message</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium border border-[#E8E2DA] bg-white hover:bg-[#F5F3EF] rounded-lg text-[#1C1917] cursor-pointer"
            >
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>

          {filteredLogs.length === 0 ? (
            <AdminEmptyState
              icon={<ScrollText size={20} />}
              title="No messages logged yet"
              description="Sent and test-mode WhatsApp updates will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[680px]">
                <thead>
                  <tr className="bg-[#FAF9F7] border-b border-[#E8E2DA] text-xs font-medium text-[#68625B] text-left">
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Message type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2DA]">
                  {filteredLogs.map((log) => {
                    const meta = getStatusMeta(log.status);
                    return (
                      <tr key={log.id} className="hover:bg-[#FAF9F7]">
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-[#68625B]">
                          {new Date(log.created_at).toLocaleString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#1C1917]">
                          {log.recipient_phone}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-medium text-[#1C1917] block">
                            {log.event_type.replace(/_/g, ' ')}
                          </span>
                          {log.template_name && (
                            <span className="text-xs font-mono text-[#68625B]">
                              {log.template_name}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <AdminStatusBadge label={meta.label} tone={meta.tone} />
                        </td>
                        <td className="px-4 py-3 text-xs text-[#68625B] max-w-xs">
                          {log.order_id && (
                            <span className="font-mono block">Order #{log.order_id.slice(0, 8)}</span>
                          )}
                          {log.error_message && (
                            <span className="text-amber-800 line-clamp-2">{log.error_message}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      )}

      {activeTab === 'abandoned' && (
        <AdminCard>
          {abandonedCarts.length === 0 ? (
            <AdminEmptyState
              icon={<ShoppingCart size={20} />}
              title="No cart reminders yet"
              description="Shoppers who opt in at checkout will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[680px]">
                <thead>
                  <tr className="bg-[#FAF9F7] border-b border-[#E8E2DA] text-xs font-medium text-[#68625B] text-left">
                    <th className="px-4 py-3">Saved</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2DA]">
                  {abandonedCarts.map((lead) => {
                    const items = Array.isArray(lead.cart_items) ? lead.cart_items : [];
                    const total = items.reduce(
                      (sum, i) => sum + Number(i.unitPrice || 0) * Number(i.quantity || 1),
                      0
                    );
                    const meta = getStatusMeta(lead.status);
                    return (
                      <tr key={lead.id} className="hover:bg-[#FAF9F7]">
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-[#68625B]">
                          {new Date(lead.created_at).toLocaleString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#1C1917]">{lead.customer_name || 'Guest'}</p>
                          <p className="text-xs font-mono text-[#68625B]">{lead.phone || '—'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#1C1917]">
                            {items.length} item{items.length === 1 ? '' : 's'} · ₹{Math.round(total).toLocaleString('en-IN')}
                          </p>
                          <p className="text-xs text-[#68625B] truncate max-w-xs">
                            {items.map((i) => i.name).filter(Boolean).join(', ')}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <AdminStatusBadge label={meta.label} tone={meta.tone} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={sendingLeadId === lead.id || lead.status === 'recovered'}
                            onClick={() => handleSendLeadReminder(lead.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-xs font-medium disabled:opacity-40 cursor-pointer transition-colors"
                          >
                            {sendingLeadId === lead.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Send size={13} />
                            )}
                            Send reminder
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      )}

      {activeTab === 'test' && (
        <AdminCard padding="lg" className="max-w-xl">
          <form onSubmit={handleTestSend} className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">Send a test message</h2>
              <p className="text-xs text-[#68625B] mt-0.5">
                When test mode is on, messages are saved in Message log instead of being sent.
              </p>
            </div>

            <div>
              <label className={LABEL_CLASS}>Phone number</label>
              <input
                type="text"
                required
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="918879655807"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Message format</label>
              <select
                value={testMode}
                onChange={(e) => setTestMode(e.target.value as 'hello_world' | 'template' | 'text')}
                className={INPUT_CLASS}
              >
                <option value="hello_world">Sample welcome message</option>
                <option value="template">Approved template</option>
                <option value="text">Plain text message</option>
              </select>
            </div>

            {testMode === 'template' && (
              <>
                <div>
                  <label className={LABEL_CLASS}>Template name</label>
                  <input
                    type="text"
                    value={testTemplateName}
                    onChange={(e) => setTestTemplateName(e.target.value)}
                    className={`${INPUT_CLASS} font-mono text-xs`}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Message values (comma-separated)</label>
                  <input
                    type="text"
                    value={testParamsInput}
                    onChange={(e) => setTestParamsInput(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </>
            )}

            {testMode === 'text' && (
              <div>
                <label className={LABEL_CLASS}>Message</label>
                <textarea
                  rows={3}
                  value={testText}
                  onChange={(e) => setTestText(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={testSending}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium disabled:opacity-60 cursor-pointer transition-colors"
            >
              {testSending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              {testSending ? 'Sending…' : 'Send test'}
            </button>
          </form>
        </AdminCard>
      )}
    </div>
  );
}
