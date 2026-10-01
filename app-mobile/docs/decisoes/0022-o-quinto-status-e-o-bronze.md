# 0022 — O quinto status, e o bronze que ele pede

Data: 2026-09-30
Situação: aceita

## O que mudou no mundo

Em 26/09/2026 a web ganhou um quinto status, **Dropado** ("comecei e decidi
parar", com a obra continuando à vista), e o rótulo de `comecar` virou
**Fila** (commit `d4166d7` no `main`). O valor no banco continua `comecar`:
só a palavra da tela mudou.

Produção, medida em 30/09 pelo catálogo do Postgres:

```
obras_status_check   CHECK (status = ANY (ARRAY['lendo','comecar','finalizado','em_pausa','dropado']))
convalidated         true
obras com dropado    0
```

O app nativo conhecia quatro status, e nenhum teste acusava. Os motivos
foram três, e cada um é um defeito de mecanismo, não de dado:

1. **O branch do app nunca tinha recebido o `main`** depois de 10/09. Os
   vetores eram gerados contra a web daquele dia.
2. **O oráculo SQL lia os arquivos em ordem alfabética**, e a última
   definição de uma restrição vencia. `status-em-pausa.sql` (histórico, quatro
   status) vem depois de `status-dropado.sql` no alfabeto e apagava a regra
   nova. Agora ele lê na ordem do `instalacao/ordem.txt`, que é a ordem em que
   o banco recebe os arquivos.
3. **O rótulo que o card desenha vem de `tokens.status`**, e não do
   `STATUS` de `nucleo/tipos.ts` que o vetor confere. Atualizar só o segundo
   deixaria tudo verde e a tela dizendo "Começar". O `tipos.test.ts` agora
   exige que as duas listas sejam a mesma, na mesma ordem, com o mesmo
   rótulo.

## A decisão: um token `bronze`, e não o `medalha3`

A web pinta o Dropado com `--medalha-3`. O app não pode usar o nome
`medalha3` para isso: o ADR 0002 o põe na família do dourado, em
`SOMENTE_PREENCHIMENTO`, e o teste de contraste proíbe cor de status nessa
lista — com razão, porque status aparece como texto.

Mas o valor da web passa, e com folga. Medido com a fórmula da WCAG:

| par | claro | escuro |
|---|---|---|
| bronze como texto sobre o papel | 4.98 | 7.84 |
| `sobreStatus` sobre o bronze | 4.98 | 7.84 |

Melhor que o vermelho (4.52) e o verde (4.53) no claro.

Então o bronze entra como **cor própria**, com os mesmos valores da web
(`#9C5B2E` / `#E0995F`), e o `medalha3` continua só preenchimento. Dois
nomes para o mesmo valor, de propósito: a medalha pode ser reajustada pela
estética sem que um status que precisa ser lido reprove em silêncio. O que
protege o bronze é o teste de contraste, que agora mede as cinco cores de
status; o `medalha3` não é medido como texto, e não precisa ser.

A ordem é a da web: Lendo, Fila, Em pausa, **Dropado**, Finalizado.

## A consequência que ainda não estava paga

*Paga em 01/10/2026 — ver ADR 0023: status desconhecido é lido como "lendo",
aparece na aba Lendo e o valor cru é preservado.*

`tokensDeStatus[obra.status].cor` quebra a tela com um status que o app não
conhece. Hoje isso não acontece: o app **não baixa obras**, só sobe, então
todo status local foi escrito por ele mesmo. No dia em que baixar (o
fechamento do Passo 7), um status de uma web mais nova chegará antes da
versão do app que o conhece.

A web não tem uma resposta só: `atividadeDe` faz o status estranho cair em
"está lendo", e `statusLabel` mostra o valor cru (`lib/helpers.js`). O porte
precisa escolher uma — e o card precisa de uma cor para o que não conhece —
com teste, **antes** da primeira linha baixada.
