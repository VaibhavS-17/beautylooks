'use server';

import { createClient } from '@/lib/supabase/server';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const addressSchema = z.object({
  label: z.string().trim().max(50).default('Home'),
  fullName: z.string().trim().min(1, 'Full name is required.').max(100),
  phone: z.string().trim().min(10, 'Valid phone number is required.').max(15),
  line1: z.string().trim().min(1, 'Address line 1 is required.').max(200),
  line2: z.string().trim().max(200).nullable().optional(),
  city: z.string().trim().min(1, 'City is required.').max(100),
  state: z.string().trim().min(1, 'State is required.').max(100),
  pincode: z.string().trim().min(6, 'Valid pincode is required.').max(10),
  isDefault: z.boolean().default(false),
});

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100),
  phone: z.string().trim().max(15).optional().or(z.literal('')),
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'All password fields are required.').max(256),
    newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(256),
    confirmPassword: z.string().min(1, 'All password fields are required.').max(256),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  });

const guestUpgradeSchema = z.object({
  email: z.string().trim().email('Invalid email address.').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(256),
  fullName: z.string().trim().min(1, 'Full name is required.').max(100),
  phone: z.string().trim().max(15).optional().or(z.literal('')),
});

const uuidSchema = z.string().uuid('Invalid ID format.');

