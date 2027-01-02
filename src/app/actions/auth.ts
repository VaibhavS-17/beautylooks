'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getClientIp, rateLimit } from '@/lib/rate-limit';

const signInSchema = z.object({
  email: z.string().trim().email('Invalid email address.').max(254),
  password: z.string().min(1, 'Password is required.').max(256),
});

const signUpSchema = z
  .object({
    email: z.string().trim().email('Invalid email address.').max(254),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(256),
    confirmPassword: z.string().min(8, 'Confirm password is required.').max(256),
    fullName: z.string().trim().min(1, 'Full name is required.').max(100),
    phone: z
      .string()
      .trim()
      .min(10, 'Phone number must be at least 10 digits.')
      .max(15)
      .optional()
      .or(z.literal('')),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

export async function signInWithEmail(formData: FormData) {
  const raw = {
    email: formData.get('email') as string,
    password: formData.get('password') as string,
  };

  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Please check your details and try again.' };
  }

  const ip = await getClientIp();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const [ipRl, acctRl] = await Promise.all([
    rateLimit(`signIn:ip:${ip}`, 15, 60_000, { failClosed: true }),
    rateLimit(`signIn:acct:${ip}:${normalizedEmail}`, 5, 60_000, { failClosed: true }),
  ]);
  if (!ipRl.success || !acctRl.success) {
    return { error: 'Too many login attempts. Please try again in a minute.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password: parsed.data.password,
  });

  if (error) {
    console.error('Sign in error:', error.message);
    return { error: 'Invalid email or password.' };
  }

  revalidatePath('/', 'layout');
  redirect('/account');
}

export async function signUp(formData: FormData) {
  const raw = {
    email: formData.get('email') as string,
    password: formData.get('password') as string,
    confirmPassword: formData.get('confirmPassword') as string,
    fullName: formData.get('fullName') as string,
    phone: formData.get('phone') as string,
  };

  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Please check your details and try again.' };
  }

  const ip = await getClientIp();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const [ipRl, acctRl] = await Promise.all([
    rateLimit(`signUp:ip:${ip}`, 5, 60_000, { failClosed: true }),
    rateLimit(`signUp:acct:${ip}:${normalizedEmail}`, 3, 60_000, { failClosed: true }),
  ]);
  if (!ipRl.success || !acctRl.success) {
    return { error: 'Too many signup attempts. Please try again later.' };
  }

  const origin = (process.env.NEXT_PUBLIC_APP_URL || 'https://beautylooksmumbai.in').replace(/\/+$/, '');
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/account`,
      data: {
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
      },
    },
  });

  if (error) {
    console.error('Sign up error:', error.message);
    if (
      error.code === 'user_already_exists' ||
      error.code === 'email_exists' ||
      /already\s+(registered|exists)/i.test(error.message)
    ) {
      return {
        error: 'Email already exists. Please login.',
        alreadyExists: true,
        email: normalizedEmail,
      };
    }
    return { error: 'Could not create account. Please try again.' };
  }

  // When email confirmation is enabled, Supabase returns a fake user object with an
  // empty identities array instead of an error if the email is already registered.
  if (
    data.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0
  ) {
    return {
      error: 'Email already exists. Please login.',
      alreadyExists: true,
      email: normalizedEmail,
    };
  }

  // Only upsert profile immediately when a session is active (email confirmation disabled).
  // When confirmation is required, AccountLayout creates the profile after verification/sign-in.
  if (data.user && data.session) {
    const { error: profileError } = await supabase.from('profiles').upsert({
      id: data.user.id,
      full_name: parsed.data.fullName,
      phone: parsed.data.phone || null,
    });
    if (profileError) {
      console.error('Sign up profile upsert error:', profileError.message);
    }
    revalidatePath('/', 'layout');
    return {
      success: true,
      requiresEmailVerification: false,
      email: normalizedEmail,
    };
  }

  return {
    success: true,
    requiresEmailVerification: true,
    email: normalizedEmail,
  };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/');
}

const resetPasswordSchema = z.object({
  email: z.string().trim().email('Invalid email address.').max(254),
});

export async function requestPasswordReset(formData: FormData) {
  const raw = {
    email: formData.get('email') as string,
  };

  const parsed = resetPasswordSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Invalid email address.' };
  }

  const ip = await getClientIp();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const [ipRl, acctRl] = await Promise.all([
    rateLimit(`resetPassword:ip:${ip}`, 5, 60_000, { failClosed: true }),
    rateLimit(`resetPassword:acct:${ip}:${normalizedEmail}`, 3, 60_000, { failClosed: true }),
  ]);
  if (!ipRl.success || !acctRl.success) {
    return { error: 'Too many reset requests. Please try again in a minute.' };
  }

  const origin = (process.env.NEXT_PUBLIC_APP_URL || 'https://beautylooksmumbai.in').replace(/\/+$/, '');

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error) {
    console.error('Password reset error:', error.message);
    // Avoid email enumeration on reset failure
    return { success: true };
  }

  return { success: true };
}

const updatePasswordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters.').max(256),
    confirmPassword: z.string().min(8, 'Please confirm your password.').max(256),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export async function updatePassword(formData: FormData) {
  const ip = await getClientIp();
  const rl = await rateLimit(`authUpdatePassword:${ip}`, 5, 60_000, { failClosed: true });
  if (!rl.success) {
    return { error: 'Too many password update attempts. Please try again in a minute.' };
  }

  const raw = {
    password: formData.get('password') as string,
    confirmPassword: formData.get('confirmPassword') as string,
  };

  const parsed = updatePasswordSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Invalid password.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    console.error('Update password error:', error.message);
    return { error: "Couldn't update your password. Your reset link may have expired — please request a new one." };
  }

  return { success: true };
}
