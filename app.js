/* ==========================================
   State Management & Safe Storage Helpers
   ========================================== */
let currentChapterIndex = 0;
let currentSentenceIndex = 0;
let fontSize = 20;
let isPlaying = false;
let speechUtterance = null;
let sentenceElements = [];

const safeStorage = {
    getItem(key, defaultValue = null) {
        try { const v = localStorage.getItem(key); return v !== null ? v : defaultValue; }
        catch (e) { return defaultValue; }
    },
    setItem(key, value) {
        try { localStorage.setItem(key, value); return true; }
        catch (e) { return false; }
    }
};

const safeSynth = {
    cancel() { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch(e){} },
    speak(u)  { try { window.speechSynthesis && window.speechSynthesis.speak(u); } catch(e){} }
};

let completedChapters = [], earnedBadges = [];
try {
    const sc = safeStorage.getItem('completedChapters');
    completedChapters = sc ? JSON.parse(sc) : [];
    const sb = safeStorage.getItem('earnedBadges');
    earnedBadges = sb ? JSON.parse(sb) : [];
} catch(e) {}

const BADGES = [
    { id: "01_Into_the_Woods",   name: "橡樹林冒險者", icon: "🌳" },
    { id: "02_The_Monster",      name: "圖書小學者",   icon: "📚" },
    { id: "03_Where_is_Here",    name: "翼手龍之友",   icon: "🦕" },
    { id: "04_Henry",            name: "恐龍馴獸師",   icon: "🦖" },
    { id: "05_Gold_in_the_Grass",name: "金牌尋寶家",   icon: "🏅" },
    { id: "06_Dinosaur_Valley",  name: "恐龍谷探險家", icon: "🌿" },
    { id: "07_Ready_Set_Go",     name: "暴龍生存者",   icon: "🌋" },
    { id: "08_A_Giant_Shadow",   name: "大樹守護者",   icon: "🌲" },
    { id: "09_The_Amazing_Ride", name: "飛天騎士",     icon: "🦅" },
    { id: "10_Home_Before_Dark", name: "時空旅行家",   icon: "🏡" }
];

/* ==========================================
   Chapter Visual Scene Data
   ========================================== */
const CHAPTER_SCENES = {
    '00_Introduction':   { emoji: ['✨','📖','🌟'], gradient: 'linear-gradient(135deg,#667eea,#764ba2)', moodZh: '神奇的開始',    moodEn: 'The Magic Begins' },
    '01_Into_the_Woods': { emoji: ['🌲','🍂','🌳'], gradient: 'linear-gradient(135deg,#56ab2f,#a8e063)', moodZh: '走進神秘樹林',  moodEn: 'A Rope Ladder & A Mystery' },
    '02_The_Monster':    { emoji: ['📚','🔮','🌟'], gradient: 'linear-gradient(135deg,#4776e6,#8e54e9)', moodZh: '神奇的書屋',   moodEn: 'Books Everywhere!' },
    '03_Where_is_Here':  { emoji: ['🦕','🌿','❓'], gradient: 'linear-gradient(135deg,#11998e,#38ef7d)', moodZh: '這裡是哪裡？', moodEn: 'A Different World' },
    '04_Henry':          { emoji: ['🦕','❤️','✨'], gradient: 'linear-gradient(135deg,#f093fb,#f5576c)', moodZh: '交到新朋友',   moodEn: 'Making a Friend' },
    '05_Gold_in_the_Grass':{ emoji: ['🏅','🌾','🔍'], gradient: 'linear-gradient(135deg,#f7971e,#ffd200)', moodZh: '神秘的金牌', moodEn: 'A Hidden Treasure' },
    '06_Dinosaur_Valley':{ emoji: ['🦕','🌋','🌿'], gradient: 'linear-gradient(135deg,#134e5e,#71b280)', moodZh: '恐龍山谷',    moodEn: 'Ancient Valley' },
    '07_Ready_Set_Go':   { emoji: ['🦖','💨','🏃'], gradient: 'linear-gradient(135deg,#ff416c,#ff4b2b)', moodZh: '危險！快跑！', moodEn: 'DANGER! T-Rex!' },
    '08_A_Giant_Shadow': { emoji: ['🌑','🦖','😱'], gradient: 'linear-gradient(135deg,#232526,#414345)', moodZh: '巨大的陰影',  moodEn: 'The Shadow Falls' },
    '09_The_Amazing_Ride':{ emoji: ['🦕','🌤️','🚀'], gradient: 'linear-gradient(135deg,#1a1a2e,#0f3460)', moodZh: '飛上天空！', moodEn: 'Into the Sky!' },
    '10_Home_Before_Dark':{ emoji: ['🏡','🌅','💫'], gradient: 'linear-gradient(135deg,#f8b500,#f08a5d)', moodZh: '天黑前回家', moodEn: 'Home Sweet Home' }
};

