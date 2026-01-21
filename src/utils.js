// src/utils.js

export const parseTextToChunks = (text, rate = 1) => {
  // 1. PRE-PROCESSING
  const cleanText = text
    .trim()
    .replace(/[\r\n]+/g, " __PARAGRAPH__ ") 
    .replace(/\n/g, " ")
    .replace(/([\[\]\(\)\{\}\-])/g, " $1 ") // Spaces around hard separators
    .replace(/\s+/g, " ")
    .trim();

  const words = cleanText.split(" ");
  const finalQueue = [];
  let tempChunk = [];

  // Dynamic Chunk Size
  const WORDS_PER_CHUNK = Math.max(3, Math.floor(6 * rate));
  
  const ABBREVIATIONS = new Set([
    "mr.", "mrs.", "ms.", "dr.", "prof.", "sr.", "jr.", 
    "fig.", "no.", "vs.", "etc.", "ex.", "e.g.", "i.e.", "approx."
  ]);

  const formatForSpeech = (wordArray) => {
    return wordArray.map(word => {
        const lower = word.toLowerCase();
        if (ABBREVIATIONS.has(lower)) return word;

        let spoken = word;
        
        // *** STEP 1: Handle Full Stops FIRST ***
        // We do this first so we don't replace the "..." dots we add later.
        spoken = spoken.replace(/\./g, " . full stop. "); 
        spoken = spoken.replace(/!/g, " exclamation mark! ");
        spoken = spoken.replace(/\?/g, " question mark? ");

        // *** STEP 2: Handle Commas & Others (Safe to add "..." now) ***
        spoken = spoken.replace(/,/g, " comma, ... "); 
        
        spoken = spoken.replace(/:/g, " , ... colon, ... "); 
        spoken = spoken.replace(/;/g, " , ... semi colon, ... "); 
        spoken = spoken.replace(/-/g, " , ... hyphen, ... "); 
        spoken = spoken.replace(/"/g, " , ... quote, ... "); 

        // *** STEP 3: Brackets ***
        spoken = spoken.replace(/\(/g, " open parenthesis, ... "); 
        spoken = spoken.replace(/\)/g, " , ... close parenthesis. "); 
        spoken = spoken.replace(/\[/g, " open square bracket, ... "); 
        spoken = spoken.replace(/\]/g, " , ... close square bracket. "); 
        spoken = spoken.replace(/\{/g, " open curly brace, ... "); 
        spoken = spoken.replace(/\}/g, " , ... close curly brace. "); 

        return spoken.replace(/\s+/g, " "); 
    }).join(" ");
  };

  const flush = (delayOverride = null) => {
     if (tempChunk.length === 0) return;
     let delay = 2000; 
     const lastWord = tempChunk[tempChunk.length - 1];
     const lastChar = lastWord.slice(-1);
     
     // Long pause for Hard Stops (. ? !)
     if (/[.?!]/.test(lastChar)) delay = 4500;
     // Medium pause for Soft Stops (; : ,)
     else if (/[;:,]/.test(lastChar)) delay = 2500;
     
     finalQueue.push({ 
        text: tempChunk.join(" "), 
        spoken: formatForSpeech(tempChunk), 
        delay: delayOverride || delay
     });
     tempChunk = [];
  };

  words.forEach((word, index) => {
    // A. Paragraph Handling
    if (word === "__PARAGRAPH__") {
      flush(3000); 
      finalQueue.push({ 
          text: "", 
          spoken: "Next paragraph...", 
          delay: 3000 
      }); 
      return;
    }

    // B. Hard Isolators (Hyphens & Brackets)
    if (word === "-") flush(); 
    if (/^[\[\(\{]/.test(word)) flush(); 
    if (/^[\]\)\}]/.test(word)) flush(); 

    tempChunk.push(word);

    // C. Chunk Logic
    const lastChar = word.slice(-1);
    const lowerWord = word.toLowerCase();
    const isDecimal = /\d\.\d/.test(word);
    const isAbbreviation = ABBREVIATIONS.has(lowerWord);

    // 1. HARD STOP: Only split immediately for . ? !
    const endsWithHard = /[.?!]/.test(lastChar) && !isDecimal && !isAbbreviation;
    
    // 2. LOOKAHEAD: Split if next word is Bracket or Hyphen
    const nextWord = words[index + 1];
    const nextIsBracketOrHyphen = nextWord && (/^[\[\(\{\] \)\}\-]/.test(nextWord)); 
    const nextIsMarker = nextWord === "__PARAGRAPH__";

    if (endsWithHard) {
        flush(); 
    }
    else if (nextIsBracketOrHyphen) {
        flush();
    }
    // 3. FILL THE BUCKET: Ignore commas, keep filling until limit
    else if (tempChunk.length >= WORDS_PER_CHUNK && !nextIsMarker) {
        flush(2000);
    }
  });

  flush(0);
  return finalQueue;
};