// --- Sound Effects Synthesizer ---
class SoundSynth {
  constructor() {
    this.ctx = null;
  }

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
  }

  playShoot() {
    this.init();
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(400, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.15);

    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.15);
  }

  playHit() {
    this.init();
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(40, this.ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.1);
  }

  playCollect() {
    this.init();
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, this.ctx.currentTime); // C5
    osc.frequency.setValueAtTime(659.25, this.ctx.currentTime + 0.07); // E5

    gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.25);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.25);
  }

  playBomb() {
    this.init();
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 0.4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(10, this.ctx.currentTime + 0.4);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.4);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    noise.start();
    noise.stop(this.ctx.currentTime + 0.4);
  }

  playLevelUp() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.06, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.2);

      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.2);
    });
  }
}

const sounds = new SoundSynth();

// --- Game Engine Setup ---
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
  canvas.width = 800;
  canvas.height = 600;
}
resizeCanvas();

// Game State variables
let gameState = 'START';
let currentLevel = 1;
let coins = 0;
let fungusCount = 0;
let iconHolder = null;
let exitTile = { x: 0, y: 0 };
let mazeWidth = 15;
let mazeHeight = 15;
let mazeGrid = [];
let cellSize = 64; // Scale cell size up for clean 3D coordinate mapping

// Ammo & Powerups
let ammoSplat = 5;
let ammoBomb = 1;

// Mobile touch input states
let touchMoveForward = 0;
let touchRotate = 0;

// Raycasting parameters
const FOV = Math.PI / 3; // 60 degrees Field of View
const NUM_RAYS = 400; // Number of columns rendered
const RAY_WIDTH = 800 / NUM_RAYS;
const zBuffer = new Array(NUM_RAYS).fill(Infinity);

// Entities
let player = null;
const bots = [];
let collectibles = [];
let projectiles = [];
let particles = [];
let fungusIcon = { x: 0, y: 0, bounce: 0 };

// Controls Input mapping
const keys = {};

window.addEventListener('resize', resizeCanvas);

window.addEventListener('keydown', (e) => {
  keys[e.key] = true;
  if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
  }

  if (gameState === 'PLAYING') {
    if (e.key === ' ') {
      shootSplat(player);
    }
    if (e.key === 'e' || e.key === 'E') {
      triggerBomb(player);
    }
    if (e.key === 'h' || e.key === 'H') {
      toggleWallJump();
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.key] = false;
});

// Canvas click to shoot (aims directly in front of camera in 3D)
canvas.addEventListener('click', (e) => {
  if (gameState !== 'PLAYING') return;
  sounds.init();
  if (ammoSplat > 0) {
    ammoSplat--;
    sounds.playShoot();
    projectiles.push({
      x: player.x,
      y: player.y,
      vx: Math.cos(player.angle) * 7.0,
      vy: Math.sin(player.angle) * 7.0,
      owner: player,
      radius: 6,
      color: '#00f3ff'
    });
    updateUI();
  }
});

// --- Entity Definitions ---
class StickFigure {
  constructor(x, y, color, name, isBot = false) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.name = name;
    this.isBot = isBot;
    this.radius = 14; // Collision radius
    this.speed = 2.4;
    this.angle = 0; // Direction facing (only relevant for rotation)
    this.rotSpeed = 0.04;
    this.vx = 0;
    this.vy = 0;
    this.animTime = 0;
    this.stunTime = 0;
    this.speedBoostTimer = 0;
    this.onWall = false;

