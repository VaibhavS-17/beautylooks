'use client';

import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { MapPin, ChevronDown, ChevronUp, Plus, X, Loader2, Save } from 'lucide-react';
import { updateShippingSettingsAction } from '@/app/actions/shippingActions';

interface SelfDeliveryPincodeManagerProps {
  pincodes: string[];
  eta: string;
  onUpdated: (nextPincodes: string[], nextEta: string) => void;
  inline?: boolean;
}

export function SelfDeliveryPincodeManager({
  pincodes,
  eta,
  onUpdated,
  inline = false,
}: SelfDeliveryPincodeManagerProps) {
  const [open, setOpen] = useState(inline);
  const [input, setInput] = useState('');
  const [draftPincodes, setDraftPincodes] = useState<string[]>(pincodes);
  const [draftEta, setDraftEta] = useState(eta);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraftPincodes(pincodes);
  }, [pincodes]);

  useEffect(() => {
    setDraftEta(eta);
  }, [eta]);

  const handleAdd = () => {
    const tokens = input
      .split(/[\s,;]+/)
      .map((t) => t.replace(/\D/g, ''))
      .filter(Boolean);

    const valid = tokens.filter((t) => /^\d{6}$/.test(t));
    const invalidCount = tokens.length - valid.length;

    if (valid.length === 0) {
      toast.error('Please enter valid 6-digit pincode(s).');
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
        toast.error(res.error || 'Could not save delivery areas. Please try again.');
        return;
      }
      const savedPincodes = res.settings.self_fulfil_pincodes || [];
      const savedEta = res.settings.self_fulfil_eta || '1-2 business days';
      setDraftPincodes(savedPincodes);
      setDraftEta(savedEta);
      onUpdated(savedPincodes, savedEta);
      toast.success('Local delivery areas saved.');
    } catch {
      toast.error('Could not save delivery areas. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const content = (
    <div className={inline ? 'space-y-4' : 'px-4 pb-4 pt-3 border-t border-[#E8E2DA] space-y-4 bg-[#FAF9F7]/50'}>
      <p className="text-sm text-[#68625B] leading-relaxed">
        Orders going to these Mumbai pincodes are handled directly by your team instead of going through a courier.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
        <div className="md:col-span-2 flex flex-col gap-1">
          <label className="text-xs font-medium text-[#68625B]">
            Mumbai pincode(s)
          </label>
          <div className="flex gap-2">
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
              placeholder="e.g. 400080, 400082"
              className="flex-1 min-w-0 bg-white border border-[#E8E2DA] rounded-lg px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#9C948A] focus:outline-none focus:border-[#8F6E47]"
            />
            <button
              type="button"
              onClick={handleAdd}
              className="px-3.5 py-2 rounded-lg bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] text-[#1C1917] text-sm font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus size={15} />
              Add
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-[#68625B]">
            Estimated delivery time
          </label>
          <input
            type="text"
            value={draftEta}
            onChange={(e) => setDraftEta(e.target.value)}
            placeholder="1-2 business days"
            className="bg-white border border-[#E8E2DA] rounded-lg px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus:border-[#8F6E47]"
          />
        </div>
      </div>

      {draftPincodes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#E8E2DA] bg-white px-4 py-5 text-sm text-[#68625B] text-center">
          No local pincodes added yet. All orders will use courier shipping.
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#68625B]">
            {draftPincodes.length} {draftPincodes.length === 1 ? 'pincode' : 'pincodes'} saved
          </p>
          <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto py-1">
            {draftPincodes.map((code) => (
              <span
                key={code}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#E8E2DA] text-xs font-mono text-[#1C1917]"
              >
                {code}
                <button
                  type="button"
                  onClick={() => handleRemove(code)}
                  aria-label={`Remove ${code}`}
                  className="text-[#9C948A] hover:text-rose-700 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-end pt-2 border-t border-[#E8E2DA]">
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="px-4 py-2 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          Save delivery areas
        </button>
      </div>
    </div>
  );

  if (inline) return content;

  return (
    <div className="bg-white border border-[#E8E2DA] rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF9F7] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <MapPin size={16} className="text-[#8F6E47] shrink-0" />
          <span className="text-sm font-medium text-[#1C1917]">
            Local delivery areas
          </span>
          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-[#F5EFE6] text-[#785B38]">
            {pincodes.length} {pincodes.length === 1 ? 'pincode' : 'pincodes'}
          </span>
        </div>
        {open ? <ChevronUp size={16} className="text-[#68625B]" /> : <ChevronDown size={16} className="text-[#68625B]" />}
      </button>
      {open && content}
    </div>
  );
}
