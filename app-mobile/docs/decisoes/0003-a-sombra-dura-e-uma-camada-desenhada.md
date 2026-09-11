# 0003 — A sombra dura é uma camada desenhada, não `elevation`

Data: 2026-09-11
Estado: aceita
Contexto do passo: Passo 2 — design system

## O problema

A assinatura visual do Estanty é a sombra **dura**: deslocamento de 2 a 5 px,
desfoque zero, na cor da tinta ou do vermelho. Na web é uma linha:

```css
box-shadow: 3px 3px 0 var(--ink);
```

No React Native não existe equivalente único:

- **iOS** aceita `shadowOffset` com `shadowRadius: 0`, `shadowOpacity: 1` e
  chega perto do resultado da web.
- **Android** ignora todas essas propriedades. O que ele tem é `elevation`,
  que desenha uma sombra do sistema — sempre desfocada, sempre centrada,
  sempre na cor que o sistema escolhe. Não há parâmetro de deslocamento nem
  de nitidez.

Usar `elevation` no Android e `shadowOffset` no iOS daria dois aplicativos
com aparências diferentes no elemento mais repetido da interface — o card.
E daria diferenças que ninguém consegue reconciliar depois, porque a origem
delas não é um valor, é uma API.

## A decisão

A sombra é uma **`View` irmã**, posicionada por baixo com deslocamento igual
ao token, preenchida com a cor do token, sem desfoque nenhum. Idêntica nas
duas plataformas, porque não é sombra de sistema: é um retângulo.

```
<Empilhado>
  <View sombra   style={{ top: d, left: d, backgroundColor: ink, borderRadius: r }} />
  <View conteudo style={{ borderWidth: 2, borderColor: ink, borderRadius: r }} />
</Empilhado>
```

O afundamento ao toque — os 2 px que a web faz com `:active` — é o conteúdo
deslizando sobre a sombra parada, e não a sombra sumindo. É o mesmo gesto
físico: o papel encosta na mesa.

## O que isto custa

Uma `View` a mais por elemento com sombra. Num card da estante isso é uma
`View` num item de lista virtualizada, e é o tipo de coisa que aparece na
rolagem de uma estante grande — a de produção tem 886 obras.

Duas travas, então, e as duas são obrigação do Passo 14:

1. A sombra é uma `View` sem filhos, sem estado e memoizada. Ela não
   re-renderiza quando o conteúdo muda.
2. O modo lombada — o mais denso — mede a rolagem num Android de entrada
   antes de a lista ir para qualquer build. Se a sombra pesar ali, a saída é
   tirá-la só da lombada (que já tem borda para separar), e não trocar de
   técnica no app inteiro.

## A alternativa recusada

`react-native-shadow-2` e semelhantes resolvem sombra desfocada
multiplataforma via SVG. Sombra desfocada não é o problema deste projeto —
o problema é sombra **sem** desfoque, que é um retângulo. Trazer uma
dependência com SVG por baixo para desenhar um retângulo falha nos quatro
critérios do prompt para dependência nova: peso, manutenção, licença e
permissões não se justificam quando a alternativa são oito linhas.
