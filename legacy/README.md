# legacy/ — o que saiu de circulação

Nada aqui é usado pelo app que está no ar. É código congelado, guardado
para consulta: dá para abrir, ler e comparar, mas ninguém deve corrigir
bug ou adicionar coisa nova nestes arquivos.

## `app-atual/` — a primeira versão (HTML + CSS + JS puro)

Foi o Minha Estante em produção até a migração para React terminar.
Três arquivos, sem build: `index.html`, `style.css` e `app.js`.

Ficou aqui porque é a referência de origem do projeto — quando surgir
"como isso funcionava antes?", a resposta está neste código. O histórico
do git veio junto: `git log --follow legacy/app-atual/app.js` mostra
tudo desde o começo.

**O que está no ar hoje é o `app-react/`.** Veja o README da raiz.

### Se um dia precisar rodar isto

Abra o `index.html` no navegador, ou sirva a pasta:

```bash
cd legacy/app-atual && python3 -m http.server 8000
```

As credenciais do Supabase estão no topo do `app.js` — o mesmo projeto
que o app novo usa. Cuidado: **este código escreve no banco de
produção**. Não é um ambiente de testes.

### Se um dia quiser apagar de vez

O histórico do git guarda tudo; `git rm -r legacy/app-atual` não perde
nada que não possa ser recuperado por `git log`.
