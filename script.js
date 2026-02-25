// --- Game State ---
const state = {
  streamer: {
    maxHp: 10000,
    hp: 10000,
  },
  viewers: {
    maxHp: 5000,
    hp: 5000,
    maxFood: 1000,
    food: 1000,
  },
  activeViewers: new Map(), // Map of viewerId -> DOM Element
  activeMultipliers: [], // Array of { id, multiplier, expiresAt }
};

// --- DOM Elements ---
const dom = {
  streamerHpFill: document.getElementById("streamer-hp-fill"),
  streamerHpText: document.getElementById("streamer-hp-text"),
  streamerAvatar: document.getElementById("streamer-avatar"),
  streamerContainer: document.getElementById("streamer-container"),

  foodFill: document.getElementById("food-fill"),
  foodText: document.getElementById("food-text"),

  viewerHpFill: document.getElementById("viewer-hp-fill"),
  viewerHpText: document.getElementById("viewer-hp-text"),

  feedContainer: document.getElementById("activity-feed"),
  viewerArea: document.getElementById("viewer-area"),
};

// --- Update UI functions ---
function updateBars() {
  // Streamer HP
  const streamerPct = Math.max(
    0,
    (state.streamer.hp / state.streamer.maxHp) * 100,
  );
  dom.streamerHpFill.style.width = `${streamerPct}%`;
  dom.streamerHpText.innerText = `${Math.ceil(state.streamer.hp)} / ${state.streamer.maxHp}`;

  if (streamerPct < 30)
    dom.streamerHpFill.style.background =
      "linear-gradient(90deg, #b91c1c, #ef4444)";
  // Red
  else if (streamerPct < 60)
    dom.streamerHpFill.style.background =
      "linear-gradient(90deg, #b45309, #f59e0b)";
  // Yellow
  else
    dom.streamerHpFill.style.background =
      "linear-gradient(90deg, #10b981, #34d399)"; // Green

  // Viewer Food
  const foodPct = Math.max(
    0,
    (state.viewers.food / state.viewers.maxFood) * 100,
  );
  dom.foodFill.style.width = `${foodPct}%`;
  dom.foodText.innerText = `${Math.ceil(state.viewers.food)} / ${state.viewers.maxFood}`;

  // Viewer HP
  const viewerHpPct = Math.max(
    0,
    (state.viewers.hp / state.viewers.maxHp) * 100,
  );
  dom.viewerHpFill.style.width = `${viewerHpPct}%`;
  dom.viewerHpText.innerText = `${Math.ceil(state.viewers.hp)} / ${state.viewers.maxHp}`;

  // Dim the viewer area if dead
  if (state.viewers.hp <= 0) {
    dom.viewerArea.style.opacity = "0.3";
    dom.viewerArea.style.filter = "grayscale(1)";
  } else {
    dom.viewerArea.style.opacity = "1";
    dom.viewerArea.style.filter = "none";
  }
}

function createFeedItem(htmlContent, typeClass = "") {
  const el = document.createElement("div");
  el.className = `feed-item ${typeClass}`;
  el.innerHTML = htmlContent;
  dom.feedContainer.appendChild(el);

  // Auto remove logic removes node after 5s
  setTimeout(() => {
    if (el.parentElement === dom.feedContainer) {
      dom.feedContainer.removeChild(el);
    }
  }, 4500);
}

// --- Entity Interactions ---

function spawnViewer(username) {
  if (state.activeViewers.has(username)) return; // Already spawned

  const viewerEl = document.createElement("div");
  viewerEl.className = "viewer-avatar";

  // Random position within the viewer area limits
  const rect = dom.viewerArea.getBoundingClientRect();
  const x = 10 + Math.random() * 80; // 10% to 90%
  const y = 20 + Math.random() * 60; // 20% to 80%

  viewerEl.style.left = `${x}%`;
  viewerEl.style.top = `${y}%`;

  const iconStr = username.charAt(0).toUpperCase();

  viewerEl.innerHTML = `
        <div class="viewer-name">${username}</div>
        <div class="viewer-sprite">${iconStr}</div>
    `;

  dom.viewerArea.appendChild(viewerEl);
  state.activeViewers.set(username, viewerEl);
}

