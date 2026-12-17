/**
 * Portal alternativo (TRK-08; FR-18): o mesmo painel do widget (packages/ui), com a sessão própria e as
 * ações de exclusão com confirmação. Sem IA própria: o portal só mostra, compara, importa e exclui.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { Dashboard } from "@tcf/ui";
import "@tcf/ui/styles.css";
import { createRoot } from "react-dom/client";
import { portalSource } from "./portal-source.ts";

export function mountPortal(container: HTMLElement, supabase: SupabaseClient): () => void {
  const source = portalSource(supabase);
  const root = createRoot(container);
  root.render(
    <Dashboard
      source={source}
      chartWidth={Math.min(720, window.innerWidth - 48)}
      deleteHandlers={{
        onDeleteAssessment: source.onDeleteAssessment,
        onDeleteProduction: source.onDeleteProduction,
      }}
    />,
  );
  return () => root.unmount();
}
