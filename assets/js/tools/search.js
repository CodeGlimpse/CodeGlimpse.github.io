import { matchesSearch } from '../search-core.js';

function mountCatalog() {
    const searchInput = document.getElementById('tool-search');
    if (!searchInput) return;

    const toolCards = Array.from(document.querySelectorAll('.tools-grid .tool-card'));
    const emptyState = document.getElementById('tool-search-empty');
    const categorySelect = document.getElementById('tool-category');
    const favoritesOnly = document.getElementById('tool-favorites-only');
    const countElement = document.getElementById('tool-catalog-count');
    const recentSection = document.getElementById('tool-recent');
    const recentList = document.getElementById('tool-recent-list');
    const storageKey = 'codeglimpse.tool-preferences';
    const finder = document.querySelector('[data-tool-finder]');
    const clear = finder.querySelector('[data-tool-search-clear]');
    let composing = false;
    const language = document.documentElement.lang.toLowerCase() === 'zh-cn' ? 'zh' : 'en';
    const countText = (visible, total) => language === 'zh'
        ? visible + ' / ' + total + ' 个工具'
        : visible + ' / ' + total + ' tools';

    function readPreferences(fallback = { favorites: [], recent: [] }) {
        let stored;
        try {
            stored = localStorage.getItem(storageKey);
        } catch {
            return fallback;
        }
        try {
            const value = JSON.parse(stored || '{}');
            return {
                favorites: Array.isArray(value?.favorites) ? value.favorites.slice(0, 50) : [],
                recent: Array.isArray(value?.recent) ? value.recent.slice(0, 20) : []
            };
        } catch {
            return { favorites: [], recent: [] };
        }
    }

    // All catalog controls use the same current-document state, even when storage is denied.
    let preferences = readPreferences();
    let hasUnpersistedChanges = false;

    function refreshPreferences() {
        if (!hasUnpersistedChanges) preferences = readPreferences(preferences);
    }

    function writePreferences() {
        preferences.favorites = preferences.favorites.slice(0, 50);
        preferences.recent = preferences.recent.slice(0, 20);
        try {
            localStorage.setItem(storageKey, JSON.stringify(preferences));
            hasUnpersistedChanges = false;
        } catch {
            // Keep unsaved choices for this document; do not claim they survive a reload.
            hasUnpersistedChanges = true;
        }
    }

    function updateFavoriteButtons(favorites) {
        toolCards.forEach((card) => {
            const id = card.dataset.toolId;
            const button = card.querySelector('[data-tool-favorite]');
            const saved = favorites.includes(id);
            card.dataset.favorite = String(saved);
            if (!button) return;
            button.setAttribute('aria-pressed', String(saved));
            button.textContent = saved ? '★' : '☆';
            button.title = saved
                ? (language === 'zh' ? '取消收藏' : 'Remove favorite')
                : (language === 'zh' ? '收藏工具' : 'Favorite tool');
            button.setAttribute('aria-label', button.title);
        });
    }

    function updateRecent(recent) {
        if (!recentSection || !recentList) return;
        recentList.replaceChildren();
        const cardsById = new Map(toolCards.map((card) => [card.dataset.toolId, card]));
        recent.slice(0, 5).forEach((id) => {
            const card = cardsById.get(id);
            const sourceLink = card?.querySelector('[data-tool-link]');
            if (!sourceLink) return;
            const link = document.createElement('a');
            link.className = 'tool-recent-link';
            link.href = sourceLink.href;
            link.textContent = card.querySelector('.tool-title')?.textContent || id;
            link.addEventListener('click', () => {
                refreshPreferences();
                preferences.recent = [id, ...preferences.recent.filter((item) => item !== id)];
                writePreferences();
            });
            recentList.appendChild(link);
        });
        recentSection.hidden = recentList.childElementCount === 0;
    }

    function applyFilters() {
        const searchTerm = searchInput.value;
        const category = categorySelect?.value || 'all';
        const onlyFavorites = favoritesOnly?.getAttribute('aria-pressed') === 'true';
        let visibleCount = 0;

        toolCards.forEach((card) => {
            const isVisible = matchesSearch(card.dataset.search, searchTerm)
                && (category === 'all' || card.dataset.category === category)
                && (!onlyFavorites || preferences.favorites.includes(card.dataset.toolId));
            card.hidden = !isVisible;
            if (isVisible) visibleCount += 1;
        });

        if (emptyState) emptyState.hidden = visibleCount > 0;
        const message = countText(visibleCount, toolCards.length);
        if (countElement && countElement.textContent !== message) countElement.textContent = message;
        clear.hidden = !searchInput.value;
    }

    toolCards.forEach((card) => {
        const links = card.querySelectorAll('[data-tool-link]');
        const favorite = card.querySelector('[data-tool-favorite]');
        links.forEach((link) => link.addEventListener('click', () => {
            refreshPreferences();
            preferences.recent = [card.dataset.toolId, ...preferences.recent.filter((id) => id !== card.dataset.toolId)];
            writePreferences();
            renderPreferences();
        }));
        favorite?.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            refreshPreferences();
            const index = preferences.favorites.indexOf(card.dataset.toolId);
            if (index >= 0) preferences.favorites.splice(index, 1);
            else preferences.favorites.unshift(card.dataset.toolId);
            writePreferences();
            renderPreferences();
        });
    });

    const reset = () => {
        searchInput.value = '';
        composing = false;
        applyFilters();
        searchInput.focus();
    };
    finder.addEventListener('submit', event => event.preventDefault());
    searchInput.addEventListener('compositionstart', () => { composing = true; });
    searchInput.addEventListener('compositionend', () => { composing = false; applyFilters(); });
    searchInput.addEventListener('input', event => { if (!composing && !event.isComposing) applyFilters(); });
    searchInput.addEventListener('search', applyFilters);
    searchInput.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !composing && searchInput.value) { event.preventDefault(); reset(); }
    });
    clear.addEventListener('click', reset);
    categorySelect?.addEventListener('change', applyFilters);
    favoritesOnly?.addEventListener('click', () => {
        const pressed = favoritesOnly.getAttribute('aria-pressed') !== 'true';
        favoritesOnly.setAttribute('aria-pressed', String(pressed));
        applyFilters();
    });

    function renderPreferences() {
        updateFavoriteButtons(preferences.favorites);
        updateRecent(preferences.recent);
        applyFilters();
    }

    window.addEventListener('storage', (event) => {
        if (event.key !== storageKey && event.key !== null) return;
        try {
            if (event.storageArea !== localStorage) return;
        } catch {
            return;
        }
        refreshPreferences();
        renderPreferences();
    });
    window.addEventListener('pageshow', (event) => {
        if (!event.persisted) return;
        refreshPreferences();
        renderPreferences();
    });

    renderPreferences();
    finder.hidden = false;
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountCatalog, { once: true });
else mountCatalog();
