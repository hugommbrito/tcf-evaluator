/**
 * Página da conta (BE-05): consentimentos (conceder e revogar, cada finalidade independente), meta e
 * data da prova. Exportação e exclusão entram no BE-08; o portal do histórico, no E3.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyPlan, getProfile } from "./api.ts";
import { el, render, showError } from "./dom.ts";
import { onboardingFields } from "./forms.ts";
import { planOnboarding } from "./policy.ts";

export async function renderAccount(supabase: SupabaseClient, email: string): Promise<void> {
  const profile = await getProfile(supabase);
  if (!profile.ok) {
    showError("Não foi possível carregar sua conta", profile.error.message);
    return;
  }
  const fields = onboardingFields(profile.data);
  const save = el("button", {
    type: "button",
    className: "primary",
    textContent: "Salvar escolhas",
  });
  const status = el("p", { role: "status" });

  save.addEventListener("click", async () => {
    save.disabled = true;
    status.textContent = "Salvando…";
    const plan = planOnboarding(profile.data, fields.read());
    if (plan.consents.length === 0 && plan.profilePatch === null) {
      status.textContent = "Nada mudou.";
      save.disabled = false;
      return;
    }
    const result = await applyPlan(supabase, plan);
    if (!result.ok) {
      status.textContent = `Não foi salvo: ${result.error.message}`;
      save.disabled = false;
      return;
    }
    await renderAccount(supabase, email);
  });

  const logout = el("button", { type: "button", textContent: "Sair" });
  logout.addEventListener("click", async () => {
    await supabase.auth.signOut();
    window.location.assign("/");
  });

  render(
    el("h1", { textContent: "Sua conta" }),
    el("p", {}, [`Conectado como ${email}. `, logout]),
    fields.node,
    el("div", { className: "actions" }, [save]),
    status,
  );
}