    // Bot AI
    this.targetPath = [];
    this.repathTimer = 0;
    this.aiState = 'WANDER';
  }

  update() {
    if (this.stunTime > 0) {
      this.stunTime--;
      return;
    }

    let speed = this.speed;
    if (this.speedBoostTimer > 0) {
      this.speedBoostTimer--;
      speed *= 1.6;
    }

    if (!this.isBot) {
      // 3D Navigation Controls
      // Rotate camera
      if (keys['ArrowLeft'] || keys['a'] || keys['A']) {
        this.angle -= this.rotSpeed;
      } else if (keys['ArrowRight'] || keys['d'] || keys['D']) {
        this.angle += this.rotSpeed;
      } else if (touchRotate !== 0) {
        this.angle += touchRotate * this.rotSpeed * 1.5;
      }

      this.vx = 0;
      this.vy = 0;

      // Move Forward / Backward
      if (keys['ArrowUp'] || keys['w'] || keys['W']) {
        this.vx = Math.cos(this.angle) * speed;
        this.vy = Math.sin(this.angle) * speed;
      } else if (keys['ArrowDown'] || keys['s'] || keys['S']) {
        this.vx = -Math.cos(this.angle) * speed;
        this.vy = -Math.sin(this.angle) * speed;
      } else if (touchMoveForward !== 0) {
        this.vx = Math.cos(this.angle) * speed * touchMoveForward;
        this.vy = Math.sin(this.angle) * speed * touchMoveForward;
      }
    } else {
      this.updateBotAI();
    }

    // Move & Collision handling
    if (this.vx !== 0 || this.vy !== 0) {
      this.animTime += 0.15;

      const nextX = this.x + this.vx;
      const nextY = this.y + this.vy;

      if (this.onWall) {
        const col = Math.floor(nextX / cellSize);
        const row = Math.floor(nextY / cellSize);

        if (row >= 0 && row < mazeHeight && col >= 0 && col < mazeWidth) {
          if (mazeGrid[row][col] === 1) {
            // Still on wall lines, move forward
            this.x = nextX;
            this.y = nextY;
          } else {
            // Walked off the wall lines! Fall down to the ground
            // Automatically center in the path cell so they don't get stuck!
            this.x = col * cellSize + cellSize / 2;
            this.y = row * cellSize + cellSize / 2;
            this.onWall = false;
            sounds.playHit();
            updateUI();
          }
        } else {
          this.vx = 0;
          this.vy = 0;
        }
      } else {
        // Normal collision checking
        if (!checkWallCollision(nextX, this.y, this.radius)) {
          this.x = nextX;
        } else {
          this.vx = 0;
        }
        if (!checkWallCollision(this.x, nextY, this.radius)) {
          this.y = nextY;
        } else {
          this.vy = 0;
        }
      }
    }
  }

  updateBotAI() {
    this.repathTimer--;
    if (this.repathTimer <= 0) {
      this.repathTimer = 30 + Math.random() * 30;
      
      const roll = Math.random();
      if (iconHolder && iconHolder !== this && roll < 0.6) {
        this.aiState = 'HUNT_ICON';
      } else if (collectibles.length > 0 && roll < 0.9) {
        this.aiState = 'GATHER';
      } else {
        this.aiState = 'WANDER';
      }

      let targetX = this.x;
      let targetY = this.y;

      if (this.aiState === 'HUNT_ICON' && iconHolder) {
        targetX = iconHolder.x;
        targetY = iconHolder.y;
      } else if (this.aiState === 'GATHER' && collectibles.length > 0) {
        let nearest = collectibles[0];
        let minDist = distance(this.x, this.y, nearest.x, nearest.y);
        for (let i = 1; i < collectibles.length; i++) {
          let d = distance(this.x, this.y, collectibles[i].x, collectibles[i].y);
          if (d < minDist) {
            minDist = d;
            nearest = collectibles[i];
          }
        }
        targetX = nearest.x;
        targetY = nearest.y;
      } else {
        targetX = exitTile.x * cellSize + cellSize / 2;
        targetY = exitTile.y * cellSize + cellSize / 2;
      }

      this.targetPath = findPath(this.x, this.y, targetX, targetY);
    }

    if (this.targetPath && this.targetPath.length > 1) {
      const nextNode = this.targetPath[1];
      const targetPixelX = nextNode.x * cellSize + cellSize / 2;
      const targetPixelY = nextNode.y * cellSize + cellSize / 2;

      const dx = targetPixelX - this.x;
      const dy = targetPixelY - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 8) {
        this.targetPath.shift();
      } else {
        this.vx = (dx / dist) * this.speed;
        this.vy = (dy / dist) * this.speed;
        this.angle = Math.atan2(dy, dx);
      }
    } else {
      this.vx = 0;
      this.vy = 0;
    }

    // Bot attack check
    if (Math.random() < 0.008 && iconHolder && iconHolder !== this) {
      const d = distance(this.x, this.y, iconHolder.x, iconHolder.y);
      if (d < 250) {
        botShootAt(this, iconHolder);
      }
    }
  }
}

function botShootAt(bot, target) {
  const dx = target.x - bot.x;
  const dy = target.y - bot.y;
  const angle = Math.atan2(dy, dx);
  projectiles.push({
    x: bot.x,
    y: bot.y,
    vx: Math.cos(angle) * 6,
    vy: Math.sin(angle) * 6,
    owner: bot,
    radius: 6,
    color: bot.color
  });
}

// Circle-to-box collision check against grid walls
function checkWallCollision(px, py, radius) {
  const startCol = Math.floor((px - radius) / cellSize);
  const endCol = Math.floor((px + radius) / cellSize);
  const startRow = Math.floor((py - radius) / cellSize);
  const endRow = Math.floor((py + radius) / cellSize);

  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      if (r < 0 || r >= mazeHeight || c < 0 || c >= mazeWidth) {
        return true;
      }
      if (mazeGrid[r][c] === 1) {
        const wallLeft = c * cellSize;
        const wallRight = (c + 1) * cellSize;
        const wallTop = r * cellSize;
        const wallBottom = (r + 1) * cellSize;

        const nearestX = Math.max(wallLeft, Math.min(px, wallRight));
        const nearestY = Math.max(wallTop, Math.min(py, wallBottom));

        const dist = Math.hypot(px - nearestX, py - nearestY);
        if (dist < radius) {
          return true;
        }
      }
    }
  }
  return false;
}

