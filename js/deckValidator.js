/* ============================================
   Deck Validator — Rules Enforcement
   ============================================ */

const DeckValidator = (() => {
    const MAIN_DECK_MIN = 40;
    const MAIN_DECK_MAX = 60;
    const EXTRA_DECK_MAX = 15;
    const SIDE_DECK_MAX = 15;
    const MAX_COPIES = 3;

    /**
     * Count copies of a card across all zones
     */
    function countCardCopies(cardName, mainDeck, extraDeck, sideDeck) {
        let count = 0;
        count += mainDeck.filter(c => c.name === cardName).length;
        count += extraDeck.filter(c => c.name === cardName).length;
        count += sideDeck.filter(c => c.name === cardName).length;
        return count;
    }

    /**
     * Check if a card can be added to a specific zone
     * Returns { allowed: bool, reason: string }
     */
    function canAddCard(card, zone, mainDeck, extraDeck, sideDeck) {
        // Check banlist
        const banStatus = YGOApi.getBanlistStatus(card);
        const currentCopies = countCardCopies(card.name, mainDeck, extraDeck, sideDeck);

        if (banStatus.max === 0) {
            return { allowed: false, reason: `${card.name} está PROHIBIDA` };
        }

        if (currentCopies >= banStatus.max) {
            if (banStatus.max === 1) {
                return { allowed: false, reason: `Ya tienes 1 copia de ${card.name} (Limitada a 1)` };
            } else if (banStatus.max === 2) {
                return { allowed: false, reason: `Ya tienes 2 copias de ${card.name} (Semi-Limitada a 2)` };
            }
            return { allowed: false, reason: `Ya tienes ${currentCopies} copias de ${card.name} (maximo ${banStatus.max})` };
        }

        if (currentCopies >= MAX_COPIES) {
            return { allowed: false, reason: `Ya tienes ${MAX_COPIES} copias de ${card.name} (maximo permitido)` };
        }

        // Check zone limits
        if (zone === 'main') {
            if (mainDeck.length >= MAIN_DECK_MAX) {
                return { allowed: false, reason: `El Main Deck no puede tener más de ${MAIN_DECK_MAX} cartas` };
            }
            if (YGOApi.isExtraDeckCard(card)) {
                return { allowed: false, reason: `${card.name} es un monstruo del Extra Deck` };
            }
        }

        if (zone === 'extra') {
            if (extraDeck.length >= EXTRA_DECK_MAX) {
                return { allowed: false, reason: `El Extra Deck no puede tener más de ${EXTRA_DECK_MAX} cartas` };
            }
        }

        if (zone === 'side') {
            if (sideDeck.length >= SIDE_DECK_MAX) {
                return { allowed: false, reason: `El Side Deck no puede tener más de ${SIDE_DECK_MAX} cartas` };
            }
        }

        return { allowed: true, reason: '' };
    }

    /**
     * Validate the full deck
     * Returns { valid: bool, errors: string[], warnings: string[] }
     */
    function validateDeck(mainDeck, extraDeck, sideDeck) {
        const errors = [];
        const warnings = [];

        // Main deck size
        if (mainDeck.length < MAIN_DECK_MIN) {
            errors.push(`Main Deck tiene ${mainDeck.length} cartas (mínimo ${MAIN_DECK_MIN})`);
        }
        if (mainDeck.length > MAIN_DECK_MAX) {
            errors.push(`Main Deck tiene ${mainDeck.length} cartas (máximo ${MAIN_DECK_MAX})`);
        }

        // Extra deck size
        if (extraDeck.length > EXTRA_DECK_MAX) {
            errors.push(`Extra Deck tiene ${extraDeck.length} cartas (máximo ${EXTRA_DECK_MAX})`);
        }

        // Side deck size
        if (sideDeck.length > SIDE_DECK_MAX) {
            errors.push(`Side Deck tiene ${sideDeck.length} cartas (máximo ${SIDE_DECK_MAX})`);
        }

        // Check copies across all zones
        const allCards = [...mainDeck, ...extraDeck, ...sideDeck];
        const nameCounts = {};
        allCards.forEach(c => {
            nameCounts[c.name] = (nameCounts[c.name] || 0) + 1;
        });

        for (const [name, count] of Object.entries(nameCounts)) {
            const card = allCards.find(c => c.name === name);
            const banStatus = YGOApi.getBanlistStatus(card);

            if (banStatus.max === 0) {
                errors.push(`${name} está PROHIBIDA y no puede usarse`);
            } else if (count > banStatus.max) {
                errors.push(`${name} está ${banStatus.status} (tienes ${count}, máx. ${banStatus.max})`);
            } else if (count > MAX_COPIES) {
                errors.push(`${name}: tienes ${count} copias (máx. ${MAX_COPIES})`);
            }
        }

        // Warnings
        if (mainDeck.length > 40 && mainDeck.length <= MAIN_DECK_MAX) {
            warnings.push(`Main Deck tiene ${mainDeck.length} cartas. Se recomienda usar 40 para más consistencia.`);
        }

        const monsterCount = mainDeck.filter(c => c.type && !c.type.includes('Spell') && !c.type.includes('Trap')).length;
        const spellCount = mainDeck.filter(c => c.type && c.type.includes('Spell')).length;
        const trapCount = mainDeck.filter(c => c.type && c.type.includes('Trap')).length;

        if (monsterCount > 25) {
            warnings.push(`Tienes muchos monstruos (${monsterCount}). Considera agregar más magias/trampas.`);
        }
        if (trapCount > 15) {
            warnings.push(`Tienes muchas trampas (${trapCount}). Puede hacer tu mazo lento.`);
        }

        return {
            valid: errors.length === 0,
            errors,
            warnings,
            stats: { monsterCount, spellCount, trapCount }
        };
    }

    /**
     * Check if deck is ready for a duel (minimum viable)
     */
    function isDuelReady(mainDeck) {
        return mainDeck.length >= MAIN_DECK_MIN;
    }

    return {
        canAddCard,
        validateDeck,
        isDuelReady,
        countCardCopies,
        MAIN_DECK_MIN,
        MAIN_DECK_MAX,
        EXTRA_DECK_MAX,
        SIDE_DECK_MAX
    };
})();
