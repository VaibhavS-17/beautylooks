'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
// WhatsApp automation temporarily disabled — re-enable later
// import { notifyAdminNewContact } from '@/lib/whatsapp/service';
import { sendAdminContactEmail } from '@/lib/emailService';

const contactSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  email: z.string().email('Invalid email address').max(254),
  phone: z.string().max(15).optional().or(z.literal('')),
  subject: z.string().min(1, 'Subject is required').max(200),
  message: z.string().min(1, 'Message is required').max(5000),
});

const updateStatusSchema = z.object({
  id: z.string().uuid('Invalid message ID'),
  status: z.enum(['unread', 'read', 'replied']),
});

export async function submitContactForm(formData: {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
}) {
  try {
    const parsed = contactSchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Please check your message details and try again.' };
    }

    const ip = await getClientIp();
    const [ipRl, emailRl] = await Promise.all([
      rateLimit(`contact:ip:${ip}`, 5, 60_000, { failClosed: true }),
      rateLimit(`contact:email:${ip}:${parsed.data.email.toLowerCase()}`, 3, 60_000, {
        failClosed: true,
      }),
    ]);
    if (!ipRl.success || !emailRl.success) {
      return { success: false, error: 'Too many messages sent. Please try again later.' };
    }

    const supabase = createAdminClient();
    
    const { data: inserted, error } = await supabase
      .from('contact_messages')
      .insert([
        {
          name: parsed.data.name,
          email: parsed.data.email,
          phone: parsed.data.phone || null,
          subject: parsed.data.subject,
          message: parsed.data.message,
          status: 'unread'
        }
      ])
      .select('id')
      .single();

    if (error) {
      console.error('Error submitting contact form:', error.code || error.message);
      return { success: false, error: "We couldn't send your message right now. Please try again later." };
    }

    if (inserted?.id) {
      await sendAdminContactEmail(inserted.id).catch((err) =>
        console.error('[EmailService] submitContactForm alert error:', err instanceof Error ? err.message : 'Unknown error')
      );
      // WhatsApp automation temporarily disabled — re-enable later
      // await notifyAdminNewContact(inserted.id).catch((err) =>
      //   console.error('[WhatsApp] submitContactForm alert error:', err instanceof Error ? err.message : 'Unknown error')
      // );
    }

    revalidatePath('/admin');
    return { success: true };
  } catch (err: unknown) {
    console.error('Exception in submitContactForm:', err instanceof Error ? err.message : 'Unknown error');
    return { success: false, error: 'An unexpected error occurred.' };
  }
}

export async function updateMessageStatus(id: string, status: 'unread' | 'read' | 'replied') {
  try {
    const parsed = updateStatusSchema.safeParse({ id, status });
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Please check your details and try again.' };
    }

    const supabaseUser = await createClient();
    const { data: { user } } = await supabaseUser.auth.getUser();
    if (!user) {
      return { success: false, error: 'Please sign in again.' };
    }

    const { data: profile } = await supabaseUser
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profile?.role !== 'admin') {
      return { success: false, error: 'Please sign in again.' };
    }

    const supabase = createAdminClient();
    const { error } = await supabase
      .from('contact_messages')
      .update({ status: parsed.data.status })
      .eq('id', parsed.data.id);

    if (error) {
      console.error('Error updating message status:', error.code || error.message);
      return { success: false, error: "We couldn't update this message right now." };
    }
    
    revalidatePath('/admin');
    return { success: true };
  } catch (err: unknown) {
    console.error('Exception in updateMessageStatus:', err instanceof Error ? err.message : 'Unknown error');
    return { success: false, error: 'An unexpected error occurred.' };
  }
}

