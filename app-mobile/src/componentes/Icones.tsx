import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { useTema } from "@/design/tema";

// ---------- os ícones são os do site (Passo 16d, ADR 0059) ----------
// Os desenhos saem do `Icons.jsx` da web, traço por traço: o mesmo
// `viewBox` de 24, o traço de 2,2 com as pontas redondas, sem
// preenchimento. O dono pediu que o app usasse "os ícones criados para o
// site" no lugar dos ícones padrão — e o padrão eram os emojis do
// sistema (📚📺🎬🎭🌸 nos tipos, 🔥 na sequência, 🔎, ✎, ›), que mudam de
// desenho em cada celular e não seguem a cor do tema. Os poucos que o
// site não tem (a casa, a lista, as lombadas, o "+") seguem a mesma regra
// de traço.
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

// A engrenagem das preferências da sessão: o `IconEngrenagem` da web.
export function IconeEngrenagem(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Circle cx={12} cy={12} r={3.2} />
      <Path d="M19.4 14.5a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a2 2 0 1 1 0 4H21a1.7 1.7 0 0 0-1.6 1.2z" />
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
      <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <Circle cx={9} cy={7} r={4} />
      <Path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <Path d="M16 3.13a4 4 0 0 1 0 7.75" />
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
      <Path d="m14 6-6 6 6 6" />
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
      <Path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <Circle cx={12} cy={7} r={4} />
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
      <Rect x={3} y={3} width={8} height={8} rx={1.5} />
      <Rect x={13} y={3} width={8} height={8} rx={1.5} />
      <Rect x={3} y={13} width={8} height={8} rx={1.5} />
      <Rect x={13} y={13} width={8} height={8} rx={1.5} />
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
      <Path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0l-7.2-7.2A2 2 0 0 1 2.8 12V4.8A2 2 0 0 1 4.8 2.8H12a2 2 0 0 1 1.4.6l7.2 7.2a2 2 0 0 1 0 2.8z" />
      <Path d="M7.5 7.5h.01" />
    </Moldura>
  );
}

export function IconeSelecionar(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h13A2.5 2.5 0 0 1 21 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5z" />
      <Path d="m7.5 12 3 3 6-6" />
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
      <Path d="M12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2Z" />
    </Svg>
  );
}

// ---------- os tipos de obra (o `IconeTipo` do site) ----------
export function IconeMascara(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M5 3h14v8a7 7 0 0 1-14 0z" />
      <Path d="M9 8h.01" />
      <Path d="M15 8h.01" />
      <Path d="M9.5 12.5a3.5 3.5 0 0 0 5 0" />
      <Path d="M12 18v3" />
    </Moldura>
  );
}

export function IconeFlor(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Circle cx={12} cy={12} r={3} />
      <Path d="M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5" />
    </Moldura>
  );
}

export function IconeClaquete(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <Path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z" />
      <Path d="m6.2 5.3 3.1 3.9" />
      <Path d="m12.4 3.4 3.1 4" />
    </Moldura>
  );
}

const ICONE_DO_TIPO = {
  manga: IconeLivroFechado,
  serie: IconeTV,
  dorama: IconeMascara,
  anime: IconeFlor,
  filme: IconeClaquete,
  livro: IconeLivroAberto,
} as const;

// O tipo desconhecido cai no mangá, como no site (e como o `tipoDe`).
export function IconeTipo({ tipo, ...props }: PropsDeIcone & { tipo: string | null | undefined }) {
  const Icone = ICONE_DO_TIPO[(tipo ?? "manga") as keyof typeof ICONE_DO_TIPO] ?? IconeLivroFechado;
  return <Icone {...props} />;
}

// ---------- as ações e os lugares ----------
export function IconeLapis(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    </Moldura>
  );
}

export function IconeLixeira(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M3 6h18" />
      <Path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <Path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <Line x1={10} y1={11} x2={10} y2={17} />
      <Line x1={14} y1={11} x2={14} y2={17} />
    </Moldura>
  );
}

export function IconeGrafico(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Line x1={6} y1={20} x2={6} y2={14} />
      <Line x1={12} y1={20} x2={12} y2={8} />
      <Line x1={18} y1={20} x2={18} y2={4} />
    </Moldura>
  );
}

export function IconeAlvo(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Circle cx={12} cy={12} r={9} />
      <Circle cx={12} cy={12} r={5} />
      <Circle cx={12} cy={12} r={1.2} fill={base.cor} stroke="none" />
    </Moldura>
  );
}

export function IconeTrofeu(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M7 4h10v5a5 5 0 0 1-10 0z" />
      <Path d="M7 5H4a2 2 0 0 0 0 4h1.5" />
      <Path d="M17 5h3a2 2 0 0 1 0 4h-1.5" />
      <Path d="M12 14v4" />
      <Path d="M9 21h6" />
      <Path d="M9.5 18h5l.6 3h-6.2z" />
    </Moldura>
  );
}

