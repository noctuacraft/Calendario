/* ============================================
   Synergy Engine — Deck Analysis
   ============================================ */

const SynergyEngine = (() => {

    /**
     * Analyze a deck and return synergy data
     */
    function analyzeDeck(mainDeck, extraDeck) {
        const allCards = [...mainDeck, ...extraDeck];
        if (allCards.length === 0) return null;

        const archetypes = detectArchetypes(mainDeck);
        const typeDistribution = getTypeDistribution(mainDeck);
        const levelCurve = getLevelCurve(mainDeck);
        const attributeSpread = getAttributeSpread(mainDeck);
        const tips = generateTips(mainDeck, extraDeck, archetypes, typeDistribution, levelCurve);
        const score = calculateScore(mainDeck, extraDeck, archetypes, typeDistribution, levelCurve);

        return {
            score,
            archetypes,
            typeDistribution,
            levelCurve,
            attributeSpread,
            tips
        };
    }

    /**
     * Detect archetypes present in the deck
     */
    function detectArchetypes(deck) {
        const archCounts = {};
        deck.forEach(card => {
            if (card.archetype) {
                archCounts[card.archetype] = (archCounts[card.archetype] || 0) + 1;
            }
        });

        // Sort by count descending
        const sorted = Object.entries(archCounts)
            .sort((a, b) => b[1] - a[1])
            .map(([name, count]) => ({
                name,
                count,
                percentage: Math.round((count / deck.length) * 100)
            }));

        return sorted;
    }

    /**
     * Get type distribution (monsters, spells, traps)
     */
    function getTypeDistribution(deck) {
        let monsters = 0, spells = 0, traps = 0;
        deck.forEach(card => {
            const t = card.type || '';
            if (t.includes('Spell')) spells++;
            else if (t.includes('Trap')) traps++;
            else monsters++;
        });
        return { monsters, spells, traps, total: deck.length };
    }

    /**
     * Get monster level curve
     */
    function getLevelCurve(deck) {
        const curve = {};
        deck.forEach(card => {
            if (card.level !== undefined) {
                const lvl = card.level;
                curve[lvl] = (curve[lvl] || 0) + 1;
            }
        });
        return curve;
    }

    /**
     * Get attribute spread
     */
    function getAttributeSpread(deck) {
        const attrs = {};
        deck.forEach(card => {
            if (card.attribute) {
                attrs[card.attribute] = (attrs[card.attribute] || 0) + 1;
            }
        });
        return attrs;
    }

    /**
     * Generate tips for improving the deck
     */
    function generateTips(mainDeck, extraDeck, archetypes, typeDist, levelCurve) {
        const tips = [];

        // Check archetype focus
        if (archetypes.length === 0) {
            tips.push({ type: 'warning', text: 'Tu mazo no tiene un arquetipo claro. Las cartas sinérgicas del mismo arquetipo son más poderosas.' });
        } else if (archetypes.length > 0 && archetypes[0].percentage < 30) {
            tips.push({ type: 'warning', text: `Tu arquetipo principal (${archetypes[0].name}) solo tiene ${archetypes[0].percentage}% del mazo. Intenta subir al 40-60% para más sinergia.` });
        } else if (archetypes.length > 0 && archetypes[0].percentage >= 50) {
            tips.push({ type: 'success', text: `¡Buena concentración en ${archetypes[0].name}! (${archetypes[0].percentage}%)` });
        }

        // Type balance
        if (typeDist.total > 0) {
            const monsterRatio = typeDist.monsters / typeDist.total;
            if (monsterRatio > 0.7) {
                tips.push({ type: 'warning', text: 'Demasiados monstruos. Agrega más Magias/Trampas para tener más interacción.' });
            } else if (monsterRatio < 0.3) {
                tips.push({ type: 'warning', text: 'Pocos monstruos. Necesitas más monstruos para atacar y defender.' });
            } else {
                tips.push({ type: 'success', text: 'Buen balance de monstruos/magias/trampas.' });
            }

            if (typeDist.spells === 0 && typeDist.total >= 10) {
                tips.push({ type: 'error', text: 'No tienes cartas mágicas. Son esenciales para cualquier mazo.' });
            }
        }

        // Level curve
        const highLevelMonsters = Object.entries(levelCurve)
            .filter(([lvl]) => parseInt(lvl) >= 7)
            .reduce((sum, [, count]) => sum + count, 0);

        if (highLevelMonsters > 5) {
            tips.push({ type: 'warning', text: `Tienes ${highLevelMonsters} monstruos de nivel 7+. Son difíciles de invocar, necesitarás tributos.` });
        }

        const lowLevelMonsters = Object.entries(levelCurve)
            .filter(([lvl]) => parseInt(lvl) <= 4)
            .reduce((sum, [, count]) => sum + count, 0);

        if (lowLevelMonsters < 5 && mainDeck.length >= 20) {
            tips.push({ type: 'warning', text: 'Pocos monstruos de nivel bajo (1-4). Necesitas monstruos que puedas invocar sin tributo.' });
        }

        // Extra deck check
        if (extraDeck.length === 0 && mainDeck.length >= 20) {
            tips.push({ type: 'info', text: 'Tu Extra Deck está vacío. Considera agregar monstruos de Fusión, Sincronía, Xyz o Enlace.' });
        }

        // Deck size
        if (mainDeck.length > 40 && mainDeck.length <= 60) {
            tips.push({ type: 'info', text: `Tu mazo tiene ${mainDeck.length} cartas. 40 es el óptimo para maximizar la probabilidad de robar tus mejores cartas.` });
        }

        return tips;
    }

    /**
     * Calculate overall synergy score (0-100)
     */
    function calculateScore(mainDeck, extraDeck, archetypes, typeDist, levelCurve) {
        if (mainDeck.length === 0) return 0;

        let score = 0;

        // Archetype focus (max 30 points)
        if (archetypes.length > 0) {
            const topArchPct = archetypes[0].percentage;
            if (topArchPct >= 50) score += 30;
            else if (topArchPct >= 35) score += 22;
            else if (topArchPct >= 20) score += 14;
            else score += 7;
        }

        // Type balance (max 20 points)
        if (typeDist.total > 0) {
            const monsterRatio = typeDist.monsters / typeDist.total;
            const spellRatio = typeDist.spells / typeDist.total;
            // Ideal: ~50% monsters, ~30% spells, ~20% traps
            if (monsterRatio >= 0.35 && monsterRatio <= 0.6) score += 10;
            else if (monsterRatio >= 0.25 && monsterRatio <= 0.7) score += 5;

            if (spellRatio >= 0.15 && spellRatio <= 0.45) score += 10;
            else if (spellRatio >= 0.05) score += 5;
        }

        // Level curve (max 20 points)
        const lowLevel = Object.entries(levelCurve)
            .filter(([lvl]) => parseInt(lvl) <= 4)
            .reduce((sum, [, count]) => sum + count, 0);
        const totalMonsters = Object.values(levelCurve).reduce((sum, c) => sum + c, 0);

        if (totalMonsters > 0) {
            const lowRatio = lowLevel / totalMonsters;
            if (lowRatio >= 0.5 && lowRatio <= 0.8) score += 20;
            else if (lowRatio >= 0.3) score += 12;
            else score += 5;
        }

        // Deck size (max 15 points)
        if (mainDeck.length === 40) score += 15;
        else if (mainDeck.length <= 42) score += 12;
        else if (mainDeck.length <= 45) score += 8;
        else score += 3;

        // Extra deck (max 15 points)
        if (extraDeck.length >= 10) score += 15;
        else if (extraDeck.length >= 5) score += 10;
        else if (extraDeck.length > 0) score += 5;

        return Math.min(100, score);
    }

    /**
     * Render synergy analysis into the synergy panel
     */
    function renderAnalysis(mainDeck, extraDeck) {
        const container = document.getElementById('synergy-content');
        const analysis = analyzeDeck(mainDeck, extraDeck);

        if (!analysis || mainDeck.length === 0) {
            container.innerHTML = '<div class="synergy-placeholder"><p>Agrega cartas a tu mazo para ver el análisis</p></div>';
            return;
        }

        let html = '';

        // Score
        html += `
            <div class="synergy-score">
                <div class="synergy-score-value">${analysis.score}</div>
                <div class="synergy-score-label">Puntuación de Sinergia</div>
            </div>
        `;

        // Archetype breakdown
        if (analysis.archetypes.length > 0) {
            html += '<div class="synergy-section"><h4 class="synergy-section-title">Arquetipos</h4>';
            analysis.archetypes.slice(0, 5).forEach(arch => {
                const color = arch === analysis.archetypes[0] ? 'var(--accent-gold)' : 'var(--accent-purple)';
                html += `
                    <div class="synergy-bar-label"><span>${arch.name}</span><span>${arch.count} cartas (${arch.percentage}%)</span></div>
                    <div class="synergy-bar"><div class="synergy-bar-fill" style="width: ${arch.percentage}%; background: ${color};"></div></div>
                `;
            });
            html += '</div>';
        }

        // Type distribution
        const td = analysis.typeDistribution;
        html += `<div class="synergy-section"><h4 class="synergy-section-title">Distribución</h4>`;
        if (td.total > 0) {
            const mPct = Math.round((td.monsters / td.total) * 100);
            const sPct = Math.round((td.spells / td.total) * 100);
            const tPct = Math.round((td.traps / td.total) * 100);
            html += `
                <div class="synergy-bar-label"><span>Monstruos</span><span>${td.monsters} (${mPct}%)</span></div>
                <div class="synergy-bar"><div class="synergy-bar-fill" style="width: ${mPct}%; background: var(--color-monster-effect);"></div></div>
                <div class="synergy-bar-label"><span>Magias</span><span>${td.spells} (${sPct}%)</span></div>
                <div class="synergy-bar"><div class="synergy-bar-fill" style="width: ${sPct}%; background: var(--color-spell);"></div></div>
                <div class="synergy-bar-label"><span>Trampas</span><span>${td.traps} (${tPct}%)</span></div>
                <div class="synergy-bar"><div class="synergy-bar-fill" style="width: ${tPct}%; background: var(--color-trap);"></div></div>
            `;
        }
        html += '</div>';

        // Level Curve
        const lc = analysis.levelCurve;
        if (Object.keys(lc).length > 0) {
            html += `<div class="synergy-section"><h4 class="synergy-section-title">Curva de Niveles</h4>`;
            const maxCount = Math.max(...Object.values(lc), 1);
            for (let lvl = 1; lvl <= 12; lvl++) {
                const count = lc[lvl] || 0;
                if (count === 0) continue;
                const pct = Math.round((count / maxCount) * 100);
                html += `
                    <div class="synergy-bar-label"><span>Nivel ${lvl}</span><span>${count}</span></div>
                    <div class="synergy-bar"><div class="synergy-bar-fill" style="width: ${pct}%; background: var(--accent-cyan);"></div></div>
                `;
            }
            html += '</div>';
        }

        // Tips
        if (analysis.tips.length > 0) {
            html += `<div class="synergy-section"><h4 class="synergy-section-title">Consejos</h4>`;
            analysis.tips.forEach(tip => {
                const icon = tip.type === 'success' ? '' : tip.type === 'error' ? '' : tip.type === 'warning' ? '' : '';
                html += `<div class="synergy-tip"><strong>${icon}</strong> ${tip.text}</div>`;
            });
            html += '</div>';
        }

        container.innerHTML = html;
    }

    return {
        analyzeDeck,
        renderAnalysis,
        detectArchetypes
    };
})();
