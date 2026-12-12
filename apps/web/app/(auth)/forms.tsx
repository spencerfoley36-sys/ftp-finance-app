'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { EMPTY_FORM_STATE, Field, FormMessage, SubmitButton } from '@/components/form';
import { PASSWORD_MAX, PASSWORD_MIN } from '@/lib/password-rules';
import { confirmEmailLink, requestPasswordReset, setNewPassword, signIn, signUp } from './actions';

const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters (up to ${PASSWORD_MAX}). A short sentence you will remember works well.`;
const link = 'font-medium text-accent underline underline-offset-4';

export function SignInForm({ next }: { next: string }) {
  const [state, action] = useActionState(signIn, EMPTY_FORM_STATE);
  return (
    <form action={action} noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage message={state.message} />
      <Field name="email" label="Email" type="email" autoComplete="email" error={state.errors?.email} defaultValue={state.values?.email} />
      <Field name="password" label="Password" type="password" autoComplete="current-password" error={state.errors?.password} />
      <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
      <p className="mt-4 text-sm">
        <Link href="/forgot-password" className={link}>
          Forgot your password?
        </Link>
      </p>
      <p className="mt-2 text-sm">
        New here?{' '}
        <Link href="/sign-up" className={link}>
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm() {
  const [state, action] = useActionState(signUp, EMPTY_FORM_STATE);
  return (
    <form action={action} noValidate>
      <FormMessage message={state.message} />
      <Field name="email" label="Email" type="email" autoComplete="email" error={state.errors?.email} defaultValue={state.values?.email} />
      <Field
        name="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
        error={state.errors?.password}
      />
      <SubmitButton pendingLabel="Creating your account…">Create account</SubmitButton>
      <p className="mt-4 text-sm">
        Already have an account?{' '}
        <Link href="/sign-in" className={link}>
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, EMPTY_FORM_STATE);
  return (
    <form action={action} noValidate>
      <FormMessage message={state.message} />
      <Field name="email" label="Email" type="email" autoComplete="email" error={state.errors?.email} defaultValue={state.values?.email} />
      <SubmitButton pendingLabel="Sending…">Send reset link</SubmitButton>
      <p className="mt-4 text-sm">
        <Link href="/sign-in" className={link}>
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

export function ConfirmLinkForm({ tokenHash, type }: { tokenHash: string; type: string }) {
  const [state, action] = useActionState(confirmEmailLink, EMPTY_FORM_STATE);
  return (
    <form action={action}>
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <FormMessage message={state.message} />
      <SubmitButton pendingLabel="Checking…">{type === 'recovery' ? 'Continue to reset password' : 'Confirm my email'}</SubmitButton>
      {state.message ? (
        <p className="mt-4 text-sm">
          <Link href={type === 'recovery' ? '/forgot-password' : '/sign-in'} className={link}>
            {type === 'recovery' ? 'Request a new reset link' : 'Go to sign in'}
          </Link>
        </p>
      ) : null}
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action] = useActionState(setNewPassword, EMPTY_FORM_STATE);
  return (
    <form action={action} noValidate>
      <FormMessage message={state.message} />
      <Field
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
        error={state.errors?.password}
      />
      <Field name="confirm" label="Type it again" type="password" autoComplete="new-password" error={state.errors?.confirm} />
      <SubmitButton pendingLabel="Saving…">Save new password</SubmitButton>
    </form>
  );
}
