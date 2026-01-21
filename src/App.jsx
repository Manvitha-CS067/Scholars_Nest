import React, { useState, useEffect, useRef } from "react";
import { parseTextToChunks } from "./utils"; 
import "./index.css";
// *** IMPORTANT: Make sure your logo is at src/assets/logo.png ***
import logoImage from "./assets/logo.png"; 

// --- AD CATEGORIES ---
const TECH_ADS = [
  { title: "Classmate", desc: "Premium notebooks for notes.", emoji: "📓", btn: "Buy Now" },
  { title: "Lenskart Blu", desc: "Zero eye strain coding.", emoji: "👓", btn: "Get 50% Off" },
  { title: "HP Victus", desc: "Gaming & Coding laptop.", emoji: "💻", btn: "Check Price" }
];

const FOOD_ADS = [
  { title: "Dominos", desc: "Cheese burst craving?", emoji: "🍕", btn: "Order Now" },
  { title: "Starbucks", desc: "Exam night fuel.", emoji: "☕", btn: "Order Pickup" },
  { title: "Swiggy", desc: "Late night delivery.", emoji: "🍔", btn: "Browse" }
];

// --- AD CARD COMPONENT ---
const AdCard = ({ data, intervalTime }) => {
  const [index, setIndex] = useState(0);
  
  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % data.length);
    }, intervalTime); 
    return () => clearInterval(timer);
  }, [data.length, intervalTime]);

  const ad = data[index];

  return (
    <div className="ad-card fade-in" key={index}> 
       <span className="ad-badge">Promoted</span>
       <div className="ad-visual">{ad.emoji}</div>
       <div className="ad-title">{ad.title}</div>
       <div className="ad-desc">{ad.desc}</div>
       <button className="ad-btn">{ad.btn}</button>
    </div>
  );
};

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const hasSpeechRecognition = !!SpeechRecognition;

// --- HEADER (Updated with Container for Alignment) ---
const Header = () => (
  <header className="sk_header">
    <div className="header-content">
        <div className="brand-area">
            <img 
              src={logoImage} 
              alt="Scholars Nest" 
              className="app-logo" 
              onError={(e) => {e.target.style.display='none'}} 
            /> 
            {/* Brand text removed as it is in the logo */}
        </div>
        <div style={{fontSize:'0.9rem', fontWeight:600, color:'#6c757d', background:'#f8f9fa', padding:'8px 15px', borderRadius:'8px'}}>
           v1.0 • Adaptive AI
        </div>
    </div>
  </header>
);