function showDamageStreamer(amount) {
  dom.streamerAvatar.classList.remove("hit");
  void dom.streamerAvatar.offsetWidth; // trigger reflow
  dom.streamerAvatar.classList.add("hit");

  const dmgEl = document.createElement("div");
  dmgEl.className = "streamer-damage-text";
  dmgEl.innerText = `-${amount}`;

  // Randomize position slightly around the center
  const offsetX = -20 + Math.random() * 40; // -20% to +20%
  const offsetY = -20 + Math.random() * 40; // -20% to +20%

  dmgEl.style.left = `calc(50% + ${offsetX}%)`;
  dmgEl.style.top = `calc(50% + ${offsetY}%)`;

  dmgEl.style.animation = "floatUpFade 1s forwards";
  dom.streamerContainer.appendChild(dmgEl);

  setTimeout(() => {
    if (dmgEl.parentElement) {
      dmgEl.parentElement.removeChild(dmgEl);
    }
  }, 1000);
}

function showDamageViewer(username, amount) {
  const el = state.activeViewers.get(username);
  if (!el) return;

  const hitEl = document.createElement("div");
  hitEl.className = "viewer-hit-text";
  hitEl.innerText = `-${amount}`;
  el.appendChild(hitEl);

  setTimeout(() => {
    if (hitEl.parentElement) hitEl.parentElement.removeChild(hitEl);
  }, 1000);
}

function triggerViewerAttackAnimation(username) {
  const el = state.activeViewers.get(username);
  if (!el) return;

  el.classList.remove("attacking");
  void el.offsetWidth;
  el.classList.add("attacking");
}

// --- Game Logic Handling ---

function getActiveMultiplier() {
  const now = Date.now();
  // Clean up expired multipliers
  state.activeMultipliers = state.activeMultipliers.filter(
    (m) => m.expiresAt > now,
  );

  if (state.activeMultipliers.length === 0) return 1.0;

  // Highest active multiplier
  return Math.max(...state.activeMultipliers.map((m) => m.value));
}

function handleJoin(username) {
  spawnViewer(username);
  createFeedItem(`<b>${username}</b> joined the battlefield!`);
}

function handleLike(username) {
  if (state.viewers.hp <= 0) {
    createFeedItem(
      `<b>${username}</b> tried to attack but viewers are dead.`,
      "feed-attack",
    );
    return;
  }

  const attackCost = 10;
  if (state.viewers.food < attackCost) {
    createFeedItem(
      `<b>${username}</b> is too hungry to attack! Need !food`,
      "feed-attack",
    );
    return;
  }

  // Cost food to attack
  state.viewers.food = Math.max(0, state.viewers.food - attackCost);

  // Deal damage
  const currentMultiplier = getActiveMultiplier();
  const baseDamage = 10 + Math.random() * 10;
  const damage = Math.floor(baseDamage * currentMultiplier);

  state.streamer.hp = Math.max(0, state.streamer.hp - damage);

  spawnViewer(username); // ensure they are visible
  triggerViewerAttackAnimation(username);
  showDamageStreamer(damage);

  createFeedItem(
    `<b>${username}</b> attacked for ${damage} dmg! (x${currentMultiplier.toFixed(1)})`,
    "feed-attack",
  );
  updateBars();
}

function handleFoodCommand(username) {
  if (state.viewers.hp <= 0) return;

  const healAmount = 50;
  state.viewers.food = Math.min(
    state.viewers.maxFood,
    state.viewers.food + healAmount,
  );

  spawnViewer(username);
  createFeedItem(
    `<b>${username}</b> used !food. +${healAmount} Food!`,
    "feed-food",
  );
  updateBars();
}

// Gift Definitions
const GIFT_DATA = {
  Rose: { icon: "🌹", multiplier: 1.5, durationMs: 10000 },
  Donut: { icon: "🍩", multiplier: 2.0, durationMs: 15000 },
  Crown: { icon: "👑", multiplier: 5.0, durationMs: 5000 },
  Rocket: { icon: "🚀", multiplier: 10.0, durationMs: 3000 },
};

