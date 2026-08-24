/* search.js
 * Algoritmo local de compatibilidade entre os ingredientes confirmados
 * pelo usuário e as receitas da base.
 *
 * REGRA FUNDAMENTAL: o algoritmo considera disponível SOMENTE o que está
 * em `userIngredientsCanonical`. Nunca assume ingredientes de despensa
 * que o usuário não confirmou.
 */
(function (global) {
  const { canonicalize } = global.TF_NORMALIZE;

  function toCanonicalSet(rawList) {
    const set = new Set();
    rawList.forEach((raw) => {
      const c = canonicalize(raw);
      if (c) set.add(c);
    });
    return set;
  }

  // Compara um ingrediente da receita (já normalizado) contra o conjunto do
  // usuário, aceitando correspondência exata ou de "contém" em qualquer
  // direção (ex.: usuário digitou "queijo", receita pede "queijo ralado").
  function userHas(userSet, recipeIngredientNormalized) {
    if (userSet.has(recipeIngredientNormalized)) return true;
    for (const u of userSet) {
      if (!u) continue;
      if (recipeIngredientNormalized.includes(u) || u.includes(recipeIngredientNormalized)) {
        return true;
      }
    }
    return false;
  }

  /**
   * @param {Array} searchIndex - índice leve de todas as receitas
   * @param {Array<string>} userIngredientsRaw - ingredientes digitados/confirmados
   * @returns {Object} { possivelAgora, quaseAgora, naoCompativel }
   */
  function rankRecipes(searchIndex, userIngredientsRaw) {
    const userSet = toCanonicalSet(userIngredientsRaw);
    const results = [];

    for (const r of searchIndex) {
      const obrig = r.obrig;
      const total = obrig.length;
      let haveCount = 0;
      const missing = [];
      obrig.forEach((ing) => {
        if (userHas(userSet, ing)) {
          haveCount += 1;
        } else {
          missing.push(ing);
        }
      });

      if (haveCount === 0) continue; // nenhuma relação com o que o usuário tem

      const pct = total > 0 ? haveCount / total : 0;
      const isEconomica = r.tags.includes('econômicas') || r.tags.includes('poucos ingredientes');

      let bucket;
      if (missing.length === 0) bucket = 'possivelAgora';
      else if (missing.length <= 2 && pct >= 0.5) bucket = 'quaseAgora';
      else bucket = 'naoCompativel';

      // pontuação: prioriza sempre 100% de compatibilidade acima de tudo,
      // depois percentual, depois bônus para receitas econômicas quando o
      // usuário tem poucos ingredientes informados.
      let score = pct * 100;
      if (missing.length === 0) score += 1000;
      if (isEconomica && userSet.size <= 6) score += 15;
      score -= missing.length * 8;

      results.push({
        id: r.id,
        nome: r.nome,
        categoria: r.categoria,
        tags: r.tags,
        tempo_total_min: r.tempo_total_min,
        dificuldade: r.dificuldade,
        totalObrigatorios: total,
        temIngredientes: haveCount,
        faltantes: missing,
        percentual: Math.round(pct * 100),
        bucket,
        score,
      });
    }

    results.sort((a, b) => b.score - a.score);

    return {
      possivelAgora: results.filter((r) => r.bucket === 'possivelAgora'),
      quaseAgora: results.filter((r) => r.bucket === 'quaseAgora'),
      naoCompativel: results.filter((r) => r.bucket === 'naoCompativel'),
    };
  }

  // Compatibilidade detalhada para a tela de receita (usa a receita completa,
  // incluindo ingredientes opcionais, que nunca contam como faltantes).
  function detailCompat(recipeFull, userIngredientsRaw) {
    const userSet = toCanonicalSet(userIngredientsRaw);
    const obrig = recipeFull.ingredientes.map((i) => ({
      ...i,
      has: userHas(userSet, i.nome_normalizado),
    }));
    const opc = recipeFull.ingredientes_opcionais.map((i) => ({
      ...i,
      has: userHas(userSet, i.nome_normalizado),
    }));
    const total = obrig.length;
    const have = obrig.filter((i) => i.has).length;
    const missing = obrig.filter((i) => !i.has).map((i) => i.nome);
    return {
      obrig,
      opc,
      total,
      have,
      missing,
      percentual: total > 0 ? Math.round((have / total) * 100) : 100,
    };
  }

  global.TF_SEARCH = { rankRecipes, detailCompat, toCanonicalSet };
})(window);
