/* ============================================
   AI Deck Generator — Generates opponent decks
   ============================================ */

const AIDeckGenerator = (() => {
    // Curated list of functional, competitive archetypes
    const ARCHETYPES = [
        'Blue-Eyes', 'Dark Magician', 'HERO', 'Cyber Dragon',
        'Salamangreat', 'Sky Striker', 'Eldlich', 'Dragonmaid',
        'Shaddoll', 'Branded', 'Despia', 'Swordsoul',
        'Tri-Brigade', 'Virtual World', 'Dogmatika',
        'Thunder Dragon', 'Dinosaur', 'Invoked',
        'Phantom Knights', 'Zoodiac', 'Adamancipator',
        'Altergeist', 'Madolche', 'Marincess',
        'Evil Twin', 'Live Twin', 'Springans',
        'Unchained', 'Plunder Patroll', 'Ancient Warriors',
        'Drytron', 'Floowandereeze', 'Spright',
        'Tearlaments', 'Kashtira', 'Purrely'
    ];

    // Essential staple card names for the AI to include
    const HAND_TRAP_NAMES = [
        'Ash Blossom & Joyous Spring',
        'Effect Veiler',
        'Ghost Ogre & Snow Rabbit',
        'Infinite Impermanence',
        'Ghost Belle & Haunted Mansion'
    ];

    const BOARD_BREAKER_NAMES = [
        'Lightning Storm',
        'Raigeki',
        'Harpie\'s Feather Duster',
        'Dark Hole',
        'Book of Moon'
    ];

    const GENERIC_SPELL_NAMES = [
        'Monster Reborn',
        'Pot of Desires',
        'Pot of Prosperity',
        'Called by the Grave',
        'Foolish Burial'
    ];

    /**
     * Generate a complete competitive deck for the AI opponent.
     * Does NOT look at the player's deck — fully independent.
     */
    async function generateDeck() {
        // 1. Pick a random archetype
        const archetype = ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)];
        console.log(`[AI] Generating deck with archetype: ${archetype}`);

        // 2. Get archetype cards from API
        let archetypeCards = await YGOApi.getArchetypeCards(archetype);

        if (archetypeCards.length < 10) {
            // Fallback to a well-known archetype
            archetypeCards = await YGOApi.getArchetypeCards('Blue-Eyes');
        }

        // 3. Separate into main deck and extra deck cards
        const mainCandidates = archetypeCards.filter(c => !YGOApi.isExtraDeckCard(c));
        const extraCandidates = archetypeCards.filter(c => YGOApi.isExtraDeckCard(c));

        // 4. Score and sort main deck candidates
        const scoredMain = mainCandidates.map(c => ({
            card: c,
            score: scoreCard(c, archetype)
        })).sort((a, b) => b.score - a.score);

        // 5. Build main deck core (22-28 cards from archetype)
        const mainDeck = [];
        const usedNames = new Set();

        for (const { card } of scoredMain) {
            if (mainDeck.length >= 26) break;
            const ban = YGOApi.getBanlistStatus(card);
            if (ban.max === 0) continue;

            const currentCount = mainDeck.filter(c => c.name === card.name).length;
            const maxCopies = Math.min(ban.max, getIdealCopies(card, archetype));

            for (let i = currentCount; i < maxCopies && mainDeck.length < 26; i++) {
                mainDeck.push(card);
            }
            usedNames.add(card.name);
        }

        // 6. Add staples (hand traps, board breakers, generic spells)
        await addStaples(mainDeck, usedNames);

        // 7. Fill to 40 if needed
        await fillDeck(mainDeck, usedNames, scoredMain);

        // 8. Build Extra Deck (up to 15)
        const extraDeck = buildExtraDeck(extraCandidates, mainDeck);

        return {
            main: mainDeck.slice(0, 60),
            extra: extraDeck.slice(0, 15),
            side: [],
            archetype
        };
    }

    /**
     * Score a card for inclusion priority
     */
    function scoreCard(card, archetype) {
        let score = 0;
        const desc = (card.desc || '').toLowerCase();

        // Searchers are king
        if (desc.includes('add') && desc.includes('from your deck')) score += 50;
        if (desc.includes('search')) score += 40;

        // Special summon enablers
        if (desc.includes('special summon')) score += 30;

        // Draw power
        if (desc.includes('draw')) score += 25;

        // Destruction/Negation
        if (desc.includes('negate')) score += 35;
        if (desc.includes('destroy')) score += 20;
        if (desc.includes('banish')) score += 18;
        if (desc.includes('send') && desc.includes('graveyard')) score += 15;

        // Prefer lower level monsters (easier to summon)
        if (card.level !== undefined) {
            if (card.level <= 4) score += 15;
            else if (card.level <= 6) score += 5;
        }

        // Spell/Trap cards
        if (card.type && card.type.includes('Spell')) score += 10;
        if (card.type && card.type.includes('Trap')) score += 5;

        // Archetype name in description (internal synergy)
        if (archetype && desc.includes(archetype.toLowerCase())) score += 20;

        // ATK bonus for boss monsters
        if (card.atk >= 2500) score += 10;

        return score;
    }

    /**
     * Determine ideal copies of a card
     */
    function getIdealCopies(card, archetype) {
        const desc = (card.desc || '').toLowerCase();

        // Key cards: 3 copies
        if (desc.includes('add') && desc.includes('from your deck')) return 3;
        if (desc.includes('search')) return 3;

        // Combo starters: 3 copies
        if (desc.includes('if this card is normal summoned') || desc.includes('if this card is special summoned')) {
            if (card.level && card.level <= 4) return 3;
        }

        // High-level boss monsters: 1-2 copies
        if (card.level && card.level >= 7) return 1;
        if (card.atk && card.atk >= 3000) return 1;

        // Generic archetype cards: 2 copies
        return 2;
    }

    /**
     * Add staple cards to the deck
     */
    async function addStaples(deck, usedNames) {
        const stapleNames = [];

        // Add 3-4 hand traps
        const shuffledHT = shuffle([...HAND_TRAP_NAMES]);
        for (let i = 0; i < 2 && i < shuffledHT.length; i++) {
            stapleNames.push({ name: shuffledHT[i], copies: 2 });
        }

        // Add 1-2 board breakers
        const shuffledBB = shuffle([...BOARD_BREAKER_NAMES]);
        stapleNames.push({ name: shuffledBB[0], copies: 1 });

        // Add 1-2 generic spells
        const shuffledGS = shuffle([...GENERIC_SPELL_NAMES]);
        stapleNames.push({ name: shuffledGS[0], copies: 1 });

        for (const { name, copies } of stapleNames) {
            if (usedNames.has(name)) continue;
            try {
                const card = await YGOApi.getCardByName(name);
                if (!card) continue;
                const ban = YGOApi.getBanlistStatus(card);
                if (ban.max === 0) continue;
                const maxAdd = Math.min(copies, ban.max);
                for (let i = 0; i < maxAdd && deck.length < 40; i++) {
                    deck.push(card);
                }
                usedNames.add(name);
            } catch {
                // Skip if card not found
            }
        }
    }

    /**
     * Fill deck to 40 cards if needed
     */
    async function fillDeck(deck, usedNames, scoredMain) {
        // First try remaining archetype cards
        for (const { card } of scoredMain) {
            if (deck.length >= 40) break;
            const currentCount = deck.filter(c => c.name === card.name).length;
            const ban = YGOApi.getBanlistStatus(card);
            if (ban.max === 0) continue;
            if (currentCount < ban.max && currentCount < 3) {
                deck.push(card);
            }
        }

        // If still not enough, add more hand traps
        if (deck.length < 40) {
            for (const name of HAND_TRAP_NAMES) {
                if (deck.length >= 40) break;
                const currentCount = deck.filter(c => c.name === name).length;
                if (currentCount >= 3) continue;
                try {
                    const card = await YGOApi.getCardByName(name);
                    if (!card) continue;
                    const ban = YGOApi.getBanlistStatus(card);
                    while (deck.length < 40 && deck.filter(c => c.name === name).length < Math.min(3, ban.max)) {
                        deck.push(card);
                    }
                } catch { /* skip */ }
            }
        }

        // Last resort: add generic board breakers
        if (deck.length < 40) {
            for (const name of [...BOARD_BREAKER_NAMES, ...GENERIC_SPELL_NAMES]) {
                if (deck.length >= 40) break;
                const currentCount = deck.filter(c => c.name === name).length;
                if (currentCount >= 3) continue;
                try {
                    const card = await YGOApi.getCardByName(name);
                    if (!card) continue;
                    const ban = YGOApi.getBanlistStatus(card);
                    while (deck.length < 40 && deck.filter(c => c.name === name).length < Math.min(3, ban.max)) {
                        deck.push(card);
                    }
                } catch { /* skip */ }
            }
        }
    }

    /**
     * Build an Extra Deck from archetype extra deck cards
     */
    function buildExtraDeck(extraCandidates, mainDeck) {
        const extraDeck = [];
        const usedNames = new Set();

        // Score extra deck cards
        const scored = extraCandidates.map(c => ({
            card: c,
            score: scoreExtraDeckCard(c, mainDeck)
        })).sort((a, b) => b.score - a.score);

        for (const { card } of scored) {
            if (extraDeck.length >= 15) break;
            const ban = YGOApi.getBanlistStatus(card);
            if (ban.max === 0) continue;

            if (!usedNames.has(card.name)) {
                extraDeck.push(card);
                usedNames.add(card.name);
            }
        }

        return extraDeck;
    }

    /**
     * Score an extra deck card based on compatibility with the main deck
     */
    function scoreExtraDeckCard(card, mainDeck) {
        let score = 0;
        const desc = (card.desc || '').toLowerCase();

        // Negation = premium
        if (desc.includes('negate')) score += 40;
        if (desc.includes('destroy')) score += 20;
        if (desc.includes('banish')) score += 15;

        // Higher ATK is better for boss monsters
        if (card.atk) score += Math.floor(card.atk / 100);

        // Link monsters are versatile
        if (card.type && card.type.includes('Link')) score += 15;

        // Fusion and Synchro
        if (card.type && card.type.includes('Fusion')) score += 10;
        if (card.type && card.type.includes('Synchro')) score += 10;

        // Check if Xyz level matches main deck levels
        if (card.type && card.type.includes('XYZ') && card.level) {
            const hasMatchingLevel = mainDeck.some(c => c.level === card.level);
            if (hasMatchingLevel) score += 25;
        }

        return score;
    }

    /**
     * Shuffle an array
     */
    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    return {
        generateDeck,
        shuffle
    };
})();
