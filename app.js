/**
 * Baby Name Generator - Application Logic
 * Offline, client-side name generation with scoring algorithms
 */

(function() {
  'use strict';

  // ========== STATE ==========
  const state = {
    selectedLanguages: [],
    selectedInterests: [],
    gender: 'any',
    mode: 'one',
    lastName: '',
    seenNames: new Set(),
    currentSuggestion: null,
    favorites: []
  };

  // ========== DOM ELEMENTS ==========
  const elements = {
    lastName: document.getElementById('lastName'),
    lastNameError: document.getElementById('lastNameError'),
    languageChips: document.getElementById('languageChips'),
    languageError: document.getElementById('languageError'),
    customLanguage: document.getElementById('customLanguage'),
    addLanguageBtn: document.getElementById('addLanguageBtn'),
    interestChips: document.getElementById('interestChips'),
    customInterest: document.getElementById('customInterest'),
    addInterestBtn: document.getElementById('addInterestBtn'),
    generateBtn: document.getElementById('generateBtn'),
    resetBtn: document.getElementById('resetBtn'),
    outputSection: document.getElementById('outputSection'),
    generatedName: document.getElementById('generatedName'),
    favoriteBtn: document.getElementById('favoriteBtn'),
    nextBtn: document.getElementById('nextBtn'),
    whyList: document.getElementById('whyList'),
    toggleFavorites: document.getElementById('toggleFavorites'),
    favCount: document.getElementById('favCount'),
    clearFavoritesBtn: document.getElementById('clearFavoritesBtn'),
    favoritesList: document.getElementById('favoritesList'),
    emptyFavorites: document.getElementById('emptyFavorites'),
    favoritesUl: document.getElementById('favoritesUl'),
    copyFavoritesBtn: document.getElementById('copyFavoritesBtn')
  };

  // ========== CONSTANTS ==========
  const STORAGE_KEY = 'babyNameApp';
  const TOP_N_POOL = 50;
  const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'y', 'ä', 'ö', 'ü', 'é', 'è', 'ê', 'à', 'â', 'ô', 'î', 'û', 'ë', 'ï', 'á', 'í', 'ó', 'ú']);

  // Language-specific unfamiliar patterns (characters/digraphs that may be hard to pronounce)
  const LANG_UNFAMILIAR = {
    en: ['ä', 'ö', 'ü', 'ß', 'ñ', 'ç', 'ø', 'å', 'æ', 'œ', 'ij', 'sz', 'cz', 'szcz'],
    de: ['th', 'ñ', 'ç', 'ø', 'æ', 'œ'],
    fr: ['ä', 'ö', 'ü', 'ß', 'ñ', 'ø', 'å', 'æ', 'th'],
    es: ['ä', 'ö', 'ü', 'ß', 'ç', 'ø', 'å', 'æ', 'œ', 'th', 'ij'],
    it: ['ä', 'ö', 'ü', 'ß', 'ñ', 'ç', 'ø', 'å', 'æ', 'œ', 'th', 'ij'],
    nl: ['ñ', 'ç', 'ø', 'æ', 'œ', 'ß'],
    pt: ['ä', 'ö', 'ü', 'ß', 'ø', 'å', 'æ', 'œ', 'ij'],
    pl: ['ä', 'ö', 'ü', 'ñ', 'ç', 'ø', 'å', 'æ', 'œ', 'th'],
    ru: ['ä', 'ö', 'ü', 'ñ', 'ç', 'ø', 'å', 'æ', 'œ', 'th', 'ij'],
    ar: ['ä', 'ö', 'ü', 'ß', 'ñ', 'ç', 'ø', 'å', 'æ', 'œ', 'th', 'ij'],
    hi: ['ä', 'ö', 'ü', 'ß', 'ñ', 'ç', 'ø', 'å', 'æ', 'œ', 'ij'],
    zh: ['ä', 'ö', 'ü', 'ß', 'ñ', 'ç', 'ø', 'å', 'æ', 'œ', 'th', 'ij', 'r'],
    ja: ['ä', 'ö', 'ü', 'ß', 'ñ', 'ç', 'ø', 'å', 'æ', 'œ', 'th', 'l'],
    tr: ['ä', 'ß', 'ñ', 'ç', 'ø', 'å', 'æ', 'œ', 'th', 'ij'],
    sv: ['ñ', 'ç', 'æ', 'œ', 'ß'],
    no: ['ñ', 'ç', 'æ', 'œ', 'ß'],
    da: ['ñ', 'ç', 'œ', 'ß']
  };

  // ========== SCORING FUNCTIONS ==========

  /**
   * Check if a character is a vowel
   */
  function isVowel(char) {
    return VOWELS.has(char.toLowerCase());
  }

  /**
   * Estimate syllable count by counting vowel groups
   */
  function estimateSyllables(name) {
    if (!name) return 0;
    const lower = name.toLowerCase();
    let count = 0;
    let prevWasVowel = false;
    
    for (const char of lower) {
      const currIsVowel = isVowel(char);
      if (currIsVowel && !prevWasVowel) {
        count++;
      }
      prevWasVowel = currIsVowel;
    }
    
    return Math.max(1, count);
  }

  /**
   * Normalize a string for comparison (lowercase, remove diacritics for matching)
   */
  function normalize(str) {
    return str.toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  /**
   * Calculate flow score between two names (0-1, higher is better)
   */
  function flowScore(name1, name2) {
    if (!name1 || !name2) return 0.5;
    
    const n1 = name1.toLowerCase();
    const n2 = name2.toLowerCase();
    const norm1 = normalize(name1);
    const norm2 = normalize(name2);
    
    let score = 1.0;
    
    // 1. Vowel/consonant boundary smoothness
    const lastChar1 = n1[n1.length - 1];
    const firstChar2 = n2[0];
    const endVowel = isVowel(lastChar1);
    const startVowel = isVowel(firstChar2);
    
    if (endVowel && startVowel) {
      // Vowel-vowel: slight glottal clash
      score -= 0.1;
    } else if (!endVowel && !startVowel) {
      // Consonant-consonant: harder transition
      score -= 0.08;
    }
    // Vowel-consonant or consonant-vowel is ideal (no penalty)
    
    // 2. Same-sound collision (ending/starting overlap)
    const ending = norm1.slice(-2);
    const starting = norm2.slice(0, 2);
    
    if (ending[1] === starting[0]) {
      score -= 0.15; // e.g., "Anna Anderson"
    }
    if (ending === starting) {
      score -= 0.2; // Even worse overlap
    }
    
    // 3. Repetition / tongue twisters
    const lastTwo1 = norm1.slice(-2);
    const firstTwo2 = norm2.slice(0, 2);
    
    // Check for repeated consonants at boundary
    if (!isVowel(lastChar1) && lastChar1 === firstChar2) {
      score -= 0.12;
    }
    
    // Check for excessive alliteration (same first letter)
    if (norm1[0] === norm2[0]) {
      score -= 0.05; // Mild penalty for alliteration
    }
    
    // 4. Length & rhythm (syllable variation)
    const syl1 = estimateSyllables(name1);
    const syl2 = estimateSyllables(name2);
    
    // Prefer some variation in syllable count
    if (syl1 === syl2 && syl1 > 2) {
      score -= 0.05; // Slight penalty for matching long names
    }
    
    // Penalize if combined length is very long
    const totalSyllables = syl1 + syl2;
    if (totalSyllables > 7) {
      score -= 0.08;
    }
    
    // 5. Total character length check
    const totalLength = name1.length + name2.length + 1; // +1 for space
    if (totalLength > 20) {
      score -= 0.05;
    }
    
    return Math.max(0, Math.min(1, score));
  }

  /**
   * Calculate language pronounceability score (0-1, higher is better)
   */
  function languageScore(nameObj, langCodes) {
    if (!langCodes || langCodes.length === 0) return 0.5;
    
    let score = 0.5; // Base score
    const name = nameObj.name.toLowerCase();
    
    // 1. Check langFit metadata
    if (nameObj.langFit && nameObj.langFit.length > 0) {
      const matchCount = langCodes.filter(code => 
        nameObj.langFit.includes(code)
      ).length;
      const matchRatio = matchCount / langCodes.length;
      score += matchRatio * 0.35; // Up to +0.35 for full match
    }
    
    // 2. Character compatibility check
    let unfamiliarPenalty = 0;
    
    for (const langCode of langCodes) {
      const unfamiliar = LANG_UNFAMILIAR[langCode] || [];
      for (const pattern of unfamiliar) {
        if (name.includes(pattern)) {
          unfamiliarPenalty += 0.05;
        }
      }
    }
    
    // Average penalty across languages
    unfamiliarPenalty = unfamiliarPenalty / langCodes.length;
    score -= Math.min(0.3, unfamiliarPenalty);
    
    // 3. Diacritics handling
    const hasDiacritics = /[äöüßñçøåæœéèêàâôîûëïáíóú]/i.test(nameObj.name);
    
    if (hasDiacritics) {
      // Check if any selected language commonly uses diacritics
      const diacriticLangs = ['de', 'fr', 'es', 'pt', 'pl', 'sv', 'no', 'da', 'tr'];
      const hasMatchingLang = langCodes.some(code => diacriticLangs.includes(code));
      
      if (hasMatchingLang) {
        score += 0.05; // Bonus for matching diacritics
      } else {
        score -= 0.1; // Penalty if no matching language
      }
    }
    
    // 4. Simple names bonus (shorter names are usually more universal)
    if (nameObj.name.length <= 5) {
      score += 0.05;
    }
    
    return Math.max(0, Math.min(1, score));
  }

  /**
   * Calculate interest match score (0-1, higher is better)
   */
  function interestScore(nameObj, interests) {
    if (!interests || interests.length === 0) return 0.5; // Neutral if no interests
    if (!nameObj.tags || nameObj.tags.length === 0) return 0.3;
    
    // Normalize interests and check for matches (including synonyms)
    const normalizedInterests = interests.map(i => i.toLowerCase());
    let matchCount = 0;
    
    for (const tag of nameObj.tags) {
      const tagLower = tag.toLowerCase();
      
      // Direct match
      if (normalizedInterests.includes(tagLower)) {
        matchCount++;
        continue;
      }
      
      // Synonym match
      for (const interest of normalizedInterests) {
        const synonyms = TAG_SYNONYMS[tagLower] || [];
        if (synonyms.includes(interest)) {
          matchCount += 0.7; // Partial credit for synonym
          break;
        }
        
        // Reverse check: interest's synonyms contain tag
        const interestSynonyms = TAG_SYNONYMS[interest] || [];
        if (interestSynonyms.includes(tagLower)) {
          matchCount += 0.7;
          break;
        }
      }
    }
    
    // Calculate score based on match ratio
    const maxPossible = Math.min(interests.length, nameObj.tags.length);
    const ratio = matchCount / maxPossible;
    
    return Math.max(0, Math.min(1, 0.3 + ratio * 0.7));
  }

  /**
   * Calculate total score for a single name
   */
  function calculateSingleScore(nameObj, lastName, langCodes, interests) {
    const interest = interestScore(nameObj, interests);
    const language = languageScore(nameObj, langCodes);
    const flow = flowScore(nameObj.name, lastName);
    
    // Weighted combination
    const total = 0.45 * interest + 0.35 * language + 0.20 * flow;
    
    return {
      total,
      interest,
      language,
      flow,
      name: nameObj
    };
  }

  /**
   * Calculate total score for a name pair (first + middle)
   */
  function calculatePairScore(firstName, middleName, lastName, langCodes, interests) {
    const interestFirst = interestScore(firstName, interests);
    const interestMiddle = interestScore(middleName, interests);
    
    const langFirst = languageScore(firstName, langCodes);
    const langMiddle = languageScore(middleName, langCodes);
    
    const flowFirstMiddle = flowScore(firstName.name, middleName.name);
    const flowMiddleLast = flowScore(middleName.name, lastName);
    
    // Combined scoring for pairs
    const interestCombined = 0.4 * Math.max(interestFirst, interestMiddle) + 
                            0.2 * (interestFirst + interestMiddle) / 2;
    const langCombined = (langFirst + langMiddle) / 2;
    const flowCombined = (flowFirstMiddle + flowMiddleLast) / 2;
    
    const total = 0.4 * interestCombined + 0.2 * langCombined + 0.4 * flowCombined;
    
    return {
      total,
      interest: interestCombined,
      language: langCombined,
      flow: flowCombined,
      firstName,
      middleName
    };
  }

  /**
   * Generate explanation bullets for why a name works
   */
  function generateExplanation(result, lastName, langCodes, interests) {
    const bullets = [];
    
    // Interest match
    if (interests.length > 0 && result.interest > 0.5) {
      const nameObj = result.name || result.firstName;
      const matchingTags = nameObj.tags.filter(tag => 
        interests.some(i => i.toLowerCase() === tag.toLowerCase())
      );
      if (matchingTags.length > 0) {
        bullets.push(`Matches interests: ${matchingTags.slice(0, 3).join(', ')}`);
      }
    }
    
    // Flow with last name
    if (result.flow > 0.7) {
      bullets.push(`Flows well with ${lastName} (smooth sound transition)`);
    } else if (result.flow > 0.5) {
      bullets.push(`Works well with ${lastName}`);
    }
    
    // Language compatibility
    if (langCodes.length > 0 && result.language > 0.6) {
      const langNames = langCodes
        .slice(0, 3)
        .map(code => CODE_TO_LANGUAGE[code] || code)
        .join(', ');
      bullets.push(`Likely pronounceable in: ${langNames}`);
    }
    
    // Add meaning if available and we have room
    if (bullets.length < 2) {
      const nameObj = result.name || result.firstName;
      if (nameObj.meaning) {
        bullets.push(`Meaning: "${nameObj.meaning}"`);
      }
    }
    
    // Ensure at least one bullet
    if (bullets.length === 0) {
      bullets.push('A lovely name choice');
    }
    
    return bullets.slice(0, 2); // Max 2 bullets
  }

  // ========== GENERATION FUNCTIONS ==========

  /**
   * Filter names by gender
   */
  function filterByGender(names, gender) {
    if (gender === 'any') {
      return names;
    }
    return names.filter(n => n.gender === gender || n.gender === 'U');
  }

  /**
   * Weighted random selection from top N candidates
   */
  function weightedRandomSelect(scoredCandidates, topN = TOP_N_POOL) {
    // Take top N
    const pool = scoredCandidates.slice(0, topN);
    
    if (pool.length === 0) return null;
    if (pool.length === 1) return pool[0];
    
    // Create weighted distribution (higher scores = more weight)
    const totalScore = pool.reduce((sum, c) => sum + c.total, 0);
    const random = Math.random() * totalScore;
    
    let cumulative = 0;
    for (const candidate of pool) {
      cumulative += candidate.total;
      if (random <= cumulative) {
        return candidate;
      }
    }
    
    // Fallback to first
    return pool[0];
  }

  /**
   * Generate a single name suggestion
   */
  function generateSingleName() {
    const { lastName, selectedLanguages, selectedInterests, gender, seenNames } = state;
    
    // Convert language names to codes
    const langCodes = selectedLanguages.map(lang => LANGUAGE_MAP[lang] || lang.toLowerCase());
    
    // Filter by gender
    let candidates = filterByGender(NAMES, gender);
    
    // Filter out seen names
    candidates = candidates.filter(n => !seenNames.has(n.name.toLowerCase()));
    
    if (candidates.length === 0) {
      // Reset seen names if we've exhausted the pool
      state.seenNames.clear();
      candidates = filterByGender(NAMES, gender);
    }
    
    // Score all candidates
    const scored = candidates.map(nameObj => 
      calculateSingleScore(nameObj, lastName, langCodes, selectedInterests)
    );
    
    // Sort by total score (descending)
    scored.sort((a, b) => b.total - a.total);
    
    // Weighted random selection from top pool
    const selected = weightedRandomSelect(scored);
    
    if (!selected) {
      return null;
    }
    
    // Mark as seen
    state.seenNames.add(selected.name.name.toLowerCase());
    
    // Generate full name and explanation
    const fullName = `${selected.name.name} ${lastName}`;
    const explanation = generateExplanation(selected, lastName, langCodes, selectedInterests);
    
    return {
      fullName,
      first: selected.name.name,
      middle: null,
      last: lastName,
      gender: selected.name.gender,
      explanation,
      score: selected
    };
  }

  /**
   * Generate a two-name (first + middle) suggestion
   */
  function generateTwoNames() {
    const { lastName, selectedLanguages, selectedInterests, gender, seenNames } = state;
    
    // Convert language names to codes
    const langCodes = selectedLanguages.map(lang => LANGUAGE_MAP[lang] || lang.toLowerCase());
    
    // Filter by gender
    let candidates = filterByGender(NAMES, gender);
    
    // Score all names individually for pre-filtering
    const singleScored = candidates.map(nameObj => ({
      nameObj,
      langScore: languageScore(nameObj, langCodes),
      interestScore: interestScore(nameObj, selectedInterests)
    }));
    
    // Sort by combined single score
    singleScored.sort((a, b) => 
      (b.langScore + b.interestScore) - (a.langScore + a.interestScore)
    );
    
    // Take top candidates for first and middle name pools
    const topFirst = singleScored.slice(0, 80).map(s => s.nameObj);
    const topMiddle = singleScored.slice(0, 120).map(s => s.nameObj);
    
    // Generate and score pairs
    const pairs = [];
    
    for (const first of topFirst) {
      for (const middle of topMiddle) {
        // Skip if same name
        if (first.name.toLowerCase() === middle.name.toLowerCase()) continue;
        
        // Skip if pair was seen
        const pairKey = `${first.name.toLowerCase()}|${middle.name.toLowerCase()}`;
        if (seenNames.has(pairKey)) continue;
        
        const score = calculatePairScore(first, middle, lastName, langCodes, selectedInterests);
        pairs.push(score);
      }
    }
    
    if (pairs.length === 0) {
      // Reset and try again
      state.seenNames.clear();
      return generateTwoNames();
    }
    
    // Sort by total score
    pairs.sort((a, b) => b.total - a.total);
    
    // Weighted random from top 20
    const selected = weightedRandomSelect(pairs, 20);
    
    if (!selected) {
      return null;
    }
    
    // Mark pair as seen
    const pairKey = `${selected.firstName.name.toLowerCase()}|${selected.middleName.name.toLowerCase()}`;
    state.seenNames.add(pairKey);
    
    // Generate full name and explanation
    const fullName = `${selected.firstName.name} ${selected.middleName.name} ${lastName}`;
    const explanation = generateExplanation(selected, lastName, langCodes, selectedInterests);
    
    return {
      fullName,
      first: selected.firstName.name,
      middle: selected.middleName.name,
      last: lastName,
      gender: selected.firstName.gender,
      explanation,
      score: selected
    };
  }

  // ========== UI FUNCTIONS ==========

  /**
   * Validate inputs before generation
   */
  function validateInputs() {
    let valid = true;
    
    // Validate last name
    const lastName = elements.lastName.value.trim();
    if (!lastName) {
      elements.lastNameError.textContent = 'Please enter a last name';
      elements.lastName.classList.add('error');
      valid = false;
    } else {
      elements.lastNameError.textContent = '';
      elements.lastName.classList.remove('error');
    }
    
    // Validate languages
    if (state.selectedLanguages.length === 0) {
      elements.languageError.textContent = 'Please select at least one language';
      valid = false;
    } else {
      elements.languageError.textContent = '';
    }
    
    return valid;
  }

  /**
   * Display the generated name
   */
  function displaySuggestion(suggestion) {
    if (!suggestion) {
      elements.generatedName.textContent = 'No names available. Try adjusting your filters.';
      elements.whyList.innerHTML = '';
      return;
    }
    
    state.currentSuggestion = suggestion;
    elements.generatedName.textContent = suggestion.fullName;
    
    // Update explanation
    elements.whyList.innerHTML = suggestion.explanation
      .map(bullet => `<li>${bullet}</li>`)
      .join('');
    
    // Update favorite button state
    const isFavorited = state.favorites.some(f => 
      f.first === suggestion.first && 
      f.middle === suggestion.middle && 
      f.last === suggestion.last
    );
    
    updateFavoriteButton(isFavorited);
    
    // Show output section
    elements.outputSection.style.display = 'block';
    
    // Scroll to output
    elements.outputSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /**
   * Update favorite button appearance
   */
  function updateFavoriteButton(isFavorited) {
    const star = elements.favoriteBtn.querySelector('.star');
    if (isFavorited) {
      elements.favoriteBtn.classList.add('favorited');
      star.textContent = '★';
      elements.favoriteBtn.title = 'Remove from favorites';
    } else {
      elements.favoriteBtn.classList.remove('favorited');
      star.textContent = '☆';
      elements.favoriteBtn.title = 'Add to favorites';
    }
  }

  /**
   * Render favorites list
   */
  function renderFavorites() {
    elements.favCount.textContent = state.favorites.length;
    
    if (state.favorites.length === 0) {
      elements.emptyFavorites.style.display = 'block';
      elements.favoritesUl.innerHTML = '';
      elements.copyFavoritesBtn.style.display = 'none';
      elements.clearFavoritesBtn.style.display = 'none';
    } else {
      elements.emptyFavorites.style.display = 'none';
      elements.clearFavoritesBtn.style.display = 'block';
      elements.copyFavoritesBtn.style.display = 'block';
      
      elements.favoritesUl.innerHTML = state.favorites.map((fav, index) => {
        const fullName = fav.middle 
          ? `${fav.first} ${fav.middle} ${fav.last}`
          : `${fav.first} ${fav.last}`;
        return `
          <li>
            <span class="favorite-name">${fullName}</span>
            <button class="remove-favorite" data-index="${index}" title="Remove">×</button>
          </li>
        `;
      }).join('');
    }
  }

  /**
   * Save favorites to localStorage
   */
  function saveFavorites() {
    try {
      const data = { favorites: state.favorites };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Could not save to localStorage:', e);
    }
  }

  /**
   * Load favorites from localStorage
   */
  function loadFavorites() {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (data) {
        const parsed = JSON.parse(data);
        if (parsed.favorites && Array.isArray(parsed.favorites)) {
          state.favorites = parsed.favorites;
        }
      }
    } catch (e) {
      console.warn('Could not load from localStorage:', e);
    }
    renderFavorites();
  }

  /**
   * Add current suggestion to favorites
   */
  function addToFavorites() {
    if (!state.currentSuggestion) return;
    
    const { first, middle, last, gender } = state.currentSuggestion;
    
    // Check if already favorited
    const exists = state.favorites.some(f => 
      f.first === first && f.middle === middle && f.last === last
    );
    
    if (exists) {
      // Remove from favorites
      state.favorites = state.favorites.filter(f => 
        !(f.first === first && f.middle === middle && f.last === last)
      );
      updateFavoriteButton(false);
    } else {
      // Add to favorites
      const favorite = {
        id: `${first}|${middle || ''}|${last}|${gender}`,
        first,
        middle,
        last,
        createdAt: Date.now()
      };
      state.favorites.unshift(favorite);
      updateFavoriteButton(true);
      
      // Animate button
      elements.favoriteBtn.classList.add('just-favorited');
      setTimeout(() => {
        elements.favoriteBtn.classList.remove('just-favorited');
      }, 300);
    }
    
    saveFavorites();
    renderFavorites();
  }

  /**
   * Remove a favorite by index
   */
  function removeFavorite(index) {
    state.favorites.splice(index, 1);
    saveFavorites();
    renderFavorites();
    
    // Update current suggestion's favorite button if it matches
    if (state.currentSuggestion) {
      const isFavorited = state.favorites.some(f => 
        f.first === state.currentSuggestion.first && 
        f.middle === state.currentSuggestion.middle && 
        f.last === state.currentSuggestion.last
      );
      updateFavoriteButton(isFavorited);
    }
  }

  /**
   * Clear all favorites
   */
  function clearFavorites() {
    if (confirm('Are you sure you want to clear all favorites?')) {
      state.favorites = [];
      saveFavorites();
      renderFavorites();
      updateFavoriteButton(false);
    }
  }

  /**
   * Copy favorites to clipboard
   */
  function copyFavoritesToClipboard() {
    const text = state.favorites.map(f => {
      return f.middle ? `${f.first} ${f.middle} ${f.last}` : `${f.first} ${f.last}`;
    }).join('\n');
    
    navigator.clipboard.writeText(text).then(() => {
      const btn = elements.copyFavoritesBtn;
      const originalText = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(() => {
        btn.textContent = originalText;
      }, 2000);
    }).catch(() => {
      alert('Could not copy to clipboard. Please try again.');
    });
  }

  /**
   * Reset all inputs
   */
  function resetInputs() {
    elements.lastName.value = '';
    state.lastName = '';
    state.selectedLanguages = [];
    state.selectedInterests = [];
    state.gender = 'any';
    state.mode = 'one';
    state.seenNames.clear();
    state.currentSuggestion = null;
    
    // Reset chips
    document.querySelectorAll('.chip.selected').forEach(chip => {
      chip.classList.remove('selected');
    });
    
    // Reset radio buttons
    document.querySelector('input[name="gender"][value="any"]').checked = true;
    document.querySelector('input[name="mode"][value="one"]').checked = true;
    
    // Clear errors
    elements.lastNameError.textContent = '';
    elements.languageError.textContent = '';
    elements.lastName.classList.remove('error');
    
    // Hide output
    elements.outputSection.style.display = 'none';
  }

  // ========== EVENT HANDLERS ==========

  /**
   * Handle chip selection toggle
   */
  function handleChipClick(e) {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    
    chip.classList.toggle('selected');
    
    // Update state based on chip type
    if (chip.dataset.lang) {
      if (chip.classList.contains('selected')) {
        state.selectedLanguages.push(chip.dataset.lang);
      } else {
        state.selectedLanguages = state.selectedLanguages.filter(l => l !== chip.dataset.lang);
      }
      elements.languageError.textContent = '';
    } else if (chip.dataset.tag) {
      if (chip.classList.contains('selected')) {
        state.selectedInterests.push(chip.dataset.tag);
      } else {
        state.selectedInterests = state.selectedInterests.filter(t => t !== chip.dataset.tag);
      }
    }
  }

  /**
   * Add custom language chip
   */
  function addCustomLanguage() {
    const value = elements.customLanguage.value.trim();
    if (!value) return;
    
    // Check if already exists
    const exists = document.querySelector(`[data-lang="${value}"]`);
    if (exists) {
      exists.classList.add('selected');
      if (!state.selectedLanguages.includes(value)) {
        state.selectedLanguages.push(value);
      }
    } else {
      // Create new chip
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip selected';
      chip.dataset.lang = value;
      chip.textContent = value;
      elements.languageChips.appendChild(chip);
      state.selectedLanguages.push(value);
    }
    
    elements.customLanguage.value = '';
    elements.languageError.textContent = '';
  }

  /**
   * Add custom interest chip
   */
  function addCustomInterest() {
    const value = elements.customInterest.value.trim().toLowerCase();
    if (!value) return;
    
    // Check if already exists
    const exists = document.querySelector(`[data-tag="${value}"]`);
    if (exists) {
      exists.classList.add('selected');
      if (!state.selectedInterests.includes(value)) {
        state.selectedInterests.push(value);
      }
    } else {
      // Create new chip
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip selected';
      chip.dataset.tag = value;
      chip.textContent = value.charAt(0).toUpperCase() + value.slice(1);
      elements.interestChips.appendChild(chip);
      state.selectedInterests.push(value);
    }
    
    elements.customInterest.value = '';
  }

  /**
   * Handle generate button click
   */
  function handleGenerate() {
    state.lastName = elements.lastName.value.trim();
    
    if (!validateInputs()) {
      return;
    }
    
    let suggestion;
    if (state.mode === 'one') {
      suggestion = generateSingleName();
    } else {
      suggestion = generateTwoNames();
    }
    
    displaySuggestion(suggestion);
  }

  /**
   * Handle favorites list click (for remove buttons)
   */
  function handleFavoritesClick(e) {
    if (e.target.classList.contains('remove-favorite')) {
      const index = parseInt(e.target.dataset.index, 10);
      removeFavorite(index);
    }
  }

  /**
   * Toggle favorites panel
   */
  function toggleFavoritesPanel() {
    const isOpen = elements.favoritesList.style.display !== 'none';
    elements.favoritesList.style.display = isOpen ? 'none' : 'block';
    elements.toggleFavorites.classList.toggle('open', !isOpen);
  }

  // ========== INITIALIZATION ==========

  function init() {
    // Load saved favorites
    loadFavorites();
    
    // Event listeners for chips
    elements.languageChips.addEventListener('click', handleChipClick);
    elements.interestChips.addEventListener('click', handleChipClick);
    
    // Custom inputs
    elements.addLanguageBtn.addEventListener('click', addCustomLanguage);
    elements.customLanguage.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomLanguage();
      }
    });
    
    elements.addInterestBtn.addEventListener('click', addCustomInterest);
    elements.customInterest.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomInterest();
      }
    });
    
    // Radio buttons
    document.querySelectorAll('input[name="gender"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        state.gender = e.target.value;
      });
    });
    
    document.querySelectorAll('input[name="mode"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        state.mode = e.target.value;
      });
    });
    
    // Main buttons
    elements.generateBtn.addEventListener('click', handleGenerate);
    elements.nextBtn.addEventListener('click', handleGenerate);
    elements.resetBtn.addEventListener('click', resetInputs);
    elements.favoriteBtn.addEventListener('click', addToFavorites);
    
    // Favorites panel
    elements.toggleFavorites.addEventListener('click', toggleFavoritesPanel);
    elements.favoritesUl.addEventListener('click', handleFavoritesClick);
    elements.clearFavoritesBtn.addEventListener('click', clearFavorites);
    elements.copyFavoritesBtn.addEventListener('click', copyFavoritesToClipboard);
    
    // Last name input
    elements.lastName.addEventListener('input', () => {
      if (elements.lastName.value.trim()) {
        elements.lastNameError.textContent = '';
        elements.lastName.classList.remove('error');
      }
    });
  }

  // Start the app
  init();
})();
