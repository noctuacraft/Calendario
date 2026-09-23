/* ============================================
   Deck Builder — Card Search & Deck Construction
   ============================================ */

const DeckBuilder = (() => {
    // State
    let mainDeck = [];
    let extraDeck = [];
    let sideDeck = [];
    let searchDebounceTimer = null;

    function init() {
        bindEvents();
        loadArchetypeFilter();
    }

    function bindEvents() {
        // Search input
        const searchInput = document.getElementById('search-input');
        searchInput.addEventListener('input', UI.debounce(handleSearch, 400));
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleSearch();
        });

        // Filters
        document.getElementById('filter-type').addEventListener('change', () => handleSearch());
        document.getElementById('filter-archetype').addEventListener('change', () => handleSearch());
        document.getElementById('filter-sort').addEventListener('change', () => handleSearch());

        document.getElementById('btn-show-all').addEventListener('click', () => {
            document.getElementById('search-input').value = '';
            document.getElementById('filter-type').value = '';
            document.getElementById('filter-archetype').value = '';
            document.getElementById('filter-sort').value = '';
            handleSearch(true);
        });

        // Modal close
        document.getElementById('modal-close-btn').addEventListener('click', () => {
            UI.hideModal('card-detail-modal');
        });
        document.querySelector('#card-detail-modal .modal-overlay').addEventListener('click', () => {
            UI.hideModal('card-detail-modal');
        });

        // AI Modal Events
        document.getElementById('btn-open-ai').addEventListener('click', () => {
            UI.showModal('ai-generator-modal');
        });
        document.getElementById('ai-close-btn').addEventListener('click', () => {
            UI.hideModal('ai-generator-modal');
        });
        document.querySelector('#ai-generator-modal .modal-overlay').addEventListener('click', () => {
            UI.hideModal('ai-generator-modal');
        });
        document.getElementById('btn-generate-ai').addEventListener('click', handleAIGeneration);

        // AI Report Modal Events
        const closeReport = () => UI.hideModal('ai-report-modal');
        document.getElementById('ai-report-close-btn').addEventListener('click', closeReport);
        document.getElementById('ai-report-ok-btn').addEventListener('click', closeReport);
        document.querySelector('#ai-report-modal .modal-overlay').addEventListener('click', closeReport);

        // Clear deck
        document.getElementById('btn-clear-deck').addEventListener('click', clearDeck);
    }

    async function handleAIGeneration() {
        const prompt = document.getElementById('ai-prompt-input').value.trim();
        if (!prompt) {
            UI.toast('Por favor, describe el mazo que quieres', 'warning');
            return;
        }

        const includeSpells = document.getElementById('ai-include-spells').checked;
        const includeTraps = document.getElementById('ai-include-traps').checked;

        const btn = document.getElementById('btn-generate-ai');
        const loading = document.getElementById('ai-loading');
        
        btn.disabled = true;
        loading.classList.remove('hidden');

        try {
            const deckData = await AIService.generateDeckFromPrompt(prompt, includeSpells, includeTraps);
            
            // Clear current deck to make room
            clearDeck();

            let omittedCards = 0;
            let omittedDetails = []; // { name, reason }

            // Collect all unique card names from the AI response
            const allNames = [];
            
            for (const section of ['main', 'extra', 'side']) {
                if (deckData[section] && Array.isArray(deckData[section])) {
                    for (const name of deckData[section]) {
                        allNames.push({ name, zone: section });
                    }
                }
            }

            // Build a cache of cards: search each unique name once
            const cardCache = {};
            const uniqueNames = [...new Set(allNames.map(n => n.name))];
            
            for (const name of uniqueNames) {
                let card = await YGOApi.getCardByName(name);
                
                if (!card) {
                    const fuzzyResults = await YGOApi.searchCards(name);
                    if (Array.isArray(fuzzyResults) && fuzzyResults.length > 0) {
                        card = fuzzyResults[0];
                    }
                }
                
                if (card) {
                    cardCache[name] = card;
                }
            }

            // Now process all entries using the cached cards
            for (const entry of allNames) {
                const card = cardCache[entry.name];
                
                if (!card) {
                    omittedCards++;
                    omittedDetails.push({ name: entry.name, reason: 'No encontrada en la base de datos' });
                    continue;
                }

                let zone = entry.zone;
                if (zone === 'main' && YGOApi.isExtraDeckCard(card)) {
                    zone = 'extra';
                }

                const validation = DeckValidator.canAddCard(card, zone, mainDeck, extraDeck, sideDeck);
                if (validation.allowed) {
                    if (zone === 'main') mainDeck.push(card);
                    else if (zone === 'extra') extraDeck.push(card);
                    else sideDeck.push(card);
                } else {
                    omittedCards++;
                    omittedDetails.push({ name: entry.name, reason: validation.reason || 'Limite de copias o Banlist' });
                }
            }

            // Show persistent report modal
            renderDeck();
            updateFightButton();
            UI.hideModal('ai-generator-modal');
            showAIReport(mainDeck.length, extraDeck.length, sideDeck.length, omittedCards, omittedDetails);

        } catch (error) {
            UI.toast(error.message || 'Hubo un error al generar el mazo', 'error');
        } finally {
            btn.disabled = false;
            loading.classList.add('hidden');
        }
    }

    function showAIReport(mainCount, extraCount, sideCount, omittedCount, omittedDetails) {
        const summaryEl = document.getElementById('ai-report-summary');
        const omittedSection = document.getElementById('ai-report-omitted');
        const listEl = document.getElementById('ai-report-list');

        // Summary
        let summaryHTML = `<strong>Mazo generado exitosamente</strong><br>`;
        summaryHTML += `Main Deck: ${mainCount} cartas | Extra Deck: ${extraCount} cartas | Side Deck: ${sideCount} cartas`;
        
        if (omittedCount > 0) {
            summaryEl.style.background = 'rgba(245, 158, 11, 0.15)';
            summaryEl.style.borderColor = 'rgba(245, 158, 11, 0.3)';
            summaryEl.style.color = 'var(--accent-orange)';
            summaryHTML += `<br><br><strong>${omittedCount} cartas fueron omitidas</strong>`;
        } else {
            summaryEl.style.background = 'rgba(16, 185, 129, 0.15)';
            summaryEl.style.borderColor = 'rgba(16, 185, 129, 0.3)';
            summaryEl.style.color = 'var(--accent-green)';
        }
        summaryEl.innerHTML = summaryHTML;

        // Omitted list
        if (omittedCount > 0 && omittedDetails.length > 0) {
            omittedSection.classList.remove('hidden');
            let listHTML = '';
            omittedDetails.forEach(item => {
                listHTML += `<div style="padding: 6px 10px; margin-bottom: 4px; border-radius: 6px; background: rgba(239, 68, 68, 0.1); border-left: 3px solid var(--accent-red);">
                    <strong style="color: var(--text-primary);">${item.name}</strong>
                    <span style="color: var(--text-muted); margin-left: 8px; font-size: 0.85rem;">${item.reason}</span>
                </div>`;
            });
            listEl.innerHTML = listHTML;
        } else {
            omittedSection.classList.add('hidden');
        }

        UI.showModal('ai-report-modal');
    }

    async function loadArchetypeFilter() {
        try {
            const archetypes = await YGOApi.getAllArchetypes();
            const select = document.getElementById('filter-archetype');
            archetypes.forEach(arch => {
                const opt = document.createElement('option');
                opt.value = arch.archetype_name;
                opt.textContent = arch.archetype_name;
                select.appendChild(opt);
            });
        } catch (err) {
            console.warn('Failed to load archetypes:', err);
        }
    }

    async function handleSearch(forceAll = false) {
        const query = document.getElementById('search-input').value.trim();
        const typeFilter = document.getElementById('filter-type').value;
        const archFilter = document.getElementById('filter-archetype').value;
        const sortFilter = document.getElementById('filter-sort').value;

        if (!query && !typeFilter && !archFilter && !sortFilter && !forceAll) {
            renderSearchResults([]);
            return;
        }

        // Show loading
        document.getElementById('search-results').innerHTML = '';
        document.getElementById('search-loading').classList.remove('hidden');

        try {
            let cards;
            if (forceAll) {
                // When asking for ALL with no query, just fetch staples to have a good curated list to show
                cards = await YGOApi.getStaples();
            } else {
                cards = await YGOApi.searchCards(query, {
                    type: typeFilter,
                    archetype: archFilter,
                    sort: sortFilter
                });
            }
            renderSearchResults(cards);
        } catch (err) {
            UI.toast('Error al buscar cartas', 'error');
            renderSearchResults([]);
        } finally {
            document.getElementById('search-loading').classList.add('hidden');
        }
    }

    function renderSearchResults(cards) {
        const container = document.getElementById('search-results');
        container.innerHTML = '';

        if (cards.length === 0) {
            container.innerHTML = '<div class="search-placeholder"><p>🔍 No se encontraron cartas</p></div>';
            return;
        }

        cards.forEach(card => {
            const thumb = UI.createCardThumb(card, {
                onClick: (c) => showCardOptions(c),
                onRightClick: (c) => quickAddCard(c)
            });
            container.appendChild(thumb);
        });
    }

    function showCardOptions(card) {
        UI.showCardDetail(card, {
            addToMain: (c) => {
                addCard(c, 'main');
                UI.hideModal('card-detail-modal');
            },
            addToExtra: (c) => {
                addCard(c, 'extra');
                UI.hideModal('card-detail-modal');
            },
            addToSide: (c) => {
                addCard(c, 'side');
                UI.hideModal('card-detail-modal');
            }
        });
    }

    function quickAddCard(card) {
        const isExtra = YGOApi.isExtraDeckCard(card);
        addCard(card, isExtra ? 'extra' : 'main');
    }

    function addCard(card, zone, showToast = true) {
        const validation = DeckValidator.canAddCard(card, zone, mainDeck, extraDeck, sideDeck);
        if (!validation.allowed) {
            if (showToast) UI.toast(validation.reason, 'error');
            return;
        }

        if (zone === 'main') mainDeck.push(card);
        else if (zone === 'extra') extraDeck.push(card);
        else if (zone === 'side') sideDeck.push(card);

        if (showToast) UI.toast(`${card.name} añadida al ${zone === 'main' ? 'Main Deck' : zone === 'extra' ? 'Extra Deck' : 'Side Deck'}`, 'success');
        renderDeck();
        updateFightButton();
    }

    function removeCard(card, zone) {
        let deck;
        if (zone === 'main') deck = mainDeck;
        else if (zone === 'extra') deck = extraDeck;
        else deck = sideDeck;

        const idx = deck.findIndex(c => c.id === card.id);
        if (idx !== -1) {
            deck.splice(idx, 1);
            renderDeck();
            updateFightButton();
        }
    }

    function clearDeck() {
        mainDeck = [];
        extraDeck = [];
        sideDeck = [];
        renderDeck();
        updateFightButton();
        UI.toast('Mazo limpiado', 'info');
    }

    function renderDeck() {
        renderDeckZone('main-deck-grid', mainDeck, 'main');
        renderDeckZone('extra-deck-grid', extraDeck, 'extra');
        renderDeckZone('side-deck-grid', sideDeck, 'side');
        updateCounters();
        SynergyEngine.renderAnalysis(mainDeck, extraDeck);
    }

    function renderDeckZone(containerId, deck, zone) {
        const container = document.getElementById(containerId);
        container.innerHTML = '';

        if (deck.length === 0) {
            if (zone === 'main') {
                container.innerHTML = '<div class="deck-grid-empty"><p>Busca cartas a la izquierda y haz clic para agregarlas</p></div>';
            }
            return;
        }

        // Group cards and show them individually
        deck.forEach((card, idx) => {
            const thumb = UI.createCardThumb(card, {
                showRemove: true,
                onClick: (c) => showCardOptions(c),
                onRemove: (c) => removeCard(c, zone)
            });
            container.appendChild(thumb);
        });
    }

    function updateCounters() {
        // Main deck counter
        const mainCounter = document.getElementById('main-deck-count');
        mainCounter.textContent = `${mainDeck.length} / 40-60`;
        mainCounter.className = 'deck-counter';
        if (mainDeck.length >= 40 && mainDeck.length <= 60) mainCounter.classList.add('valid');
        else if (mainDeck.length > 30) mainCounter.classList.add('warning');
        else if (mainDeck.length > 0) mainCounter.classList.add('error');

        // Extra deck counter
        const extraCounter = document.getElementById('extra-deck-count');
        extraCounter.textContent = `${extraDeck.length} / 15`;
        extraCounter.className = 'deck-counter';
        if (extraDeck.length > 0 && extraDeck.length <= 15) extraCounter.classList.add('valid');
        else if (extraDeck.length > 15) extraCounter.classList.add('error');

        // Side deck counter
        const sideCounter = document.getElementById('side-deck-count');
        sideCounter.textContent = `${sideDeck.length} / 15`;
        sideCounter.className = 'deck-counter';
        if (sideDeck.length > 0 && sideDeck.length <= 15) sideCounter.classList.add('valid');
        else if (sideDeck.length > 15) sideCounter.classList.add('error');
    }

    function updateFightButton() {
        const btn = document.getElementById('btn-fight');
        const ready = DeckValidator.isDuelReady(mainDeck);
        btn.disabled = !ready;
        if (ready) {
            btn.title = '¡Tu mazo está listo para el duelo!';
        } else {
            btn.title = `Necesitas al menos 40 cartas en el Main Deck (tienes ${mainDeck.length})`;
        }
    }

    function getDeck() {
        return {
            main: [...mainDeck],
            extra: [...extraDeck],
            side: [...sideDeck]
        };
    }

    function setDeck(deck) {
        mainDeck = deck.main || [];
        extraDeck = deck.extra || [];
        sideDeck = deck.side || [];
        renderDeck();
        updateFightButton();
    }

    return {
        init,
        getDeck,
        setDeck,
        clearDeck,
        addCard,
        renderDeck
    };
})();
