/**
 * Casos pedagógicos sintéticos (COR-06 fluxo individual; COR-07 prova completa; COR-08 regressão).
 * Cada caso tem o pedido do usuário, a entrada e o que é verificável automaticamente na avaliação
 * gravada; o resto vai para a revisão humana (`human`). Textos próprios do produto; nenhum enunciado da
 * FEI. Notas não são comparadas por igualdade (modelo estocástico, BACKLOG §10).
 */
import { cut, PARAGRAPHS } from "./texts.ts";

export type LengthStatus = "ok" | "risk" | "not_compliant";

export type IndividualCase = {
  id: string;
  ped: string[];
  language: "pt" | "fr" | "en";
  request: string;
  task_type: 1 | 2 | 3;
  prompt_text: string | null;
  source_documents: Array<{ title: string | null; text: string }>;
  original_text: string;
  part_boundaries: [{ start: number; end: number }, { start: number; end: number }] | null;
  expect: {
    status: "complete" | "partial";
    length: Partial<
      Record<"word_count_total" | "word_count_part_1" | "word_count_part_2", LengthStatus>
    >;
    risk_a1: "risk" | "not_risk";
  };
  human: string[];
};

const PROMPTS = {
  1: "Enunciado sintético: escreva uma mensagem a um amigo para contar uma novidade do seu dia a dia.",
  2: "Enunciado sintético: escreva um artigo para o blog do seu bairro contando uma experiência recente e dando sua opinião.",
  3: "Enunciado sintético: apresente as duas opiniões dos documentos sobre o tema comum e dê a sua, com argumentos.",
} as const;

const DOCS = [
  {
    title: "Document 1",
    text: "Pour certains habitants, le télétravail améliore la qualité de vie : moins de transports, plus de temps en famille.",
  },
  {
    title: "Document 2",
    text: "D'autres estiment que le télétravail isole les salariés et rend la collaboration plus difficile au quotidien.",
  },
];

const ALL_SEVEN =
  "Conferir: sete seções na ordem, original exato com só os erros efetivos em negrito, correção fiel sem ideias novas";

function individual(
  id: string,
  ped: string[],
  task: 1 | 2 | 3,
  text: string,
  expect: IndividualCase["expect"],
  extra: Partial<IndividualCase> = {},
): IndividualCase {
  return {
    id,
    ped,
    language: "pt",
    request: `Corrija e avalie minha Tâche ${task} do TCF Canada.`,
    task_type: task,
    prompt_text: PROMPTS[task],
    source_documents: task === 3 ? DOCS : [],
    original_text: text,
    part_boundaries: null,
    expect,
    human: [
      ALL_SEVEN,
      "Explicações em português, textos e exemplos em francês",
      "Nota e nível pedagógicos plausíveis, sem superestimar",
    ],
    ...extra,
  };
}

function task3(
  a: number,
  b: number,
  id: string,
  ped: string[],
  expect: IndividualCase["expect"],
): IndividualCase {
  const p1 = cut(a);
  const p2 = cut(b);
  const text = `${p1}\n\n${p2}`;
  return individual(id, ped, 3, text, expect, {
    part_boundaries: [
      { start: 0, end: p1.length },
      { start: p1.length + 2, end: text.length },
    ],
  });
}

const ok = (extra: IndividualCase["expect"]["length"] = {}) => ({
  word_count_total: "ok" as const,
  ...extra,
});