/* ==========================================
   Sentence Classification Engine
   ========================================== */
const ANNIE_RE = /\b(said Annie|Annie said|called Annie|Annie called|Annie shouted|shouted Annie|Annie cried|cried Annie|Annie yelled|yelled Annie|Annie whispered|Annie answered|Annie asked|Annie replied|Annie laughed|Annie giggled)\b/i;
const JACK_RE  = /\b(said Jack|Jack said|called Jack|Jack called|Jack shouted|shouted Jack|Jack cried|cried Jack|Jack yelled|yelled Jack|Jack whispered|Jack answered|Jack asked|Jack replied|Jack thought|Jack groaned|Jack gasped|Jack muttered)\b/i;
const EXCITED_RE = /[!]$/;
const MUSIC_RE   = /\[Music\]/;
const CHAPTER_TITLE_RE = /^Chapter\s+\d+\.?$/i;

// Action/danger keywords that make text extra dramatic
const DANGER_WORDS = /\b(Run|Runrun|roared|ROAR|crashed|screamed|thundered|shook|trembled|DANGER|T-Rex|Tyrannosaurus|charging|chasing|attack)\b/i;

function parseSentence(text) {
    const isMusic         = MUSIC_RE.test(text);
    const isChapterTitle  = CHAPTER_TITLE_RE.test(text.trim());
    const isExcited       = !isMusic && EXCITED_RE.test(text.trim()) && text.trim().length > 8;
    const isDanger        = !isMusic && (DANGER_WORDS.test(text) || (isExcited && text.length > 25));

    let speaker = 'narrator';
    if (!isMusic && !isChapterTitle) {
        if (ANNIE_RE.test(text))      speaker = 'annie';
        else if (JACK_RE.test(text))  speaker = 'jack';
    }

    return { text, speaker, isMusic, isChapterTitle, isExcited, isDanger };
}

/* ==========================================
   Story Unit Renderers
   ========================================== */
function createSceneBanner(scene) {
    const div = document.createElement('div');
    div.className = 'scene-banner';
    div.style.background = scene.gradient;
    const emojiHTML = scene.emoji.map(e => `<span class="scene-emoji">${e}</span>`).join('');
    div.innerHTML = `
        <div class="scene-emojis">${emojiHTML}</div>
        <div class="scene-info">
            <div class="scene-mood-zh">${scene.moodZh}</div>
            <div class="scene-mood-en">${scene.moodEn}</div>
        </div>
        <div class="scene-emojis">${emojiHTML}</div>`;
    return div;
}

