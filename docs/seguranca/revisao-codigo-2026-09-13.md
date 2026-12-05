# Revisão técnica do Estanty — 13/09/2026

Base: `8ccab5eb80f86edde2ba414ae63e87e7274b0555` (`main`, após o PR #284).

Revisão do código ativo, com correções de comportamento, proteção dos dados locais e redução de trabalho desnecessário. Componentes visuais de produção, CSS, HTML, imagens, fontes, dependências e `legacy/` não foram alterados. Não há migração SQL nesta entrega.

## Problemas corrigidos

| Área | Problema observado | Correção |
|---|---|---|
| Restauração de sessão | `getSession()` podia responder depois de um login/logout e substituir a sessão mais recente; rejeição deixava o carregamento preso. | Eventos de autenticação têm precedência; respostas após desmontagem são descartadas; falhas liberam o carregamento. |
| Fila offline | Trocar de conta enquanto o envio esperava um Web Lock ou uma requisição permitia continuar o lote com a sessão nova e confirmar operações na fila errada. | Cada envio captura conta e versão da sessão; interrompe as próximas operações na troca e confirma apenas na fila de origem. |
| Falhas de rede tardias | Uma gravação ou registro de leitura que falhava depois da troca de conta entrava na fila da conta nova. | A recuperação preserva explicitamente o dono original, sem atualizar avisos da sessão seguinte. |
| Capítulos agrupados | O timer de 450 ms podia disparar depois de a sessão mudar, levando progresso e histórico para a conta errada. | A troca de sessão guarda os capítulos e o histórico pendentes na fila antiga antes de limpar o estado. |
| Saída da conta | O contador da tela podia estar desatualizado em relação a uma fila gravada por outra aba; a saída apagava essas pendências. | A saída também consulta a fila real e descarrega o agrupamento de capítulos antes de decidir se pode prosseguir. |
| Coleções | Duas publicações simultâneas partiam da mesma lista antiga; a última resposta removia da memória a coleção salva primeiro. Respostas antigas também atingiam outra conta. | A aplicação da resposta usa a lista atual e verifica a sessão em leitura, gravação, remoção e liberação da trava. |
| Meta, carga, histórico e capas | Respostas antigas podiam alterar meta/carregamento/progresso da sessão seguinte. Consultas adiadas de histórico podiam começar com outra sessão. | Guardas de conta nos resultados, erros, finalizações e tarefas adiadas; busca de capas interrompida na troca. |
| Anotação privada | Reverter uma gravação recusada substituía a obra pela linha de `obras`, que não contém a anotação de `obras_notas`. | A reversão preserva a anotação local ao restaurar os campos da obra. |
| Exportação completa | A exportação fazia uma única consulta por tabela e podia truncar registros no teto da API, mesmo anunciando arquivo completo. | Paginação em blocos de até 500, ordenação pelas chaves das tabelas e manutenção dos filtros em todas as páginas. Erro posterior continua sinalizando arquivo incompleto. |
| Corpos HTTP das buscas | O limite de 4.096 bytes era conferido após materializar o corpo inteiro; `string.length` contava caracteres, não bytes. | Leitura incremental com contagem de bytes, cancelamento ao exceder o limite e decodificação correta de UTF-8 entre blocos. |
| Teste do diário | A massa de teste usava meia-noite UTC e esperava a mesma data em qualquer fuso. | Datas da massa construídas no horário local; comportamento do componente preservado e verificado em UTC e São Paulo. |

Os testes de regressão usam promessas controladas para reproduzir as respostas fora de ordem, fila de duas contas, exportação de 1.205 obras com limites de resposta de 1.000 e 100, falha em página posterior e corpo HTTP multibyte. As falhas foram observadas antes das correções correspondentes.

## Validação

Suíte completa com cobertura: **5.217 testes aprovados e 2 ignorados**, em **407 arquivos**, sem falhas. Foram acrescentados 28 testes de regressão. Cobertura: 88,09% de instruções, 82,95% de ramificações, 86,01% de funções e 89,62% de linhas.

- Base anterior às mudanças: 5.188 testes aprovados, 1 falha de fuso no diário e 2 testes ignorados.
- ESLint: nenhum erro; permanecem os 9 avisos anteriores.
- Verificação de tipos e formatação do app: aprovadas.
- Build de produção: aprovado.
- Orçamento: 323,4 kB gzip para teto de 324,2 kB, sem aumentar o teto.
- Auditoria das dependências de produção: nenhuma vulnerabilidade reportada por `npm audit --omit=dev --audit-level=high`.
- Diário e utilitários de datas: 12 testes aprovados em UTC e os mesmos 12 em `America/Sao_Paulo`.
- Verificação do diff: arquivos visuais de produção e `legacy/` preservados.

## Publicação e limites da revisão

As mudanças de `app-react/` seguem o build habitual do Cloudflare após o merge. A mudança do helper `porteiro.ts` precisa de republicação das funções que o utilizam: `buscar-tmdb`, `buscar-mangadex`, `buscar-mangaupdates` e `buscar-trakt`. O fluxo atual de publicação das funções é manual e não oferece `buscar-trakt` entre suas opções. Não há SQL a executar por causa destas correções.

Esta revisão não alterou o banco nem publicou funções. Os contratos com o Supabase foram verificados no código, no esquema versionado, nos tipos e com testes que simulam as respostas. Não houve validação autenticada de ponta a ponta em produção, teste de carga ou confirmação das políticas efetivamente aplicadas no banco. O resultado não constitui garantia de ausência de outros bugs.

A exportação paginada lê o estado disponível em cada consulta; não é um snapshot transacional de todas as tabelas. A proteção de troca de conta não cancela retroativamente uma requisição que já chegou ao servidor: ela interrompe as seguintes e isola o tratamento da resposta.

Referência para o tratamento incremental dos corpos HTTP: [Streams API — MDN](https://developer.mozilla.org/en-US/docs/Web/API/Streams_API/Using_readable_streams). O contrato de `range(from, to)` foi conferido também no código da versão instalada de `@supabase/postgrest-js`.
