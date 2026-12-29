'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { MapPin, ChevronDown, ChevronUp, Plus, X, Loader2, Save } from 'lucide-react';
import { updateShippingSettingsAction } from '@/app/actions/shippingActions';

interface SelfDeliveryPincodeManagerProps {
  pincodes: string[];
  eta: string;
  onUpdated: (nextPincodes: string[], nextEta: string) => void;
}

export function SelfDeliveryPincodeManager({
  pincodes,
  eta,
  onUpdated,
}: SelfDeliveryPincodeManagerProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [draftPincodes, setDraftPincodes] = useState<string[]>(pincodes);
  const [draftEta, setDraftEta] = useState(eta);
  const [saving, setSaving] = useState(false);

  const handleAdd = () => {
    const tokens = input
      .split(/[\s,;]+/)
      .map((t) => t.replace(/\D/g, ''))
      .filter(Boolean);

    const valid = tokens.filter((t) => /^\d{6}$/.test(t));
    const invalidCount = tokens.length - valid.length;

    if (valid.length === 0) {
      toast.error('Enter valid 6-digit pincode(s).');
      return;
    }

    const next = Array.from(new Set([...draftPincodes, ...valid])).sort();
    setDraftPincodes(next);
    setInput('');
    if (invalidCount > 0) {
      toast.error(`Skipped ${invalidCount} invalid pincode(s).`);
    }
  };

  const handleRemove = (code: string) => {
    setDraftPincodes((prev) => prev.filter((p) => p !== code));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await updateShippingSettingsAction({
        self_fulfil_pincodes: draftPincodes,
        self_fulfil_eta: draftEta.trim() || '1-2 business days',
      });
      if (!res.success || !res.settings) {
        toast.error(res.error || 'Failed to save self-delivery settings.');
        return;
      }
      setDraftPincodes(res.settings.self_fulfil_pincodes || []);
      setDraftEta(res.settings.self_fulfil_eta || '1-2 business days');
      onUpdated(
        res.settings.self_fulfil_pincodes || [],
        res.settings.self_fulfil_eta || '1-2 business days'
      );
      toast.success('Local Mumbai self-delivery pincodes saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-[#EFECE6] rounded-xl shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF9F6] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <MapPin size={16} className="text-[#CA8A04] shrink-0" />
          <span className="text-sm font-semibold text-[#1C1917]">
            Local Mumbai Self-Delivery Pincodes
          </span>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-[#9A7B2F] border border-[#CA8A04]/30">
            {pincodes.length} {pincodes.length === 1 ? 'pincode' : 'pincodes'}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#8C8885] shrink-0">
          <span className="hidden sm:inline">
            Orders matching these pincodes skip Shiprocket
          </span>
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-2 border-t border-[#EFECE6] space-y-3 bg-[#FCFBF9]">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAdd();
                  }
                }}
                placeholder="Paste 6-digit pincode(s), e.g. 400082, 400080, 400078"
                className="flex-1 bg-white border border-[#EFECE6] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#CA8A04]"
              />
              <button
                type="button"
                onClick={handleAdd}
                className="px-3 py-2 rounded-lg bg-[#1C1917] text-white text-xs font-semibold hover:bg-[#332E2A] inline-flex items-center gap-1 shrink-0"
              >
                <Plus size={13} />
                Add
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-[#57534E] whitespace-nowrap">
                ETA Text
              </label>
              <input
                type="text"
                value={draftEta}
                onChange={(e) => setDraftEta(e.target.value)}
                placeholder="1-2 business days"
                className="flex-1 bg-white border border-[#EFECE6] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#CA8A04]"
              />
            </div>
          </div>

          {draftPincodes.length === 0 ? (
            <p className="text-xs text-[#8C8885] italic">
              No self-delivery pincodes added yet — all orders currently route to Shiprocket.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto py-1">
              {draftPincodes.map((code) => (
                <span
                  key={code}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#E6DFD3] text-xs font-mono text-[#1C1917]"
                >
                  {code}
                  <button
                    type="button"
                    onClick={() => handleRemove(code)}
                    aria-label={`Remove ${code}`}
                    className="text-[#8C8885] hover:text-red-600"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-4 py-2 rounded-lg bg-[#CA8A04] text-white text-xs font-semibold hover:bg-[#b07803] disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              Save Allowlist
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