function createSentenceUnit(parsed, index) {
    const wrapper = document.createElement('div');
    wrapper.className = 'story-unit';
    wrapper.dataset.unitIndex = index;

    const sentSpan = document.createElement('span');
    sentSpan.className = 'sentence';
    sentSpan.dataset.sentenceIndex = index;

    // Click handler on span (sentence navigation) — now plays immediately
    sentSpan.addEventListener('click', (e) => {
        if (e.target.classList.contains('word')) return;
        currentSentenceIndex = index;
        isPlaying = true;
        svgPlay.classList.add('hidden');
        svgPause.classList.remove('hidden');
        playSentence(index);
    });

    // Create repeat button helper
    const createRepeatBtn = () => {
        const btn = document.createElement('button');
        btn.className = 'btn-repeat-sentence';
        btn.innerHTML = '🔊';
        btn.title = '重複朗讀此句';
        btn.addEventListener('click', (e) => {
            e.stopPropagation(); // 阻止事件冒泡到 sentence span
            currentSentenceIndex = index;
            isPlaying = true;
            svgPlay.classList.add('hidden');
            svgPause.classList.remove('hidden');
            playSentence(index);
        });
        return btn;
    };

    // Create learn button helper
    const createLearnBtn = () => {
        const btn = document.createElement('button');
        btn.className = 'btn-learn-sentence';
        btn.innerHTML = '💡';
        btn.title = '查看整句翻譯與句型文法解析';
        btn.addEventListener('click', (e) => {
            e.stopPropagation(); // 阻止事件冒泡到 sentence span
            openSentenceHelper(index, parsed.text);
        });
        return btn;
    };

    if (parsed.isMusic) {
        // 🎵 Music block — use DOM methods to preserve event listeners
        wrapper.classList.add('music-block', 'anim-fade');
        sentSpan.innerHTML = wrapWords(parsed.text);
        const note1 = document.createElement('span');
        note1.className = 'music-note'; note1.textContent = '🎵';
        const note2 = document.createElement('span');
        note2.className = 'music-note'; note2.textContent = '🎵';
        wrapper.appendChild(note1);
        wrapper.appendChild(sentSpan);
        wrapper.appendChild(note2);
        return { element: wrapper, highlightTarget: sentSpan };

    } else if (parsed.isChapterTitle) {
        // Chapter title divider
        wrapper.classList.add('chapter-divider', 'anim-fade');
        sentSpan.innerHTML = wrapWords(parsed.text);
        wrapper.appendChild(sentSpan);

    } else if (parsed.isDanger) {
        // 💥 Danger / action block
        wrapper.classList.add('danger-block', 'anim-shake');
        const inner = document.createElement('div');
        inner.className = 'danger-inner';
        const deco = document.createElement('span');
        deco.className = 'danger-deco';
        deco.textContent = '💥';
        sentSpan.innerHTML = wrapWords(parsed.text);
        inner.appendChild(deco.cloneNode(true));
        inner.appendChild(sentSpan);
        inner.appendChild(createRepeatBtn());
        inner.appendChild(createLearnBtn());
        inner.appendChild(deco);
        wrapper.appendChild(inner);

    } else if (parsed.isExcited) {
        // ⚡ Excited block
        wrapper.classList.add('excited-block', 'anim-bounce');
        sentSpan.innerHTML = wrapWords(parsed.text);
        wrapper.appendChild(sentSpan);
        wrapper.appendChild(createRepeatBtn());
        wrapper.appendChild(createLearnBtn());

    } else if (parsed.speaker === 'annie') {
        // 👧 Annie speech bubble (right)
        wrapper.classList.add('bubble-annie', 'anim-slide-right');
        const avatar = document.createElement('div');
        avatar.className = 'character-avatar';
        avatar.innerHTML = '<span class="avatar-emoji">👧</span><span class="avatar-name">Annie</span>';
        const bubble = document.createElement('div');
        bubble.className = 'bubble-content';
        sentSpan.innerHTML = wrapWords(parsed.text);
        bubble.appendChild(sentSpan);
        bubble.appendChild(createRepeatBtn());
        bubble.appendChild(createLearnBtn());
        wrapper.appendChild(bubble);
        wrapper.appendChild(avatar);

    } else if (parsed.speaker === 'jack') {
        // 👦 Jack speech bubble (left)
        wrapper.classList.add('bubble-jack', 'anim-slide-left');
        const avatar = document.createElement('div');
        avatar.className = 'character-avatar';
        avatar.innerHTML = '<span class="avatar-emoji">👦</span><span class="avatar-name">Jack</span>';
        const bubble = document.createElement('div');
        bubble.className = 'bubble-content';
        sentSpan.innerHTML = wrapWords(parsed.text);
        bubble.appendChild(sentSpan);
        bubble.appendChild(createRepeatBtn());
        bubble.appendChild(createLearnBtn());
        wrapper.appendChild(avatar);
        wrapper.appendChild(bubble);

    } else {
        // 📖 Narration block
        wrapper.classList.add('narration-block', 'anim-fade-up');
        sentSpan.innerHTML = wrapWords(parsed.text);
        wrapper.appendChild(sentSpan);
        wrapper.appendChild(createRepeatBtn());
        wrapper.appendChild(createLearnBtn());
    }

    // Get the actual sentence span (may have been re-created by innerHTML)
    const finalSpan = wrapper.querySelector('.sentence') || sentSpan;
    return { element: wrapper, highlightTarget: finalSpan };
}

function wrapWords(text) {
    if (!text) return '';
    const parts = text.split(/(\b[A-Za-z'"-]+\b)/g);
    return parts.map(part => {
        if (/^[A-Za-z'"-]+$/.test(part) && part.length > 1) {
            return `<span class="word" data-word="${part.toLowerCase()}">${part}</span>`;
        }
        return part;
    }).join('');
}

/* ==========================================
   Scroll Reveal via IntersectionObserver
   ========================================== */
let revealObserver = null;

function setupScrollReveal() {
    if (revealObserver) revealObserver.disconnect();

    revealObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const el = entry.target;
                // Stagger based on unit index
                const idx = parseInt(el.dataset.unitIndex || '0');
                const delay = Math.min((idx % 5) * 60, 250);
                setTimeout(() => el.classList.add('revealed'), delay);
                revealObserver.unobserve(el);
            }
        });
    }, {
        root: document.getElementById('story-content'),
        threshold: 0.05,
        rootMargin: '0px 0px 30px 0px'
    });

    document.querySelectorAll('#story-content .story-unit').forEach(el => {
        revealObserver.observe(el);
    });
}

/* ==========================================
   Sentence Helper (Translation, Vocab & Grammar)
   ========================================== */