function renderGifts() {
  const grid = document.getElementById("gifts-grid");
  if (!grid) return;
  grid.innerHTML = "";

  for (const [name, data] of Object.entries(GIFT_DATA)) {
    const el = document.createElement("div");
    el.className = "gift-item";

    el.innerHTML = `
      <div class="gift-icon">${data.icon}</div>
      <div class="gift-name">${name}</div>
      <div class="gift-desc">x${data.multiplier} DMG<br/>(${(data.durationMs / 1000).toFixed(1)}s)</div>
      <div class="gift-status" id="gift-status-${name}"></div>
      <div class="gift-progress-bg">
         <div class="gift-progress-fill" id="gift-progress-${name}"></div>
      </div>
    `;
    grid.appendChild(el);
  }
}

function handleGift(username, giftName) {
  spawnViewer(username);

  const giftInfo = GIFT_DATA[giftName] || { multiplier: 1.2, durationMs: 5000 };

  createFeedItem(
    `<b>${username}</b> sent a <b>${giftName}</b>! Damage x${giftInfo.multiplier} for ${giftInfo.durationMs / 1000}s!`,
    "feed-gift",
  );

  state.activeMultipliers.push({
    id: Math.random().toString(36),
    name: giftName,
    value: giftInfo.multiplier,
    durationMs: giftInfo.durationMs,
    expiresAt: Date.now() + giftInfo.durationMs,
  });
}

function handleStreamerAttack() {
  if (state.streamer.hp <= 0) return;

  const damage = 200;
  state.viewers.hp = Math.max(0, state.viewers.hp - damage);

  // Pick 3 random viewers to animate hit on
  const viewers = Array.from(state.activeViewers.keys());
  for (let i = 0; i < Math.min(3, viewers.length); i++) {
    const target = viewers[Math.floor(Math.random() * viewers.length)];
    showDamageViewer(target, Math.floor(damage / 3));
  }

  createFeedItem(
    `<b>STREAMER</b> unleashed an AoE attack! -${damage} Viewer HP`,
    "",
  );
  updateBars();
}

// Nature depletion over time
setInterval(() => {
  if (state.viewers.hp > 0 && state.viewers.food > 0) {
    state.viewers.food -= 1; // Deplete 1 food per second globally
    updateBars();
  }
}, 1000);

// Fast UI update loop for progress bars
setInterval(() => {
  const now = Date.now();

  // Find highest unexpired multiplier for each gift name
  const activeByName = {};
  state.activeMultipliers.forEach((m) => {
    if (m.expiresAt > now) {
      if (
        !activeByName[m.name] ||
        m.expiresAt > activeByName[m.name].expiresAt
      ) {
        activeByName[m.name] = m;
      }
    }
  });

  for (const name of Object.keys(GIFT_DATA)) {
    const statusEl = document.getElementById(`gift-status-${name}`);
    const progressEl = document.getElementById(`gift-progress-${name}`);
    if (!statusEl || !progressEl) continue;

    if (activeByName[name]) {
      const m = activeByName[name];
      const timeLeft = Math.max(0, m.expiresAt - now);
      const pct = (timeLeft / m.durationMs) * 100;

      statusEl.innerText = `${(timeLeft / 1000).toFixed(1)}s`;
      progressEl.style.width = `${pct}%`;
    } else {
      statusEl.innerText = "";
      progressEl.style.width = "0%";
    }
  }
}, 100);

// Initial setup
updateBars();
renderGifts();

// --- MOCK CONTROLS ROUTER ---
const mockNames = ["Alice", "Bob", "Charlie", "Dave", "Eve", "Frank"];
function getRandomUser() {
  return mockNames[Math.floor(Math.random() * mockNames.length)];
}

function mockAction(actionStr) {
  const user = getRandomUser();
  switch (actionStr) {
    case "join":
      handleJoin(user);
      break;
    case "like":
      handleLike(user);
      break;
    case "food":
      handleFoodCommand(user);
      break;
    case "gift_rose":
      handleGift(user, "Rose");
      break;
    case "gift_rocket":
      handleGift(user, "Rocket");
      break;
    case "streamer_attack":
      handleStreamerAttack();
      break;
  }
}
