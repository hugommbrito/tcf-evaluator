/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL do projeto Supabase (pública). */
  readonly VITE_SUPABASE_URL?: string;
  /** Chave publicável (pode ir ao navegador: quem protege os dados é a RLS). */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** Hosts aceitos como destino do OAuth, separados por vírgula. Padrão: chatgpt.com (S-01). */
  readonly VITE_OAUTH_REDIRECT_HOSTS?: string;
  /** "true" só no stack local e no projeto de teste: login por senha com usuários sintéticos. */
  readonly VITE_PASSWORD_LOGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
