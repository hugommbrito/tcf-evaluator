/**
 * Textos sintéticos em francês para os casos pedagógicos (COR-06 a COR-08). Escritos para o produto,
 * sem relação com enunciados ou exemplos oficiais da FEI. `cut` produz exatamente N palavras pela
 * convenção da metodologia (para os casos de limite, PED-01 a PED-04).
 */
import { countWords } from "../../packages/assessment/src/count.ts";

export const PARAGRAPHS = [
  "Le week-end dernier, je suis allé au marché de mon quartier avec ma sœur. Nous avons acheté des légumes frais, du fromage et des fruits de saison. Le vendeur nous a expliqué comment préparer une soupe d'hiver très simple.",
  "Depuis septembre, je travaille dans une petite librairie près de la gare. Le matin, il y a peu de clients, alors je range les nouveautés et je prépare les commandes. L'après-midi, je conseille les étudiants qui cherchent des romans.",
  "À mon avis, les transports en commun devraient être gratuits pour les jeunes. Cela permettrait de réduire la pollution et d'aider les familles qui ont peu de moyens. Bien sûr, il faudrait trouver un financement juste et durable.",
  "Ma ville a ouvert une nouvelle bibliothèque l'année dernière. On peut y emprunter des livres, mais aussi des jeux et des instruments de musique. Le samedi, des bénévoles organisent des ateliers d'écriture pour les adultes.",
  "Certaines personnes pensent que le télétravail isole les employés. Je comprends cette inquiétude, mais je crois qu'il offre surtout plus de liberté. Il faut simplement prévoir des rencontres régulières avec l'équipe.",
];

const ALL = PARAGRAPHS.join(" ");
const WORDS = ALL.split(/\s+/u).filter(Boolean);

/** Exatamente `n` palavras a partir da palavra `offset` do banco (repete o banco se precisar). */
export function cut(n: number, offset = 0): string {
  const out: string[] = [];
  for (let i = offset; out.length < n; i++) out.push(WORDS[i % WORDS.length] as string);
  const text = out.join(" ");
  if (countWords(text).words !== n)
    throw new Error(`cut(${n}, ${offset}) gerou contagem diferente`);
  return text;
}
