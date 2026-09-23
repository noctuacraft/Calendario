/* ============================================
   Main Application Controller
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
    
    // 1. Initialize UI (Particles)
    UI.initParticles();

    // 2. Initialize Deck Builder
    DeckBuilder.init();

    // 3. Navigation Bindings
    
    // Landing -> Builder
    document.getElementById('btn-start-builder').addEventListener('click', () => {
        UI.navigateTo('screen-builder');
        // Initial search to populate something if empty
        if (document.getElementById('search-results').children.length <= 1) {
            document.getElementById('search-input').value = 'Dark Magician';
            document.getElementById('search-input').dispatchEvent(new Event('input'));
        }
    });

    // Landing -> Quick Duel
    document.getElementById('btn-quick-duel').addEventListener('click', async () => {
        const btn = document.getElementById('btn-quick-duel');
        const originalText = btn.innerHTML;
        btn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px;"></span> Generando...';
        btn.disabled = true;

        try {
            // Generate two random decks for a quick match
            const playerDeck = await AIDeckGenerator.generateDeck();
            const opponentDeck = await AIDeckGenerator.generateDeck();
            
            DeckBuilder.setDeck(playerDeck);
            UI.navigateTo('screen-duel');
            DuelSimulator.startDuel(playerDeck, opponentDeck);
        } catch (e) {
            UI.toast('Error al generar mazos rápidos', 'error');
            console.error(e);
        } finally {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    });

    // Builder -> Landing
    document.getElementById('btn-back-home').addEventListener('click', () => {
        UI.navigateTo('screen-landing');
    });

    // Builder -> Fight (Duel Simulator)
    document.getElementById('btn-fight').addEventListener('click', async () => {
        const playerDeck = DeckBuilder.getDeck();
        const validation = DeckValidator.validateDeck(playerDeck.main, playerDeck.extra, playerDeck.side);
        
        if (!validation.valid) {
            validation.errors.forEach(err => UI.toast(err, 'error'));
            return;
        }

        if (validation.warnings.length > 0) {
            validation.warnings.forEach(warn => UI.toast(warn, 'warning'));
        }

        const btn = document.getElementById('btn-fight');
        const originalText = btn.innerHTML;
        btn.innerHTML = 'Generando Oponente...';
        btn.disabled = true;

        try {
            // AI generates an independent deck
            const opponentDeck = await AIDeckGenerator.generateDeck();
            
            UI.navigateTo('screen-duel');
            DuelSimulator.startDuel(playerDeck, opponentDeck);
        } catch (e) {
            UI.toast('Error al generar el mazo oponente', 'error');
            console.error(e);
        } finally {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    });

    // Duel Result Modals -> Navigation
    document.getElementById('btn-back-builder').addEventListener('click', () => {
        UI.hideModal('duel-result-modal');
        UI.navigateTo('screen-builder');
    });

    document.getElementById('btn-result-home').addEventListener('click', () => {
        UI.hideModal('duel-result-modal');
        UI.navigateTo('screen-landing');
    });

    document.getElementById('btn-rematch').addEventListener('click', async () => {
        UI.hideModal('duel-result-modal');
        
        // Use the current player deck, but generate a NEW opponent
        const playerDeck = DeckBuilder.getDeck();
        UI.toast('Generando nuevo oponente...', 'info');
        
        try {
            const opponentDeck = await AIDeckGenerator.generateDeck();
            DuelSimulator.startDuel(playerDeck, opponentDeck);
        } catch (e) {
            UI.toast('Error al iniciar revancha', 'error');
        }
    });

});
