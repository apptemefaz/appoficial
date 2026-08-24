/* app.js — orquestra o Tem&Faz */
(function () {
  const state = {
    ingredients: [], // ingredientes confirmados pelo usuário (fonte oficial)
    photoConfirmedText: '',
    searchIndex: null,
    lastResults: null,
    viewStack: ['home'],
    exploreFilterTag: null,
    exploreQuery: '',
    exploreShown: 30,
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  // ---------------------------------------------------------------- init
  document.addEventListener('DOMContentLoaded', () => {
    renderIngredientChips();
    renderHomeCategories();
    wireTabs();
    wireHome();
    wirePhoto();
    wireExplore();
    wireFavoritesTab();
    wireBack();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('service-worker.js').catch(() => {});
    }
  });

  // ---------------------------------------------------------------- tabs/nav
  function wireTabs() {
    $$('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        state.viewStack = [tab];
        TF_UI.switchView(tab);
        if (tab === 'explore') renderExploreList(true);
        if (tab === 'favorites') renderFavoritesList('favoritas');
      });
    });
  }

  function pushView(view) {
    state.viewStack.push(view);
    TF_UI.switchView(view);
  }

  function wireBack() {
    $('#btn-back').addEventListener('click', () => {
      state.viewStack.pop();
      const prev = state.viewStack[state.viewStack.length - 1] || 'home';
      TF_UI.switchView(prev);
    });
  }

  // ---------------------------------------------------------------- home: ingredientes
  function renderIngredientChips() {
    const wrap = $('#ingredient-chips');
    wrap.innerHTML = state.ingredients.map((ing, idx) => `
      <span class="chip">${ing} <button data-idx="${idx}" aria-label="Remover ${ing}">×</button></span>
    `).join('');
    wrap.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => {
        state.ingredients.splice(Number(b.dataset.idx), 1);
        renderIngredientChips();
        updateGenerateButton();
      });
    });
    updateGenerateButton();
  }

  function addIngredient(text) {
    const clean = text.trim();
    if (!clean) return;
    if (!state.ingredients.some((i) => i.toLowerCase() === clean.toLowerCase())) {
      state.ingredients.push(clean);
    }
    renderIngredientChips();
  }

  function updateGenerateButton() {
    $('#btn-generate').disabled = state.ingredients.length === 0;
  }

  function wireHome() {
    const input = $('#input-ingredient');
    const addBtn = $('#btn-add-ingredient');
    const doAdd = () => { addIngredient(input.value); input.value = ''; input.focus(); };
    addBtn.addEventListener('click', doAdd);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doAdd(); } });

    $('#btn-generate').addEventListener('click', runGenerate);

    $('#btn-eom').addEventListener('click', () => {
      state.exploreFilterTag = 'econômicas';
      state.exploreQuery = '';
      state.viewStack = ['explore'];
      TF_UI.switchView('explore');
      $$('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === 'explore'));
      renderExploreList(true);
    });
  }

  function renderHomeCategories() {
    const wrap = $('#home-categories');
    wrap.innerHTML = TF_UI.CATEGORIES.map((c, idx) => `<button class="cat-pill" data-cat-idx="${idx}">${c.label}</button>`).join('');
    wrap.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => {
        const c = TF_UI.CATEGORIES[Number(b.dataset.catIdx)];
        state.exploreFilterTag = c.tag;
        state.exploreCategoryLabel = c.label;
        state.exploreQuery = '';
        state.viewStack = ['explore'];
        TF_UI.switchView('explore');
        $$('.tab-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === 'explore'));
        renderExploreList(true);
      });
    });
  }

  // ---------------------------------------------------------------- foto
  let photoFile = null;
  function wirePhoto() {
    const fileInput = $('#input-photo');
    $('#btn-choose-photo').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (!file) return;
      photoFile = file;
      const url = URL.createObjectURL(file);
      $('#photo-preview-wrap').innerHTML = `<div class="photo-preview"><img src="${url}" alt="Foto dos ingredientes enviada"></div>`;
      $('#photo-confirm-wrap').style.display = 'block';
      $('#input-photo-desc').focus();
    });

    const confirmDesc = () => {
      const val = $('#input-photo-desc').value.trim();
      if (!val) return;
      const parts = TF_NORMALIZE.splitFreeText(val);
      parts.forEach((p) => addIngredient(p));
      TF_UI.showToast('Ingredientes da foto adicionados à lista');
      $('#input-photo-desc').value = '';
    };
    $('#btn-add-photo-desc').addEventListener('click', confirmDesc);
    $('#input-photo-desc').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); confirmDesc(); } });
  }

  // ---------------------------------------------------------------- gerar receita
  const LOADING_MESSAGES = [
    'Analisando seus ingredientes...',
    'Procurando combinações...',
    'Encontrando a melhor receita para você...',
  ];

  async function ensureSearchIndex() {
    if (state.searchIndex) return state.searchIndex;
    state.searchIndex = await TF_DATA.loadSearchIndex();
    return state.searchIndex;
  }

  async function runGenerate() {
    if (state.ingredients.length === 0) return;
    const overlay = $('#loading-overlay');
    const msgEl = $('#loading-message');
    overlay.classList.add('active');
    let i = 0;
    msgEl.textContent = LOADING_MESSAGES[0];
    const interval = setInterval(() => {
      i = (i + 1) % LOADING_MESSAGES.length;
      msgEl.textContent = LOADING_MESSAGES[i];
    }, 900);

    const start = Date.now();
    let index;
    try {
      index = await ensureSearchIndex();
    } catch (e) {
      clearInterval(interval);
      overlay.classList.remove('active');
      TF_UI.showToast('Não foi possível carregar a base de receitas.');
      return;
    }
    const buckets = TF_SEARCH.rankRecipes(index, state.ingredients);
    state.lastResults = buckets;

    const elapsed = Date.now() - start;
    const wait = Math.max(0, 3000 - elapsed);
    setTimeout(() => {
      clearInterval(interval);
      overlay.classList.remove('active');
      state.viewStack = ['home', 'results'];
      TF_UI.switchView('results');
      TF_UI.renderResults($('#results-content'), buckets, state.ingredients);
      wireResultCards($('#results-content'));
    }, wait);
  }

  function wireResultCards(container) {
    container.querySelectorAll('.recipe-card').forEach((card) => {
      card.addEventListener('click', () => openDetail(card.dataset.id));
    });
  }

  // ---------------------------------------------------------------- explorar
  function wireExplore() {
    const input = $('#input-explore-search');
    let t;
    input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        state.exploreQuery = input.value.trim().toLowerCase();
        state.exploreFilterTag = null;
        state.exploreCategoryObj = null;
        $$('.tag-pill').forEach((p) => p.classList.remove('active'));
        renderExploreList(true);
      }, 250);
    });
    renderExploreTags();
    $('#btn-explore-more').addEventListener('click', () => {
      state.exploreShown += 30;
      renderExploreList(false);
    });
  }

  function renderExploreTags() {
    const wrap = $('#explore-tags');
    wrap.innerHTML = TF_UI.CATEGORIES.map((c, idx) => `<button class="tag-pill" data-cat-idx="${idx}">${c.label}</button>`).join('');
    wrap.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => {
        const c = TF_UI.CATEGORIES[Number(b.dataset.catIdx)];
        state.exploreFilterTag = c.tag;
        state.exploreCategoryObj = c;
        state.exploreQuery = '';
        $('#input-explore-search').value = '';
        wrap.querySelectorAll('.tag-pill').forEach((p) => p.classList.remove('active'));
        b.classList.add('active');
        renderExploreList(true);
      });
    });
  }

  async function renderExploreList(reset) {
    if (reset) state.exploreShown = 30;
    const listEl = $('#explore-list');
    const summaryEl = $('#explore-summary');
    listEl.innerHTML = '<div class="empty-state">Carregando receitas...</div>';
    let index;
    try {
      index = await ensureSearchIndex();
    } catch (e) {
      listEl.innerHTML = '<div class="empty-state">Não foi possível carregar as receitas.</div>';
      return;
    }

    let filtered = index;
    if (state.exploreFilterTag) {
      filtered = filtered.filter((r) => r.tags.includes(state.exploreFilterTag));
    } else if (state.exploreCategoryObj && state.exploreCategoryObj.match) {
      filtered = filtered.filter(state.exploreCategoryObj.match);
    } else if (state.exploreQuery) {
      const qTokens = TF_NORMALIZE.normalizeToken(state.exploreQuery)
        .split(' ')
        .filter(Boolean);
      filtered = filtered.filter((r) => {
        const haystack = [
          TF_NORMALIZE.normalizeToken(r.nome || ''),
          ...((r.obrig || []).map((ing) => TF_NORMALIZE.normalizeToken(ing || ''))),
          ...((r.tags || []).map((t) => TF_NORMALIZE.normalizeToken(t || ''))),
        ];
        return qTokens.every((tok) => haystack.some((h) => h.includes(tok)));
      });
    }

    summaryEl.textContent = `${filtered.length.toLocaleString('pt-BR')} receita${filtered.length === 1 ? '' : 's'} encontrada${filtered.length === 1 ? '' : 's'} de um acervo de 20.000`;

    const shown = filtered.slice(0, state.exploreShown);
    if (shown.length === 0) {
      listEl.innerHTML = '<div class="empty-state"><div class="emoji">🔍</div>Nenhuma receita encontrada com esse filtro.</div>';
    } else {
      listEl.innerHTML = shown.map(TF_UI.plainCardHTML).join('');
      listEl.querySelectorAll('.recipe-card').forEach((card) => {
        card.addEventListener('click', () => openDetail(card.dataset.id));
      });
    }
    $('#btn-explore-more').style.display = filtered.length > state.exploreShown ? 'inline-block' : 'none';
  }

  // ---------------------------------------------------------------- favoritos/historico
  function wireFavoritesTab() {
    $$('[data-favtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('[data-favtab]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderFavoritesList(btn.dataset.favtab);
      });
    });
  }

  function renderFavoritesList(which) {
    const listEl = $('#favorites-list');
    const items = which === 'historico' ? TF_STORE.getHistory() : TF_STORE.getFavorites();
    if (items.length === 0) {
      listEl.innerHTML = `<div class="empty-state"><div class="emoji">${which === 'historico' ? '🕓' : '❤️'}</div>${which === 'historico' ? 'Você ainda não visualizou nenhuma receita.' : 'Você ainda não favoritou nenhuma receita.'}</div>`;
      return;
    }
    listEl.innerHTML = items.map(TF_UI.plainCardHTML).join('');
    listEl.querySelectorAll('.recipe-card').forEach((card) => {
      card.addEventListener('click', () => openDetail(card.dataset.id));
    });
  }

  // ---------------------------------------------------------------- detalhe
  async function openDetail(id) {
    pushView('detail');
    const container = $('#detail-content');
    container.innerHTML = '<div class="empty-state">Carregando receita...</div>';
    const recipeFull = await TF_DATA.getFullRecipe(id);
    if (!recipeFull) {
      container.innerHTML = '<div class="empty-state">Receita não encontrada.</div>';
      return;
    }
    TF_STORE.pushHistory(recipeFull);
    const compat = TF_SEARCH.detailCompat(recipeFull, state.ingredients);
    const isFav = TF_STORE.isFavorite(recipeFull.id);
    TF_UI.renderDetail(container, recipeFull, compat, isFav);

    $('#btn-fav-toggle').addEventListener('click', () => {
      const nowFav = TF_STORE.toggleFavorite(recipeFull);
      $('#btn-fav-toggle').textContent = nowFav ? '💔 Remover dos favoritos' : '❤️ Favoritar';
      TF_UI.showToast(nowFav ? 'Receita adicionada aos favoritos' : 'Receita removida dos favoritos');
    });

    $('#btn-copy').addEventListener('click', async () => {
      const text = TF_UI.recipeToPlainText(recipeFull);
      try {
        await navigator.clipboard.writeText(text);
        TF_UI.showToast('Receita copiada!');
      } catch (e) {
        TF_UI.showToast('Não foi possível copiar automaticamente.');
      }
    });

    $('#btn-share').addEventListener('click', async () => {
      const text = TF_UI.recipeToPlainText(recipeFull);
      if (navigator.share) {
        try { await navigator.share({ title: recipeFull.nome, text }); } catch (e) { /* cancelado */ }
      } else {
        try {
          await navigator.clipboard.writeText(text);
          TF_UI.showToast('Link de compartilhamento indisponível — receita copiada para você colar onde quiser.');
        } catch (e) {
          TF_UI.showToast('Compartilhamento não disponível neste navegador.');
        }
      }
    });
  }
})();
