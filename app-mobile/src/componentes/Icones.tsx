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
