/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_DERIV_DEMO_TOKEN?: string;
  readonly VITE_DERIV_DEMO_APP_ID?: string;
  readonly EXPO_PUBLIC_DERIV_DEMO_TOKEN?: string;
  readonly EXPO_PUBLIC_DERIV_DEMO_APP_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
