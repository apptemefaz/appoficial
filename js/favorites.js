/* favorites.js — favoritos e histórico em localStorage (sem servidor) */
(function (global) {
  const FAV_KEY = 'temefaz:favoritos';
  const HIST_KEY = 'temefaz:historico';
  const MAX_HISTORY = 30;

  function readList(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }
  function writeList(key, list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch (e) {
      /* localStorage indisponível: segue sem persistir */
    }
  }

  function getFavorites() { return readList(FAV_KEY); }
  function isFavorite(id) { return getFavorites().some((f) => f.id === id); }
  function toggleFavorite(recipe) {
    let list = getFavorites();
    if (list.some((f) => f.id === recipe.id)) {
      list = list.filter((f) => f.id !== recipe.id);
    } else {
      list.unshift({ id: recipe.id, nome: recipe.nome, categoria: recipe.categoria });
    }
    writeList(FAV_KEY, list);
    return list.some((f) => f.id === recipe.id);
  }

  function getHistory() { return readList(HIST_KEY); }
  function pushHistory(recipe) {
    let list = getHistory().filter((h) => h.id !== recipe.id);
    list.unshift({ id: recipe.id, nome: recipe.nome, categoria: recipe.categoria, ts: Date.now() });
    if (list.length > MAX_HISTORY) list = list.slice(0, MAX_HISTORY);
    writeList(HIST_KEY, list);
  }
  function clearHistory() { writeList(HIST_KEY, []); }

  global.TF_STORE = { getFavorites, isFavorite, toggleFavorite, getHistory, pushHistory, clearHistory };
})(window);
