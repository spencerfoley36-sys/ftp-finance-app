/**
 * Server-only configuration. None of these names start with NEXT_PUBLIC_, so Next.js never
 * inlines them into browser bundles. All Supabase access happens on the server (TD-008).
 */
export interface ServerEnv {
  readonly supabaseUrl: string;
  readonly supabasePublishableKey: string;
  /** Public origin of this app, used to build links in auth emails. Never taken from request headers. */
  readonly appOrigin: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}. See apps/web/README.md.`);
  return value;
}

export function serverEnv(): ServerEnv {
  const appOrigin = new URL(required('APP_ORIGIN')).origin;
  return {
    supabaseUrl: required('SUPABASE_URL'),
    supabasePublishableKey: required('SUPABASE_PUBLISHABLE_KEY'),
    appOrigin,
  };
}