// DFS Maze Generator
function generateMaze(w, h) {
  mazeWidth = w;
  mazeHeight = h;
  mazeGrid = Array(h).fill().map(() => Array(w).fill(1));

  const stack = [];
  const startCol = 1;
  const startRow = 1;
  mazeGrid[startRow][startCol] = 0;
  stack.push({ r: startRow, c: startCol });

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const neighbors = [];

    const dirs = [
      { r: -2, c: 0 },
      { r: 2, c: 0 },
      { r: 0, c: -2 },
      { r: 0, c: 2 }
    ];

    for (let d of dirs) {
      const nr = current.r + d.r;
      const nc = current.c + d.c;
      if (nr > 0 && nr < h - 1 && nc > 0 && nc < w - 1) {
        if (mazeGrid[nr][nc] === 1) {
          neighbors.push({ r: nr, c: nc, wallR: current.r + d.r / 2, wallC: current.c + d.c / 2 });
        }
      }
    }

    if (neighbors.length > 0) {
      const next = neighbors[Math.floor(Math.random() * neighbors.length)];
      mazeGrid[next.wallR][next.wallC] = 0;
      mazeGrid[next.r][next.c] = 0;
      stack.push({ r: next.r, c: next.c });
    } else {
      stack.pop();
    }
  }

  // Knock down random walls
  for (let r = 1; r < h - 1; r++) {
    for (let c = 1; c < w - 1; c++) {
      if (mazeGrid[r][c] === 1 && Math.random() < 0.2) {
        if ((mazeGrid[r - 1][c] === 0 && mazeGrid[r + 1][c] === 0) || 
            (mazeGrid[r][c - 1] === 0 && mazeGrid[r][c + 1] === 0)) {
          mazeGrid[r][c] = 0;
        }
      }
    }
  }

  let exitFound = false;
  for (let r = h - 2; r > 0; r--) {
    for (let c = w - 2; c > 0; c--) {
      if (mazeGrid[r][c] === 0) {
        exitTile = { x: c, y: r };
        exitFound = true;
        break;
      }
    }
    if (exitFound) break;
  }
}

// BFS Pathfinding for bots
function findPath(sx, sy, tx, ty) {
  const startCol = Math.floor(sx / cellSize);
  const startRow = Math.floor(sy / cellSize);
  const targetCol = Math.floor(tx / cellSize);
  const targetRow = Math.floor(ty / cellSize);

  if (startCol < 0 || startCol >= mazeWidth || startRow < 0 || startRow >= mazeHeight ||
      targetCol < 0 || targetCol >= mazeWidth || targetRow < 0 || targetRow >= mazeHeight) {
    return null;
  }

  const queue = [{ r: startRow, c: startCol, path: [{ x: startCol, y: startRow }] }];
  const visited = Array(mazeHeight).fill().map(() => Array(mazeWidth).fill(false));
  visited[startRow][startCol] = true;

  while (queue.length > 0) {
    const current = queue.shift();
    if (current.r === targetRow && current.c === targetCol) {
      return current.path;
    }

    const dirs = [
      { r: -1, c: 0 },
      { r: 1, c: 0 },
      { r: 0, c: -1 },
      { r: 0, c: 1 }
    ];

    for (let d of dirs) {
      const nr = current.r + d.r;
      const nc = current.c + d.c;
      if (nr >= 0 && nr < mazeHeight && nc >= 0 && nc < mazeWidth) {
        if (!visited[nr][nc] && mazeGrid[nr][nc] === 0) {
          visited[nr][nc] = true;
          queue.push({
            r: nr,
            c: nc,
            path: [...current.path, { x: nc, y: nr }]
          });
        }
      }
    }
  }
  return null;
}

function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

// Level Setup
function spawnLevel() {
  const size = 13 + (currentLevel - 1) * 2; // Slower grid growth so 3D looks nice
  generateMaze(size, size);

  const spawnX = cellSize * 1.5;
  const spawnY = cellSize * 1.5;
  player = new StickFigure(spawnX, spawnY, '#00f3ff', 'Player');
  player.angle = 0; // Face East initially

  bots.length = 0;
  const botColors = ['#ff3366', '#ff9900', '#ff00ff', '#aa33ff', '#33ff77', '#ffea00', '#00ffea', '#ff66cc', '#ccff33'];
  const botNames = ['LamontBot', 'FungusMax', 'Shroomy', 'SplatMaster', 'Spores99', 'TrickyFungi', 'GlitchStick', 'LichenKing', 'TruffleLord'];

  for (let i = 0; i < 9; i++) {
    let bx = spawnX;
    let by = spawnY;
    let attempts = 0;
    while (attempts < 100) {
      let rc = Math.floor(Math.random() * (size - 2)) + 1;
      let rr = Math.floor(Math.random() * (size - 2)) + 1;
      if (mazeGrid[rr][rc] === 0 && (rc !== 1 || rr !== 1)) {
        bx = rc * cellSize + cellSize / 2;
        by = rr * cellSize + cellSize / 2;
        break;
      }
      attempts++;
    }
    const b = new StickFigure(bx, by, botColors[i], botNames[i], true);
    b.speed = 1.9 + (currentLevel - 1) * 0.15;
    bots.push(b);
  }

  spawnCollectibles(12 + currentLevel * 2);
  projectiles.length = 0;
  particles.length = 0;

  // Place Fungus Icon
  let iconPlaced = false;
  for (let r = Math.floor(size/2); r < size - 1; r++) {
    for (let c = Math.floor(size/2); c < size - 1; c++) {
      if (mazeGrid[r][c] === 0) {
        fungusIcon.x = c * cellSize + cellSize / 2;
        fungusIcon.y = r * cellSize + cellSize / 2;
        iconPlaced = true;
        break;
      }
    }
    if (iconPlaced) break;
  }
  iconHolder = null;
  updateUI();
}

