/* ============================================
   API Service — YGOPRODeck v7 Wrapper + Cache
   ============================================ */

const YGOApi = (() => {
    const BASE_URL = 'https://db.ygoprodeck.com/api/v7';
    const CACHE_KEY_PREFIX = 'ygo_cache_';
    const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours

    // Request queue to respect rate limits (20 req/s)
    let requestQueue = [];
    let processing = false;
    const REQUEST_INTERVAL = 100; // ms between requests

    function getCacheKey(endpoint) {
        return CACHE_KEY_PREFIX + btoa(endpoint).slice(0, 60);
    }

    function getFromCache(endpoint) {
        try {
            const key = getCacheKey(endpoint);
            const cached = localStorage.getItem(key);
            if (!cached) return null;
            const { data, timestamp } = JSON.parse(cached);
            if (Date.now() - timestamp > CACHE_DURATION) {
                localStorage.removeItem(key);
                return null;
            }
            return data;
        } catch {
            return null;
        }
    }

    function setCache(endpoint, data) {
        try {
            const key = getCacheKey(endpoint);
            localStorage.setItem(key, JSON.stringify({ data, timestamp: Date.now() }));
        } catch {
            // localStorage might be full, ignore
        }
    }

    function processQueue() {
        if (processing || requestQueue.length === 0) return;
        processing = true;

        const { url, resolve, reject } = requestQueue.shift();

        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error(`API error: ${res.status}`);
                return res.json();
            })
            .then(resolve)
            .catch(reject)
            .finally(() => {
                processing = false;
                setTimeout(processQueue, REQUEST_INTERVAL);
            });
    }

    function enqueueRequest(url) {
        return new Promise((resolve, reject) => {
            requestQueue.push({ url, resolve, reject });
            processQueue();
        });
    }

    async function apiCall(endpoint) {
        const cached = getFromCache(endpoint);
        if (cached) return cached;

        const url = `${BASE_URL}/${endpoint}`;
        const data = await enqueueRequest(url);
        setCache(endpoint, data);
        return data;
    }

    // ===== Public Methods =====

    /** Search cards by fuzzy name */
    async function searchCards(query, filters = {}) {
        let params = [];
        if (query) params.push(`fname=${encodeURIComponent(query)}`);
        if (filters.type) params.push(`type=${encodeURIComponent(filters.type)}`);
        if (filters.archetype) params.push(`archetype=${encodeURIComponent(filters.archetype)}`);
        if (filters.attribute) params.push(`attribute=${encodeURIComponent(filters.attribute)}`);
        if (filters.level) params.push(`level=${filters.level}`);
        if (filters.race) params.push(`race=${encodeURIComponent(filters.race)}`);
        if (filters.sort) params.push(`sort=${encodeURIComponent(filters.sort)}`);
        params.push('num=100'); // limit results
        params.push('offset=0');

        const endpoint = `cardinfo.php?${params.join('&')}`;
        try {
            const result = await apiCall(endpoint);
            return result.data || [];
        } catch (err) {
            console.warn('Search failed:', err);
            return [];
        }
    }

    /** Get a specific card by exact name */
    async function getCardByName(name) {
        const endpoint = `cardinfo.php?name=${encodeURIComponent(name)}`;
        try {
            const result = await apiCall(endpoint);
            return result.data?.[0] || null;
        } catch {
            return null;
        }
    }

    /** Get a card by ID */
    async function getCardById(id) {
        const endpoint = `cardinfo.php?id=${id}`;
        try {
            const result = await apiCall(endpoint);
            return result.data?.[0] || null;
        } catch {
            return null;
        }
    }

    /** Get all cards of an archetype */
    async function getArchetypeCards(archetype) {
        const endpoint = `cardinfo.php?archetype=${encodeURIComponent(archetype)}`;
        try {
            const result = await apiCall(endpoint);
            return result.data || [];
        } catch {
            return [];
        }
    }

    /** Get all archetype names */
    async function getAllArchetypes() {
        const endpoint = 'archetypes.php';
        try {
            const result = await apiCall(endpoint);
            return result || [];
        } catch {
            return [];
        }
    }

    /** Get staple cards */
    async function getStaples() {
        const endpoint = 'cardinfo.php?staple=yes';
        try {
            const result = await apiCall(endpoint);
            return result.data || [];
        } catch {
            return [];
        }
    }

    /** Get cards by type */
    async function getCardsByType(type) {
        const endpoint = `cardinfo.php?type=${encodeURIComponent(type)}`;
        try {
            const result = await apiCall(endpoint);
            return result.data || [];
        } catch {
            return [];
        }
    }

    /** Get a random card */
    async function getRandomCard() {
        const url = `${BASE_URL}/randomcard.php`;
        try {
            const data = await enqueueRequest(url);
            return data;
        } catch {
            return null;
        }
    }

    /** Get the small image URL for a card */
    function getCardImageSmall(card) {
        if (card.card_images && card.card_images.length > 0) {
            return card.card_images[0].image_url_small;
        }
        return '';
    }

    /** Get the full image URL for a card */
    function getCardImage(card) {
        if (card.card_images && card.card_images.length > 0) {
            return card.card_images[0].image_url;
        }
        return '';
    }

    /** Check if a card belongs to the Extra Deck */
    function isExtraDeckCard(card) {
        const extraTypes = [
            'Fusion Monster', 'Synchro Monster', 'XYZ Monster',
            'Link Monster', 'Synchro Tuner Monster',
            'Synchro Pendulum Effect Monster', 'XYZ Pendulum Effect Monster',
            'Fusion Pendulum Effect Monster', 'Pendulum Tuner Effect Monster'
        ];
        return extraTypes.includes(card.type);
    }

    /** Get card type color */
    function getCardTypeColor(card) {
        const t = card.type || '';
        if (t.includes('Fusion')) return '#7b3f9e';
        if (t.includes('Synchro')) return '#cccccc';
        if (t.includes('XYZ')) return '#1a1a1a';
        if (t.includes('Link')) return '#004b8d';
        if (t.includes('Pendulum')) return '#3ea580';
        if (t.includes('Ritual')) return '#4169a0';
        if (t.includes('Normal Monster')) return '#c8a85c';
        if (t.includes('Effect Monster') || t.includes('Tuner') || t.includes('Gemini') || t.includes('Spirit') || t.includes('Union') || t.includes('Flip') || t.includes('Toon')) return '#b8602a';
        if (t.includes('Spell')) return '#1d8d5c';
        if (t.includes('Trap')) return '#a0306c';
        return '#555';
    }

    /** Check banlist status */
    function getBanlistStatus(card) {
        if (!card.banlist_info) return { status: 'Unlimited', max: 3 };
        const tcg = card.banlist_info.ban_tcg;
        if (tcg === 'Banned') return { status: 'Prohibida', max: 0 };
        if (tcg === 'Limited') return { status: 'Limitada', max: 1 };
        if (tcg === 'Semi-Limited') return { status: 'Semi-Limitada', max: 2 };
        return { status: 'Unlimited', max: 3 };
    }

    /** Clear all caches */
    function clearCache() {
        const keys = Object.keys(localStorage);
        keys.forEach(k => {
            if (k.startsWith(CACHE_KEY_PREFIX)) localStorage.removeItem(k);
        });
    }

    return {
        searchCards,
        getCardByName,
        getCardById,
        getArchetypeCards,
        getAllArchetypes,
        getStaples,
        getCardsByType,
        getRandomCard,
        getCardImageSmall,
        getCardImage,
        isExtraDeckCard,
        getCardTypeColor,
        getBanlistStatus,
        clearCache
    };
})();
