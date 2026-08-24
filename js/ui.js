/* ui.js — funções de renderização e navegação entre telas */
(function (global) {
  const CATEGORY_EMOJI = {
    'Almoço': '🍛', 'Massas': '🍝', 'Café da manhã': '🍳', 'Lanches': '🥪',
    'Bolos': '🍰', 'Sobremesas': '🍮', 'Jantar': '🍲', 'Batatas': '🥔',
  };
  function emojiFor(categoria) { return CATEGORY_EMOJI[categoria] || '🍽️'; }

  const CATEGORIES = [
    { tag: null, label: '🍛 Almoço', match: (r) => r.categoria === 'Almoço' },
    { tag: null, label: '🍝 Massas', match: (r) => r.categoria === 'Massas' },
    { tag: null, label: '🍳 Café da manhã', match: (r) => r.categoria === 'Café da manhã' },
    { tag: null, label: '🥪 Lanches', match: (r) => r.categoria === 'Lanches' },
    { tag: null, label: '🍰 Bolos', match: (r) => r.categoria === 'Bolos' },
    { tag: null, label: '🍮 Sobremesas', match: (r) => r.categoria === 'Sobremesas' },
    { tag: null, label: '🍲 Jantar', match: (r) => r.categoria === 'Jantar' },
    { tag: null, label: '🥔 Batatas', match: (r) => r.categoria === 'Batatas' },
    { tag: 'econômicas', label: '💰 Econômicas' },
    { tag: 'com o que tem em casa', label: '🏠 Com o que tem em casa' },
    { tag: 'poucos ingredientes', label: '🧺 Poucos ingredientes' },
    { tag: 'fim do mês', label: '📦 Fim do mês' },
  ];

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function switchView(viewId) {
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    document.getElementById('view-' + viewId).classList.add('active');
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === viewId);
    });
    const backBtn = document.getElementById('btn-back');
    backBtn.style.display = (viewId === 'results' || viewId === 'detail') ? 'flex' : 'none';
    window.scrollTo(0, 0);
  }

  function badgeFor(item) {
    if (item.bucket === 'possivelAgora' || item.percentual === 100) {
      return `<span class="badge badge-ok">✓ Você tem tudo</span>`;
    }
    const n = item.faltantes ? item.faltantes.length : 0;
    return `<span class="badge badge-warn">Falta ${n} ${n === 1 ? 'ingrediente' : 'ingredientes'}</span>`;
  }

  function recipeCardHTML(item) {
    const missing = item.faltantes && item.faltantes.length
      ? `<div class="recipe-card-meta">Falta: ${item.faltantes.join(', ')}</div>` : '';
    return `
      <div class="recipe-card" data-id="${item.id}">
        <div class="recipe-thumb">${emojiFor(item.categoria)}</div>
        <div class="recipe-card-body">
          <h3>${item.nome}</h3>
          ${badgeFor(item)}
          <div class="recipe-card-meta">${item.tempo_total_min ? '⏱ ' + item.tempo_total_min + ' min · ' : ''}${item.dificuldade || ''}</div>
          ${missing}
        </div>
      </div>`;
  }

  function plainCardHTML(r) {
    return `
      <div class="recipe-card" data-id="${r.id}">
        <div class="recipe-thumb">${emojiFor(r.categoria)}</div>
        <div class="recipe-card-body">
          <h3>${r.nome}</h3>
          <div class="recipe-card-meta">${r.categoria}${r.tempo_total_min ? ' · ⏱ ' + r.tempo_total_min + ' min' : ''}</div>
        </div>
      </div>`;
  }

  function renderResults(container, buckets, userIngredients) {
    const { possivelAgora, quaseAgora, naoCompativel } = buckets;

    if (possivelAgora.length === 0 && quaseAgora.length === 0 && naoCompativel.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="emoji">🔍</div>
          <h3>Não encontramos receitas com esses ingredientes ainda</h3>
          <p>Tente adicionar mais um ingrediente ou veja as receitas econômicas.</p>
        </div>`;
      return;
    }

    let html = '';
    if (possivelAgora.length) {
      html += `<div class="result-summary">Encontramos ${possivelAgora.length} receita${possivelAgora.length > 1 ? 's' : ''} que você pode fazer agora!</div>`;
      html += `<div class="section-title">Melhor combinação</div>`;
      html += possivelAgora.slice(0, 40).map(recipeCardHTML).join('');
    } else if (quaseAgora.length) {
      html += `<div class="result-summary">Não encontramos uma receita só com esses ingredientes, mas encontramos estas opções bem próximas:</div>`;
    }

    if (quaseAgora.length) {
      html += `<div class="section-title">Quase lá — com mais 1 ou 2 ingredientes</div>`;
      html += quaseAgora.slice(0, 20).map(recipeCardHTML).join('');
    }

    if (naoCompativel.length && possivelAgora.length === 0) {
      html += `<div class="section-title">Outras opções próximas</div>`;
      html += naoCompativel.slice(0, 10).map(recipeCardHTML).join('');
    }

    container.innerHTML = html;
  }

  function renderDetail(container, recipeFull, compat, isFav) {
    const missingLine = compat.missing.length
      ? `<div class="missing-line">Falta: ${compat.missing.join(', ')}</div>`
      : `<div class="missing-line">Você tem todos os ingredientes obrigatórios. 🎉</div>`;

    const ingHTML = compat.obrig.map((i) => `
      <li>
        <span class="ing-dot ${i.has ? 'have' : 'missing'}"></span>
        ${i.nome}
        <span class="ing-qty">${i.quantidade}</span>
      </li>`).join('') + compat.opc.map((i) => `
      <li>
        <span class="ing-dot optional"></span>
        ${i.nome} <span style="color:var(--color-ink-soft); font-size:12px;">(opcional)</span>
        <span class="ing-qty">${i.quantidade}</span>
      </li>`).join('');

    const stepsHTML = recipeFull.modo_preparo.map((s, idx) => `
      <li class="step-item">
        <div class="step-num">${idx + 1}</div>
        <div>
          <h3>${s.titulo}</h3>
          <p>${s.texto}</p>
        </div>
      </li>`).join('');

    const metaHTML = `
      <div class="meta-grid">
        <div class="meta-item"><div class="label">Preparo</div><div class="value">${recipeFull.tempo_preparo_min} min</div></div>
        <div class="meta-item"><div class="label">Cozimento</div><div class="value">${recipeFull.tempo_cozimento_min} min</div></div>
        <div class="meta-item"><div class="label">Rendimento</div><div class="value">${recipeFull.rendimento}</div></div>
        <div class="meta-item"><div class="label">Dificuldade</div><div class="value">${recipeFull.dificuldade}</div></div>
        ${recipeFull.temperatura_forno_c ? `<div class="meta-item"><div class="label">Forno</div><div class="value">${recipeFull.temperatura_forno_c}°C</div></div>` : ''}
        <div class="meta-item"><div class="label">Tempo total</div><div class="value">${recipeFull.tempo_total_min} min</div></div>
      </div>`;

    container.innerHTML = `
      <div class="detail-hero">
        <h1>${recipeFull.nome}</h1>
        <div class="compat-row">
          <div class="compat-pct">${compat.percentual}%</div>
          <div class="compat-bar"><div class="compat-bar-fill" style="width:${compat.percentual}%"></div></div>
        </div>
        <div style="font-size:13px; color:#DCE7E1; margin-top:4px;">Você tem ${compat.have} de ${compat.total} ingredientes obrigatórios</div>
        ${missingLine}
      </div>
      ${metaHTML}
      <div class="section-title">Ingredientes</div>
      <ul class="ing-list">${ingHTML}</ul>
      <div class="section-title">Modo de preparo</div>
      <ol class="step-list">${stepsHTML}</ol>
      <div class="detail-actions">
        <button class="btn btn-primary" id="btn-fav-toggle">${isFav ? '💔 Remover dos favoritos' : '❤️ Favoritar'}</button>
        <button class="btn btn-ghost" id="btn-copy">📋 Copiar receita</button>
        <button class="btn btn-ghost" id="btn-share">📤 Compartilhar</button>
      </div>`;
  }

  function recipeToPlainText(recipeFull) {
    const ing = recipeFull.ingredientes.map((i) => `- ${i.nome} (${i.quantidade})`).join('\n');
    const opc = recipeFull.ingredientes_opcionais.length
      ? '\nOpcionais:\n' + recipeFull.ingredientes_opcionais.map((i) => `- ${i.nome}`).join('\n') : '';
    const steps = recipeFull.modo_preparo.map((s, i) => `${i + 1}. ${s.titulo}: ${s.texto}`).join('\n');
    return `${recipeFull.nome}\n\nIngredientes:\n${ing}${opc}\n\nModo de preparo:\n${steps}\n\nRendimento: ${recipeFull.rendimento} · Tempo total: ${recipeFull.tempo_total_min} min`;
  }

  global.TF_UI = {
    switchView, showToast, renderResults, renderDetail, recipeToPlainText,
    plainCardHTML, CATEGORIES, emojiFor,
  };
})(window);
