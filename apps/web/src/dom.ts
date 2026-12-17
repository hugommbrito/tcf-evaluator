/** Utilitários de DOM do poc-web. Todo conteúdo vindo de fora entra como texto (nunca innerHTML). */

export type Child = Node | string;

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("#app ausente");
const root: HTMLElement = app;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  children: Child[] = [],
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function render(...children: Child[]): void {
  root.replaceChildren(...children);
}

export function showError(title: string, detail: string): void {
  render(el("h1", { textContent: title }), el("p", { className: "error", textContent: detail }));
}
