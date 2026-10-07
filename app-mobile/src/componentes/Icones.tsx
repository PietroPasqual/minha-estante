import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { useTema } from "@/design/tema";

export type PropsDeIcone = {
  tamanho?: number;
  cor?: string;
};

type PropsInternas = { tamanho: number; cor: string };

function useBase({ tamanho = 24, cor }: PropsDeIcone): PropsInternas {
  const { cor: paleta } = useTema();
  return { tamanho, cor: cor ?? paleta.ink };
}

const TRACO = {
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  fill: "none",
} as const;

function Moldura({ tamanho, cor, children }: PropsInternas & { children: React.ReactNode }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24" stroke={cor} {...TRACO}>
      {children}
    </Svg>
  );
}

export function IconeLivroFechado(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <Path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </Moldura>
  );
}

export function IconeLivroAberto(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <Path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </Moldura>
  );
}

export function IconeRelogio(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </Moldura>
  );
}

export function IconeBusca(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Circle cx={11} cy={11} r={7} />
      <Line x1={21} y1={21} x2={16.65} y2={16.65} />
    </Moldura>
  );
}

export function IconePessoas(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <Circle cx={9} cy={7} r={4} />
      <Path d="M22 20v-2a4 4 0 0 0-3-3.87" />
    </Moldura>
  );
}

export function IconeTV(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Rect x={2} y={7} width={20} height={14} rx={2} />
      <Path d="m17 2-5 5-5-5" />
    </Moldura>
  );
}

export function IconePasta(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2.5h7A1.5 1.5 0 0 1 19 10v7.5A1.5 1.5 0 0 1 17.5 19h-13A1.5 1.5 0 0 1 3 17.5z" />
    </Moldura>
  );
}

// ---------- o topo das telas (Passo 16a, ADR 0056) ----------
export function IconeVoltar(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M15 18l-6-6 6-6" />
    </Moldura>
  );
}

export function IconeCasa(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M3 10.5L12 3l9 7.5" />
      <Path d="M5 9.5V21h14V9.5" />
      <Path d="M10 21v-6h4v6" />
    </Moldura>
  );
}

export function IconePessoa(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
    </Moldura>
  );
}

// ---------- a barra da Estante (Passo 16b, ADR 0057) ----------
export function IconeLista(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Line x1={8} y1={6} x2={21} y2={6} />
      <Line x1={8} y1={12} x2={21} y2={12} />
      <Line x1={8} y1={18} x2={21} y2={18} />
      <Line x1={3} y1={6} x2={3.01} y2={6} />
      <Line x1={3} y1={12} x2={3.01} y2={12} />
      <Line x1={3} y1={18} x2={3.01} y2={18} />
    </Moldura>
  );
}

export function IconeGrade(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Rect x={3} y={3} width={7} height={7} rx={1.5} />
      <Rect x={14} y={3} width={7} height={7} rx={1.5} />
      <Rect x={3} y={14} width={7} height={7} rx={1.5} />
      <Rect x={14} y={14} width={7} height={7} rx={1.5} />
    </Moldura>
  );
}

export function IconeLombadas(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Rect x={3} y={4} width={4} height={16} rx={1} />
      <Rect x={9} y={4} width={4} height={16} rx={1} />
      <Path d="M15.5 5.2l3.8-1 3.2 14.6-3.8 1z" />
    </Moldura>
  );
}

export function IconeEtiqueta(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
      <Line x1={7.5} y1={7.5} x2={7.51} y2={7.5} />
    </Moldura>
  );
}

export function IconeSelecionar(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Rect x={3} y={3} width={18} height={18} rx={3} />
      <Path d="M8 12.5l2.8 2.8L16.5 9" />
    </Moldura>
  );
}

export function IconeMais(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Line x1={12} y1={5} x2={12} y2={19} />
      <Line x1={5} y1={12} x2={19} y2={12} />
    </Moldura>
  );
}

// ---------- a estrela do favorito ----------
// O dourado é PREENCHIMENTO (ADR 0002): sobre o papel ele tem 1,94:1, e
// sozinho não diria nada a quem enxerga pouco. Por isso o contorno é a
// tinta e o estado não depende só do dourado — apagada, a estrela é um
// traço fino na cor `muted`; acesa, traço cheio na tinta com o miolo
// dourado.
export function IconeEstrela({ tamanho = 24, cheia }: { tamanho?: number; cheia: boolean }) {
  const { cor } = useTema();
  return (
    <Svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      stroke={cheia ? cor.ink : cor.muted}
      strokeWidth={cheia ? 2.2 : 1.6}
      strokeLinejoin="round"
      fill={cheia ? cor.gold : "none"}
    >
      <Path d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.36L12 17.37l-5.7 3 1.09-6.36-4.62-4.5 6.38-.93z" />
    </Svg>
  );
}
