// Só este arquivo importa o conjunto de features da Motion, e só por
// `import()` dinâmico (ver LazyMotion em main.jsx). Isso é o que permite
// ao Rollup pôr esses ~48 kB num pedaço à parte, buscado DEPOIS da
// primeira pintura, em vez de no caminho crítico.
//
// É `domMax` e não `domAnimation` porque o app usa as duas features que
// só existem no conjunto completo: `layout` (a grade da Estante) e
// `drag` (arrastar o modal para baixo para fechar, no celular).
export { domMax as default } from "motion/react";
