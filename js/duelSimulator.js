/* ============================================
   Duel Simulator — Simplified Yu-Gi-Oh! Engine
   ============================================ */

const DuelSimulator = (() => {
    // Game State
    let state = {
        turn: 1,
        phase: 'draw', // draw, standby, main1, battle, main2, end
        turnPlayer: 'player', // 'player' or 'opponent'
        active: false,
        player: {
            lp: 8000,
            deck: [],
            hand: [],
            gy: [],
            field: {
                m: [null, null, null, null, null],
                st: [null, null, null, null, null],
                field: null
            },
            normalSummoned: false,
            canAttack: false
        },
        opponent: {
            lp: 8000,
            deck: [],
            hand: [],
            gy: [],
            field: {
                m: [null, null, null, null, null],
                st: [null, null, null, null, null],
                field: null
            },
            normalSummoned: false,
            canAttack: false
        }
    };

    let selectedHandCard = null;
    let selectedFieldSlot = null;

    // Phases definition
    const PHASES = ['draw', 'standby', 'main1', 'battle', 'main2', 'end'];
    const PHASE_NAMES = {
        'draw': 'Draw Phase',
        'standby': 'Standby Phase',
        'main1': 'Main Phase 1',
        'battle': 'Battle Phase',
        'main2': 'Main Phase 2',
        'end': 'End Phase'
    };

    /**
     * Start a new duel
     */
    function startDuel(playerDeck, opponentDeckInfo) {
        // Clone decks to avoid mutating originals
        state.player.deck = shuffle([...playerDeck.main]);
        state.opponent.deck = shuffle([...opponentDeckInfo.main]);
        
        // Reset state
        state.turn = 1;
        state.phase = 'draw';
        state.turnPlayer = 'player';
        state.active = true;
        
        state.player.lp = 8000;
        state.player.hand = [];
        state.player.gy = [];
        state.player.field = { m: [null, null, null, null, null], st: [null, null, null, null, null], field: null };
        state.player.normalSummoned = false;
        
        state.opponent.lp = 8000;
        state.opponent.hand = [];
        state.opponent.gy = [];
        state.opponent.field = { m: [null, null, null, null, null], st: [null, null, null, null, null], field: null };
        state.opponent.normalSummoned = false;

        selectedHandCard = null;
        selectedFieldSlot = null;

        logSystem(`¡Duelo iniciado! IA usa el arquetipo: ${opponentDeckInfo.archetype}`);
        
        // Initial draw (5 cards each)
        for (let i = 0; i < 5; i++) {
            drawCard('player', false);
            drawCard('opponent', false);
        }

        renderAll();
        bindDuelEvents();
        
        // Start first turn (Player goes first, no draw, no battle phase)
        logSystem('Turno 1 - Tu turno. El jugador 1 no roba carta ni puede atacar.');
        nextPhase(); // Move to Main Phase 1 automatically
    }

    /**
     * Draw a card from deck to hand
     */
    function drawCard(playerType, log = true) {
        const p = state[playerType];
        if (p.deck.length === 0) {
            endDuel(playerType === 'player' ? 'opponent' : 'player', '¡Mazo agotado!');
            return;
        }
        const card = p.deck.pop();
        p.hand.push(card);
        
        if (log && playerType === 'player') {
            logAction('player', `Robaste: ${card.name}`);
        }
    }

    /**
     * Move to the next phase
     */
    function nextPhase() {
        if (!state.active) return;

        const currentIdx = PHASES.indexOf(state.phase);
        let nextIdx = currentIdx + 1;

        // Turn 1 rules: No battle phase
        if (state.turn === 1 && PHASES[nextIdx] === 'battle') {
            nextIdx = PHASES.indexOf('end');
        }

        if (nextIdx >= PHASES.length) {
            endTurn();
            return;
        }

        state.phase = PHASES[nextIdx];
        renderHUD();

        const pName = state.turnPlayer === 'player' ? 'Tu' : 'IA';
        logSystem(`--- ${PHASE_NAMES[state.phase]} (${pName}) ---`);

        // Phase specific automatic actions
        if (state.phase === 'draw') {
            if (state.turn > 1) drawCard(state.turnPlayer);
            setTimeout(nextPhase, 1000); // Auto skip to standby
        }
        else if (state.phase === 'standby') {
            setTimeout(nextPhase, 1000); // Auto skip to main1
        }
        else if (state.phase === 'end') {
            handleEndPhase();
        }

        updateActionButtons();
        
        if (state.turnPlayer === 'opponent' && state.active) {
            setTimeout(playOpponentTurn, 1500);
        }
    }

    /**
     * End current turn and pass to other player
     */
    function endTurn() {
        if (!state.active) return;
        
        state.turnPlayer = state.turnPlayer === 'player' ? 'opponent' : 'player';
        state.turn++;
        state.phase = 'draw';
        
        // Reset turn flags
        state.player.normalSummoned = false;
        state.opponent.normalSummoned = false;
        
        // Reset attack states
        state.player.field.m.forEach(c => { if(c) c.canAttack = true; });
        state.opponent.field.m.forEach(c => { if(c) c.canAttack = true; });

        renderHUD();
        logSystem(`========== TURNO ${state.turn} ==========`);
        
        if (state.turnPlayer === 'opponent') {
            setTimeout(nextPhase, 1000); // AI takes over
        } else {
            nextPhase(); // Player draw phase
        }
    }

    /**
     * Handle End Phase logic (e.g. hand size limit)
     */
    function handleEndPhase() {
        const p = state[state.turnPlayer];
        if (p.hand.length > 6) {
            const discardCount = p.hand.length - 6;
            logSystem(`${state.turnPlayer === 'player' ? 'Debes' : 'IA debe'} descartar ${discardCount} carta(s).`);
            
            // Auto discard for simplicity
            for (let i = 0; i < discardCount; i++) {
                const card = p.hand.pop();
                p.gy.push(card);
                logAction(state.turnPlayer, `Descartó ${card.name} por límite de mano.`);
            }
            renderHand();
        }
        setTimeout(endTurn, 1500);
    }

    // ==========================================
    // PLAYER ACTIONS
    // ==========================================

    /**
     * Summon a monster (Normal/Tribute)
     */
    function summonMonster(cardIdx, position = 'attack', faceDown = false) {
        const card = state.player.hand[cardIdx];
        if (!card) return;

        // Check monster zone space
        const emptySlotIdx = state.player.field.m.findIndex(s => s === null);
        if (emptySlotIdx === -1) {
            UI.toast('No hay zonas de monstruo disponibles', 'error');
            return;
        }

        // Simplification: Auto-tribute the weakest monsters if level >= 5
        let tributesNeeded = 0;
        if (card.level >= 5 && card.level <= 6) tributesNeeded = 1;
        if (card.level >= 7) tributesNeeded = 2;

        const availableMonsters = state.player.field.m.filter(s => s !== null);
        if (availableMonsters.length < tributesNeeded) {
            UI.toast(`Necesitas ${tributesNeeded} tributos para invocar esta carta.`, 'error');
            return;
        }

        // Perform tribute
        for (let i = 0; i < tributesNeeded; i++) {
            // Find weakest
            let weakestIdx = -1;
            let lowestAtk = 99999;
            for (let j = 0; j < 5; j++) {
                if (state.player.field.m[j] && state.player.field.m[j].card.atk < lowestAtk) {
                    lowestAtk = state.player.field.m[j].card.atk;
                    weakestIdx = j;
                }
            }
            if (weakestIdx !== -1) {
                const tCard = state.player.field.m[weakestIdx].card;
                state.player.gy.push(tCard);
                state.player.field.m[weakestIdx] = null;
                logAction('player', `Tributó a ${tCard.name}`);
            }
        }

        // Place on field (re-find empty slot after tributes)
        const finalSlot = state.player.field.m.findIndex(s => s === null);
        
        state.player.field.m[finalSlot] = {
            card: card,
            position: position,
            faceDown: faceDown,
            canAttack: false // Cannot attack turn it's summoned
        };

        state.player.hand.splice(cardIdx, 1);
        state.player.normalSummoned = true;

        logAction('player', `${faceDown ? 'Colocó' : 'Invocó'} a ${card.name}`);
        
        // Generic effect activation (Simplification)
        if (!faceDown && card.type.includes('Effect')) {
            triggerGenericEffect(card, 'player');
        }

        selectedHandCard = null;
        renderAll();
        updateActionButtons();
    }

    /**
     * Activate/Set a Spell or Trap
     */
    function activateSpellTrap(cardIdx, setOnly = false) {
        const card = state.player.hand[cardIdx];
        if (!card) return;

        const emptySlotIdx = state.player.field.st.findIndex(s => s === null);
        if (emptySlotIdx === -1) {
            UI.toast('No hay zonas de magia/trampa disponibles', 'error');
            return;
        }

        if (setOnly || card.type.includes('Trap')) {
            // Set card
            state.player.field.st[emptySlotIdx] = {
                card: card,
                faceDown: true
            };
            logAction('player', `Colocó una carta.`);
        } else {
            // Activate Spell
            state.player.field.st[emptySlotIdx] = {
                card: card,
                faceDown: false
            };
            logAction('player', `Activó ${card.name}`);
            triggerGenericEffect(card, 'player');
            
            // Normal spells go to GY after resolving (simplified)
            setTimeout(() => {
                state.player.gy.push(card);
                state.player.field.st[emptySlotIdx] = null;
                renderField();
            }, 1000);
        }

        state.player.hand.splice(cardIdx, 1);
        selectedHandCard = null;
        renderAll();
        updateActionButtons();
    }

    /**
     * Declare an attack
     */
    function declareAttack(attackerIdx, targetIdx) {
        const attacker = state.player.field.m[attackerIdx];
        if (!attacker || !attacker.canAttack || attacker.position !== 'attack') return;

        attacker.canAttack = false; // Once per turn
        
        const oppMonsters = state.opponent.field.m.filter(m => m !== null);
        
        if (oppMonsters.length === 0) {
            // Direct attack
            logAction('player', `${attacker.card.name} ataca directo!`);
            applyDamage('opponent', attacker.card.atk);
        } else {
            // Attack monster
            const target = state.opponent.field.m[targetIdx];
            if (!target) return;
            
            logAction('player', `${attacker.card.name} ataca a ${target.faceDown ? 'monstruo boca abajo' : target.card.name}`);
            
            if (target.faceDown) {
                target.faceDown = false; // Flip before damage calc
                renderField();
            }

            resolveBattle(attackerIdx, targetIdx, 'player');
        }

        selectedFieldSlot = null;
        renderAll();
        updateActionButtons();
    }

    /**
     * Resolve battle between two monsters
     */
    function resolveBattle(atkIdx, defIdx, attackerIs) {
        const atkPlayer = attackerIs === 'player' ? state.player : state.opponent;
        const defPlayer = attackerIs === 'player' ? state.opponent : state.player;
        
        const attacker = atkPlayer.field.m[atkIdx];
        const defender = defPlayer.field.m[defIdx];

        if (!attacker || !defender) return;

        const atkVal = attacker.card.atk;
        const defVal = defender.position === 'attack' ? defender.card.atk : defender.card.def;

        if (defender.position === 'attack') {
            if (atkVal > defVal) {
                // Defender destroyed, takes damage
                const dmg = atkVal - defVal;
                logAction('system', `${defender.card.name} fue destruido. Daño: ${dmg}`);
                defPlayer.gy.push(defender.card);
                defPlayer.field.m[defIdx] = null;
                applyDamage(attackerIs === 'player' ? 'opponent' : 'player', dmg);
            } else if (atkVal < defVal) {
                // Attacker destroyed, takes damage
                const dmg = defVal - atkVal;
                logAction('system', `${attacker.card.name} fue destruido. Daño: ${dmg}`);
                atkPlayer.gy.push(attacker.card);
                atkPlayer.field.m[atkIdx] = null;
                applyDamage(attackerIs, dmg);
            } else {
                // Both destroyed
                logAction('system', `Ambos monstruos fueron destruidos en batalla.`);
                atkPlayer.gy.push(attacker.card);
                defPlayer.gy.push(defender.card);
                atkPlayer.field.m[atkIdx] = null;
                defPlayer.field.m[defIdx] = null;
            }
        } else {
            // Defender in defense position
            if (atkVal > defVal) {
                logAction('system', `${defender.card.name} fue destruido.`);
                defPlayer.gy.push(defender.card);
                defPlayer.field.m[defIdx] = null;
            } else if (atkVal < defVal) {
                // Attacker takes damage, no destruction
                const dmg = defVal - atkVal;
                logAction('system', `El ataque falló. Daño de rebote: ${dmg}`);
                applyDamage(attackerIs, dmg);
            } else {
                logAction('system', `Ningún monstruo fue destruido.`);
            }
        }
    }

    /**
     * Apply LP damage
     */
    function applyDamage(target, amount) {
        if (amount <= 0) return;
        state[target].lp = Math.max(0, state[target].lp - amount);
        
        // Flash LP element
        const lpEl = document.getElementById(`${target}-lp`);
        if (lpEl) {
            lpEl.classList.add('damage');
            setTimeout(() => lpEl.classList.remove('damage'), 500);
        }
        
        if (state[target].lp <= 0) {
            endDuel(target === 'player' ? 'opponent' : 'player', 'LP reducidos a 0');
        }
    }

    /**
     * Generic effect resolution (Simplification for simulation)
     */
    function triggerGenericEffect(card, playerIs) {
        const desc = (card.desc || '').toLowerCase();
        const oppIs = playerIs === 'player' ? 'opponent' : 'player';
        const oppField = state[oppIs].field;

        if (desc.includes('destroy') && desc.includes('monster')) {
            // Destroy highest ATK monster
            let targetIdx = -1;
            let highestAtk = -1;
            for (let i = 0; i < 5; i++) {
                if (oppField.m[i] && oppField.m[i].card.atk > highestAtk) {
                    highestAtk = oppField.m[i].card.atk;
                    targetIdx = i;
                }
            }
            if (targetIdx !== -1) {
                const target = oppField.m[targetIdx].card;
                state[oppIs].gy.push(target);
                oppField.m[targetIdx] = null;
                logAction('system', `Efecto de ${card.name} destruyó a ${target.name}`);
            }
        } else if (desc.includes('draw')) {
            // Draw a card
            drawCard(playerIs);
            logAction('system', `Efecto de ${card.name}: Robó 1 carta.`);
        }
    }

    /**
     * End Duel sequence
     */
    function endDuel(winner, reason) {
        state.active = false;
        logSystem(`¡Duelo Terminado! Ganador: ${winner === 'player' ? 'Tú' : 'IA'} (${reason})`);
        
        document.getElementById('result-icon').textContent = winner === 'player' ? 'Victoria' : 'Derrota';
        const titleEl = document.getElementById('result-title');
        titleEl.textContent = winner === 'player' ? '¡VICTORIA!' : 'DERROTA';
        titleEl.className = `result-title ${winner === 'player' ? 'win' : 'lose'}`;
        
        document.getElementById('result-desc').textContent = reason;
        document.getElementById('result-player-lp').textContent = state.player.lp;
        document.getElementById('result-opponent-lp').textContent = state.opponent.lp;
        document.getElementById('result-turns').textContent = state.turn;
        
        setTimeout(() => UI.showModal('duel-result-modal'), 1000);
    }

    // ==========================================
    // AI LOGIC (Opponent)
    // ==========================================

    function playOpponentTurn() {
        if (!state.active || state.turnPlayer !== 'opponent') return;

        // MP1: Summoning & Spells
        if (state.phase === 'main1') {
            logSystem('IA está pensando su jugada...');
            
            setTimeout(() => {
                // 1. Activate Spells
                const spells = [];
                for (let i = 0; i < state.opponent.hand.length; i++) {
                    if (state.opponent.hand[i].type.includes('Spell')) {
                        spells.push(i);
                    }
                }
                
                spells.forEach(idx => {
                    const emptySlot = state.opponent.field.st.findIndex(s => s === null);
                    if (emptySlot !== -1 && state.opponent.hand[idx]) {
                        const card = state.opponent.hand[idx];
                        state.opponent.field.st[emptySlot] = { card: card, faceDown: false };
                        logAction('opponent', `Activó ${card.name}`);
                        triggerGenericEffect(card, 'opponent');
                        setTimeout(() => {
                            if(state.opponent.field.st[emptySlot]) {
                                state.opponent.gy.push(state.opponent.field.st[emptySlot].card);
                                state.opponent.field.st[emptySlot] = null;
                            }
                            renderField();
                        }, 1000);
                        state.opponent.hand[idx] = null; // Mark for removal
                    }
                });
                
                // Cleanup hand
                state.opponent.hand = state.opponent.hand.filter(c => c !== null);

                // 2. Summon Monster
                if (!state.opponent.normalSummoned) {
                    let bestSummonIdx = -1;
                    let highestAtk = -1;
                    
                    // Find strongest summonable monster (simplification: assume 0 tributes if level <=4)
                    for (let i = 0; i < state.opponent.hand.length; i++) {
                        const card = state.opponent.hand[i];
                        if (card.type.includes('Monster') && card.level <= 4 && card.atk > highestAtk) {
                            highestAtk = card.atk;
                            bestSummonIdx = i;
                        }
                    }

                    if (bestSummonIdx !== -1) {
                        const card = state.opponent.hand[bestSummonIdx];
                        const emptySlot = state.opponent.field.m.findIndex(s => s === null);
                        if (emptySlot !== -1) {
                            state.opponent.field.m[emptySlot] = {
                                card: card,
                                position: 'attack',
                                faceDown: false,
                                canAttack: false
                            };
                            state.opponent.normalSummoned = true;
                            state.opponent.hand.splice(bestSummonIdx, 1);
                            logAction('opponent', `Invocó a ${card.name}`);
                        }
                    }
                }
                
                renderAll();
                setTimeout(nextPhase, 1500); // Move to Battle Phase
            }, 1500);
        }
        // Battle Phase
        else if (state.phase === 'battle') {
            const attackers = [];
            state.opponent.field.m.forEach((m, idx) => {
                if (m && m.canAttack && m.position === 'attack') attackers.push(idx);
            });

            if (attackers.length > 0 && state.turn > 1) {
                let attackDelay = 1000;
                attackers.forEach(atkIdx => {
                    setTimeout(() => {
                        if (!state.active) return;
                        const attacker = state.opponent.field.m[atkIdx];
                        if (!attacker) return;

                        const plMonsters = state.player.field.m.map((m, i) => m ? i : -1).filter(i => i !== -1);
                        
                        if (plMonsters.length === 0) {
                            // Direct attack
                            logAction('opponent', `${attacker.card.name} ataca directo!`);
                            applyDamage('player', attacker.card.atk);
                        } else {
                            // Attack weakest
                            let weakestIdx = plMonsters[0];
                            let lowestStat = 99999;
                            
                            plMonsters.forEach(idx => {
                                const m = state.player.field.m[idx];
                                const stat = m.position === 'attack' ? m.card.atk : m.card.def;
                                if (stat < lowestStat) {
                                    lowestStat = stat;
                                    weakestIdx = idx;
                                }
                            });
                            
                            logAction('opponent', `${attacker.card.name} ataca a ${state.player.field.m[weakestIdx].card.name}`);
                            resolveBattle(atkIdx, weakestIdx, 'opponent');
                        }
                        
                        attacker.canAttack = false;
                        renderAll();
                    }, attackDelay);
                    attackDelay += 1500;
                });
                
                setTimeout(nextPhase, attackDelay + 500);
            } else {
                setTimeout(nextPhase, 1000); // Skip battle phase
            }
        }
        // Other phases just pass
        else {
            setTimeout(nextPhase, 1000);
        }
    }

    // ==========================================
    // UI BINDINGS & RENDERING
    // ==========================================

    function bindDuelEvents() {
        // Next phase button
        document.getElementById('btn-duel-next-phase').onclick = () => {
            if (state.turnPlayer === 'player' && state.active) nextPhase();
        };

        // End turn button
        document.getElementById('btn-duel-end-turn').onclick = () => {
            if (state.turnPlayer === 'player' && state.active) endTurn();
        };

        // Action Buttons
        document.getElementById('btn-duel-summon').onclick = () => {
            if (selectedHandCard !== null) summonMonster(selectedHandCard, 'attack', false);
        };
        
        document.getElementById('btn-duel-set').onclick = () => {
            if (selectedHandCard !== null) {
                const card = state.player.hand[selectedHandCard];
                if (card.type.includes('Monster')) summonMonster(selectedHandCard, 'defense', true);
                else activateSpellTrap(selectedHandCard, true);
            }
        };

        document.getElementById('btn-duel-activate').onclick = () => {
            if (selectedHandCard !== null) activateSpellTrap(selectedHandCard, false);
        };

        // Field slots interactions (for attacks)
        document.querySelectorAll('.field-player .monster-row .field-slot').forEach((slot, idx) => {
            slot.onclick = () => {
                if (state.phase !== 'battle' || state.turnPlayer !== 'player') return;
                const m = state.player.field.m[idx];
                if (m && m.canAttack && m.position === 'attack') {
                    selectedFieldSlot = idx;
                    renderField();
                    UI.toast('Selecciona el objetivo enemigo o haz click en LP oponente para ataque directo', 'info');
                }
            };
        });

        document.querySelectorAll('.field-opponent .monster-row .field-slot').forEach((slot, idx) => {
            slot.onclick = () => {
                if (selectedFieldSlot !== null && state.phase === 'battle') {
                    declareAttack(selectedFieldSlot, idx);
                }
            };
        });

        // Direct attack fallback
        document.querySelector('.hud-opponent').onclick = () => {
            if (selectedFieldSlot !== null && state.phase === 'battle') {
                const oppMonsters = state.opponent.field.m.filter(m => m !== null);
                if (oppMonsters.length === 0) {
                    declareAttack(selectedFieldSlot, -1);
                } else {
                    UI.toast('Debes destruir los monstruos enemigos primero', 'warning');
                }
            }
        };
    }

    function updateActionButtons() {
        const btnSummon = document.getElementById('btn-duel-summon');
        const btnSet = document.getElementById('btn-duel-set');
        const btnActivate = document.getElementById('btn-duel-activate');
        const btnAttack = document.getElementById('btn-duel-attack'); // Hidden for simplicity, handled by clicking slots

        btnSummon.disabled = true;
        btnSet.disabled = true;
        btnActivate.disabled = true;

        if (state.turnPlayer !== 'player' || !state.active) return;

        if (selectedHandCard !== null) {
            const card = state.player.hand[selectedHandCard];
            const isMP = state.phase === 'main1' || state.phase === 'main2';

            if (isMP && card.type.includes('Monster') && !state.player.normalSummoned) {
                btnSummon.disabled = false;
                btnSet.disabled = false;
            }
            if (isMP && (card.type.includes('Spell') || card.type.includes('Trap'))) {
                btnActivate.disabled = card.type.includes('Trap'); // Can't activate traps from hand
                btnSet.disabled = false;
            }
        }
    }

    function renderAll() {
        renderHUD();
        renderHand();
        renderField();
    }

    function renderHUD() {
        document.getElementById('player-lp').textContent = state.player.lp;
        document.getElementById('opponent-lp').textContent = state.opponent.lp;
        document.getElementById('player-deck-info').textContent = `Deck: ${state.player.deck.length} | GY: ${state.player.gy.length}`;
        document.getElementById('opponent-deck-info').textContent = `Deck: ${state.opponent.deck.length} | GY: ${state.opponent.gy.length}`;
        
        document.getElementById('turn-counter').textContent = `Turno ${state.turn}`;
        document.getElementById('phase-display').textContent = PHASE_NAMES[state.phase];
        
        const tpEl = document.getElementById('turn-player-display');
        tpEl.textContent = state.turnPlayer === 'player' ? 'Tu Turno' : 'Turno Enemigo';
        tpEl.style.color = state.turnPlayer === 'player' ? 'var(--accent-cyan)' : 'var(--accent-red)';

        // Control buttons state
        document.getElementById('btn-duel-next-phase').disabled = state.turnPlayer !== 'player' || !state.active;
        document.getElementById('btn-duel-end-turn').disabled = state.turnPlayer !== 'player' || !state.active;
    }

    function renderHand() {
        const container = document.getElementById('player-hand');
        container.innerHTML = '';
        
        state.player.hand.forEach((card, idx) => {
            const el = document.createElement('div');
            el.className = `hand-card ${selectedHandCard === idx ? 'selected' : ''}`;
            const img = document.createElement('img');
            img.src = YGOApi.getCardImageSmall(card);
            el.appendChild(img);
            
            el.onclick = () => {
                if (state.turnPlayer !== 'player') return;
                selectedHandCard = selectedHandCard === idx ? null : idx;
                renderHand();
                updateActionButtons();
            };
            
            container.appendChild(el);
        });
    }

    function renderField() {
        // Helper to render slots
        const renderSlots = (owner, type, selectorPrefix) => {
            const slots = state[owner].field[type];
            for (let i = 0; i < 5; i++) {
                const el = document.querySelector(`[data-slot="${selectorPrefix}${i+1}"]`);
                if (!el) continue;
                
                el.innerHTML = '';
                el.className = 'field-slot'; // reset classes
                
                if (slots[i]) {
                    const slotData = slots[i];
                    const cardEl = document.createElement('div');
                    cardEl.className = `field-card ${slotData.faceDown ? 'face-down' : ''} ${slotData.position === 'defense' ? 'defense' : ''}`;
                    
                    if (!slotData.faceDown || owner === 'player') {
                        const img = document.createElement('img');
                        img.src = YGOApi.getCardImageSmall(slotData.card);
                        cardEl.appendChild(img);
                    }
                    
                    el.appendChild(cardEl);

                    // Highlights for battle phase
                    if (owner === 'player' && type === 'm' && state.phase === 'battle' && slotData.canAttack) {
                        if (selectedFieldSlot === i) el.classList.add('attack-target');
                        else el.classList.add('highlight');
                    }
                    
                    if (owner === 'opponent' && type === 'm' && selectedFieldSlot !== null && state.phase === 'battle') {
                        el.classList.add('attack-target');
                    }
                }
            }
        };

        renderSlots('opponent', 'm', 'opp-m');
        renderSlots('opponent', 'st', 'opp-st');
        renderSlots('player', 'm', 'pl-m');
        renderSlots('player', 'st', 'pl-st');
    }

    // ==========================================
    // UTILS
    // ==========================================

    function logAction(source, text) {
        const container = document.getElementById('battle-log-content');
        const el = document.createElement('div');
        el.className = `log-entry log-${source}`;
        el.textContent = text;
        container.appendChild(el);
        container.scrollTop = container.scrollHeight;
    }

    function logSystem(text) {
        logAction('system', text);
    }

    function shuffle(arr) {
        return AIDeckGenerator.shuffle(arr);
    }

    return {
        startDuel
    };
})();
