/* ============================================
   UI Utilities — Reusable UI Components
   ============================================ */

const UI = (() => {
    /** Show a toast notification */
    function toast(message, type = 'info', duration = 3000) {
        const container = document.getElementById('toast-container');
        const el = document.createElement('div');
        el.className = `toast toast-${type}`;
        el.textContent = message;
        container.appendChild(el);
        setTimeout(() => {
            el.classList.add('toast-out');
            setTimeout(() => el.remove(), 300);
        }, duration);
    }

    /** Navigate between screens */
    function navigateTo(screenId) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        const target = document.getElementById(screenId);
        if (target) target.classList.add('active');
    }

    /** Show a modal */
    function showModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) modal.classList.remove('hidden');
    }

    /** Hide a modal */
    function hideModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) modal.classList.add('hidden');
    }

    /** Create a card thumbnail element */
    function createCardThumb(card, options = {}) {
        const { showRemove = false, showCount = 0, onClick, onRemove, onRightClick } = options;

        const div = document.createElement('div');
        div.className = 'card-thumb';
        div.title = card.name;

        const img = document.createElement('img');
        img.src = YGOApi.getCardImageSmall(card);
        img.alt = card.name;
        img.loading = 'lazy';
        div.appendChild(img);

        // Card name overlay
        const nameEl = document.createElement('div');
        nameEl.className = 'card-thumb-name';
        nameEl.textContent = card.name;
        div.appendChild(nameEl);

        // Count badge
        if (showCount > 1) {
            const badge = document.createElement('span');
            badge.className = 'card-count-badge';
            badge.textContent = `x${showCount}`;
            div.appendChild(badge);
        }

        // Remove button
        if (showRemove) {
            const removeBtn = document.createElement('button');
            removeBtn.className = 'card-remove-btn';
            removeBtn.textContent = '✕';
            removeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (onRemove) onRemove(card);
            });
            div.appendChild(removeBtn);
        }

        // Border color based on card type
        const color = YGOApi.getCardTypeColor(card);
        div.style.borderBottom = `2px solid ${color}`;

        // Click event
        if (onClick) {
            div.addEventListener('click', () => onClick(card));
        }

        // Right-click event
        if (onRightClick) {
            div.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                onRightClick(card);
            });
        }

        return div;
    }

    /** Show card detail in modal */
    function showCardDetail(card, actions = {}) {
        document.getElementById('detail-card-img').src = YGOApi.getCardImage(card);
        document.getElementById('detail-card-name').textContent = card.name;
        document.getElementById('detail-card-type').textContent = card.type || '';
        document.getElementById('detail-card-attribute').textContent = card.attribute || '';
        document.getElementById('detail-card-race').textContent = card.race || '';

        // Stats
        const statsRow = document.getElementById('detail-card-stats');
        statsRow.innerHTML = '';
        if (card.atk !== undefined) {
            statsRow.innerHTML += `<div class="card-stat"><span class="stat-icon"></span> ATK: <span class="stat-value">${card.atk}</span></div>`;
        }
        if (card.def !== undefined) {
            statsRow.innerHTML += `<div class="card-stat"><span class="stat-icon"></span> DEF: <span class="stat-value">${card.def}</span></div>`;
        }
        if (card.level !== undefined) {
            statsRow.innerHTML += `<div class="card-stat"><span class="stat-icon"></span> Nivel: <span class="stat-value">${card.level}</span></div>`;
        }
        if (card.linkval !== undefined) {
            statsRow.innerHTML += `<div class="card-stat"><span class="stat-icon"></span> Link: <span class="stat-value">${card.linkval}</span></div>`;
        }

        // Description
        document.getElementById('detail-card-desc').textContent = card.desc || '';

        // Archetype
        const archEl = document.getElementById('detail-card-archetype');
        if (card.archetype) {
            archEl.textContent = `Arquetipo: ${card.archetype}`;
            archEl.style.display = 'block';
        } else {
            archEl.style.display = 'none';
        }

        // Button visibility
        const isExtra = YGOApi.isExtraDeckCard(card);
        const addMainBtn = document.getElementById('detail-add-main');
        const addExtraBtn = document.getElementById('detail-add-extra');
        const addSideBtn = document.getElementById('detail-add-side');

        addMainBtn.style.display = isExtra ? 'none' : 'inline-flex';
        addExtraBtn.style.display = isExtra ? 'inline-flex' : 'none';

        // Wire up actions
        addMainBtn.onclick = () => { if (actions.addToMain) actions.addToMain(card); };
        addExtraBtn.onclick = () => { if (actions.addToExtra) actions.addToExtra(card); };
        addSideBtn.onclick = () => { if (actions.addToSide) actions.addToSide(card); };

        showModal('card-detail-modal');
    }

    /** Create floating particles for landing page */
    function initParticles() {
        const container = document.getElementById('particles');
        if (!container) return;
        container.innerHTML = '';
        const count = 40;
        for (let i = 0; i < count; i++) {
            const p = document.createElement('div');
            p.className = 'particle';
            const size = Math.random() * 4 + 1;
            const colors = ['#ffd700', '#8b5cf6', '#22d3ee', '#f97316'];
            p.style.cssText = `
                width: ${size}px;
                height: ${size}px;
                left: ${Math.random() * 100}%;
                background: ${colors[Math.floor(Math.random() * colors.length)]};
                animation-duration: ${Math.random() * 8 + 6}s;
                animation-delay: ${Math.random() * 5}s;
            `;
            container.appendChild(p);
        }
    }

    /** Debounce utility */
    function debounce(fn, delay) {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), delay);
        };
    }

    return {
        toast,
        navigateTo,
        showModal,
        hideModal,
        createCardThumb,
        showCardDetail,
        initParticles,
        debounce
    };
})();