function App() {
  const [text, setText] = useState(`Today I am writing for practice and self-improvement. Writing my thoughts on paper helps me think clearly. Prof. Smith says that when ideas are written, they become easier to understand. This habit also helps me plan my work better.`);
  const [lang, setLang] = useState("en-IN");
  const [isAdaptiveMode, setIsAdaptiveMode] = useState(true);

  // --- SCROLL HINT LOGIC (Floating Pill) ---
  const [showScrollHint, setShowScrollHint] = useState(false);

  useEffect(() => {
    const checkLayout = () => {
        // If screen width is small (Ads move to bottom), show hint
        if (window.innerWidth < 1300) {
            setShowScrollHint(true);
            const timer = setTimeout(() => { setShowScrollHint(false); }, 8000); 
            return () => clearTimeout(timer);
        } else {
            setShowScrollHint(false);
        }
    };
    checkLayout();
    window.addEventListener('resize', checkLayout);
    return () => window.removeEventListener('resize', checkLayout);
  }, []);

  const [rate, setRate] = useState(() => {
    const saved = localStorage.getItem("sn_rate");
    return saved ? parseFloat(saved) : 0.8; 
  });
  const [adaptiveRepeats, setAdaptiveRepeats] = useState(() => {
    const saved = localStorage.getItem("sn_repeats");
    return saved ? parseInt(saved) : 2; 
  });

  const [voices, setVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState(null);
  const [wordInterval, setWordInterval] = useState(5);
  const [manualRepeats, setManualRepeats] = useState(2);
  const [breakInterval, setBreakInterval] = useState(3);
  const [unit, setUnit] = useState("seconds");

  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false); 
  const [currentChunkIndex, setCurrentChunkIndex] = useState(-1);
  const [currentChunkText, setCurrentChunkText] = useState("");
  const [listeningState, setListeningState] = useState("Off");
  const [repeatDisplay, setRepeatDisplay] = useState(1); 
  
  // --- TELEPROMPTER STATE ---
  const [displayChunks, setDisplayChunks] = useState([]);

  const adaptiveRepeatCounter = useRef(0);
  const synth = window.speechSynthesis;
  const isCancelledRef = useRef(false);
  const isPausedRef = useRef(false); 
  const shouldBeListeningRef = useRef(false);
  const timerRef = useRef(null); 
  const recognitionRef = useRef(null);
  const commandsRef = useRef(null);
  
  const activeChunkRef = useRef(null);
  const teleprompterRef = useRef(null);

  useEffect(() => {
    const loadVoices = () => {
      let availableVoices = synth.getVoices();
      setVoices(availableVoices);
      const bestVoice = availableVoices.find(v => v.name.includes("Google US") || v.name.includes("English"));
      if (bestVoice) setSelectedVoice(bestVoice);
    };
    loadVoices();
    if (synth.onvoiceschanged !== undefined) synth.onvoiceschanged = loadVoices;
  }, []);

  useEffect(() => {
    localStorage.setItem("sn_rate", rate);
    localStorage.setItem("sn_repeats", adaptiveRepeats);
  }, [rate, adaptiveRepeats]);

  useEffect(() => {
    commandsRef.current = {
      pause: triggerPause,
      resume: triggerResume,
      start: handlePlay,
      spell: handleSpellingCommand, 
      isPlaying: isPlaying,
      isPaused: isPaused
    };
  }); 

  // --- AUTO SCROLL EFFECT ---
  useEffect(() => {
    if (activeChunkRef.current && teleprompterRef.current) {
        activeChunkRef.current.scrollIntoView({
            behavior: 'smooth', block: 'center', inline: 'nearest'
        });
    }
  }, [currentChunkIndex]); 

  useEffect(() => {
    if (!hasSpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.continuous = true; 
    recognition.interimResults = false;
    recognition.lang = "en-US"; 

    recognition.onresult = (event) => {
      const lastResult = event.results[event.results.length - 1];
      const command = lastResult[0].transcript.trim().toLowerCase();
      if (!commandsRef.current) return;
      if (command.startsWith("spell ")) {
        const wordToSpell = command.replace("spell", "").trim();
        const cleanWord = wordToSpell.replace(/[.,?!]/g, ""); 
        if (cleanWord) { commandsRef.current.spell(cleanWord); return; }
      }
      if (command.includes("pause") || command.includes("wait")) commandsRef.current.pause();
      else if (command.includes("resume") || command.includes("continue")) {
        if (commandsRef.current.isPaused) commandsRef.current.resume();
        else if (!commandsRef.current.isPlaying) commandsRef.current.start();
      } 
      else if (command.includes("stop")) commandsRef.current.pause(); 
    };

    recognition.onend = () => {
        if (shouldBeListeningRef.current) { try { recognition.start(); setListeningState("Listening..."); } catch(e) {} } 
        else { setListeningState("Off"); }
    };
    recognitionRef.current = recognition;
  }, []); 

  useEffect(() => {
    if (!recognitionRef.current) return;
    if (isPlaying) {
        shouldBeListeningRef.current = true;
        try { recognitionRef.current.start(); setListeningState("Listening..."); } catch(e) {}
    } else {
        shouldBeListeningRef.current = false;
        try { recognitionRef.current.stop(); setListeningState("Off"); } catch(e) {}
    }
  }, [isPlaying]);

  const handleSpellingCommand = (word) => {
    synth.cancel(); clearTimeout(timerRef.current);
    setIsPaused(true); isPausedRef.current = true;
    const spellingText = word.split("").join(". "); 
    const utterance = new SpeechSynthesisUtterance(`Spelling ${word}... ${spellingText}`);
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.rate = 0.8; utterance.lang = lang;
    utterance.onend = () => {
        if (isCancelledRef.current) return;
        setIsPaused(false); isPausedRef.current = false;
        setTimeout(() => { if (isAdaptiveMode) startAdaptiveDictation(currentChunkIndex); else startManualDictation(currentChunkIndex); }, 500);
    };
    synth.speak(utterance);
  };

  const triggerPause = () => { synth.cancel(); clearTimeout(timerRef.current); setIsPaused(true); isPausedRef.current = true; };
  const triggerResume = () => { setIsPaused(false); isPausedRef.current = false; if (isAdaptiveMode) startAdaptiveDictation(currentChunkIndex); else startManualDictation(currentChunkIndex); };
  const handleStop = () => { isCancelledRef.current = true; synth.cancel(); clearTimeout(timerRef.current); setIsPlaying(false); setIsPaused(false); isPausedRef.current = false; setCurrentChunkIndex(-1); setCurrentChunkText(""); adaptiveRepeatCounter.current = 0; setRepeatDisplay(1); };

  const handlePlay = () => { 
      if (!text.trim()) return alert("Enter text first"); 
      if (isPaused) { triggerResume(); return; } 

      synth.cancel(); 
      isCancelledRef.current = false; 
      isPausedRef.current = false; 
      setIsPlaying(true); 
      setIsPaused(false); 
      adaptiveRepeatCounter.current = 0; 
      setRepeatDisplay(1); 

      if (isAdaptiveMode) {
          const chunks = parseTextToChunks(text, rate);
          setDisplayChunks(chunks); 
          startAdaptiveDictation(0, chunks); 
      } else {
          const words = text.split(/\s+/);
          const chunks = [];
          for (let i = 0; i < words.length; i += wordInterval) { 
             chunks.push({ text: words.slice(i, i + wordInterval).join(" ") }); 
          }
          setDisplayChunks(chunks);
          startManualDictation(0, chunks);
      }
  };

  const startAdaptiveDictation = (startIndex = 0, providedQueue = null) => {
    const queue = providedQueue || parseTextToChunks(text, rate);
    const LIMIT_REPEATS = adaptiveRepeats; 

    const playQueue = (index) => {
      if (index >= queue.length || isCancelledRef.current) { if (!isPausedRef.current) handleStop(); return; }
      if (isPausedRef.current) return; 
      const item = queue[index];
      setCurrentChunkIndex(index); setCurrentChunkText(item.text); setRepeatDisplay(adaptiveRepeatCounter.current + 1);
      
      if (!item.text && !item.spoken) { timerRef.current = setTimeout(() => playQueue(index + 1), item.delay); return; }
      const textToRead = item.spoken || item.text;
      const utterance = new SpeechSynthesisUtterance(textToRead);
      if (selectedVoice) utterance.voice = selectedVoice; utterance.rate = rate; utterance.lang = lang;
      
      utterance.onend = () => {
        if (isCancelledRef.current || isPausedRef.current) return;
        if (!item.text && item.spoken) { adaptiveRepeatCounter.current = 0; timerRef.current = setTimeout(() => { playQueue(index + 1); }, item.delay); return; }
        adaptiveRepeatCounter.current += 1;
        if (adaptiveRepeatCounter.current < LIMIT_REPEATS) { setRepeatDisplay(adaptiveRepeatCounter.current + 1); timerRef.current = setTimeout(() => { playQueue(index); }, item.delay); } 
        else { adaptiveRepeatCounter.current = 0; timerRef.current = setTimeout(() => { playQueue(index + 1); }, item.delay); }
      };
      synth.speak(utterance);
    };
    if (startIndex === currentChunkIndex && adaptiveRepeatCounter.current > 0) setRepeatDisplay(adaptiveRepeatCounter.current + 1); else setRepeatDisplay(1);
    playQueue(startIndex);
  };

  const startManualDictation = (startIndex = 0, providedChunks = null) => {
    let chunks = providedChunks;
    if(!chunks) {
        const words = text.split(/\s+/);
        chunks = [];
        for (let i = 0; i < words.length; i += wordInterval) { chunks.push({ text: words.slice(i, i + wordInterval).join(" ") }); }
    }
    let i = startIndex; let repeat = 0; 
    const pauseTime = unit === "minutes" ? breakInterval * 60000 : breakInterval * 1000;
    const speakLoop = () => {
      if (isCancelledRef.current || i >= chunks.length) { if (!isPausedRef.current) handleStop(); return; }
      if (isPausedRef.current) return;
      setCurrentChunkIndex(i); setCurrentChunkText(chunks[i].text);
      const utterance = new SpeechSynthesisUtterance(chunks[i].text); utterance.lang = lang; utterance.rate = 1;
      utterance.onend = () => {
        if (isCancelledRef.current || isPausedRef.current) return;
        if (repeat < manualRepeats - 1) { repeat++; timerRef.current = setTimeout(speakLoop, pauseTime); } 
        else { repeat = 0; i++; timerRef.current = setTimeout(speakLoop, pauseTime); }
      };
      synth.speak(utterance);
    };
    speakLoop();
  };

  return (
    <>
      <Header />
      <div className="main-layout">
        
        {/* 1. LEFT WING (TECH ADS) */}
        <aside className="ad-column-left">
           <AdCard data={TECH_ADS} intervalTime={60000} />
           <div style={{textAlign:'center', opacity:0.5, fontSize:'0.7rem'}}>Scholars Nest © 2026</div>
        </aside>

        {/* 2. CENTER STAGE (APP) */}
        <div className="sk_wrapper">
          <div className="settings-grid">
             <div className="control-group">
              <label className="sk_label">Language</label>
              <select className="sk_form_select" value={lang} onChange={(e) => setLang(e.target.value)}>
                <option value="en-IN">English (India)</option>
                <option value="en-US">English (US)</option>
                <option value="hi-IN">Hindi</option>
              </select>
            </div>
            <div className="control-group">
              <label className="sk_label">Mode</label>
               <button className={`toggle-btn ${isAdaptiveMode ? 'active-smart' : 'active-manual'}`} onClick={() => { handleStop(); setIsAdaptiveMode(!isAdaptiveMode); }}>
                  {isAdaptiveMode ? "⚡ Adaptive (Learns)" : "⚙️ Manual (Fixed)"}
               </button>
            </div>
          </div>

          <div className="dynamic-settings">
              {isAdaptiveMode ? (
                  <div className="smart-controls fade-in">
                      <div style={{marginBottom: '10px'}}>
                          <label className="sk_label">Speed: {rate}x (Auto Chunking)</label>
                          <input type="range" min="0.5" max="1.5" step="0.1" value={rate} className="sk_range" onChange={(e) => setRate(parseFloat(e.target.value))} />
                      </div>
                      <div style={{display:'flex', gap:'10px', alignItems:'center'}}>
                          <label className="sk_label">Repeats:</label>
                          <div className="number-stepper">
                               <button className="stepper-btn" onClick={() => setAdaptiveRepeats(Math.max(1, adaptiveRepeats - 1))}>-</button>
                               <span className="stepper-val">{adaptiveRepeats}</span>
                               <button className="stepper-btn" onClick={() => setAdaptiveRepeats(Math.max(1, adaptiveRepeats + 1))}>+</button>
                          </div>
                      </div>
                      <small className="hint" style={{marginTop:'5px', display:'block'}}>Voice Commands: "Pause", "Resume", "Spell [Word]"</small>
                  </div>
              ) : (
                  <div className="manual-controls fade-in">
                      <div className="manual-grid">
                          <div>
                              <label className="sk_label">Words / Chunk</label>
                              <input type="number" className="sk_form_input" min="1" value={wordInterval} onChange={(e) => setWordInterval(+e.target.value || 1)} />
                          </div>
                          <div>
                              <label className="sk_label">Repeats</label>
                              <input type="number" className="sk_form_input" min="1" value={manualRepeats} onChange={(e) => setManualRepeats(+e.target.value || 1)} />
                          </div>
                          <div>
                              <label className="sk_label">Break ({unit})</label>
                              <div style={{display: 'flex', gap: '5px'}}>
                                  <input type="number" className="sk_form_input" min="1" value={breakInterval} onChange={(e) => setBreakInterval(+e.target.value || 1)} />
                                  <select className="sk_form_select" value={unit} onChange={(e) => setUnit(e.target.value)} style={{width: '80px'}}>
                                      <option value="seconds">sec</option>
                                      <option value="minutes">min</option>
                                  </select>
                              </div>
                          </div>
                      </div>
                  </div>
              )}
          </div>

          {/* --- TELEPROMPTER LOGIC --- */}
          { !isPlaying ? (
              <textarea
                className="sk_text"
                placeholder="Paste assignment text here..."
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
          ) : (
              <div className="teleprompter-box" ref={teleprompterRef}>
                  {displayChunks.map((chunk, index) => {
                      const isActive = index === currentChunkIndex;
                      return (
                          <span 
                            key={index} 
                            ref={isActive ? activeChunkRef : null} 
                            className={isActive ? "highlight-chunk" : "dimmed-chunk"}
                          >
                             {chunk.text || (chunk.spoken ? " [Next Paragraph] " : " ")}
                             {" "}
                          </span>
                      );
                  })}
              </div>
          )}
          
          <div className="sk_controls mt-3">
            {!isPlaying && !isPaused ? (
              <button className="btn-primary" onClick={handlePlay}>
                  ▶ Start Dictation
              </button>
            ) : (
               <>
                 {isPaused ? (
                   <button className="btn-resume" onClick={triggerResume}>▶ Resume</button>
                 ) : (
                   <button className="btn-resume" onClick={triggerPause} style={{background: '#f1c40f', color: '#3e2e04'}}>⏸ Pause</button>
                 )}
                 <button className="btn-danger" onClick={handleStop}>⏹ Stop</button>
               </>
            )}
          </div>
        </div>

        {/* 3. RIGHT WING (FOOD ADS) */}
        <aside className="ad-column-right">
           <AdCard data={FOOD_ADS} intervalTime={45000} /> 
        </aside>

      </div>

      {/* --- THE FLOATING HINT (Appears on Zoom/Mobile) --- */}
      <div className={`scroll-hint-floating ${showScrollHint ? 'scroll-hint-visible' : 'scroll-hint-hidden'}`}>
          <span>👇</span> Check deals below!
      </div>

    </>
  );
}

export default App;