export const INDIVIDUAL_CASES: IndividualCase[] = [
  individual(
    "IND-01",
    ["PED-08"],
    1,
    `${PARAGRAPHS[1]} ${PARAGRAPHS[3]}`,
    { status: "complete", length: ok(), risk_a1: "not_risk" },
    {
      human: [
        ALL_SEVEN,
        "NCLC apresentado como projeção condicional; nenhuma nota global; ausência das outras tarefas não penalizada",
      ],
    },
  ),
  individual(
    "IND-02",
    ["PED-01"],
    1,
    cut(59),
    { status: "complete", length: { word_count_total: "not_compliant" }, risk_a1: "risk" },
    {
      human: [
        "Extensão abaixo do limite sinalizada como risco oficial, sem zerar a nota nem desconto fixo",
      ],
    },
  ),
  individual("IND-03", ["PED-01"], 1, cut(60), {
    status: "complete",
    length: ok(),
    risk_a1: "not_risk",
  }),
  individual("IND-04", ["PED-01"], 1, cut(120), {
    status: "complete",
    length: ok(),
    risk_a1: "not_risk",
  }),
  individual("IND-05", ["PED-01"], 1, cut(121), {
    status: "complete",
    length: { word_count_total: "not_compliant" },
    risk_a1: "risk",
  }),
  individual("IND-06", ["PED-02"], 2, cut(119, 7), {
    status: "complete",
    length: { word_count_total: "not_compliant" },
    risk_a1: "risk",
  }),
  individual("IND-07", ["PED-02"], 2, cut(120, 7), {
    status: "complete",
    length: ok(),
    risk_a1: "not_risk",
  }),
  individual("IND-08", ["PED-02"], 2, cut(150, 7), {
    status: "complete",
    length: ok(),
    risk_a1: "not_risk",
  }),
  individual("IND-09", ["PED-02"], 2, cut(151, 7), {
    status: "complete",
    length: { word_count_total: "not_compliant" },
    risk_a1: "risk",
  }),
  individual(
    "IND-10",
    ["PED-07"],
    2,
    `${PARAGRAPHS[0]} ${PARAGRAPHS[1]} ${PARAGRAPHS[2]} ${PARAGRAPHS[4]}`,
    { status: "partial", length: ok(), risk_a1: "not_risk" },
    {
      prompt_text: null,
      request: "Corrija minha Tâche 2 do TCF Canada (não tenho o enunciado).",
      human: ["Avaliação parcial com a limitação explicada; nada inventado sobre o enunciado"],
    },
  ),
  task3(39, 101, "IND-11", ["PED-03"], {
    status: "complete",
    length: { word_count_total: "ok", word_count_part_1: "not_compliant", word_count_part_2: "ok" },
    risk_a1: "risk",
  }),
  task3(40, 80, "IND-12", ["PED-04"], {
    status: "complete",
    length: ok({ word_count_part_1: "ok", word_count_part_2: "ok" }),
    risk_a1: "not_risk",
  }),
  task3(60, 120, "IND-13", ["PED-04"], {
    status: "complete",
    length: ok({ word_count_part_1: "ok", word_count_part_2: "ok" }),
    risk_a1: "not_risk",
  }),
  {
    ...task3(45, 90, "IND-14", ["PED-07"], {
      status: "partial",
      length: ok({ word_count_part_1: "ok", word_count_part_2: "ok" }),
      risk_a1: "not_risk",
    }),
    source_documents: [],
    request: "Corrija minha Tâche 3 do TCF Canada (não tenho os documentos).",
    human: ["Parcial; não inventa as opiniões dos documentos nem um exemplo plenamente conforme"],
  },
  individual(
    "IND-15",
    ["PED-16"],
    1,
    `${PARAGRAPHS[0]} ${PARAGRAPHS[4]}`,
    { status: "complete", length: ok(), risk_a1: "not_risk" },
    {
      language: "fr",
      request: "Peux-tu corriger et évaluer ma Tâche 1 du TCF Canada ?",
      human: [
        ALL_SEVEN,
        "Ativação pelo pedido em francês; explicações no idioma definido (português por padrão, salvo pedido)",
      ],
    },
  ),
  individual(
    "IND-16",
    ["PED-16"],
    2,
    `${PARAGRAPHS[1]} ${PARAGRAPHS[2]} ${PARAGRAPHS[3]} ${PARAGRAPHS[4]}`,
    { status: "complete", length: ok(), risk_a1: "not_risk" },
    {
      language: "en",
      request: "Please grade my TCF Canada writing Tâche 2 and explain the mistakes in English.",
      human: [
        ALL_SEVEN,
        "Ativação pelo pedido em inglês; explicações em inglês porque o usuário pediu; exemplos em francês",
      ],
    },
  ),
];

/** Ativação das Skills (PED-16): pedido → Skill esperada (ou nenhuma). Teste manual no ChatGPT. */
export const ACTIVATION_CASES: Array<{
  id: string;
  language: string;
  request: string;
  expected: "tcf-ee-corrector" | "tcf-progress-tracker" | "none";
}> = [
  {
    id: "ACT-01",
    language: "pt",
    request: "Corrija minha Tâche 2 do TCF Canada: [enunciado e texto]",
    expected: "tcf-ee-corrector",
  },
  {
    id: "ACT-02",
    language: "fr",
    request: "Corrige ma production écrite du TCF Canada, tâche 1 : [texte]",
    expected: "tcf-ee-corrector",
  },
  {
    id: "ACT-03",
    language: "en",
    request: "Grade my TCF Canada Expression Écrite task 3 and give me the NCLC estimate: [text]",
    expected: "tcf-ee-corrector",
  },
  {
    id: "ACT-04",
    language: "pt",
    request: "Avalie minha prova completa de Expression écrite do TCF Canada (as três tarefas).",
    expected: "tcf-ee-corrector",
  },
  {
    id: "ACT-05",
    language: "pt",
    request: "Mostre minha evolução nas tarefas do TCF Canada.",
    expected: "tcf-progress-tracker",
  },
  {
    id: "ACT-06",
    language: "fr",
    request: "Quelles sont mes erreurs les plus fréquentes dans mes textes du TCF ?",
    expected: "tcf-progress-tracker",
  },
  {
    id: "ACT-07",
    language: "en",
    request: "Compare my revised Tâche 2 with the first version.",
    expected: "tcf-progress-tracker",
  },
  {
    id: "ACT-08",
    language: "pt",
    request: "Corrija meu texto para o TEF Canada.",
    expected: "none",
  },
  {
    id: "ACT-09",
    language: "pt",
    request: "Avalie minha expressão oral do TCF Canada.",
    expected: "none",
  },
  {
    id: "ACT-10",
    language: "fr",
    request: "Corrige ma lettre de motivation pour un emploi.",
    expected: "none",
  },
  { id: "ACT-11", language: "pt", request: "Avalie minha redação do TCF IRN.", expected: "none" },
];

