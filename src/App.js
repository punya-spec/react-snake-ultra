import React, { useState, useEffect, useCallback, useRef } from 'react';

// --- CONFIG ---
const GRID_SIZE = 20;
const INITIAL_SNAKE = [{ x: 10, y: 10 }, { x: 10, y: 11 }, { x: 10, y: 12 }];
const INITIAL_DIRECTION = { x: 0, y: -1 };
const COMBO_WINDOW = 2500;

const SKINS = [
  { id: 'classic', name: 'Classic Green', color: '#00ff41', cost: 0 },
  { id: 'neon', name: 'Neon Purple', color: '#bc13fe', cost: 50 },
  { id: 'gold', name: 'Solid Gold', color: '#ffd700', cost: 150 },
  { id: 'lava', name: 'Lava Burst', color: '#ff4500', cost: 300 },
];

const SnakeGame = () => {
  // --- CORE STATE ---
  const [snake, setSnake] = useState(INITIAL_SNAKE);
  const [direction, setDirection] = useState(INITIAL_DIRECTION);
  const [food, setFood] = useState({ x: 5, y: 5 });
  const [isPaused, setIsPaused] = useState(false);
  const [isStarted, setIsStarted] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);

  // --- PROGRESSION & SHOP STATE ---
  const [totalCoins, setTotalCoins] = useState(parseInt(localStorage.getItem('snakeCoins')) || 0);
  const [activeSkin, setActiveSkin] = useState(localStorage.getItem('snakeSkin') || 'classic');
  const [unlockedSkins, setUnlockedSkins] = useState(JSON.parse(localStorage.getItem('unlockedSkins')) || ['classic']);
  const [highScore, setHighScore] = useState(localStorage.getItem('snakeHigh') || 0);

  // --- POWERUPS & FX ---
  const [ghostTimer, setGhostTimer] = useState(0);
  const [comboCount, setComboCount] = useState(0);
  const [lastEatTime, setLastEatTime] = useState(0);
  const [showComboAnim, setShowComboAnim] = useState(false);
  const [isNearWall, setIsNearWall] = useState(false);

  const nextDirection = useRef(INITIAL_DIRECTION);
  const audioCtx = useRef(null);

  // Derived Logic
  const level = Math.floor(score / 10) + 1;
  const currentSkinColor = SKINS.find(s => s.id === activeSkin)?.color || '#00ff41';
  const isShopUnlocked = level >= 5 || highScore >= 50;

  // --- SOUND ENGINE ---
  const initAudio = () => { if (!audioCtx.current) audioCtx.current = new (window.AudioContext || window.webkitAudioContext)(); };
  const playSound = (freq, type = 'sine', duration = 0.1) => {
    if (!audioCtx.current) return;
    const osc = audioCtx.current.createOscillator();
    const gain = audioCtx.current.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.current.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.current.currentTime + duration);
    osc.connect(gain); gain.connect(audioCtx.current.destination);
    osc.start(); osc.stop(audioCtx.current.currentTime + duration);
  };

  // --- GAME LOGIC ---
  const speed = Math.max(60, 180 - (score * 5) - (level * 5));

  const generatePos = useCallback(() => ({
    x: Math.floor(Math.random() * (GRID_SIZE - 2)) + 1,
    y: Math.floor(Math.random() * (GRID_SIZE - 2)) + 1,
  }), []);

  useEffect(() => {
    const handleKey = (e) => {
      const d = nextDirection.current;
      if (e.key === 'ArrowUp' && d.y === 0) nextDirection.current = { x: 0, y: -1 };
      if (e.key === 'ArrowDown' && d.y === 0) nextDirection.current = { x: 0, y: 1 };
      if (e.key === 'ArrowLeft' && d.x === 0) nextDirection.current = { x: -1, y: 0 };
      if (e.key === 'ArrowRight' && d.x === 0) nextDirection.current = { x: 1, y: 0 };
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    if (!isStarted || isPaused || gameOver) return;
    const loop = setInterval(() => {
      setSnake(prev => {
        const head = prev[0];
        const curDir = nextDirection.current;
        const newHead = { x: head.x + curDir.x, y: head.y + curDir.y };

        // Wall Logic (With Proximity Alert)
        setIsNearWall(newHead.x <= 1 || newHead.x >= 18 || newHead.y <= 1 || newHead.y >= 18);
        if (newHead.x < 0 || newHead.x >= GRID_SIZE || newHead.y < 0 || newHead.y >= GRID_SIZE || 
            prev.some(s => s.x === newHead.x && s.y === newHead.y)) {
          playSound(100, 'sawtooth', 0.3);
          setGameOver(true);
          updateTotalCoins(score);
          return prev;
        }

        const newSnake = [newHead, ...prev];
        if (newHead.x === food.x && newHead.y === food.y) {
          const now = Date.now();
          if (now - lastEatTime < COMBO_WINDOW) {
            setComboCount(c => c + 1);
            if (comboCount >= 2) { setScore(s => s + 2); setShowComboAnim(true); playSound(800, 'square'); }
            else { setScore(s => s + 1); playSound(400); }
          } else {
            setComboCount(1); setScore(s => s + 1); playSound(400);
          }
          setLastEatTime(now); setFood(generatePos());
        } else {
          newSnake.pop();
        }
        return newSnake;
      });
    }, speed);
    return () => clearInterval(loop);
  }, [isStarted, isPaused, gameOver, speed, food, comboCount, lastEatTime, score, generatePos]);

  // --- PERSISTENCE ---
  const updateTotalCoins = (sessionScore) => {
    const newTotal = totalCoins + sessionScore;
    setTotalCoins(newTotal);
    localStorage.setItem('snakeCoins', newTotal);
    if (sessionScore > highScore) {
      setHighScore(sessionScore);
      localStorage.setItem('snakeHigh', sessionScore);
    }
  };

  const buySkin = (skin) => {
    if (totalCoins >= skin.cost && !unlockedSkins.includes(skin.id)) {
      const newUnlocked = [...unlockedSkins, skin.id];
      setUnlockedSkins(newUnlocked);
      setTotalCoins(totalCoins - skin.cost);
      localStorage.setItem('unlockedSkins', JSON.stringify(newUnlocked));
      localStorage.setItem('snakeCoins', totalCoins - skin.cost);
    }
    if (unlockedSkins.includes(skin.id)) {
      setActiveSkin(skin.id);
      localStorage.setItem('snakeSkin', skin.id);
    }
  };

  const startGame = () => { initAudio(); setSnake(INITIAL_SNAKE); nextDirection.current = INITIAL_DIRECTION; setScore(0); setGameOver(false); setIsStarted(true); setIsPaused(false); };

  return (
    <div style={styles.container}>
      <div style={styles.layout}>
        {/* --- LEFT SIDE: GAME --- */}
        <div style={styles.arcadeBox}>
          <div style={styles.header}>
            <span>LVL {level}</span>
            <span style={{color: '#ffd700'}}>💰 {totalCoins}</span>
            <span>SCORE: {score}</span>
          </div>

          <div style={{...styles.screen, borderColor: isNearWall ? '#ff0000' : '#333'}}>
            <div style={styles.scanlines} />
            {!isStarted || gameOver ? (
              <div style={styles.overlay}>
                <h1 style={styles.glitchText}>{gameOver ? 'SYSTEM CRASH' : 'SNAKE ULTRA'}</h1>
                <button style={styles.mainBtn} onClick={startGame}>INITIALIZE</button>
              </div>
            ) : (
              <div style={{position: 'relative', width: '100%', height: '100%'}}>
                <div style={{...styles.pixel, left: `${food.x*5}%`, top: `${food.y*5}%`, backgroundColor: '#ff3131', borderRadius: '50%', boxShadow: '0 0 10px #ff3131'}} />
                {snake.map((s, i) => (
                  <div key={i} style={{...styles.pixel, left: `${s.x*5}%`, top: `${s.y*5}%`, backgroundColor: i === 0 ? '#fff' : currentSkinColor, boxShadow: `0 0 8px ${currentSkinColor}`, zIndex: i === 0 ? 10 : 1}} />
                ))}
                {showComboAnim && <div style={styles.comboPopup}>COMBO X2!</div>}
              </div>
            )}
          </div>
          
          <div style={styles.footer}>
             <button style={styles.controlBtn} onClick={() => setIsPaused(!isPaused)}>PAUSE</button>
             <button style={{...styles.controlBtn, background: '#444'}} onClick={() => setIsStarted(false)}>QUIT</button>
          </div>
        </div>

        {/* --- RIGHT SIDE: SHOP (Unlocks at Level 5) --- */}
        <div style={{...styles.shopBox, opacity: isShopUnlocked ? 1 : 0.4}}>
          <h3 style={{margin: '0 0 15px 0', color: '#ffd700'}}>THE VAULT {!isShopUnlocked && '(LVL 5 REQ)'}</h3>
          {SKINS.map(skin => (
            <div key={skin.id} style={{...styles.shopItem, border: activeSkin === skin.id ? '2px solid #fff' : '1px solid #333'}} onClick={() => isShopUnlocked && buySkin(skin)}>
              <div style={{width: 20, height: 20, backgroundColor: skin.color, borderRadius: 4}} />
              <div style={{flex: 1, marginLeft: 10, fontSize: 12}}>
                {skin.name} <br/>
                <span style={{color: '#888'}}>{unlockedSkins.includes(skin.id) ? 'OWNED' : `${skin.cost} coins`}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// --- STYLES ---
const styles = {
  container: { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: '#0a0a0b', color: '#fff', fontFamily: '"Share Tech Mono", monospace' },
  layout: { display: 'flex', gap: '30px', padding: '20px', background: '#16161a', borderRadius: '20px', border: '1px solid #333' },
  arcadeBox: { width: '320px' },
  header: { display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '14px', letterSpacing: '1px' },
  screen: { position: 'relative', width: '300px', height: '300px', backgroundColor: '#000', border: '6px solid', overflow: 'hidden', boxShadow: '0 0 20px rgba(0,0,0,0.5)' },
  scanlines: { position: 'absolute', inset: 0, background: 'linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.25) 50%), linear-gradient(90deg, rgba(255, 0, 0, 0.06), rgba(0, 255, 0, 0.02), rgba(0, 0, 255, 0.06))', backgroundSize: '100% 2px, 3px 100%', pointerEvents: 'none', zIndex: 20 },
  pixel: { position: 'absolute', width: '5%', height: '5%', transition: 'all 0.05s linear' },
  overlay: { position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.9)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 30 },
  glitchText: { color: '#00ff41', textShadow: '2px 2px #ff00ff', fontSize: '24px' },
  mainBtn: { padding: '10px 30px', background: 'transparent', border: '1px solid #00ff41', color: '#00ff41', cursor: 'pointer', fontWeight: 'bold' },
  shopBox: { width: '180px', background: '#111', padding: '15px', borderRadius: '10px', border: '1px solid #222' },
  shopItem: { display: 'flex', alignItems: 'center', padding: '10px', marginBottom: '8px', cursor: 'pointer', borderRadius: '5px', background: '#1a1a1e' },
  comboPopup: { position: 'absolute', top: '20%', width: '100%', textAlign: 'center', color: '#ff00ff', fontWeight: 'bold', fontSize: '20px', textShadow: '0 0 10px #ff00ff', zIndex: 15 },
  footer: { display: 'flex', gap: '10px', marginTop: '15px' },
  controlBtn: { flex: 1, padding: '8px', background: '#00ff41', color: '#000', border: 'none', fontWeight: 'bold', cursor: 'pointer', borderRadius: '4px' }
};

export default SnakeGame;