function spawnCollectibles(count) {
  collectibles = [];
  for (let i = 0; i < count; i++) {
    let rc, rr, cx, cy;
    let attempts = 0;
    while (attempts < 100) {
      rc = Math.floor(Math.random() * (mazeWidth - 2)) + 1;
      rr = Math.floor(Math.random() * (mazeHeight - 2)) + 1;
      if (mazeGrid[rr][rc] === 0) {
        cx = rc * cellSize + cellSize / 2;
        cy = rr * cellSize + cellSize / 2;
        break;
      }
      attempts++;
    }
    collectibles.push({ x: cx, y: cy, radius: 8 });
  }
}

// Shooting actions
function shootSplat(origin) {
  let ammo = origin.isBot ? 1 : ammoSplat;
  if (!origin.isBot && ammo <= 0) return;

  if (!origin.isBot) {
    ammoSplat--;
    updateUI();
  }

  sounds.playShoot();

  projectiles.push({
    x: origin.x,
    y: origin.y,
    vx: Math.cos(origin.angle) * 7.0,
    vy: Math.sin(origin.angle) * 7.0,
    owner: origin,
    radius: 6,
    color: origin.color
  });
}

function triggerBomb(origin) {
  if (!origin.isBot && ammoBomb <= 0) return;

  if (!origin.isBot) {
    ammoBomb--;
    updateUI();
  }

  sounds.playBomb();

  // Draw 2D ring on the canvas floor or just play sound & triggers
  const allTargets = [player, ...bots];
  allTargets.forEach(target => {
    if (target === origin) return;
    const d = distance(origin.x, origin.y, target.x, target.y);
    if (d < 160) {
      hitPlayer(target);
    }
  });
}

function hitPlayer(target) {
  target.stunTime = 90;
  sounds.playHit();

  if (iconHolder === target) {
    iconHolder = null;
    fungusIcon.x = target.x;
    fungusIcon.y = target.y;
    updateUI();
  }
}

function toggleWallJump() {
  if (!player) return;
  sounds.init();
  if (player.onWall) {
    const col = Math.floor(player.x / cellSize);
    const row = Math.floor(player.y / cellSize);
    if (mazeGrid[row] && mazeGrid[row][col] === 0) {
      player.x = col * cellSize + cellSize / 2;
      player.y = row * cellSize + cellSize / 2;
      player.onWall = false;
      sounds.playHit();
      updateUI();
    } else {
      sounds.playHit();
    }
  } else {
    const col = Math.floor(player.x / cellSize);
    const row = Math.floor(player.y / cellSize);
    const dirs = [
      { r: 0, c: 0 },
      { r: -1, c: 0 }, { r: 1, c: 0 }, { r: 0, c: -1 }, { r: 0, c: 1 },
      { r: -1, c: -1 }, { r: -1, c: 1 }, { r: 1, c: -1 }, { r: 1, c: 1 }
    ];
    let foundWall = null;
    for (let d of dirs) {
      const nr = row + d.r;
      const nc = col + d.c;
      if (nr >= 0 && nr < mazeHeight && nc >= 0 && nc < mazeWidth) {
        if (mazeGrid[nr][nc] === 1) {
          foundWall = { r: nr, c: nc };
          break;
        }
      }
    }
    if (foundWall) {
      player.x = foundWall.c * cellSize + cellSize / 2;
      player.y = foundWall.r * cellSize + cellSize / 2;
      player.onWall = true;
      sounds.playLevelUp();
      updateUI();
    } else {
      sounds.playHit();
    }
  }
}

// Game Updates
function update() {
  if (gameState !== 'PLAYING') return;

  player.update();
  bots.forEach(bot => bot.update());

  // Update projectiles
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const proj = projectiles[i];
    proj.x += proj.vx;
    proj.y += proj.vy;

    if (checkWallCollision(proj.x, proj.y, proj.radius)) {
      projectiles.splice(i, 1);
      continue;
    }

    let hitAny = false;
    const targets = [player, ...bots];
    for (let target of targets) {
      if (target === proj.owner) continue;
      if (target.stunTime > 0) continue;

      const d = distance(proj.x, proj.y, target.x, target.y);
      if (d < target.radius + proj.radius) {
        hitPlayer(target);
        hitAny = true;
        break;
      }
    }

    if (hitAny) {
      projectiles.splice(i, 1);
    }
  }

  // Fungus Icon logic
  fungusIcon.bounce += 0.08;
  if (iconHolder) {
    fungusIcon.x = iconHolder.x;
    fungusIcon.y = iconHolder.y;

    if (Math.random() < 0.015) {
      if (iconHolder === player) {
        coins += 1;
        sounds.playCollect();
        updateUI();
      }
    }
  } else {
    const targets = [player, ...bots];
    for (let target of targets) {
      if (target.stunTime > 0) continue;
      const d = distance(fungusIcon.x, fungusIcon.y, target.x, target.y);
      if (d < target.radius + 16) {
        iconHolder = target;
        updateUI();
        break;
      }
    }
  }

  // Sprouts logic
  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    
    // Player collection
    const dp = distance(player.x, player.y, c.x, c.y);
    if (dp < player.radius + c.radius) {
      collectibles.splice(i, 1);
      fungusCount++;
      coins += 2;
      sounds.playCollect();
      updateUI();
      continue;
    }

    // Bots collection
    for (let bot of bots) {
      const db = distance(bot.x, bot.y, c.x, c.y);
      if (db < bot.radius + c.radius) {
        collectibles.splice(i, 1);
        break;
      }
    }
  }

  if (collectibles.length === 0) {
    spawnCollectibles(10 + currentLevel * 2);
  }

  // Exit trigger
  const exitPixelX = exitTile.x * cellSize + cellSize / 2;
  const exitPixelY = exitTile.y * cellSize + cellSize / 2;
  const distToExit = distance(player.x, player.y, exitPixelX, exitPixelY);
  if (distToExit < player.radius + cellSize / 2.5) {
    currentLevel++;
    coins += 100;
    sounds.playLevelUp();
    spawnLevel();
  }
}

