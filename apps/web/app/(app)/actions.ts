'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

/** Signs out this browser. The redirect is a full navigation, so no client state survives (T-14). */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/sign-in?notice=signed-out');
}

/** Ends every session for this user on every device (THREAT_MODEL T-08). */
export async function signOutEverywhere(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: 'global' });
  redirect('/sign-in?notice=signed-out-everywhere');
}
