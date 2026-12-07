# 0077 — A marca do anime que o Crunchyroll não nomeou

Data: 2026-12-07
Situação: proposta — a pessoa liga o episódio a um anime uma vez; o resto é palpite que só oferece

## Contexto

O ADR 0076 casa o que toca com a estante pelo nome. O Crunchyroll publica o
título e o id do **episódio**, nunca o anime (às vezes só "Episódio 11"), e
a tela dizia "Ainda não dá para achar na estante". Casar pelo catálogo do
Crunchyroll pede um acesso que o app não tem. O anime, porém, é uma
informação que a pessoa tem e dá em um toque.

## A decisão

**Ligar o episódio a um anime da estante, e guardar a marca.** O cartão do
Crunchyroll sem anime nomeado ganha "Ligar a um anime da estante", com os
animes em andamento primeiro. A marca fica na tabela `marcas` do aparelho
(`assistindo:vinculos:<conta>`, a mesma gaveta das preferências da
Descobrir; apagar a conta leva junto). Nada vai para o servidor.

**Duas coisas ficam guardadas** (`nucleo/vinculos.ts`, puro):

- `porEpisodio`: o id do episódio no streaming → a obra. Reabrir o mesmo
  episódio casa na hora (certeza `marca`). No máximo 200, os mais antigos
  saem primeiro.
- `ultimo`: a última obra ligada por streaming e o episódio em que foi
  ligada. O episódio com o número **seguinte** é `palpite` — quem maratona
  cai nele sem ligar de novo. O palpite só aparece como "Provavelmente: …";
  gravar continua sendo o toque em "Marcar", e "Não é esse anime: escolher
  outro" troca a marca.

**O que a marca nunca faz.** Não vale para filme; não vale para obra que
não é anime nem que saiu da estante; o nome que o app publica manda sobre
ela; sem o número do episódio não há palpite. Marcar o que a marca achou
passa a ser a nova referência do palpite.

**Guardar é confirmado antes de dizer.** A gravação falha alto: a tela só
diz "Marcado" depois de o disco confirmar, e o estado da tela não troca por
um que não ficou guardado. O aviso tem Desfazer, que regrava o estado
anterior inteiro. A leitura nunca quebra a tela: texto que não é JSON,
versão que não é esta ou campo torto viram "nenhuma marca" ou são
descartados um a um.

## Conferido

`assistindo-vinculos.test.ts` prova o ciclo gravar → ler, as leituras
tortas, o limite, o casamento (marca, palpite e o que não vale) e — com o
repositório de verdade no SQLite — que o "Marcar" do anime ligado grava o
capítulo, entra na fila e na meta da semana, finaliza no último episódio e
que o desfazer devolve status, capítulo e datas.

## O que fica para depois

- Casar pelo id do Crunchyroll sem a pessoa ligar: pede o catálogo dele.
- Levar a marca entre aparelhos (hoje só no aparelho onde foi ligada).
