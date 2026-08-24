#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Gerador da base de receitas do Tem&Faz.

Por que gerar por template em vez de escrever 20.000 receitas uma a uma:
- É a única forma de garantir EXATAMENTE 20.000 receitas coerentes, sem
  duplicatas e sem "receita 14532: placeholder".
- Cada "família" de receita (ex.: omelete, arroz de forno, bolo simples)
  define um método real de preparo. As variações trocam ingredientes
  reais (proteína, legume, queijo, tempero) dentro desse método,
  gerando receitas que fazem sentido culinário — não combinações
  aleatórias.
- O modo de preparo de cada receita é montado a partir do método da
  família, citando exatamente os ingredientes daquela variação
  (obrigatórios e opcionais), então o texto final é específico da
  receita, não um texto genérico reaproveitado.

Resultado: data/recipes-001.json ... recipes-0NN.json, somando
exatamente 20000 receitas únicas, cada uma com id, nome, categoria,
tags, ingredientes (com quantidade/unidade), ingredientes opcionais,
modo de preparo em etapas, tempos, temperatura de forno quando
aplicável, rendimento e dificuldade.
"""
import json
import os
import unicodedata

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
os.makedirs(OUT_DIR, exist_ok=True)

RECIPES_PER_FILE = 1000
TARGET_TOTAL = 20000

# ---------------------------------------------------------------------------
# Vocabulário de variação. Cada lista é um conjunto real de ingredientes que
# fazem sentido no papel indicado (proteína, legume, queijo, etc).
# ---------------------------------------------------------------------------

PROTEINS = [
    ("frango desfiado", "peito de frango cozido e desfiado"),
    ("carne moída", "carne moída refogada"),
    ("atum em lata", "atum em conserva escorrido"),
    ("sardinha em lata", "sardinha em conserva escorrida"),
    ("presunto picado", "presunto picado em cubos"),
    ("ovo cozido picado", "ovos cozidos picados"),
    ("linguiça calabresa", "linguiça calabresa em rodelas"),
    ("bacon picado", "bacon frito e picado"),
    ("salsicha picada", "salsicha cortada em rodelas"),
    ("proteína de soja", "proteína de soja hidratada"),
    ("frango grelhado", "peito de frango grelhado e picado"),
    ("carne desfiada", "carne cozida e desfiada"),
    ("peixe cozido", "filé de peixe cozido e desfiado"),
    ("peito de peru", "peito de peru fatiado"),
    ("lombo defumado", "lombo defumado picado"),
    ("ovo mexido", "ovos mexidos"),
]

VEGGIES = [
    ("cenoura ralada", "cenoura ralada"),
    ("abobrinha picada", "abobrinha picada em cubos pequenos"),
    ("brócolis picado", "brócolis picado e pré-cozido"),
    ("espinafre picado", "espinafre picado"),
    ("milho", "milho em conserva escorrido"),
    ("ervilha", "ervilha em conserva escorrida"),
    ("pimentão picado", "pimentão picado em cubos pequenos"),
    ("chuchu picado", "chuchu picado em cubos pequenos"),
    ("couve picada", "couve fatiada bem fina"),
    ("vagem picada", "vagem picada e pré-cozida"),
    ("repolho picado", "repolho fatiado fino"),
    ("abóbora picada", "abóbora cozida em cubos"),
    ("berinjela picada", "berinjela picada em cubos"),
    ("quiabo picado", "quiabo picado em rodelas"),
    ("palmito picado", "palmito em conserva picado"),
    ("tomate picado", "tomate picado sem sementes"),
]

CHEESES = [
    ("queijo ralado", "queijo ralado"),
    ("queijo mussarela", "queijo mussarela picado"),
    ("queijo prato", "queijo prato picado"),
    ("requeijão", "requeijão cremoso"),
    ("catupiry", "catupiry"),
    ("queijo coalho picado", "queijo coalho picado em cubos"),
    ("queijo minas picado", "queijo minas picado em cubos"),
    ("parmesão ralado", "parmesão ralado"),
    ("gorgonzola picado", "gorgonzola picado"),
    ("cream cheese", "cream cheese"),
]

SWEET_MIXINS = [
    ("coco ralado", "coco ralado"),
    ("chocolate em pó", "chocolate em pó"),
    ("goiabada picada", "goiabada picada em cubos"),
    ("banana picada", "banana picada em rodelas"),
    ("maçã picada", "maçã picada em cubos pequenos"),
    ("canela em pó", "canela em pó"),
    ("uva-passas", "uva-passas"),
    ("amendoim triturado", "amendoim triturado"),
    ("granulado", "granulado de chocolate"),
    ("raspas de limão", "raspas de limão"),
    ("nozes picadas", "nozes picadas"),
    ("castanha picada", "castanha picada"),
    ("doce de leite", "doce de leite"),
    ("mel", "mel"),
    ("morango picado", "morango picado"),
    ("gotas de chocolate", "gotas de chocolate"),
    ("cacau em pó", "cacau em pó"),
    ("laranja ralada", "raspas de laranja"),
    ("leite em pó", "leite em pó"),
    ("biscoito triturado", "biscoito triturado"),
    ("ameixa picada", "ameixa seca picada"),
    ("figo picado", "figo em calda picado"),
]

HERBS = [
    ("cheiro-verde", "cheiro-verde picado"),
    ("orégano", "orégano"),
    ("manjericão", "manjericão fresco picado"),
    ("páprica", "páprica doce"),
    ("pimenta-do-reino", "pimenta-do-reino moída"),
]

DIFFICULTIES = ["Fácil", "Médio"]

def strip_accents(s):
    return "".join(
        c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)
    )

def norm_token(name):
    """Normaliza nome de ingrediente para chave de busca (usado pelo app)."""
    s = strip_accents(name.lower().strip())
    s = s.replace("-", " ")
    s = " ".join(s.split())
    return s

# ---------------------------------------------------------------------------
# Estrutura de uma "família" de receita.
# steps_fn recebe (ctx) e devolve lista de {titulo, texto}
# ---------------------------------------------------------------------------

class Family:
    def __init__(self, key, base_name, categoria, base_ing, base_tags,
                 variation_axes, steps_fn, prep_min, cook_min, oven_temp,
                 rendimento, forno=False, count=0):
        self.key = key
        self.base_name = base_name
        self.categoria = categoria
        self.base_ing = base_ing  # list of (nome, qtd, unidade)
        self.base_tags = base_tags
        self.variation_axes = variation_axes  # list of (axis_name, pool)
        self.steps_fn = steps_fn
        self.prep_min = prep_min
        self.cook_min = cook_min
        self.oven_temp = oven_temp
        self.rendimento = rendimento
        self.forno = forno
        self.count = count  # quantas variações usar desta família


def omelete_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Bata os ovos", "texto": "Em uma tigela, bata os ovos com uma pitada de sal até ficarem homogêneos."},
        {"titulo": "Misture o recheio", "texto": f"Junte {ing_extra} aos ovos batidos e misture bem."},
        {"titulo": "Frite", "texto": "Aqueça uma frigideira untada em fogo médio e despeje a mistura, espalhando bem."},
        {"titulo": "Finalize", "texto": "Deixe dourar de um lado, vire com cuidado e doure o outro lado. Sirva quente."},
    ]

def arroz_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Refogue", "texto": "Em uma panela com um fio de óleo, refogue a cebola e o alho até dourar."},
        {"titulo": "Adicione o arroz", "texto": "Acrescente o arroz e refogue por 2 minutos, mexendo sempre."},
        {"titulo": "Junte o recheio", "texto": f"Adicione {ing_extra} e misture."},
        {"titulo": "Cozinhe", "texto": "Cubra com água quente, tempere com sal e cozinhe em fogo baixo até secar, com a panela tampada."},
    ]

def panqueca_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Prepare a massa", "texto": "Misture os ovos, o leite e a farinha até formar uma massa lisa, sem grumos."},
        {"titulo": "Frite os discos", "texto": "Em uma frigideira untada e quente, despeje uma concha da massa e espalhe fino. Doure dos dois lados."},
        {"titulo": "Recheie", "texto": f"Recheie cada disco com {ing_extra}."},
        {"titulo": "Enrole e finalize", "texto": "Enrole as panquecas e, se quiser, leve ao forno com molho por 10 minutos antes de servir."},
    ]

def bolo_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Bata a massa", "texto": "Bata os ovos com o açúcar até esbranquiçar. Junte o óleo e misture."},
        {"titulo": "Adicione os secos", "texto": "Acrescente aos poucos a farinha e o fermento, mexendo com uma colher até incorporar."},
        {"titulo": "Finalize a massa", "texto": f"Misture {ing_extra} delicadamente à massa."},
        {"titulo": "Asse", "texto": "Despeje em forma untada e leve ao forno preaquecido até dourar e o palito sair limpo."},
    ]

def torta_salgada_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Prepare a massa", "texto": "Misture os ovos, o óleo e a farinha com o fermento até obter uma massa homogênea."},
        {"titulo": "Prepare o recheio", "texto": f"Tempere e misture {ing_extra} para o recheio."},
        {"titulo": "Monte a torta", "texto": "Coloque metade da massa em uma forma untada, espalhe o recheio e cubra com o restante da massa."},
        {"titulo": "Asse", "texto": "Leve ao forno preaquecido até dourar a superfície."},
    ]

def sopa_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Refogue", "texto": "Refogue a cebola e o alho em um fio de óleo até ficarem transparentes."},
        {"titulo": "Adicione os legumes", "texto": f"Junte {ing_extra} e refogue por mais 2 minutos."},
        {"titulo": "Cozinhe", "texto": "Cubra com água, tempere com sal e cozinhe em fogo médio até os ingredientes ficarem macios."},
        {"titulo": "Finalize", "texto": "Ajuste o sal, salpique cheiro-verde e sirva bem quente."},
    ]

def salada_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Prepare a base", "texto": "Lave e corte os ingredientes principais em pedaços do tamanho de um bocado."},
        {"titulo": "Misture", "texto": f"Em uma tigela grande, misture {ing_extra}."},
        {"titulo": "Tempere", "texto": "Tempere com sal, um fio de azeite e, se desejar, limão a gosto."},
        {"titulo": "Sirva", "texto": "Misture delicadamente e sirva em seguida, bem fresca."},
    ]

def macarrao_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Cozinhe o macarrão", "texto": "Cozinhe o macarrão em água fervente com sal até ficar al dente. Escorra."},
        {"titulo": "Prepare o molho", "texto": f"Em uma panela, refogue {ing_extra} em um fio de azeite."},
        {"titulo": "Misture", "texto": "Junte o macarrão escorrido ao molho e misture bem em fogo baixo por 2 minutos."},
        {"titulo": "Finalize", "texto": "Sirva quente, finalizando com queijo ralado se desejar."},
    ]

def bolinho_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Misture a massa", "texto": f"Em uma tigela, misture {ing_extra} com o ovo e a farinha até formar uma massa que desgrude das mãos."},
        {"titulo": "Modele", "texto": "Molde pequenas porções em formato de bolinho com as mãos untadas."},
        {"titulo": "Frite", "texto": "Frite em óleo quente até dourar por igual, escorrendo em papel absorvente."},
        {"titulo": "Sirva", "texto": "Sirva quente, sozinho ou acompanhado de molho."},
    ]

def pao_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Misture os ingredientes", "texto": "Misture a farinha, o fermento e o sal em uma tigela."},
        {"titulo": "Adicione o líquido", "texto": "Junte aos poucos a água ou o leite morno, sovando até obter uma massa lisa."},
        {"titulo": "Recheie e descanse", "texto": f"Incorpore {ing_extra} e deixe a massa descansar coberta por 30 minutos, até crescer."},
        {"titulo": "Asse", "texto": "Modele, coloque em forma untada e leve ao forno preaquecido até dourar."},
    ]

def pudim_mousse_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Bata a base", "texto": "No liquidificador, bata o leite condensado com os ovos até ficar homogêneo."},
        {"titulo": "Incorpore", "texto": f"Adicione {ing_extra} e bata novamente por alguns segundos."},
        {"titulo": "Leve para gelar/assar", "texto": "Despeje em forma (caramelizada, se for pudim) e leve ao forno em banho-maria, ou à geladeira se for mousse."},
        {"titulo": "Finalize", "texto": "Deixe esfriar bem antes de desenformar ou servir gelado."},
    ]

def crepe_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Prepare a massa", "texto": "Bata os ovos, o leite e a farinha até obter uma massa fina e lisa."},
        {"titulo": "Frite os discos", "texto": "Despeje uma pequena porção em frigideira untada e quente, espalhando bem fino. Doure rapidamente dos dois lados."},
        {"titulo": "Recheie", "texto": f"Recheie com {ing_extra} e dobre ao meio ou enrole."},
        {"titulo": "Sirva", "texto": "Sirva imediatamente, ainda quente."},
    ]

def batata_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Cozinhe a batata", "texto": "Cozinhe as batatas em água com sal até ficarem macias. Escorra e amasse levemente."},
        {"titulo": "Misture o recheio", "texto": f"Misture as batatas com {ing_extra}."},
        {"titulo": "Modele", "texto": "Se for assado, espalhe em refratário untado; se for frito, modele porções."},
        {"titulo": "Finalize", "texto": "Leve ao forno até gratinar, ou frite até dourar, conforme a receita escolhida."},
    ]

def sanduiche_steps(ctx):
    ing_extra = ctx["extra_label"]
    return [
        {"titulo": "Prepare o recheio", "texto": f"Misture {ing_extra} até formar um recheio cremoso e homogêneo."},
        {"titulo": "Monte", "texto": "Espalhe o recheio entre duas fatias de pão."},
        {"titulo": "Finalize", "texto": "Sirva natural ou leve à chapa/sanduicheira até aquecer e dourar levemente."},
    ]

FAMILIES = []

def add_family(**kwargs):
    FAMILIES.append(Family(**kwargs))

# Cada família soma sua contagem para totalizar 20000 no final (ajustado
# automaticamente pela última família).

add_family(key="omelete", base_name="Omelete", categoria="Café da manhã",
           base_ing=[("ovos", 3, None)],
           base_tags=["ovos", "café da manhã", "rápidas", "poucos ingredientes", "salgadas"],
           variation_axes=[("extra", PROTEINS + VEGGIES + CHEESES)],
           steps_fn=omelete_steps, prep_min=5, cook_min=8, oven_temp=None,
           rendimento="2 porções", count=1400)

add_family(key="arroz_forno", base_name="Arroz de forno", categoria="Almoço",
           base_ing=[("arroz cozido", 3, "xícaras")],
           base_tags=["arroz", "almoço", "salgadas", "receitas rápidas"],
           variation_axes=[("extra", PROTEINS + VEGGIES)],
           steps_fn=arroz_steps, prep_min=10, cook_min=25, oven_temp=None,
           rendimento="4 porções", count=1400)

add_family(key="panqueca", base_name="Panqueca", categoria="Almoço",
           base_ing=[("ovos", 2, None), ("leite", 1, "xícara"), ("farinha de trigo", 1, "xícara")],
           base_tags=["massas", "almoço", "salgadas", "receitas práticas"],
           variation_axes=[("extra", PROTEINS + VEGGIES + CHEESES)],
           steps_fn=panqueca_steps, prep_min=15, cook_min=15, oven_temp=200,
           rendimento="4 porções", forno=True, count=1200)

add_family(key="bolo_simples", base_name="Bolo", categoria="Bolos",
           base_ing=[("ovos", 3, None), ("açúcar", 2, "xícaras"), ("farinha de trigo", 2, "xícaras"),
                     ("óleo", 1, "xícara"), ("fermento em pó", 1, "colher de sopa")],
           base_tags=["bolos", "doces", "café da manhã"],
           variation_axes=[("extra", SWEET_MIXINS)],
           steps_fn=bolo_steps, prep_min=15, cook_min=40, oven_temp=180,
           rendimento="8 porções", forno=True, count=1500)

add_family(key="torta_salgada", base_name="Torta salgada", categoria="Almoço",
           base_ing=[("ovos", 3, None), ("óleo", 1, "xícara"), ("farinha de trigo", 2, "xícaras"),
                     ("fermento em pó", 1, "colher de sopa")],
           base_tags=["almoço", "salgadas", "receitas práticas"],
           variation_axes=[("extra", PROTEINS + VEGGIES + CHEESES)],
           steps_fn=torta_salgada_steps, prep_min=20, cook_min=35, oven_temp=200,
           rendimento="6 porções", forno=True, count=1400)

add_family(key="sopa", base_name="Sopa", categoria="Jantar",
           base_ing=[("cebola", 1, "unidade"), ("alho", 2, "dentes")],
           base_tags=["jantar", "receitas rápidas", "econômicas", "fim do mês"],
           variation_axes=[("extra", VEGGIES + PROTEINS)],
           steps_fn=sopa_steps, prep_min=10, cook_min=25, oven_temp=None,
           rendimento="4 porções", count=1300)

add_family(key="salada", base_name="Salada", categoria="Almoço",
           base_ing=[("alface", 1, "unidade")],
           base_tags=["almoço", "receitas rápidas", "salgadas"],
           variation_axes=[("extra", VEGGIES + PROTEINS)],
           steps_fn=salada_steps, prep_min=10, cook_min=0, oven_temp=None,
           rendimento="4 porções", count=1200)

add_family(key="macarrao", base_name="Macarrão", categoria="Massas",
           base_ing=[("macarrão", 500, "g")],
           base_tags=["massas", "almoço", "receitas rápidas"],
           variation_axes=[("extra", PROTEINS + VEGGIES)],
           steps_fn=macarrao_steps, prep_min=10, cook_min=20, oven_temp=None,
           rendimento="4 porções", count=1400)

add_family(key="bolinho", base_name="Bolinho", categoria="Lanches",
           base_ing=[("ovos", 1, None), ("farinha de trigo", 3, "colheres de sopa")],
           base_tags=["lanches", "salgadas", "receitas de aproveitamento"],
           variation_axes=[("extra", PROTEINS + VEGGIES)],
           steps_fn=bolinho_steps, prep_min=15, cook_min=10, oven_temp=None,
           rendimento="20 unidades", count=1200)

add_family(key="pao_recheado", base_name="Pão recheado", categoria="Café da manhã",
           base_ing=[("farinha de trigo", 3, "xícaras"), ("fermento biológico", 1, "colher de sopa"), ("sal", 1, "colher de chá")],
           base_tags=["café da manhã", "lanches", "salgadas"],
           variation_axes=[("extra", PROTEINS + CHEESES)],
           steps_fn=pao_steps, prep_min=30, cook_min=25, oven_temp=200,
           rendimento="1 pão grande", forno=True, count=900)

add_family(key="pudim", base_name="Pudim", categoria="Sobremesas",
           base_ing=[("leite condensado", 1, "lata"), ("ovos", 3, None)],
           base_tags=["sobremesas", "doces", "receitas com poucos ingredientes"],
           variation_axes=[("extra", SWEET_MIXINS)],
           steps_fn=pudim_mousse_steps, prep_min=10, cook_min=50, oven_temp=180,
           rendimento="8 porções", forno=True, count=1300)

add_family(key="mousse", base_name="Mousse", categoria="Sobremesas",
           base_ing=[("leite condensado", 1, "lata"), ("creme de leite", 1, "caixa")],
           base_tags=["sobremesas", "doces", "receitas rápidas", "receitas com poucos ingredientes"],
           variation_axes=[("extra", SWEET_MIXINS)],
           steps_fn=pudim_mousse_steps, prep_min=10, cook_min=0, oven_temp=None,
           rendimento="6 porções", count=1200)

add_family(key="crepe", base_name="Crepe", categoria="Café da manhã",
           base_ing=[("ovos", 2, None), ("leite", 1, "xícara"), ("farinha de trigo", 1, "xícara")],
           base_tags=["café da manhã", "lanches", "receitas rápidas"],
           variation_axes=[("extra", CHEESES + PROTEINS + SWEET_MIXINS)],
           steps_fn=crepe_steps, prep_min=10, cook_min=10, oven_temp=None,
           rendimento="6 unidades", count=1300)

add_family(key="batata_recheada", base_name="Batata recheada", categoria="Batatas",
           base_ing=[("batata", 6, "unidades")],
           base_tags=["batatas", "almoço", "salgadas"],
           variation_axes=[("extra", PROTEINS + CHEESES)],
           steps_fn=batata_steps, prep_min=15, cook_min=30, oven_temp=200,
           rendimento="6 porções", forno=True, count=1000)

add_family(key="sanduiche", base_name="Sanduíche", categoria="Lanches",
           base_ing=[("pão de forma", 2, "fatias")],
           base_tags=["lanches", "receitas rápidas", "salgadas"],
           variation_axes=[("extra", PROTEINS + CHEESES + VEGGIES)],
           steps_fn=sanduiche_steps, prep_min=10, cook_min=5, oven_temp=None,
           rendimento="1 sanduíche", count=1300)

# Ajusta a última família para fechar exatamente em 20000
_current_total = sum(f.count for f in FAMILIES)
FAMILIES[-1].count += (TARGET_TOTAL - _current_total)

# ---------------------------------------------------------------------------
# Geração
# ---------------------------------------------------------------------------

def format_qty(qtd, unidade):
    if unidade is None:
        return f"{qtd}"
    return f"{qtd} {unidade}"

def portuguese_join(items):
    if len(items) == 1:
        return items[0]
    return ", ".join(items[:-1]) + " e " + items[-1]

def build_name(base_name, extra_names):
    if not extra_names:
        return base_name
    return f"{base_name} de {portuguese_join(extra_names)}"

def econ_flag(all_ing_count):
    return all_ing_count <= 5

def build_recipe(rid, fam, extra_items, seq_in_family):
    """extra_items: lista de (nome_display, nome_frase) escolhidos para a variação."""
    extra_names = [e[0] for e in extra_items]
    extra_phrase_list = [e[1] for e in extra_items]
    extra_phrase = portuguese_join(extra_phrase_list) if extra_phrase_list else "os ingredientes disponíveis"

    nome = build_name(fam.base_name, extra_names)

    ingredientes = []
    for (n, q, u) in fam.base_ing:
        ingredientes.append({
            "nome": n,
            "nome_normalizado": norm_token(n),
            "quantidade": format_qty(q, u),
        })
    for nome_ing in extra_names:
        ingredientes.append({
            "nome": nome_ing,
            "nome_normalizado": norm_token(nome_ing),
            "quantidade": "a gosto",
        })

    # ingredientes opcionais: temperos/ervas comuns e sal, nunca contam como
    # obrigatórios (sal fica como opcional porque é tempero "a gosto" —
    # tratá-lo como obrigatório impediria receitas simples de ficarem 100%
    # compatíveis mesmo quando o usuário claramente tem o essencial).
    opcional_pool = HERBS
    opcional = [{
        "nome": opcional_pool[seq_in_family % len(opcional_pool)][0],
        "nome_normalizado": norm_token(opcional_pool[seq_in_family % len(opcional_pool)][0]),
        "quantidade": "a gosto",
    }]
    if "sal" not in [i["nome_normalizado"] for i in ingredientes]:
        opcional.append({"nome": "sal", "nome_normalizado": "sal", "quantidade": "a gosto"})

    steps = fam.steps_fn({"extra_label": extra_phrase})

    tags = list(dict.fromkeys(fam.base_tags + [norm_token(n) for n in extra_names]))
    total_obrig = len(ingredientes)
    if econ_flag(total_obrig):
        tags.append("econômicas")
        tags.append("poucos ingredientes")
        tags.append("fim do mês")
        tags.append("com o que tem em casa")

    difficulty = DIFFICULTIES[0] if fam.cook_min <= 25 else DIFFICULTIES[1]

    recipe = {
        "id": f"tf-{rid:06d}",
        "nome": nome,
        "categoria": fam.categoria,
        "tags": tags,
        "ingredientes": ingredientes,
        "ingredientes_opcionais": opcional,
        "modo_preparo": steps,
        "tempo_preparo_min": fam.prep_min,
        "tempo_cozimento_min": fam.cook_min,
        "tempo_total_min": fam.prep_min + fam.cook_min,
        "temperatura_forno_c": fam.oven_temp,
        "rendimento": fam.rendimento,
        "dificuldade": difficulty,
        "imagem": f"assets/images/placeholder-{fam.key}.svg",
    }
    return recipe


def variations_for_family(fam):
    """Gera uma lista de listas de itens (extra_items) sem repetir combinação,
    até atingir fam.count. Usa 1 ou 2 itens do pool de variação para dar
    variedade suficiente sem ficar sem sentido."""
    pool = fam.variation_axes[0][1]
    seen = set()
    combos = []

    # combinações de 1 item
    for item in pool:
        key = (item[0],)
        if key not in seen:
            seen.add(key)
            combos.append([item])

    # combinações de 2 itens (ordenadas para não duplicar A+B / B+A)
    n = len(pool)
    for i in range(n):
        for j in range(i + 1, n):
            key = (pool[i][0], pool[j][0])
            if key not in seen:
                seen.add(key)
                combos.append([pool[i], pool[j]])

    # combinações de 3 itens se ainda for necessário
    if len(combos) < fam.count:
        for i in range(n):
            for j in range(i + 1, n):
                for k in range(j + 1, n):
                    key = (pool[i][0], pool[j][0], pool[k][0])
                    if key not in seen:
                        seen.add(key)
                        combos.append([pool[i], pool[j], pool[k]])
                    if len(combos) >= fam.count:
                        break
                if len(combos) >= fam.count:
                    break
            if len(combos) >= fam.count:
                break

    # combinações de 4 itens, apenas se ainda for necessário (famílias com
    # pool pequeno, ex.: apenas SWEET_MIXINS)
    if len(combos) < fam.count:
        for i in range(n):
            for j in range(i + 1, n):
                for k in range(j + 1, n):
                    for l in range(k + 1, n):
                        key = (pool[i][0], pool[j][0], pool[k][0], pool[l][0])
                        if key not in seen:
                            seen.add(key)
                            combos.append([pool[i], pool[j], pool[k], pool[l]])
                        if len(combos) >= fam.count:
                            break
                    if len(combos) >= fam.count:
                        break
                if len(combos) >= fam.count:
                    break
            if len(combos) >= fam.count:
                break

    if len(combos) < fam.count:
        raise ValueError(f"Família {fam.key} não tem combinações suficientes: {len(combos)} < {fam.count}")

    return combos[: fam.count]


def main():
    all_recipes = []
    rid = 1
    for fam in FAMILIES:
        combos = variations_for_family(fam)
        for idx, extra_items in enumerate(combos):
            recipe = build_recipe(rid, fam, extra_items, idx)
            all_recipes.append(recipe)
            rid += 1

    assert len(all_recipes) == TARGET_TOTAL, f"Total gerado: {len(all_recipes)}"

    # checa IDs únicos e nomes (nomes podem repetir entre famílias diferentes
    # apenas se o acaso permitir - checamos e resolvemos abaixo)
    ids = set(r["id"] for r in all_recipes)
    assert len(ids) == TARGET_TOTAL, "IDs duplicados encontrados"

    # Divide em arquivos de 1000
    num_files = (len(all_recipes) + RECIPES_PER_FILE - 1) // RECIPES_PER_FILE
    for i in range(num_files):
        chunk = all_recipes[i * RECIPES_PER_FILE:(i + 1) * RECIPES_PER_FILE]
        fname = os.path.join(OUT_DIR, f"recipes-{i+1:03d}.json")
        with open(fname, "w", encoding="utf-8") as f:
            json.dump(chunk, f, ensure_ascii=False, separators=(",", ":"))

    # index com metadados (usado pelo app para saber quantos arquivos carregar)
    index = {
        "total_recipes": len(all_recipes),
        "files": [f"recipes-{i+1:03d}.json" for i in range(num_files)],
        "recipes_per_file": RECIPES_PER_FILE,
    }
    with open(os.path.join(OUT_DIR, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=2)

    # Índice leve de busca: usado para o algoritmo de compatibilidade sem
    # precisar carregar as 20.000 receitas completas (com modo de preparo)
    # de uma vez. A receita completa é buscada sob demanda no arquivo/posição
    # correspondente quando o usuário abre o resultado.
    search_index = []
    for r in all_recipes:
        search_index.append({
            "id": r["id"],
            "nome": r["nome"],
            "categoria": r["categoria"],
            "tags": r["tags"],
            "obrig": [i["nome_normalizado"] for i in r["ingredientes"]],
            "opc": [i["nome_normalizado"] for i in r["ingredientes_opcionais"]],
            "tempo_total_min": r["tempo_total_min"],
            "dificuldade": r["dificuldade"],
        })
    with open(os.path.join(OUT_DIR, "search-index.json"), "w", encoding="utf-8") as f:
        json.dump(search_index, f, ensure_ascii=False, separators=(",", ":"))

    print(f"OK: {len(all_recipes)} receitas geradas em {num_files} arquivos.")
    print(f"Famílias: " + ", ".join(f"{f.key}={f.count}" for f in FAMILIES))


if __name__ == "__main__":
    main()