async function fetchTranslation(text) {
    try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-TW&dt=t&q=${encodeURIComponent(text)}`;
        const res = await fetch(url);
        const data = await res.json();
        if (data && data[0]) {
            return data[0].map(x => x[0]).join('');
        }
        return "翻譯載入失敗";
    } catch (e) {
        console.error("Translation fetch error:", e);
        throw e;
    }
}

function analyzeGrammar(sentenceText) {
    const text = sentenceText.trim();
    const rules = [];

    // 1. Check for Question
    if (text.endsWith('?')) {
        rules.push({
            title: "❓ 疑問句 (Question)",
            desc: "這個句子以問號結尾，是用來提問的句子。通常會將助動詞或 Be 動詞提到主詞前面。"
        });
    }

    // 2. Check for Direct Speech
    if (text.includes('"') || text.includes('“') || text.includes('”') || text.includes('\"')) {
        rules.push({
            title: "💬 直接引語 (Direct Speech)",
            desc: "句子中包含引號，表示這是故事角色直接說出來的話，能展現角色的語氣與情緒。"
        });
    }

    // 3. Check for Past Continuous (was/were doing)
    const pastContinuousMatch = text.match(/\b(was|were)\s+(\w+ing)\b/i);
    if (pastContinuousMatch) {
        rules.push({
            title: "⏳ 過去進行式 (Past Continuous)",
            desc: `句中使用了 <strong>${pastContinuousMatch[1]} ${pastContinuousMatch[2]}</strong>，表示在過去的某個特定時刻，主角們「正在進行」的動作（例如正在爬樹、正在觀察）。`
        });
    }

    // 4. Check for Past Tense
    if (/\b(was|were|had|went|did|saw|ran|found|came|thought|yelled|groaned|whispered|gasped|pointed|looked|started|climbed|grabbed|whispered|screamed|took|shouted)\b/i.test(text)) {
        rules.push({
            title: "🕒 過去式動詞 (Past Tense)",
            desc: "小說主要用「過去式動詞」來敘述已經發生的冒險。例如故事中發生的動作、心裡的想法，都是用過去式來表達。"
        });
    }

    // 5. Check for Infinitives (to + verb)
    const infinitiveMatch = text.match(/\bto\s+([a-z]{2,})\b/);
    if (infinitiveMatch && !['the', 'him', 'her', 'them', 'it', 'me', 'us', 'you', 'this', 'that', 'a', 'some', 'any'].includes(infinitiveMatch[1])) {
        rules.push({
            title: "📍 不定詞 (Infinitive: to + 動詞原型)",
            desc: `句中出現了 <strong>to ${infinitiveMatch[1]}</strong>。這裡的 'to' 後面接動詞原型，通常用來表示做某個動作的「目的」（例如：去拿東西、去攀爬）或表示「想要做的事」。`
        });
    }

    // 6. Check for Modal Verbs
    const modalMatch = text.match(/\b(must|should|would|could|can|will|may|might)\b/i);
    if (modalMatch) {
        rules.push({
            title: "⭐ 情態動詞 (Modal Verb)",
            desc: `句中使用了助動詞 <strong>${modalMatch[1]}</strong>，用來表達說話者的語氣，像是「必須」、「能夠」、「將會」或「可能」。`
        });
    }

    // 7. Check for Comparatives/Superlatives
    const comparativeMatch = text.match(/\b(\w+er|\w+est)\b/i);
    if (comparativeMatch && !['her', 'brother', 'after', 'under', 'pteranodon', 'monster', 'feather', 'dinner', 'father', 'mother', 'sister', 'other', 'another', 'water', 'together', 'remember', 'paper', 'never'].includes(comparativeMatch[1].toLowerCase())) {
        const word = comparativeMatch[1].toLowerCase();
        const isSuperlative = word.endsWith('est');
        rules.push({
            title: isSuperlative ? "🏆 最高級形容詞 (Superlative)" : "⚖️ 比較級形容詞 (Comparative)",
            desc: `句中出現了 <strong>${comparativeMatch[1]}</strong>。英文中形容詞字尾加上 <strong>-er</strong> 代表「更...」（比較兩者），加上 <strong>-est</strong> 代表「最...」（最高程度）。`
        });
    }

    // Fallback
    if (rules.length === 0) {
        rules.push({
            title: "📝 基礎句型 (Basic Sentence Structure)",
            desc: "這是一個標準的英語敘述句，包含了主角（主詞）和他們的動作（動詞），結構清晰易懂。"
        });
    }

    return rules;
}

function openSentenceHelper(index, text) {
    stopNarration();
    closeTooltip();
    
    helperOriginal.textContent = text;
    btnHelperSpeak.onclick = () => speakWord(text);
    
    helperTranslationLoading.classList.remove('hidden');
    helperTranslation.textContent = '';
    
    fetchTranslation(text)
        .then(tr => {
            helperTranslationLoading.classList.add('hidden');
            helperTranslation.textContent = tr;
        })
        .catch(err => {
            helperTranslationLoading.classList.add('hidden');
            helperTranslation.textContent = "無法載入翻譯 (請檢查網路連線)";
        });
        
    helperVocabList.innerHTML = '';
    const words = text.toLowerCase().split(/[^a-z'-]+/);
    const uniqueWords = [...new Set(words)];
    let vocabFound = false;
    
    uniqueWords.forEach(word => {
        const vocab = GLOSSARY_DATA[word];
        if (vocab) {
            vocabFound = true;
            const card = document.createElement('div');
            card.className = 'vocab-item-card';
            card.innerHTML = `
                <div class="vocab-item-header">
                    <span class="vocab-item-word">${word}</span>
                    <span class="vocab-item-zh">${vocab.zh}</span>
                    <button class="btn btn-sm btn-icon btn-vocab-speak" title="朗讀單字">🔊</button>
                </div>
                <div class="vocab-item-def">${vocab.def}</div>
            `;
            card.querySelector('.btn-vocab-speak').onclick = (e) => {
                e.stopPropagation();
                speakWord(word);
            };
            helperVocabList.appendChild(card);
        }
    });
    
    if (!vocabFound) {
        helperVocabList.innerHTML = '<p style="color: var(--text-muted); font-size: 0.88rem; font-style: italic;">此句暫無收錄特難單字，可以點擊內文中的其他單字查詢其意思喔！</p>';
    }
    
    helperGrammarList.innerHTML = '';
    const grammarRules = analyzeGrammar(text);
    grammarRules.forEach(rule => {
        const card = document.createElement('div');
        card.className = 'grammar-item-card';
        card.innerHTML = `
            <div class="grammar-item-title">${rule.title}</div>
            <div class="grammar-item-desc">${rule.desc}</div>
        `;
        helperGrammarList.appendChild(card);
    });
    
    sentenceHelperModal.classList.add('active');
}

/* ==========================================
   DOM References
   ========================================== */
const coverPage           = document.getElementById('cover-page');
const readerPage          = document.getElementById('reader-page');
const storyContent        = document.getElementById('story-content');
const currentChapterTitle = document.getElementById('current-chapter-title');
const readerProgress      = document.getElementById('reader-progress');
const btnStart            = document.getElementById('btn-start');
const btnBack             = document.getElementById('btn-back');
const btnZoomIn           = document.getElementById('btn-zoom-in');
const btnZoomOut          = document.getElementById('btn-zoom-out');
const btnPlayPause        = document.getElementById('btn-play-pause');
const btnStop             = document.getElementById('btn-stop');
const speedSelect         = document.getElementById('speed-select');
const svgPlay             = document.getElementById('svg-play');
const svgPause            = document.getElementById('svg-pause');
const btnTriggerQuiz      = document.getElementById('btn-trigger-quiz');
const btnNextChapter      = document.getElementById('btn-next-chapter');
const wordTooltip         = document.getElementById('word-tooltip');
const tooltipWord         = document.getElementById('tooltip-word');
const tooltipTranslation  = document.getElementById('tooltip-translation');
const tooltipDefinition   = document.getElementById('tooltip-definition');
const tooltipExample      = document.getElementById('tooltip-example');
const btnTooltipTts       = document.getElementById('btn-tooltip-tts');
const btnCloseTooltip     = document.getElementById('btn-close-tooltip');
const quizModal           = document.getElementById('quiz-modal');
const btnCloseQuiz        = document.getElementById('btn-close-quiz');
const quizQuestion        = document.getElementById('quiz-question');
const quizOptions         = document.getElementById('quiz-options');
const dinoEgg             = document.getElementById('dino-egg');
const eggCrack            = document.getElementById('egg-crack');
const hatchedDino         = document.getElementById('hatched-dino');
const eggStatusText       = document.getElementById('egg-status-text');
const quizFeedbackPanel   = document.getElementById('quiz-feedback-panel');
const quizExplanation     = document.getElementById('quiz-explanation');
const btnQuizContinue     = document.getElementById('btn-quiz-continue');
const confettiContainer   = document.getElementById('confetti');

const sentenceHelperModal = document.getElementById('sentence-helper-modal');
const btnCloseHelper      = document.getElementById('btn-close-helper');
const helperOriginal      = document.getElementById('helper-original');
const btnHelperSpeak      = document.getElementById('btn-helper-speak');
const helperTranslation   = document.getElementById('helper-translation');
const helperTranslationLoading = document.getElementById('helper-translation-loading');
const helperVocabList     = document.getElementById('helper-vocab-list');
const helperGrammarList   = document.getElementById('helper-grammar-list');

/* ==========================================
   Leaf Generator
   ========================================== */
function generateLeaves() {
    const container = document.getElementById('leaves-container');
    container.innerHTML = '';
    for (let i = 0; i < 15; i++) {
        const leaf = document.createElement('div');
        leaf.className = 'leaf';
        leaf.style.left = `${Math.random() * 100}%`;
        leaf.style.animationDelay = `${Math.random() * 8}s`;
        leaf.style.animationDuration = `${8 + Math.random() * 8}s`;
        container.appendChild(leaf);
    }
}

/* ==========================================
   Cover Page Rendering
   ========================================== */
function renderChaptersGrid() {
    const grid = document.getElementById('chapters-grid');
    grid.innerHTML = '';
    CHAPTERS_DATA.forEach((ch, index) => {
        const isIntro     = ch.id === '00_Introduction';
        const isCompleted = completedChapters.includes(ch.id);
        const scene       = CHAPTER_SCENES[ch.id];
        const card = document.createElement('div');
        card.className = `chapter-card ${isCompleted ? 'completed' : ''}`;
        if (scene) card.style.setProperty('--card-accent', scene.gradient);
        card.onclick = () => openReader(index);
        const statusEmoji = isCompleted ? '✅' : (isIntro ? '📖' : '🥚');
        card.innerHTML = `
            <div class="chapter-card-bg" ${scene ? `style="background:${scene.gradient}"` : ''}></div>
            <div class="chapter-card-inner">
                <div class="chapter-emoji">${scene ? scene.emoji[0] : '📖'}</div>
                <div class="chapter-info">
                    <span class="chapter-num">${isIntro ? 'Intro' : `Ch.${index}`}</span>
                    <span class="chapter-title">${isIntro ? '導覽與前言' : (ch.title.split(': ')[1] || ch.title)}</span>
                    ${scene ? `<span class="chapter-mood">${scene.moodZh}</span>` : ''}
                </div>
                <div class="chapter-status">${statusEmoji}</div>
            </div>`;
        grid.appendChild(card);
    });
}

function renderBadgeGallery() {
    const gallery = document.getElementById('badge-gallery');
    gallery.innerHTML = '';
    BADGES.forEach(badge => {
        const isUnlocked = earnedBadges.includes(badge.id);
        const card = document.createElement('div');
        card.className = `badge-card ${isUnlocked ? 'unlocked' : ''}`;
        card.title = isUnlocked ? `已解鎖：${badge.name}` : '尚未解鎖';
        card.innerHTML = `<span class="badge-icon">${isUnlocked ? badge.icon : '🔒'}</span><span>${badge.name}</span>`;
        gallery.appendChild(card);
    });
}

/* ==========================================
   Reader Navigation
   ========================================== */
function openReader(chapterIndex) {
    stopNarration();
    currentChapterIndex   = chapterIndex;
    currentSentenceIndex  = 0;
    coverPage.classList.remove('active');
    readerPage.classList.add('active');
    const chapter = CHAPTERS_DATA[chapterIndex];
    currentChapterTitle.textContent = chapter.title;
    renderStoryContent(chapter);
    updateProgressBar();
    btnTriggerQuiz.classList.add('hidden');
    btnNextChapter.classList.add('hidden');
    storyContent.scrollTop = 0;
}

function closeReader() {
    stopNarration();
    readerPage.classList.remove('active');
    coverPage.classList.add('active');
    renderChaptersGrid();
    renderBadgeGallery();
}

/* ==========================================
   Story Content Rendering (Comic Mode)
   ========================================== */
function renderStoryContent(chapter) {
    storyContent.innerHTML = '';
    sentenceElements = [];

    // Scene banner
    const scene = CHAPTER_SCENES[chapter.id];
    if (scene) storyContent.appendChild(createSceneBanner(scene));

    let globalIdx = 0;
    chapter.paragraphs.forEach(paragraph => {
        paragraph.forEach(sentenceText => {
            const parsed = parseSentence(sentenceText);
            const { element, highlightTarget } = createSentenceUnit(parsed, globalIdx);
            sentenceElements.push(highlightTarget);
            storyContent.appendChild(element);
            globalIdx++;
        });
    });

    // End-of-chapter marker
    const endMarker = document.createElement('div');
    endMarker.className = 'chapter-end-marker';
    endMarker.innerHTML = `<span>✨ 本章結束 ✨</span>`;
    endMarker.onclick = onChapterComplete;
    storyContent.appendChild(endMarker);

    // Setup scroll reveal
    setTimeout(setupScrollReveal, 100);
}

/* ==========================================
   TTS Narration
   ========================================== */
function playSentence(index) {
    safeSynth.cancel();
    if (index >= sentenceElements.length) { onChapterComplete(); return; }

    currentSentenceIndex = index;
    highlightSentence(index);
    updateProgressBar();

    const text = sentenceElements[index] ? sentenceElements[index].textContent : '';
    speechUtterance = new SpeechSynthesisUtterance(text);
    speechUtterance.lang  = 'en-US';
    speechUtterance.rate  = parseFloat(speedSelect.value);
    speechUtterance.onend = () => { if (isPlaying) playSentence(currentSentenceIndex + 1); };
    speechUtterance.onerror = (e) => console.error('TTS error:', e);
    safeSynth.speak(speechUtterance);
}

function highlightSentence(index) {
    sentenceElements.forEach(el => el.classList.remove('active-sentence'));
    const el = sentenceElements[index];
    if (el) {
        el.classList.add('active-sentence');
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

function togglePlayPause() {
    if (isPlaying) {
        isPlaying = false; safeSynth.cancel();
        svgPlay.classList.remove('hidden'); svgPause.classList.add('hidden');
    } else {
        isPlaying = true;
        svgPlay.classList.add('hidden'); svgPause.classList.remove('hidden');
        playSentence(currentSentenceIndex);
    }
}

function stopNarration() {
    isPlaying = false; safeSynth.cancel();
    svgPlay.classList.remove('hidden'); svgPause.classList.add('hidden');
    sentenceElements.forEach(el => el.classList.remove('active-sentence'));
    currentSentenceIndex = 0;
    updateProgressBar();
}

function updateProgressBar() {
    if (!sentenceElements.length) return;
    readerProgress.style.width = `${(currentSentenceIndex / sentenceElements.length) * 100}%`;
}

function onChapterComplete() {
    stopNarration();
    readerProgress.style.width = '100%';
    const ch = CHAPTERS_DATA[currentChapterIndex];
    if (!completedChapters.includes(ch.id)) {
        completedChapters.push(ch.id);
        safeStorage.setItem('completedChapters', JSON.stringify(completedChapters));
    }
    if (ch.id === '00_Introduction') btnNextChapter.classList.remove('hidden');
    else btnTriggerQuiz.classList.remove('hidden');
}

/* ==========================================
   Vocabulary Tooltip
   ========================================== */
function showTooltip(word, x, y) {
    if (isPlaying) togglePlayPause();
    tooltipWord.textContent = word;
    const data = GLOSSARY_DATA[word.toLowerCase()];
    if (data) {
        tooltipTranslation.textContent = data.zh;
        tooltipDefinition.textContent  = data.def;
        tooltipExample.textContent     = `"${data.example}"`;
    } else {
        tooltipTranslation.textContent = '探索單字';
        tooltipDefinition.textContent  = '這是一個有趣的故事單字！點選喇叭可以聆聽發音喔。';
        tooltipExample.textContent     = '試著在書中多讀幾次來了解它的用法！';
    }
    wordTooltip.style.left = `${x - 20}px`;
    wordTooltip.style.top  = `${y + window.scrollY + 25}px`;
    wordTooltip.classList.remove('hidden');
}

function closeTooltip() { wordTooltip.classList.add('hidden'); }
function speakWord(word) {
    safeSynth.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = 'en-US'; u.rate = 0.8;
    safeSynth.speak(u);
}

/* ==========================================
   Quiz & Egg Hatching
   ========================================== */
function openQuiz() {
    const chId = CHAPTERS_DATA[currentChapterIndex].id;
    const quiz = QUIZZES_DATA[chId];
    if (!quiz) return;

    quizQuestion.textContent = quiz.question;
    quizOptions.innerHTML = '';
    quiz.options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.className = 'quiz-option-btn';
        btn.textContent = opt;
        btn.onclick = () => checkQuizAnswer(idx, quiz.answer, quiz.explanation);
        quizOptions.appendChild(btn);
    });
    dinoEgg.className = 'dino-egg';
    eggCrack.classList.add('hidden');
    hatchedDino.className = 'hatched-dino hidden';
    eggStatusText.textContent = '答對問題，恐龍蛋就會孵化喔！🥚';
    quizFeedbackPanel.classList.add('hidden');
    confettiContainer.innerHTML = '';
    quizModal.classList.add('active');
}

function checkQuizAnswer(selectedIdx, correctIdx, explanationText) {
    const buttons = quizOptions.querySelectorAll('.quiz-option-btn');
    if (selectedIdx === correctIdx) {
        buttons.forEach((btn, i) => { if (i === correctIdx) btn.classList.add('correct'); btn.style.pointerEvents = 'none'; });
        dinoEgg.classList.add('egg-shake');
        eggStatusText.textContent = '哇！恐龍蛋動了！...';
        setTimeout(() => {
            eggCrack.classList.remove('hidden');
            eggStatusText.textContent = '喀嚓！蛋殼裂開了！';
            setTimeout(() => {
                hatchedDino.classList.remove('hidden');
                hatchedDino.classList.add('pop');
                eggStatusText.textContent = '🎉 哇！一隻小恐龍出生了！';
                const chId = CHAPTERS_DATA[currentChapterIndex].id;
                if (!earnedBadges.includes(chId)) { earnedBadges.push(chId); safeStorage.setItem('earnedBadges', JSON.stringify(earnedBadges)); }
                triggerConfetti();
                quizExplanation.textContent = explanationText;
                quizFeedbackPanel.classList.remove('hidden');
            }, 1000);
        }, 800);
    } else {
        buttons[selectedIdx].classList.add('wrong');
        eggStatusText.textContent = '蛋晃動了一下，再試試看吧！🔍';
        dinoEgg.classList.add('egg-shake');
        setTimeout(() => dinoEgg.classList.remove('egg-shake'), 500);
    }
}

function triggerConfetti() {
    confettiContainer.innerHTML = '';
    const colors = ['#f44336','#e91e63','#9c27b0','#3f51b5','#2196f3','#4caf50','#ffeb3b','#ff9800'];
    for (let i = 0; i < 60; i++) {
        const p = document.createElement('div');
        p.className = 'confetti-particle';
        p.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        const angle = Math.random() * Math.PI * 2;
        const speed = 60 + Math.random() * 120;
        p.style.setProperty('--x', `${Math.cos(angle)*speed}px`);
        p.style.setProperty('--y', `${Math.sin(angle)*speed - 60}px`);
        p.style.left = '50%'; p.style.top = '50%';
        p.style.animationDelay = `${Math.random() * 0.3}s`;
        confettiContainer.appendChild(p);
    }
}

function nextChapter() {
    quizModal.classList.remove('active');
    const nextIdx = currentChapterIndex + 1;
    if (nextIdx < CHAPTERS_DATA.length) openReader(nextIdx);
    else closeReader();
}

/* ==========================================
   Settings & Theme
   ========================================== */
function setTheme(theme) {
    document.body.className = `theme-${theme}`;
    safeStorage.setItem('readerTheme', theme);
}

function updateFontSize() {
    storyContent.style.fontSize = `${fontSize}px`;
    safeStorage.setItem('readerFontSize', fontSize);
}

/* ==========================================
   Event Listeners & Init
   ========================================== */
function setupEventListeners() {
    btnStart.onclick = () => openReader(0);
    btnBack.onclick  = closeReader;

    document.querySelectorAll('.btn-theme').forEach(btn => btn.onclick = () => setTheme(btn.dataset.theme));
    btnZoomIn.onclick  = () => { if (fontSize < 32) { fontSize += 2; updateFontSize(); } };
    btnZoomOut.onclick = () => { if (fontSize > 14) { fontSize -= 2; updateFontSize(); } };

    btnPlayPause.onclick   = togglePlayPause;
    btnStop.onclick        = stopNarration;
    speedSelect.onchange   = () => { if (isPlaying) playSentence(currentSentenceIndex); };

    storyContent.addEventListener('click', (e) => {
        if (e.target.classList.contains('word')) {
            const rect = e.target.getBoundingClientRect();
            showTooltip(e.target.dataset.word, rect.left, rect.bottom);
        } else {
            closeTooltip();
        }
    });

    btnTooltipTts.onclick  = () => speakWord(tooltipWord.textContent);
    btnCloseTooltip.onclick = closeTooltip;
    btnTriggerQuiz.onclick  = openQuiz;
    btnNextChapter.onclick  = nextChapter;
    btnCloseQuiz.onclick    = () => quizModal.classList.remove('active');
    btnQuizContinue.onclick = nextChapter;
    btnCloseHelper.onclick  = () => sentenceHelperModal.classList.remove('active');

    window.addEventListener('click', (e) => {
        if (!wordTooltip.classList.contains('hidden') && !wordTooltip.contains(e.target) && !e.target.classList.contains('word')) closeTooltip();
        if (e.target === sentenceHelperModal) sentenceHelperModal.classList.remove('active');
    });
}

function init() {
    generateLeaves();
    renderChaptersGrid();
    renderBadgeGallery();
    setupEventListeners();
    setTheme(safeStorage.getItem('readerTheme', 'forest'));
    const sf = safeStorage.getItem('readerFontSize');
    if (sf) { fontSize = parseInt(sf); updateFontSize(); }
}

document.addEventListener('DOMContentLoaded', init);
if (document.readyState === 'interactive' || document.readyState === 'complete') init();
