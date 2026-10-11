# Integridade do cache compartilhado

## O que muda

`buscas` continua sendo uma pista colaborativa: alguém escolheu uma obra
para aquele termo. Não é uma lista de resultados autenticada pelo provedor.
Ela é usada para contagem/capa (`buscarCapitulos`) e para preencher dados
faltantes na importação (`importService`), não para sugestões. Na importação,
a falta de um resultado deixa a obra entrar sem esse enriquecimento, sem
chamadas externas adicionais.

`busca-cache-com-integridade.sql` mantém as assinaturas das RPCs e acrescenta:

- Na escrita e na leitura, tipo idêntico e termo igual ao título ou a um
  título alternativo normalizado. Prefixos não autorizam um total automático.
- Na leitura, apenas um candidato em todo o catálogo. Um homônimo não pode
  ser resolvido pela ordem dos IDs escolhida por outro cliente.
- No merge, referências antigas inválidas também ficam de fora. A leitura
  protege imediatamente sem apagar as linhas antigas.
- Os mesmos limites de uso, prazo padrão e permissões públicas de antes.
- Normalização privada com NFD, equivalente à do cliente; a função pública
  `normalizar_titulo`, usada em outras áreas, não é alterada.

O custo deliberado é um cache miss para termos parciais, títulos ambíguos e
classificações diferentes. O caminho externo existente continua disponível,
inclusive aliases que o catálogo ainda não conhece. Não se exige um carimbo
novo de verificação retroativa, nem se passa a coletar histórico por pessoa.

Isso contém a associação livre de IDs. Não prova a origem de metadados
históricos nem substitui a verificação do catálogo. Uma cache autoritativa de
consultas exigiria que o servidor pesquisasse o provedor e derivasse os IDs.

## Publicação, em etapas

1. Revisar e testar o SQL em um banco descartável UTF-8. As provas abaixo
   incluem instalação limpa, associação antiga inválida, reexecução e
   normalização comparada ao JavaScript.
2. Medir o plano e a latência de `busca_em_cache` com um catálogo de tamanho
   representativo: a verificação de homônimos consulta todos os candidatos do
   mesmo tipo. O timeout do cliente não cancela a consulta no banco.
3. Com autorização de implantação, aplicar **apenas**
   `busca-cache-com-integridade.sql` no banco existente, depois de
   `limites-de-uso.sql` e `catalogo-com-fronteira.sql` já instalados. O arquivo
   é transacional e idempotente. Não rodar o instalador/prelúdio em produção.
4. Conferir as RPCs e os grants. A assinatura de retorno não muda; versões
   antigas do cliente recebem a filtragem do servidor.
5. Publicar o cliente com os discriminantes `total:integridade-v1` e
   `capa:integridade-v1`. Ele deixa de reutilizar totais do cache local antigo,
   sem limpar estante offline, fila ou sugestões. Clientes antigos ainda
   podem ter uma resposta local anterior por até 24 horas.

Não há Edge Function para publicar. Merge/publicação do aplicativo não
aplica esse SQL automaticamente. Uma prévia ligada ao banco principal
**não** valida a proteção do banco antes da implantação autorizada.

A versão atual de `catalogo-com-fronteira.sql` respeita o marco
`busca_cache_com_integridade`, por isso reaplicá-la não restaura a escrita
antiga. Não reaplicar arquivos históricos, como `busca-cache.sql`, nem uma
cópia anterior desse arquivo: eles representam estados antigos do banco.

Não voltar à implementação permissiva como rollback. Em emergência, a
alternativa segura é desabilitar a leitura compartilhada e usar o fallback
externo, com uma alteração revisada separadamente.

## Provas locais

```sh
DATABASE_URL_TESTE=postgres://... npm run instalacao-limpa
```

Esse comando, a partir de `app-react`, limpa os schemas do **banco de teste**
e executa `provas.sql`, `provas-seguranca.sql`,
`provas-cache-integridade.sql` e `provas-consentimento-autoria.sql`.
As provas de cache usam fixtures próprias e terminam em rollback.

Casos cobertos: mesmo título/tipo diferente, título sem relação, prefixo,
alias com acento/macron, duplicatas e nulos, lista vazia/grande, homônimo fora
da lista enviada, prazo, permissões, limite de 60/h e preservação das linhas
na reaplicação. Os testes de cliente cobrem a invalidação dos dois caches de
contagem antigos e mantêm as provas existentes de fallback, capa, sugestões
e falhas de rede.
