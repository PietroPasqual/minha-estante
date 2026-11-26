# 0007 — Os vetores da fila são gerados, não transcritos

Data: 2026-09-11
Estado: aceita
Contexto do passo: Passo 7 — offline e sincronização
Depende de: decisão 6 do Passo 1 (portar em TypeScript em vez de workspace)

## O risco que a decisão 6 assumiu

Portar é mais barato que criar um pacote comum — o workspace mexeria no
build de um app em produção com 2,2 kB de folga e um deploy que funciona.
O preço é a **deriva**: duas cópias da mesma regra, e uma mudança que entra
só numa delas.

A deriva não aparece como erro. Aparece meses depois, como "no celular o
capítulo não sobe" — e ninguém liga isso a um `if` que mudou na web.

## O que não resolve

Escrever os casos de teste à mão nos dois lados. Um vetor transcrito nasce
com o erro de quem transcreveu, e daí em diante os dois lados concordam com
uma regra que não é a que a web executa. É pior que não ter vetor: dá
confiança sem dar verificação.

## A decisão

O arquivo `src/nucleo/vetores/fila.json` é **gerado** a partir de
`app-react/src/lib/fila.js`, importando as funções puras e registrando o
que elas devolvem. Ele nasce verdadeiro por construção.

```
node gerar.mjs  ->  { classes: [{ erro, classe, duplicata }], backoff: [...] }
```

Dois testes leem o mesmo arquivo, e a deriva de qualquer lado fica vermelha:

| lado | arquivo | falha quando |
|---|---|---|
| web | `app-react/src/lib/fila-vetores.test.js` | a web muda e o vetor não |
| nativo | `app-mobile/src/testes/fila-regras.test.ts` | o porte muda e o vetor não |

**Conferido nos dois sentidos**, e não por leitura: troquei `23503` de
`fk` para `validacao` em cada implementação, uma de cada vez. A web
reprovou em "a classificação de chave estrangeira continua a mesma"; o
porte reprovou em dois casos.

## O que o vetor não alcança

As constantes do backoff (`TENTATIVAS_MAX`, `ESPERA_BASE`, `ESPERA_TETO`)
são internas ao `fila.js` e não dá para importá-las. O vetor carrega os
números, e o teste da web confere que o **comportamento** bate com eles —
mais uma conferência de que o cabeçalho do arquivo ainda declara os mesmos
valores. Sem isso o vetor viraria ficção: três números num JSON que ninguém
compara com o código que eles dizem descrever.

## Quando um dos dois falhar

Se a mudança foi deliberada na web, **regenere o vetor e faça o porte
acompanhar, no mesmo commit**. Se não foi, o vetor acabou de pegar uma
regressão em produção.
