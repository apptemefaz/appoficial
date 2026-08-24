# Tem&Faz 🍳

**Você tem os ingredientes. A gente encontra a receita.**

Tem&Faz é um site (PWA) que recebe os ingredientes que você já tem em casa e
encontra, numa base local de **20.000 receitas**, quais dá para fazer agora —
e quais faltam pouco. Não exige login, não usa banco de dados externo, não
depende de nenhuma IA externa e roda inteiramente como site estático,
pronto para o GitHub Pages.

---

## Como funciona, em resumo

1. Você digita os ingredientes que tem (ou envia uma foto e **confirma por
   escrito** o que ela mostra — a foto em si nunca é analisada por IA; a
   descrição que você digita é a única fonte usada na busca).
2. Ao clicar em **Gerar minha receita**, o app roda um algoritmo local de
   compatibilidade contra a base de 20.000 receitas.
3. O resultado mostra primeiro as receitas que dá para fazer **só com o que
   você informou**, depois as que faltam 1–2 ingredientes (deixando claro
   o que falta), e nunca inventa um ingrediente que você não disse ter.

Tudo roda no navegador. Depois do primeiro carregamento, o Service Worker
cacheia o app e os dados, então ele continua funcionando sem internet.

---

## Estrutura do projeto

```
temefaz/
├── index.html            # app inteiro (SPA de uma página só)
├── manifest.json          # metadados do PWA
├── service-worker.js       # cache offline
├── css/style.css
├── js/
│   ├── normalize.js        # normalização/sinônimos de ingredientes
│   ├── data.js              # carregamento dos JSONs locais
│   ├── search.js            # algoritmo de compatibilidade/pontuação
│   ├── favorites.js         # favoritos e histórico (localStorage)
│   ├── ui.js                 # renderização das telas
│   └── app.js                 # wiring geral / estado da aplicação
├── data/
│   ├── index.json            # metadados (total de receitas, arquivos)
│   ├── search-index.json      # índice leve usado na busca (todas as 20.000)
│   └── recipes-001.json ... recipes-020.json   # receitas completas, 1.000 por arquivo
├── assets/icons/            # ícones do PWA
└── generator/
    └── generate_recipes.py   # script que gera a base de 20.000 receitas
```

### Por que a base é gerada por um script, e por que isso ainda é "20.000 receitas de verdade"

Vinte mil receitas escritas manualmente, uma a uma, não é algo que qualquer
sistema (humano ou automatizado) produz digitando cada uma à mão — o
`generator/generate_recipes.py` resolve isso combinando **famílias de
receita reais** (omelete, arroz de forno, panqueca, bolo, torta salgada,
sopa, salada, macarrão, bolinho, pão recheado, pudim, mousse, crepe, batata
recheada, sanduíche) com ingredientes de verdade (proteínas, legumes,
queijos, itens doces) em combinações coerentes. Cada receita gerada tem
nome, ingredientes com quantidade, ingredientes opcionais, modo de preparo
específico (não um texto genérico — ele cita os ingredientes daquela
variação), tempos, rendimento e dificuldade. O resultado são exatamente
20.000 receitas com `id` único, sem duplicatas, verificadas
automaticamente pelo script (`assert len(all_recipes) == 20000`).

Se quiser regenerar ou expandir a base (novas famílias, mais ingredientes):

```bash
cd generator
python3 generate_recipes.py
```

O script sempre recria `data/recipes-*.json`, `data/index.json` e
`data/search-index.json` a partir do zero, mantendo o total em 20.000.

---

## Como rodar localmente

Como é um site estático, basta servir a pasta com qualquer servidor HTTP
simples (não pode ser aberto direto com `file://` porque o navegador
bloqueia o `fetch` dos arquivos JSON):

```bash
cd temefaz
python3 -m http.server 8080
# depois acesse http://localhost:8080
```

---

## Como publicar no GitHub Pages

1. Crie um repositório no GitHub e envie todo o conteúdo desta pasta para
   a branch `main`.
2. No repositório, vá em **Settings → Pages**.
3. Em "Build and deployment", escolha **Deploy from a branch**, selecione a
   branch `main` e a pasta `/ (root)`.
4. Salve. Em alguns minutos o GitHub mostra o link público
   (`https://seu-usuario.github.io/nome-do-repo/`).
5. Não é preciso configurar nada além disso — não há variáveis de
   ambiente, chaves de API ou backend.

---

## Como funciona o algoritmo de busca (`js/search.js`)

- Os ingredientes digitados passam por `js/normalize.js`, que remove
  acentos/maiúsculas e reconhece variações simples do **mesmo** item
  (plural/singular, sinônimos como "mussarela"/"queijo mussarela"). Ele
  nunca troca um ingrediente por outro nem adiciona itens que você não
  informou.
- Cada receita tem ingredientes **obrigatórios** e **opcionais**. Os
  opcionais nunca impedem uma receita de ser considerada "possível agora".
- Toda receita é classificada em:
  - **Possível agora** — todos os obrigatórios estão nos seus ingredientes.
  - **Quase possível** — faltam só 1–2 ingredientes.
  - **Não compatível** — falta muita coisa (só aparece se não houver nada melhor).
- A pontuação prioriza sempre 100% de compatibilidade acima de tudo, e dá um
  pequeno bônus a receitas econômicas quando você informou poucos
  ingredientes — mas uma receita que exige algo que você não tem **nunca**
  fica na frente de uma que você já pode fazer.

## Favoritos e histórico

Ficam salvos só no seu aparelho, em `localStorage` (chaves
`temefaz:favoritos` e `temefaz:historico`). Não há conta nem sincronização
entre dispositivos.

## PWA / uso offline

`manifest.json` define nome, ícone e cores do app para instalação na tela
inicial. `service-worker.js` cacheia o HTML/CSS/JS e os arquivos de dados
na primeira visita; depois disso, buscar receitas, ver categorias,
favoritar e ver o histórico funciona sem internet.

## Como adicionar receitas manualmente

Cada receita é um objeto JSON com este formato (veja qualquer item em
`data/recipes-001.json` para um exemplo real):

```json
{
  "id": "tf-020001",
  "nome": "Nome da receita",
  "categoria": "Almoço",
  "tags": ["salgadas", "econômicas"],
  "ingredientes": [{"nome": "arroz", "nome_normalizado": "arroz", "quantidade": "2 xícaras"}],
  "ingredientes_opcionais": [{"nome": "cheiro-verde", "nome_normalizado": "cheiro verde", "quantidade": "a gosto"}],
  "modo_preparo": [{"titulo": "Refogue", "texto": "..."}],
  "tempo_preparo_min": 10,
  "tempo_cozimento_min": 20,
  "tempo_total_min": 30,
  "temperatura_forno_c": null,
  "rendimento": "4 porções",
  "dificuldade": "Fácil"
}
```

Ao adicionar receitas manualmente, lembre de: (1) usar um `id` único, (2)
atualizar `data/search-index.json` com os campos correspondentes, e (3)
atualizar `total_recipes` em `data/index.json`.

## O que este projeto não faz (por design)

- Não usa Vercel, Supabase, Firebase, backend próprio ou qualquer API de IA.
- Não pede login nem senha.
- Não envia a foto dos ingredientes para nenhum servidor — ela fica só na
  memória do navegador durante a sessão, e é a descrição digitada pelo
  usuário (não a foto) que alimenta a busca.
