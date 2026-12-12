'use server';

import { redirect } from 'next/navigation';
import type { FormState } from '@/components/form';
import { getCurrentUser, getEmailLinkUser } from '@/lib/auth';
import { serverEnv } from '@/lib/env';
import { safeNextPath } from '@/lib/safe-next';
import { createClient } from '@/lib/supabase/server';
import {
  confirmSchema,
  fieldErrors,
  forgotPasswordSchema,
  newPasswordSchema,
  signInSchema,
  signUpSchema,
} from '@/lib/validation';

// Messages never reveal whether an account exists (THREAT_MODEL T-11, T-12).
const RATE_LIMITED = 'Too many attempts. Please wait a few minutes and try again.';
const ALREADY_SIGNED_IN = 'You are already signed in. Sign out first, then open the link from your email again.';
const UNEXPECTED = 'Something went wrong on our side. Please try again.';

function text(formData: FormData, key: string): string | undefined {
  const v = formData.get(key);
  return typeof v === 'string' ? v : undefined;
}

function isRateLimit(code: string | undefined, status: number | undefined): boolean {
  return status === 429 || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit';
}

/**
 * For flows that send email, only a per-IP limit may be shown. Supabase reports the per-address
 * email limit only for real accounts, so showing it would reveal that the account exists.
 */
function isIpRateLimit(code: string | undefined): boolean {
  return code === 'over_request_rate_limit';
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({ email: text(formData, 'email'), password: text(formData, 'password') });
  const values = { email: text(formData, 'email')?.slice(0, 254) };
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (isRateLimit(error.code, error.status)) return { message: RATE_LIMITED, values };
    if (error.code === 'email_not_confirmed') {
      return { message: 'Please confirm your email first. Use the link we sent when you signed up.', values };
    }
    if (error.code === 'invalid_credentials' || error.status === 400) {
      return { message: 'Email or password is incorrect.', values };
    }
    return { message: UNEXPECTED, values };
  }
  redirect(safeNextPath(text(formData, 'next')));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({ email: text(formData, 'email'), password: text(formData, 'password') });
  const values = { email: text(formData, 'email')?.slice(0, 254) };
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${serverEnv().appOrigin}/auth/confirm` },
  });
  if (error) {
    if (isIpRateLimit(error.code)) return { message: RATE_LIMITED, values };
    if (error.code === 'weak_password') {
      return {
        errors: { password: 'That password is too easy to guess or has appeared in a data breach. Choose another.' },
        values,
      };
    }
    // An existing address gets the same "check your email" page as a new one (no account enumeration).
    const sameAsSuccess = ['user_already_exists', 'email_exists', 'over_email_send_rate_limit'];
    if (!sameAsSuccess.includes(error.code ?? '')) return { message: UNEXPECTED, values };
  }
  redirect('/check-email?sent=confirm');
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: text(formData, 'email') });
  const values = { email: text(formData, 'email')?.slice(0, 254) };
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${serverEnv().appOrigin}/auth/confirm`,
  });
  if (error && isIpRateLimit(error.code)) return { message: RATE_LIMITED, values };
  // Same answer whether or not the account exists.
  redirect('/check-email?sent=reset');
}

/**
 * Verifies an email link. It runs on a button press (POST), not on page load, so link scanners
 * in mail systems cannot use up the one-time token, and no state changes on a GET (T-09).
 */
export async function confirmEmailLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = confirmSchema.safeParse({ token_hash: text(formData, 'token_hash'), type: text(formData, 'type') });
  if (!parsed.success) return { message: 'This link is not valid. Please request a new one.' };

  // Never silently swap one signed-in account for the account a link belongs to (login CSRF).
  if (await getCurrentUser()) return { message: ALREADY_SIGNED_IN };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: parsed.data.token_hash, type: parsed.data.type });
  if (error) {
    if (isRateLimit(error.code, error.status)) return { message: RATE_LIMITED };
    return { message: 'This link has expired or was already used. Please request a new one.' };
  }
  redirect(parsed.data.type === 'recovery' ? '/reset-password' : '/?notice=welcome');
}

export async function setNewPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse({ password: text(formData, 'password'), confirm: text(formData, 'confirm') });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  if (!(await getEmailLinkUser())) return { message: 'Your reset link has expired. Please request a new one.' };
  const supabase = await createClient();

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (isRateLimit(error.code, error.status)) return { message: RATE_LIMITED };
    if (error.code === 'weak_password') {
      return { errors: { password: 'That password is too easy to guess or has appeared in a data breach. Choose another.' } };
    }
    if (error.code === 'same_password') return { errors: { password: 'Choose a password you have not used here before.' } };
    if (error.code === 'reauthentication_needed') {
      return { message: 'For your security, please request a new reset link and try again.' };
    }
    return { message: UNEXPECTED };
  }
  // A changed password ends every other session (THREAT_MODEL T-08, T-11).
  const { error: signOutError } = await supabase.auth.signOut({ scope: 'others' });
  redirect(signOutError ? '/?notice=password-updated-others-failed' : '/?notice=password-updated');
}
