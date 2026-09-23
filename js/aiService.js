/* ============================================
   AI Service — Dual Provider (Groq / Gemini)
   ============================================ */

const AIService = (() => {
    // Groq configuration
    const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
    let GROQ_MODELS = [];

    // Gemini configuration
    const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

    async function generateDeckFromPrompt(prompt, includeSpells, includeTraps) {
        let systemPrompt = `You are a Yu-Gi-Oh! Deck Building Expert. The user will ask you to build a deck based on a specific archetype or strategy.
        
CRITICAL RULES:
1. You MUST respond ONLY with a valid JSON object. Do not include any markdown formatting, explanations, or text outside the JSON.
2. The JSON can have three keys: "main", "extra", and "side". All must be arrays of STRINGS containing the EXACT English names of the cards as they appear in the official TCG database.
3. Provide a competitive, synergistic deck based on the user's prompt.
4. IMPORTANT: If you want multiple copies of a card, include its name multiple times in the array. NEVER include more than 3 copies of any single card. This is a hard rule in Yu-Gi-Oh.
5. Pay STRICT ATTENTION to the quantities requested by the user. If they ask for "20 cards in main", generate exactly 20 cards in the 'main' array. If they ask for a 'side' deck, populate the 'side' array. If no quantities are specified, default to exactly 40 for 'main' and up to 15 for 'extra'.
6. DO NOT include any cards currently Forbidden/Banned in the official TCG format. Limited cards can only appear ONCE. Semi-Limited cards can only appear TWICE.
7. You MUST ONLY use card names from the REFERENCE LIST provided below. Do NOT invent or guess card names.`;

        if (includeSpells) systemPrompt += "\n- Ensure at least 10 Spell cards are included in the main deck.";
        if (includeTraps) systemPrompt += "\n- Ensure at least 5 Trap cards are included in the main deck.";

        // Try to detect archetype keywords from prompt and fetch real cards
        let referenceCards = [];
        try {
            // Search for cards related to the user's prompt
            const searchResults = await YGOApi.searchCards(prompt);
            if (Array.isArray(searchResults) && searchResults.length > 0) {
                referenceCards = searchResults.map(c => c.name);
            }

            // Also try to find archetype cards
            const archetypes = await YGOApi.getAllArchetypes();
            const promptLower = prompt.toLowerCase();
            const matchedArchetypes = archetypes
                .filter(a => promptLower.includes(a.archetype_name.toLowerCase()))
                .map(a => a.archetype_name);

            for (const arch of matchedArchetypes) {
                const archCards = await YGOApi.getArchetypeCards(arch);
                if (Array.isArray(archCards)) {
                    referenceCards = referenceCards.concat(archCards.map(c => c.name));
                }
            }

            // Also fetch staple cards for filling
            const staples = await YGOApi.getStaples();
            if (Array.isArray(staples)) {
                referenceCards = referenceCards.concat(staples.slice(0, 80).map(c => c.name));
            }
        } catch (err) {
            console.warn('No se pudieron obtener cartas de referencia:', err);
        }

        // Deduplicate and add to prompt
        referenceCards = [...new Set(referenceCards)];
        if (referenceCards.length > 0) {
            systemPrompt += `\n\nREFERENCE CARD LIST (pick ONLY from these names):\n${referenceCards.join('\n')}`;
        }

        // Try Groq first
        try {
            console.log('Intentando generar con Groq...');
            const deck = await tryGroq(systemPrompt, prompt);
            return deck;
        } catch (groqError) {
            console.warn('Groq falló. Intentando con Gemini como respaldo...', groqError);
            
            // Try Gemini as fallback
            try {
                const deck = await tryGemini(systemPrompt, prompt);
                return deck;
            } catch (geminiError) {
                console.error('Gemini también falló:', geminiError);
                throw new Error('Ambos servicios de IA fallaron. Verifica tus API Keys o intenta más tarde.');
            }
        }
    }

    async function tryGroq(systemPrompt, prompt) {
        if (!CONFIG.GROQ_API_KEY || CONFIG.GROQ_API_KEY.includes('PegaTuClaveAqui')) throw new Error('Groq API Key faltante');

        // Fetch dynamic models if needed
        if (GROQ_MODELS.length === 0) {
            try {
                const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
                    headers: { 'Authorization': `Bearer ${CONFIG.GROQ_API_KEY}` }
                });
                const modelsData = await modelsRes.json();
                GROQ_MODELS = modelsData.data
                    .filter(m => m.active && m.id && !m.id.includes('whisper'))
                    .map(m => m.id);
            } catch (err) {
                GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile'];
            }
        }

        const messages = [
            { role: "system", content: systemPrompt },
            { role: "user", content: prompt }
        ];

        let lastError = null;
        for (const model of GROQ_MODELS) {
            try {
                const response = await fetch(GROQ_API_URL, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${CONFIG.GROQ_API_KEY}`
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: messages,
                        temperature: 0.5,
                        max_tokens: 3000,
                        response_format: { type: "json_object" }
                    })
                });

                if (!response.ok) {
                    const err = await response.json();
                    throw new Error(err.error?.message || `Error HTTP ${response.status}`);
                }

                const data = await response.json();
                const content = data.choices[0].message.content;
                return JSON.parse(content);
            } catch (error) {
                lastError = error;
                if (error.message.includes('API key') || error.message.includes('Unauthorized')) {
                    throw error; // Don't retry if auth fails
                }
            }
        }
        throw lastError || new Error('Todos los modelos de Groq fallaron');
    }

    async function tryGemini(systemPrompt, prompt) {
        if (!CONFIG.GEMINI_API_KEY) throw new Error('Gemini API Key faltante');

        const url = `${GEMINI_API_URL}?key=${CONFIG.GEMINI_API_KEY}`;
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                system_instruction: {
                    parts: [{ text: systemPrompt }]
                },
                contents: [{
                    parts: [{ text: prompt }]
                }],
                generationConfig: {
                    temperature: 0.5,
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.error?.message || 'Error en Gemini');
        }

        const data = await response.json();
        const content = data.candidates[0].content.parts[0].text;
        return JSON.parse(content);
    }

    return {
        generateDeckFromPrompt
    };
})();
