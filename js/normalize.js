/* normalize.js
 * Normaliza texto de ingredientes digitado pelo usuário (ou confirmado a
 * partir de uma foto) para comparação com a base de receitas.
 *
 * REGRA IMPORTANTE: esta normalização apenas reconhece variações de escrita
 * do MESMO ingrediente informado (maiúsculas/minúsculas, plural/singular,
 * acentos, sinônimos comuns). Ela NUNCA adiciona um ingrediente que o
 * usuário não escreveu.
 */
(function (global) {
  function stripAccents(s) {
    return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // Sinônimos/variações -> forma canônica usada na base de receitas.
  // Mapeamento intencionalmente conservador: só normaliza grafias e
  // singular/plural do mesmo item, nunca troca um ingrediente por outro.
  const SYNONYMS = {
    'ovo': 'ovos',
    'tomates': 'tomate',
    'tomate fresco': 'tomate',
    'cebolas': 'cebola',
    'batatas': 'batata',
    'cenouras': 'cenoura ralada',
    'cenoura': 'cenoura ralada',
    'queijo mussarela ralado': 'queijo mussarela',
    'muçarela': 'queijo mussarela',
    'mussarela': 'queijo mussarela',
    'frango cozido': 'frango desfiado',
    'frango desfiado cozido': 'frango desfiado',
    'peito de frango': 'frango grelhado',
    'carne moida': 'carne moída',
    'atum': 'atum em lata',
    'atum enlatado': 'atum em lata',
    'sardinha': 'sardinha em lata',
    'presunto': 'presunto picado',
    'bacon': 'bacon picado',
    'linguica': 'linguiça calabresa',
    'linguiça': 'linguiça calabresa',
    'calabresa': 'linguiça calabresa',
    'salsicha': 'salsicha picada',
    'brocolis': 'brócolis picado',
    'brócolis': 'brócolis picado',
    'espinafre': 'espinafre picado',
    'milho verde': 'milho',
    'ervilhas': 'ervilha',
    'pimentao': 'pimentão picado',
    'pimentão': 'pimentão picado',
    'chuchu': 'chuchu picado',
    'couve': 'couve picada',
    'vagem': 'vagem picada',
    'repolho': 'repolho picado',
    'abobora': 'abóbora picada',
    'abóbora': 'abóbora picada',
    'berinjela': 'berinjela picada',
    'quiabo': 'quiabo picado',
    'palmito': 'palmito picado',
    'requeijao': 'requeijão',
    'queijo prato fatiado': 'queijo prato',
    'queijo coalho': 'queijo coalho picado',
    'queijo minas': 'queijo minas picado',
    'parmesao': 'parmesão ralado',
    'parmesão': 'parmesão ralado',
    'gorgonzola': 'gorgonzola picado',
    'coco': 'coco ralado',
    'chocolate em po': 'chocolate em pó',
    'goiabada': 'goiabada picada',
    'banana': 'banana picada',
    'maca': 'maçã picada',
    'maçã': 'maçã picada',
    'canela': 'canela em pó',
    'passas': 'uva-passas',
    'uva passas': 'uva-passas',
    'amendoim': 'amendoim triturado',
    'nozes': 'nozes picadas',
    'castanha': 'castanha picada',
    'morango': 'morango picado',
    'laranja': 'laranja ralada',
    'macarrao': 'macarrão',
    'pao de forma': 'pão de forma',
    'pao': 'pão de forma',
    'leite condensado': 'leite condensado',
    'creme de leite': 'creme de leite',
    'farinha': 'farinha de trigo',
    'fuba': 'fubá',
  };

  function normalizeToken(raw) {
    if (!raw) return '';
    let s = raw.toLowerCase().trim();
    s = stripAccents(s);
    s = s.replace(/[-–—]/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  // Aplica sinônimos sobre uma string já normalizada (sem acento). As
  // chaves do dicionário acima têm acento em alguns casos por legibilidade,
  // então comparamos também a versão sem acento das chaves.
  const SYN_LOOKUP = {};
  Object.keys(SYNONYMS).forEach((k) => {
    SYN_LOOKUP[normalizeToken(k)] = normalizeToken(SYNONYMS[k]);
  });

  function canonicalize(raw) {
    const base = normalizeToken(raw);
    if (SYN_LOOKUP[base]) return SYN_LOOKUP[base];
    // tenta variação simples plural -> singular removendo 's' final
    if (base.endsWith('s') && SYN_LOOKUP[base.slice(0, -1)]) {
      return SYN_LOOKUP[base.slice(0, -1)];
    }
    return base;
  }

  // Divide uma frase livre (ex.: "tenho arroz, ovo e cebola") em
  // ingredientes individuais.
  function splitFreeText(text) {
    if (!text) return [];
    let s = text
      .replace(/\btenho\b/gi, ',')
      .replace(/\bpossuo\b/gi, ',')
      .replace(/\btenho tambem\b/gi, ',')
      .replace(/\be\b/gi, ',')
      .replace(/\n/g, ',');
    return s
      .split(/[,;.]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => t.replace(/^(um|uma|uns|umas|\d+)\s+/i, '').trim())
      .filter(Boolean);
  }

  global.TF_NORMALIZE = { normalizeToken, canonicalize, splitFreeText };
})(window);