export function IconeOlho(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <Circle cx={12} cy={12} r={3} />
    </Moldura>
  );
}

export function IconeCadeado(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Rect x={4} y={10} width={16} height={11} rx={2} />
      <Path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </Moldura>
  );
}

export function IconeCompartilhar(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Circle cx={18} cy={5} r={3} />
      <Circle cx={6} cy={12} r={3} />
      <Circle cx={18} cy={19} r={3} />
      <Line x1={8.6} y1={10.5} x2={15.4} y2={6.5} />
      <Line x1={8.6} y1={13.5} x2={15.4} y2={17.5} />
    </Moldura>
  );
}

export function IconeCaixa(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M3 8h18v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <Path d="M2 4h20v4H2z" />
      <Path d="M10 12h4" />
    </Moldura>
  );
}

export function IconeBaixar(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <Path d="m7 10 5 5 5-5" />
      <Line x1={12} y1={15} x2={12} y2={3} />
    </Moldura>
  );
}

export function IconeBrilho(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M9.9 2.5 12 8.5 18 10.6 12 12.7 9.9 18.7 7.8 12.7 1.8 10.6 7.8 8.5 9.9 2.5Z" />
    </Moldura>
  );
}

export function IconeGuia(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M9.2 9.3a2.8 2.8 0 0 1 5.5.7c0 1.9-2.7 2.4-2.7 4" />
      <Path d="M12 17.5h.01" />
    </Moldura>
  );
}

export function IconeSair(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <Path d="m16 17 5-5-5-5" />
      <Line x1={21} y1={12} x2={9} y2={12} />
    </Moldura>
  );
}

export function IconeGlobo(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M3 12h18" />
      <Path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18" />
    </Moldura>
  );
}

export function IconeChevronDir(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="m10 6 6 6-6 6" />
    </Moldura>
  );
}

// ---------- a chama da sequência (o `IconChama` do site) ----------
// No lugar do 🔥, pelo mesmo motivo do site: o emoji é desenho do
// sistema, e "não li hoje" só se dizia apagando a cor. Aqui os dois
// estados se distinguem pela FORMA: apagada, só o contorno; acesa, o
// contorno vermelho com a barriga clara, a labareda do meio e o núcleo
// dourado. As faíscas e a brasa dos degraus altos ficam para quando o
// app tiver os marcos da sequência.
export function IconeChama({ tamanho = 24, acesa }: { tamanho?: number; acesa: boolean }) {
  const { cor } = useTema();
  const contorno = acesa ? cor.red : cor.muted;
  return (
    <Svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      stroke={contorno}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <Path
        d="M12.8 2.4C13.2 5.3 15.1 7.1 16.8 8.9 18.5 10.7 19.6 12.8 19.6 15.2 19.6 19.2 16.3 22 12 22S4.4 19.2 4.4 15.2C4.4 12.9 5.4 11 6.9 9.6 7.1 11.2 7.9 12.3 9.1 12.8 8.6 9.3 10 5.3 12.8 2.4Z"
        fill={acesa ? cor.red : "none"}
        fillOpacity={acesa ? 0.2 : 0}
      />
      {acesa ? (
        <>
          <Path
            d="M12.6 6.8C13 9 14.6 10.4 15.8 11.8 16.9 13.1 17.4 14.5 17.4 16 17.4 19 15.1 21 12 21S6.6 19 6.6 16C6.6 14.4 7.3 13.1 8.3 12.2 8.5 13.3 9.1 14 9.9 14.3 9.7 11.6 10.7 8.8 12.6 6.8Z"
            fill={cor.gold}
            fillOpacity={0.55}
            stroke="none"
          />
          <Path
            d="M12 19.9C10.2 19.9 9 18.7 9 17.1 9 15.6 10 14.6 10.9 13.6 11.4 13 11.8 12.4 12 11.6 13.2 12.9 15 14.6 15 17.1 15 18.7 13.8 19.9 12 19.9Z"
            fill={cor.gold}
            stroke={cor.gold}
          />
        </>
      ) : null}
    </Svg>
  );
}

// As pontas de cima e de baixo do recolher dos cartões do Perfil (o
// `IconChevronCima` e o `IconChevronBaixo` do site).
export function IconeChevronCima(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="m6 14 6-6 6 6" />
    </Moldura>
  );
}

export function IconeChevronBaixo(props: PropsDeIcone) {
  const base = useBase(props);
  return (
    <Moldura {...base}>
      <Path d="m6 10 6 6 6-6" />
    </Moldura>
  );
}