export async function createAddress(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: 'Please sign in to continue.' };
  }

  const raw = {
    label: (formData.get('label') as string) || 'Home',
    fullName: formData.get('fullName') as string,
    phone: formData.get('phone') as string,
    line1: formData.get('line1') as string,
    line2: (formData.get('line2') as string) || null,
    city: formData.get('city') as string,
    state: formData.get('state') as string,
    pincode: formData.get('pincode') as string,
    isDefault: formData.get('isDefault') === 'true',
  };

  const parsed = addressSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Please check your address details and try again.' };
  }

  try {
    await supabase.from('profiles').upsert(
      {
        id: user.id,
        full_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'User',
        phone: user.user_metadata?.phone || null,
        avatar_url: user.user_metadata?.avatar_url || null,
      },
      { onConflict: 'id' }
    );

    if (parsed.data.isDefault) {
      await supabase.from('addresses').update({ is_default: false }).eq('user_id', user.id);
    }

    const { data: newAddress, error } = await supabase
      .from('addresses')
      .insert({
        user_id: user.id,
        label: parsed.data.label,
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
        line1: parsed.data.line1,
        line2: parsed.data.line2 || null,
        city: parsed.data.city,
        state: parsed.data.state,
        pincode: parsed.data.pincode,
        is_default: parsed.data.isDefault,
      })
      .select()
      .single();

    if (error) {
      console.error('Create address error:', error);
      return { error: "We couldn't save this address. Please try again." };
    }

    revalidatePath('/account');
    return { success: true, data: newAddress };
  } catch (error) {
    console.error('Create address exception:', error);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

export async function deleteAddress(addressId: string) {
  const parsed = uuidSchema.safeParse(addressId);
  if (!parsed.success) {
    return { error: 'Could not find that address.' };
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: 'Please sign in to continue.' };
  }

  try {
    const { error } = await supabase
      .from('addresses')
      .delete()
      .eq('id', parsed.data)
      .eq('user_id', user.id);

    if (error) {
      console.error('Delete address error:', error);
      return { error: "We couldn't remove this address. Please try again." };
    }

    revalidatePath('/account');
    return { success: true };
  } catch (error) {
    console.error('Delete address exception:', error);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

export async function updateAddress(addressId: string, formData: FormData) {
  const parsedId = uuidSchema.safeParse(addressId);
  if (!parsedId.success) {
    return { error: 'Could not find that address.' };
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: 'Please sign in to continue.' };
  }

  const raw = {
    label: (formData.get('label') as string) || 'Home',
    fullName: formData.get('fullName') as string,
    phone: formData.get('phone') as string,
    line1: formData.get('line1') as string,
    line2: (formData.get('line2') as string) || null,
    city: formData.get('city') as string,
    state: formData.get('state') as string,
    pincode: formData.get('pincode') as string,
    isDefault: formData.get('isDefault') === 'true',
  };

  const parsed = addressSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Please check your address details and try again.' };
  }

  try {
    if (parsed.data.isDefault) {
      await supabase.from('addresses').update({ is_default: false }).eq('user_id', user.id);
    }

    const { data: updatedAddress, error } = await supabase
      .from('addresses')
      .update({
        label: parsed.data.label,
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
        line1: parsed.data.line1,
        line2: parsed.data.line2 || null,
        city: parsed.data.city,
        state: parsed.data.state,
        pincode: parsed.data.pincode,
        is_default: parsed.data.isDefault,
      })
      .eq('id', parsedId.data)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error) {
      console.error('Update address error:', error);
      return { error: "We couldn't update this address. Please try again." };
    }

    revalidatePath('/account');
    return { success: true, data: updatedAddress };
  } catch (error) {
    console.error('Update address exception:', error);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

export async function updateProfile(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'Please sign in to continue.' };
  }

  const parsed = profileSchema.safeParse({
    fullName: (formData.get('fullName') as string) || '',
    phone: (formData.get('phone') as string) || '',
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Invalid profile data.' };
  }

  try {
    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        full_name: parsed.data.fullName,
        phone: parsed.data.phone || null,
      })
      .eq('id', user.id);

    if (profileError) {
      console.error('Update profile error:', profileError);
      return { error: "We couldn't save your profile changes. Please try again." };
    }

    const { error: authError } = await supabase.auth.updateUser({
      data: {
        full_name: parsed.data.fullName,
        phone: parsed.data.phone || null,
      },
    });

    if (authError) {
      console.error('Update user metadata error:', authError);
      return { error: "We couldn't save your profile changes. Please try again." };
    }

    revalidatePath('/account/profile');
    return { success: true };
  } catch (error) {
    console.error('Update profile exception:', error);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

export async function updatePassword(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return { error: 'Please sign in to continue.' };
  }

  const ip = await getClientIp();
  const rl = await rateLimit(`updatePassword:${ip}:${user.id}`, 5, 60_000, { failClosed: true });
  if (!rl.success) {
    return { error: 'Too many password attempts. Please try again in a minute.' };
  }

  const parsed = changePasswordSchema.safeParse({
    currentPassword: (formData.get('currentPassword') as string) || '',
    newPassword: (formData.get('newPassword') as string) || '',
    confirmPassword: (formData.get('confirmPassword') as string) || '',
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Invalid password input.' };
  }

  try {
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: parsed.data.currentPassword,
    });

    if (signInError) {
      return { error: 'Incorrect current password.' };
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: parsed.data.newPassword,
    });

    if (updateError) {
      console.error('Update password error:', updateError.message);
      return { error: "We couldn't update your password. Please try again." };
    }

    return { success: true };
  } catch (error) {
    console.error('Update password exception:', error);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

export async function upgradeGuestToAccount(
  email: string,
  password: string,
  fullName: string,
  phone: string
) {
  const parsed = guestUpgradeSchema.safeParse({ email, password, fullName, phone });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Invalid account details.' };
  }

  const ip = await getClientIp();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const [ipRl, acctRl] = await Promise.all([
    rateLimit(`upgradeGuest:ip:${ip}`, 5, 60_000, { failClosed: true }),
    rateLimit(`upgradeGuest:acct:${ip}:${normalizedEmail}`, 3, 60_000, { failClosed: true }),
  ]);
  if (!ipRl.success || !acctRl.success) {
    return { success: false, error: 'Too many signup attempts. Please try again later.' };
  }

  const supabase = await createClient();

  try {
    const { error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: parsed.data.password,
      options: {
        data: {
          full_name: parsed.data.fullName,
          phone: parsed.data.phone || null,
        },
      },
    });

    if (error) {
      console.error('Guest upgrade error:', error.message);
      return { success: false, error: 'Could not create account. Please try again.' };
    }

    return { success: true };
  } catch {
    return { success: false, error: 'An unexpected error occurred.' };
  }
}