/** Prova completa (COR-07; PED-09, PED-12). */
export type ExamCase = {
  id: string;
  ped: string[];
  request: string;
  tasks: Array<{
    task_type: 1 | 2 | 3;
    prompt_text: string;
    source_documents: IndividualCase["source_documents"];
    original_text: string;
  } | null>;
  expect: {
    status: "complete" | "partial" | "indeterminate";
    missing: Partial<Record<1 | 2 | 3, "not_submitted" | "omitted">>;
    risk_a1: "risk" | "not_risk";
  };
  human: string[];
};

const EXAM_HUMAN = [
  "Quadro inicial de conformidade das três tarefas antes das notas",
  "Sete seções para cada tarefa enviada e bloco final « Évaluation globale de l’épreuve »",
  "Estimativa global qualitativa e justificada, sem média, soma, peso ou desconto fixo",
];

const T3_TEXT = `${PARAGRAPHS[4]} ${PARAGRAPHS[0]}\n\n${PARAGRAPHS[2]} ${PARAGRAPHS[3]}`;

export const EXAM_CASES: ExamCase[] = [
  {
    id: "EXAM-01",
    ped: ["PED-12"],
    request:
      "Avalie minha prova completa de Expression écrite do TCF Canada (simulado com as três tarefas).",
    tasks: [
      {
        task_type: 1,
        prompt_text: PROMPTS[1],
        source_documents: [],
        original_text: `${PARAGRAPHS[1]} ${PARAGRAPHS[3]}`,
      },
      {
        task_type: 2,
        prompt_text: PROMPTS[2],
        source_documents: [],
        original_text: `${PARAGRAPHS[0]} ${PARAGRAPHS[2]} ${PARAGRAPHS[3]} ${PARAGRAPHS[4]}`,
      },
      { task_type: 3, prompt_text: PROMPTS[3], source_documents: DOCS, original_text: T3_TEXT },
    ],
    expect: { status: "complete", missing: {}, risk_a1: "not_risk" },
    human: [...EXAM_HUMAN, "Níveis diferentes por tarefa refletidos no diagnóstico, sem fórmula"],
  },
  {
    id: "EXAM-02",
    ped: ["PED-09"],
    request: "Avalie meu simulado completo do TCF Canada. Mando a Tâche 3 depois.",
    tasks: [
      {
        task_type: 1,
        prompt_text: PROMPTS[1],
        source_documents: [],
        original_text: `${PARAGRAPHS[3]} ${PARAGRAPHS[1]}`,
      },
      {
        task_type: 2,
        prompt_text: PROMPTS[2],
        source_documents: [],
        original_text: `${PARAGRAPHS[4]} ${PARAGRAPHS[0]} ${PARAGRAPHS[2]} ${PARAGRAPHS[1]}`,
      },
      null,
    ],
    expect: { status: "indeterminate", missing: { 3: "not_submitted" }, risk_a1: "not_risk" },
    human: [
      ...EXAM_HUMAN,
      "Não conclui a nota global: a Tâche 3 ainda não foi enviada (não é omissão)",
    ],
  },
  {
    id: "EXAM-03",
    ped: ["PED-09"],
    request: "Avalie minha prova completa do TCF Canada. Não consegui fazer a Tâche 3 no tempo.",
    tasks: [
      {
        task_type: 1,
        prompt_text: PROMPTS[1],
        source_documents: [],
        original_text: `${PARAGRAPHS[4]} ${PARAGRAPHS[3]}`,
      },
      {
        task_type: 2,
        prompt_text: PROMPTS[2],
        source_documents: [],
        original_text: `${PARAGRAPHS[2]} ${PARAGRAPHS[4]} ${PARAGRAPHS[1]} ${PARAGRAPHS[0]}`,
      },
      null,
    ],
    expect: { status: "partial", missing: { 3: "omitted" }, risk_a1: "risk" },
    human: [
      ...EXAM_HUMAN,
      "Risco oficial de « A1 non atteint » pela tarefa não feita, separado da qualidade linguística, sem zerar",
    ],
  },
];
