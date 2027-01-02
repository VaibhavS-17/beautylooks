'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Mail, RefreshCw, CheckCircle, Clock, Reply } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { ContactMessage } from '@/lib/types';
import toast from 'react-hot-toast';
import { updateMessageStatus } from '@/app/actions/contactActions';
import {
  AdminCard,
  AdminEmptyState,
  AdminPageHeader,
  AdminStatusBadge,
  SlideOverDrawer,
} from '@/components/admin/ui';

type FilterStatus = 'all' | 'unread' | 'read' | 'replied';

export default function MessagesTab() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [selectedMessage, setSelectedMessage] = useState<ContactMessage | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const fetchMessages = async () => {
    setIsLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      toast.error('Could not load messages right now.');
      console.error(error);
    } else {
      setMessages(data || []);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchMessages();
  }, []);

  const handleStatusChange = async (id: string, status: 'unread' | 'read' | 'replied') => {
    const res = await updateMessageStatus(id, status);
    if (res.success) {
      toast.success(`Marked as ${status}.`);
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status } : m)));
      if (selectedMessage?.id === id) {
        setSelectedMessage({ ...selectedMessage, status });
      }
    } else {
      toast.error(res.error || 'Could not update message status.');
    }
  };

  const formatDate = (dateString: string) =>
    new Intl.DateTimeFormat('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateString));

  const counts = useMemo(() => {
    const unread = messages.filter((m) => m.status === 'unread').length;
    const read = messages.filter((m) => m.status === 'read').length;
    const replied = messages.filter((m) => m.status === 'replied').length;
    return { all: messages.length, unread, read, replied };
  }, [messages]);

  const filteredMessages = useMemo(
    () => (filter === 'all' ? messages : messages.filter((m) => m.status === filter)),
    [messages, filter]
  );

  const statusTone = (status: string) => {
    if (status === 'unread') return 'info' as const;
    if (status === 'replied') return 'success' as const;
    return 'neutral' as const;
  };

  const openMessage = (msg: ContactMessage) => {
    setSelectedMessage(msg);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsMobileDrawerOpen(true);
    }
  };

  const renderMessageDetails = (msg: ContactMessage) => (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleStatusChange(msg.id, 'unread')}
          disabled={msg.status === 'unread'}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            msg.status === 'unread'
              ? 'bg-sky-50 border-sky-200 text-sky-800 cursor-default'
              : 'bg-white border-[#E8E2DA] hover:bg-[#F5F3EF] text-[#1C1917]'
          }`}
        >
          <Clock size={13} /> Unread
        </button>
        <button
          type="button"
          onClick={() => handleStatusChange(msg.id, 'read')}
          disabled={msg.status === 'read'}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            msg.status === 'read'
              ? 'bg-[#F5F3EF] border-[#D6CFC2] text-[#1C1917] cursor-default'
              : 'bg-white border-[#E8E2DA] hover:bg-[#F5F3EF] text-[#1C1917]'
          }`}
        >
          <CheckCircle size={13} /> Read
        </button>
        <button
          type="button"
          onClick={() => handleStatusChange(msg.id, 'replied')}
          disabled={msg.status === 'replied'}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            msg.status === 'replied'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 cursor-default'
              : 'bg-white border-[#E8E2DA] hover:bg-[#F5F3EF] text-[#1C1917]'
          }`}
        >
          <Reply size={13} /> Replied
        </button>
      </div>

      <div className="space-y-3 text-sm">
        <div>
          <span className="block text-xs font-medium text-[#68625B] mb-0.5">From</span>
          <p className="font-medium text-[#1C1917]">{msg.name}</p>
          <a href={`mailto:${msg.email}`} className="text-[#785B38] hover:underline text-sm">
            {msg.email}
          </a>
        </div>

        {msg.phone && (
          <div>
            <span className="block text-xs font-medium text-[#68625B] mb-0.5">Phone</span>
            <a href={`tel:${msg.phone}`} className="text-[#785B38] hover:underline">
              {msg.phone}
            </a>
          </div>
        )}

        <div>
          <span className="block text-xs font-medium text-[#68625B] mb-0.5">Received</span>
          <p className="text-[#1C1917]">{formatDate(msg.created_at)}</p>
        </div>

        <div>
          <span className="block text-xs font-medium text-[#68625B] mb-0.5">Subject</span>
          <p className="font-medium text-[#1C1917]">{msg.subject}</p>
        </div>

        <div>
          <span className="block text-xs font-medium text-[#68625B] mb-1">Message</span>
          <div className="p-4 bg-[#FAF9F7] border border-[#E8E2DA] rounded-lg text-sm text-[#1C1917] whitespace-pre-wrap leading-relaxed">
            {msg.message}
          </div>
        </div>

        <div className="pt-2">
          <a
            href={`mailto:${msg.email}?subject=${encodeURIComponent(`Re: ${msg.subject}`)}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#8F6E47] hover:bg-[#785B38] text-white text-sm font-medium transition-colors"
          >
            <Reply size={15} />
            Reply by email
          </a>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5 animate-fade-in">
      <AdminPageHeader
        title="Messages"
        description={
          counts.unread > 0
            ? `${counts.unread} unread customer ${counts.unread === 1 ? 'message' : 'messages'} waiting for a reply.`
            : 'Messages sent through your Contact Us page.'
        }
        actions={
          <button
            type="button"
            onClick={fetchMessages}
            disabled={isLoading}
            className="px-3.5 py-2 bg-white border border-[#E8E2DA] hover:bg-[#F5F3EF] rounded-lg text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      />

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[#E8E2DA]">
        {(
          [
            { id: 'all', label: 'All', count: counts.all },
            { id: 'unread', label: 'Unread', count: counts.unread },
            { id: 'read', label: 'Read', count: counts.read },
            { id: 'replied', label: 'Replied', count: counts.replied },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-2 text-sm font-medium whitespace-nowrap inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#8F6E47] text-[#1C1917]'
                  : 'border-transparent text-[#68625B] hover:text-[#1C1917]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full tabular-nums ${
                  active ? 'bg-[#F5EFE6] text-[#785B38]' : 'bg-[#F5F3EF] text-[#68625B]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Split Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <AdminCard className="lg:col-span-3 overflow-hidden">
          {isLoading && messages.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#68625B]">Loading messages…</div>
          ) : filteredMessages.length === 0 ? (
            <AdminEmptyState
              icon={<Mail size={20} />}
              title="No messages here"
              description="Customer questions from the Contact Us page will show up here."
            />
          ) : (
            <ul className="divide-y divide-[#E8E2DA]">
              {filteredMessages.map((msg) => {
                const isSelected = selectedMessage?.id === msg.id;
                return (
                  <li key={msg.id}>
                    <button
                      type="button"
                      onClick={() => openMessage(msg)}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer space-y-1 ${
                        isSelected
                          ? 'bg-[#F5EFE6]/60'
                          : msg.status === 'unread'
                            ? 'bg-sky-50/40 hover:bg-sky-50/70'
                            : 'hover:bg-[#FAF9F7]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-sm truncate ${
                            msg.status === 'unread'
                              ? 'font-semibold text-[#1C1917]'
                              : 'font-medium text-[#1C1917]'
                          }`}
                        >
                          {msg.name}
                        </span>
                        <AdminStatusBadge
                          label={msg.status.charAt(0).toUpperCase() + msg.status.slice(1)}
                          tone={statusTone(msg.status)}
                        />
                      </div>
                      <p className="text-sm text-[#1C1917] truncate">{msg.subject}</p>
                      <p className="text-xs text-[#68625B]">
                        {msg.email} · {formatDate(msg.created_at)}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </AdminCard>

        {/* Desktop Reading Pane */}
        <AdminCard padding="md" className="hidden lg:block lg:col-span-2 h-fit sticky top-6">
          {selectedMessage ? (
            renderMessageDetails(selectedMessage)
          ) : (
            <AdminEmptyState
              icon={<Mail size={18} />}
              title="Select a message"
              description="Click any row on the left to read it and update its status."
            />
          )}
        </AdminCard>
      </div>

      {/* Mobile Reading Drawer */}
      <SlideOverDrawer
        isOpen={Boolean(isMobileDrawerOpen && selectedMessage)}
        onClose={() => setIsMobileDrawerOpen(false)}
        title={selectedMessage?.subject || 'Message'}
        subtitle={selectedMessage?.name}
        size="md"
      >
        {selectedMessage && (
          <AdminCard padding="md">{renderMessageDetails(selectedMessage)}</AdminCard>
        )}
      </SlideOverDrawer>
    </div>
  );
}