// --- Renders (3D Raycasting Engine) ---
function draw() {
  // Clear / Draw Ceiling & Floor
  const screenCenterY = player.onWall ? canvas.height / 2 - 120 : canvas.height / 2;

  ctx.fillStyle = '#020603'; // Very dark background
  ctx.fillRect(0, 0, canvas.width, screenCenterY);
  
  ctx.fillStyle = '#061309'; // Floor swamp green
  ctx.fillRect(0, screenCenterY, canvas.width, canvas.height - screenCenterY);

  // projection plane distance
  const projectionDist = (canvas.width / 2) / Math.tan(FOV / 2);

  // --- 1. Cast Rays for Walls ---
  for (let i = 0; i < NUM_RAYS; i++) {
    zBuffer[i] = Infinity; // Clear z-buffer for this ray
    const rayAngle = player.angle - (FOV / 2) + (i / NUM_RAYS) * FOV;
    
    let hitWall = false;
    let side = 0; // 0=NS wall, 1=EW wall

    let mapX = Math.floor(player.x / cellSize);
    let mapY = Math.floor(player.y / cellSize);

    const cos = Math.cos(rayAngle);
    const sin = Math.sin(rayAngle);

    const deltaDistX = Math.abs(1 / cos);
    const deltaDistY = Math.abs(1 / sin);

    let stepX, stepY;
    let sideDistX, sideDistY;

    if (cos < 0) {
      stepX = -1;
      sideDistX = (player.x / cellSize - mapX) * deltaDistX;
    } else {
      stepX = 1;
      sideDistX = (mapX + 1.0 - player.x / cellSize) * deltaDistX;
    }
    if (sin < 0) {
      stepY = -1;
      sideDistY = (player.y / cellSize - mapY) * deltaDistY;
    } else {
      stepY = 1;
      sideDistY = (mapY + 1.0 - player.y / cellSize) * deltaDistY;
    }

    let iterations = 0;
    while (!hitWall && iterations < 50) {
      iterations++;
      if (sideDistX < sideDistY) {
        sideDistX += deltaDistX;
        mapX += stepX;
        side = 0;
      } else {
        sideDistY += deltaDistY;
        mapY += stepY;
        side = 1;
      }
      
      if (mapX < 0 || mapX >= mazeWidth || mapY < 0 || mapY >= mazeHeight) {
        hitWall = true;
        zBuffer[i] = Infinity;
        break;
      }
      
      if (mazeGrid[mapY][mapX] === 1) {
        hitWall = true;
      }
    }

    if (hitWall && mapX >= 0 && mapX < mazeWidth && mapY >= 0 && mapY < mazeHeight && mazeGrid[mapY][mapX] === 1) {
      let wallDist;
      if (side === 0) {
        wallDist = (mapX - player.x / cellSize + (1 - stepX) / 2) / cos;
      } else {
        wallDist = (mapY - player.y / cellSize + (1 - stepY) / 2) / sin;
      }

      // Avoid division by zero
      if (wallDist <= 0) wallDist = 0.05;

      // Correct fisheye
      const correctedDist = wallDist * Math.cos(rayAngle - player.angle);
      zBuffer[i] = correctedDist;

      // Draw Wall column
      const wallHeight = (cellSize / correctedDist) * (projectionDist / cellSize) * 1.5;
      
      // Glow/fog brightness based on distance
      const glowFactor = Math.max(0, 1.0 - correctedDist / 12.0); // Fades completely at 12 cells
      const brightness = Math.floor(180 * glowFactor);

      if (brightness > 0) {
        ctx.fillStyle = `rgb(0, ${side === 0 ? brightness : Math.floor(brightness * 0.65)}, ${Math.floor(brightness * 0.3)})`;
        ctx.fillRect(i * RAY_WIDTH, screenCenterY - wallHeight / 2, RAY_WIDTH + 1, wallHeight);
      }
    } else {
      zBuffer[i] = Infinity;
    }
  }

  // --- 2. Sprite Projection Engine ---
  // Compile all visible sprites: Bots, Collectibles, Projectiles, and the Fungus Icon (if not held by a bot)
  const sprites = [];

  // Add bots with 5-meter proximity check
  bots.forEach(bot => {
    const distCells = distance(player.x, player.y, bot.x, bot.y) / cellSize;
    // Visibilty condition: limit player view of other players/bots to 5 cells (meters)
    if (distCells <= 5.0) {
      sprites.push({
        x: bot.x,
        y: bot.y,
        type: 'bot',
        ref: bot,
        dist: distCells
      });
    }
  });

  // Add collectibles (always visible within 15 meters)
  collectibles.forEach(c => {
    const distCells = distance(player.x, player.y, c.x, c.y) / cellSize;
    if (distCells <= 15.0) {
      sprites.push({
        x: c.x,
        y: c.y,
        type: 'sprout',
        ref: c,
        dist: distCells
      });
    }
  });

  // Add projectiles
  projectiles.forEach(p => {
    const distCells = distance(player.x, player.y, p.x, p.y) / cellSize;
    sprites.push({
      x: p.x,
      y: p.y,
      type: 'projectile',
      ref: p,
      dist: distCells
    });
  });

  // Add Fungus Icon if it's on ground (not held by bot)
  if (!iconHolder) {
    const distCells = distance(player.x, player.y, fungusIcon.x, fungusIcon.y) / cellSize;
    sprites.push({
      x: fungusIcon.x,
      y: fungusIcon.y,
      type: 'icon',
      ref: fungusIcon,
      dist: distCells
    });
  }

  // Add Exit Portal if player is within 1.2 cells (meters) of it
  const exitPixelX = exitTile.x * cellSize + cellSize / 2;
  const exitPixelY = exitTile.y * cellSize + cellSize / 2;
  const distToExitCells = distance(player.x, player.y, exitPixelX, exitPixelY) / cellSize;
  if (distToExitCells <= 1.2) {
    sprites.push({
      x: exitPixelX,
      y: exitPixelY,
      type: 'exit',
      dist: distToExitCells
    });
  }

  // Sort sprites by distance (far to near)
  sprites.sort((a, b) => b.dist - a.dist);

  // Draw sorted sprites
  sprites.forEach(sprite => {
    // Relative position
    const dx = sprite.x - player.x;
    const dy = sprite.y - player.y;

    // Angle relative to player direction
    let spriteAngle = Math.atan2(dy, dx) - player.angle;
    
    // Normalize to [-PI, PI]
    while (spriteAngle < -Math.PI) spriteAngle += Math.PI * 2;
    while (spriteAngle > Math.PI) spriteAngle -= Math.PI * 2;

    // If behind camera, don't draw
    if (Math.abs(spriteAngle) > FOV * 1.5) return;

    // Calculate projection details
    const screenX = (1 + Math.sin(spriteAngle) / Math.sin(FOV / 2)) * (canvas.width / 2);
    const spriteSize = (cellSize / sprite.dist) * (projectionDist / cellSize) * 1.5;

    // Canvas vertical center projection coordinate
    const screenY = screenCenterY;

    // Check if column is obscured by walls using zBuffer
    const colIndex = Math.floor(screenX / RAY_WIDTH);
    if (colIndex >= 0 && colIndex < NUM_RAYS) {
      if (zBuffer[colIndex] < sprite.dist) return; // Obscured by wall
    }

    ctx.save();
    
    // Render based on type
    if (sprite.type === 'sprout') {
      // Glow effect
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#ffe600';
      ctx.fillStyle = '#ffe600';
      ctx.beginPath();
      ctx.arc(screenX, screenY + spriteSize * 0.25, spriteSize * 0.12, 0, Math.PI * 2);
      ctx.fill();
    } 
    else if (sprite.type === 'projectile') {
      ctx.shadowBlur = 10;
      ctx.shadowColor = sprite.ref.color;
      ctx.fillStyle = sprite.ref.color;
      ctx.beginPath();
      ctx.arc(screenX, screenY + spriteSize * 0.1, spriteSize * 0.08, 0, Math.PI * 2);
      ctx.fill();
    } 
    else if (sprite.type === 'icon') {
      // Ground floating icon
      ctx.shadowBlur = 20;
      ctx.shadowColor = '#ffb700';
      ctx.fillStyle = '#ffb700';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      
      const bounceOffset = Math.sin(sprite.ref.bounce) * (spriteSize * 0.1);
      const iconX = screenX;
      const iconY = screenY - bounceOffset;

      ctx.beginPath();
      ctx.arc(iconX, iconY, spriteSize * 0.2, Math.PI, 0); // Cap
      ctx.lineTo(iconX + spriteSize * 0.05, iconY);
      ctx.lineTo(iconX + spriteSize * 0.05, iconY + spriteSize * 0.18);
      ctx.lineTo(iconX - spriteSize * 0.05, iconY + spriteSize * 0.18);
      ctx.lineTo(iconX - spriteSize * 0.05, iconY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } 
    else if (sprite.type === 'exit') {
      ctx.shadowBlur = 25;
      ctx.shadowColor = '#39ff14';
      ctx.fillStyle = '#39ff14';
      ctx.beginPath();
      ctx.arc(screenX, screenY + spriteSize * 0.1, spriteSize * 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff';
      ctx.font = `${Math.max(9, Math.floor(spriteSize * 0.15))}px Space Grotesk`;
      ctx.textAlign = 'center';
      ctx.fillText('EXIT', screenX, screenY + spriteSize * 0.15);
    }
    else if (sprite.type === 'bot') {
      const bot = sprite.ref;
      ctx.lineWidth = Math.max(1, spriteSize * 0.05);
      ctx.lineCap = 'round';
      ctx.strokeStyle = bot.stunTime > 0 ? '#ff3366' : bot.color;
      ctx.fillStyle = bot.stunTime > 0 ? '#ff3366' : bot.color;
      ctx.shadowBlur = 10;
      ctx.shadowColor = bot.stunTime > 0 ? '#ff3366' : bot.color;

      const baseBotY = screenY + spriteSize * 0.35;

      // 1. Head
      ctx.beginPath();
      ctx.arc(screenX, baseBotY - spriteSize * 0.5, spriteSize * 0.1, 0, Math.PI * 2);
      ctx.fill();

      // 2. Spine
      ctx.beginPath();
      ctx.moveTo(screenX, baseBotY - spriteSize * 0.4);
      ctx.lineTo(screenX, baseBotY - spriteSize * 0.15);
      ctx.stroke();

      // 3. Arms
      ctx.beginPath();
      ctx.moveTo(screenX - spriteSize * 0.12, baseBotY - spriteSize * 0.32);
      ctx.lineTo(screenX + spriteSize * 0.12, baseBotY - spriteSize * 0.32);
      ctx.stroke();

      // 4. Legs (animating leg phase)
      const legPhase = Math.sin(bot.animTime) * 0.12;
      ctx.beginPath();
      ctx.moveTo(screenX, baseBotY - spriteSize * 0.15);
      ctx.lineTo(screenX + legPhase * spriteSize, baseBotY);
      ctx.moveTo(screenX, baseBotY - spriteSize * 0.15);
      ctx.lineTo(screenX - legPhase * spriteSize, baseBotY);
      ctx.stroke();

      // Label name
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = `${Math.max(9, Math.floor(spriteSize * 0.15))}px Outfit`;
      ctx.textAlign = 'center';
      ctx.fillText(bot.name, screenX, baseBotY - spriteSize * 0.65);
    }

    ctx.restore();
  });

  // --- 3. First Person HUD overlay (Fungus Icon Held) ---
  if (iconHolder === player) {
    // Render the golden trophy in first-person HUD at the bottom right corner
    ctx.save();
    ctx.shadowBlur = 25;
    ctx.shadowColor = '#ffb700';
    ctx.fillStyle = '#ffb700';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;

    const baseHudX = canvas.width - 120;
    const baseHudY = canvas.height - 80 + Math.sin(Date.now() / 250) * 5;

    ctx.beginPath();
    ctx.arc(baseHudX, baseHudY, 32, Math.PI, 0); // Mushroom cap
    ctx.lineTo(baseHudX + 8, baseHudY);
    ctx.lineTo(baseHudX + 8, baseHudY + 30); // Stem
    ctx.lineTo(baseHudX - 8, baseHudY + 30);
    ctx.lineTo(baseHudX - 8, baseHudY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = '11px Space Grotesk';
    ctx.textAlign = 'center';
    ctx.fillText('YOU HAVE THE ICON', baseHudX, baseHudY - 45);
    ctx.restore();
  }

  // --- 4. 2D Compass Arrow pointing to Fungus Icon ---
  if (iconHolder !== player) {
    ctx.save();
    const compassX = canvas.width / 2;
    const compassY = 50;
    const radius = 20;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(compassX, compassY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const dx = fungusIcon.x - player.x;
    const dy = fungusIcon.y - player.y;
    const targetAngle = Math.atan2(dy, dx) - player.angle;

    ctx.shadowBlur = 10;
    ctx.shadowColor = '#ffb700';
    ctx.strokeStyle = '#ffb700';
    ctx.fillStyle = '#ffb700';
    ctx.lineWidth = 3;

    ctx.beginPath();
    const tipX = compassX + Math.cos(targetAngle) * (radius - 4);
    const tipY = compassY + Math.sin(targetAngle) * (radius - 4);
    ctx.moveTo(tipX, tipY);

    const leftX = compassX + Math.cos(targetAngle + Math.PI - 0.5) * (radius - 8);
    const leftY = compassY + Math.sin(targetAngle + Math.PI - 0.5) * (radius - 8);
    ctx.lineTo(leftX, leftY);

    const centerX = compassX + Math.cos(targetAngle + Math.PI) * (radius - 12);
    const centerY = compassY + Math.sin(targetAngle + Math.PI) * (radius - 12);
    ctx.lineTo(centerX, centerY);

    const rightX = compassX + Math.cos(targetAngle + Math.PI + 0.5) * (radius - 8);
    const rightY = compassY + Math.sin(targetAngle + Math.PI + 0.5) * (radius - 8);
    ctx.lineTo(rightX, rightY);

    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffb700';
    ctx.font = '9px Space Grotesk';
    ctx.textAlign = 'center';
    ctx.fillText('FUNGUS ICON TRACKER', compassX, compassY - 26);
    ctx.restore();
  }
}

// UI Sidebar Sync
function updateUI() {
  document.getElementById('stat-level').textContent = currentLevel;
  document.getElementById('stat-coins').textContent = coins;
  document.getElementById('stat-fungus').textContent = fungusCount;
  
  const holderText = iconHolder ? (iconHolder === player ? 'Player (You)' : 'Someone (Secret)') : 'None';
  const holderEl = document.getElementById('stat-icon-holder');
  holderEl.textContent = holderText;
  if (iconHolder === player) {
    holderEl.className = 'value text-cyan';
  } else if (iconHolder) {
    holderEl.className = 'value text-gold';
  } else {
    holderEl.className = 'value text-secondary';
  }

  document.getElementById('ammo-splat').textContent = ammoSplat;
  document.getElementById('ammo-bomb').textContent = ammoBomb;

  const wallEl = document.getElementById('wall-status');
  if (player && player.onWall) {
    wallEl.textContent = 'ON WALL';
    wallEl.className = 'text-yellow';
  } else {
    wallEl.textContent = 'Ground';
    wallEl.className = 'text-green';
  }

  document.querySelectorAll('.shop-item').forEach(btn => {
    const cost = parseInt(btn.dataset.cost);
    if (coins >= cost) {
      btn.classList.remove('disabled');
    } else {
      btn.classList.add('disabled');
    }
  });
}

// Shop listeners
document.getElementById('shop-splat').addEventListener('click', () => {
  purchaseItem(10, () => {
    ammoSplat += 5;
  });
});

document.getElementById('shop-bomb').addEventListener('click', () => {
  purchaseItem(25, () => {
    ammoBomb += 1;
  });
});

document.getElementById('shop-speed').addEventListener('click', () => {
  purchaseItem(15, () => {
    player.speedBoostTimer += 300;
  });
});

function purchaseItem(cost, callback) {
  if (gameState !== 'PLAYING') return;
  if (coins >= cost) {
    coins -= cost;
    callback();
    sounds.playCollect();
    updateUI();
  }
}

function startGame() {
  sounds.init();
  gameState = 'PLAYING';
  document.getElementById('start-screen').classList.remove('active');
  document.getElementById('game-over-screen').classList.remove('active');
  currentLevel = 1;
  coins = 0;
  fungusCount = 0;
  ammoSplat = 5;
  ammoBomb = 1;
  spawnLevel();
  gameLoop();
}

function gameLoop() {
  if (gameState !== 'PLAYING') return;
  update();
  draw();
  requestAnimationFrame(gameLoop);
}

document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', startGame);

// --- Mobile Touch Controls Implementation ---
function detectTouchDevice() {
  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
    document.body.classList.add('touch-device');
  }
}
detectTouchDevice();

const joystickBase = document.getElementById('joystick-base');
const joystickHandle = document.getElementById('joystick-handle');

if (joystickBase) {
  let joystickActive = false;
  let startX = 0;
  let startY = 0;
  const maxDistance = 50; // Max pixels joystick knob can travel from center

  joystickBase.addEventListener('touchstart', (e) => {
    sounds.init();
    joystickActive = true;
    const touch = e.touches[0];
    const rect = joystickBase.getBoundingClientRect();
    startX = rect.left + rect.width / 2;
    startY = rect.top + rect.height / 2;
    
    handleJoystickMove(touch.clientX, touch.clientY);
    e.preventDefault();
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    if (!joystickActive) return;
    const touch = e.touches[0];
    handleJoystickMove(touch.clientX, touch.clientY);
    e.preventDefault();
  }, { passive: false });

  window.addEventListener('touchend', (e) => {
    if (!joystickActive) return;
    joystickActive = false;
    joystickHandle.style.transform = 'translate(-50%, -50%)';
    touchMoveForward = 0;
    touchRotate = 0;
  });

  function handleJoystickMove(clientX, clientY) {
    const dx = clientX - startX;
    const dy = clientY - startY;
    const dist = Math.hypot(dx, dy);
    
    let targetX = dx;
    let targetY = dy;
    
    if (dist > maxDistance) {
      targetX = (dx / dist) * maxDistance;
      targetY = (dy / dist) * maxDistance;
    }
    
    joystickHandle.style.transform = `translate(calc(-50% + ${targetX}px), calc(-50% + ${targetY}px))`;
    
    // Y-axis control: -1 to 1 (negative Y is forward)
    touchMoveForward = -(targetY / maxDistance);
    // X-axis control: -1 to 1 (positive X is rotate right)
    touchRotate = targetX / maxDistance;
  }
}

// Mobile Action Buttons
const touchJump = document.getElementById('btn-touch-jump');
const touchBomb = document.getElementById('btn-touch-bomb');
const touchShoot = document.getElementById('btn-touch-shoot');

if (touchJump) {
  touchJump.addEventListener('touchstart', (e) => {
    if (gameState === 'PLAYING') {
      toggleWallJump();
    }
    e.preventDefault();
  }, { passive: false });
}

if (touchBomb) {
  touchBomb.addEventListener('touchstart', (e) => {
    if (gameState === 'PLAYING') {
      triggerBomb(player);
    }
    e.preventDefault();
  }, { passive: false });
}

if (touchShoot) {
  touchShoot.addEventListener('touchstart', (e) => {
    if (gameState === 'PLAYING') {
      // Shoot straight ahead
      sounds.init();
      if (ammoSplat > 0) {
        ammoSplat--;
        sounds.playShoot();
        projectiles.push({
          x: player.x,
          y: player.y,
          vx: Math.cos(player.angle) * 7.0,
          vy: Math.sin(player.angle) * 7.0,
          owner: player,
          radius: 6,
          color: '#00f3ff'
        });
        updateUI();
      }
    }
    e.preventDefault();
  }, { passive: false });
}

