// THOLLA — Royal Edition (Complete Offline + Online Room + Character + Voice + Throw Animations)

const SUITS = [
  { name: "Spades", symbol: "♠", color: "black" },
  { name: "Hearts", symbol: "♥", color: "red" },
  { name: "Diamonds", symbol: "♦", color: "red" },
  { name: "Clubs", symbol: "♣", color: "black" }
];
const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
const rankValue = rank => RANKS.length - RANKS.indexOf(rank);

const FACES = ["🧔🏽‍♂️", "👸🏽", "🕵🏻‍♂️", "😎", "🦁", "🧚🏽‍♀️", "🥷🏽", "👑"];
const HANDS_SETS = [
  { id: "warm", left: "🤚🏽", right: "✋🏽", label: "Warm" },
  { id: "light", left: "🤚🏻", right: "✋🏻", label: "Light" },
  { id: "deep", left: "🤚🏿", right: "✋🏿", label: "Deep" },
  { id: "paws", left: "🐾", right: "🐾", label: "Claws" }
];

const THROW_LABELS = {
  glide: "Classic Glide",
  slam: "Power Slam",
  spin: "Ninja Spin",
  curve: "Curve Shot",
  royal: "Royal Drop",
  snap: "Lightning Snap"
};

const BOT_DELAY_MIN = 1150;
const BOT_DELAY_VAR = 450;
const SUR_END_DELAY = 1250;
const THOLLA_HOLD_DELAY = 1750;

const STORAGE_CHAR_KEY = "tholla_custom_character_v1";
const STORAGE_ROOM_PREFIX = "tholla_room_v1_";

const $ = selector => document.querySelector(selector);

let state = null;
let botTimer = null;
let resolveTimer = null;
let roomPollTimer = null;
let sortByRank = false;
let soundEnabled = true;
let audioCtx = null;
let throwingPlayerId = null;

let characterProfile = loadCharacterProfile();
let draftCharacter = cloneCharacter(characterProfile);
let voiceAudioStore = {
  thollaDataUrl: localStorage.getItem("tholla_voice_tholla") || "",
  winDataUrl: localStorage.getItem("tholla_voice_win") || ""
};
let mediaRecorder = null;
let recChunks = [];
let recTarget = null;

let roomSession = null;
const localClientId = "client_" + Math.random().toString(36).slice(2, 9);
const roomChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("tholla_rooms_channel") : null;

function defaultCharacter() {
  return {
    created: false,
    name: "Nawab",
    face: "🧔🏽‍♂️",
    color: "#2b6cb0",
    handsId: "warm",
    throwStyle: "glide",
    throwSound: "snap",
    accountHandle: "player_one"
  };
}

function cloneCharacter(ch) {
  return { ...defaultCharacter(), ...ch };
}

function loadCharacterProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_CHAR_KEY);
    if (!raw) return defaultCharacter();
    return cloneCharacter(JSON.parse(raw));
  } catch {
    return defaultCharacter();
  }
}

function saveCharacterProfile(ch) {
  characterProfile = cloneCharacter({ ...ch, created: true });
  try {
    localStorage.setItem(STORAGE_CHAR_KEY, JSON.stringify(characterProfile));
  } catch {}
}

function getHandsSet(handsId) {
  return HANDS_SETS.find(h => h.id === handsId) || HANDS_SETS[0];
}

// --- Lobby Navigation ---
$("#playOfflineBtn").addEventListener("click", () => {
  showLobbySubPanel("offline");
  $("#modeBadge").textContent = "OFFLINE · BOTS";
});
$("#openCreateRoomBtn").addEventListener("click", () => {
  showLobbySubPanel("create");
  $("#modeBadge").textContent = "ONLINE · ROOMS";
});
$("#openJoinRoomBtn").addEventListener("click", () => {
  showLobbySubPanel("join");
  $("#modeBadge").textContent = "ONLINE · ROOMS";
});

function showLobbySubPanel(which) {
  $("#offlinePanel").classList.toggle("hidden", which !== "offline");
  $("#createRoomPanel").classList.toggle("hidden", which !== "create");
  $("#joinRoomPanel").classList.toggle("hidden", which !== "join");
}

// --- Side Character Card & Studio ---
$("#createCharOpenBtn").addEventListener("click", () => openCharacterModal(false));
$("#editCharBtn").addEventListener("click", () => openCharacterModal(true));
$("#closeCharModalBtn").addEventListener("click", () => $("#characterModal").classList.add("hidden"));

$("#testThollaVoiceBtn").addEventListener("click", () => {
  unlockAudio();
  playPlayerThollaVoice({ ...characterProfile, isHuman: true });
});
$("#testWinVoiceBtn").addEventListener("click", () => {
  unlockAudio();
  playPlayerWinVoice({ ...characterProfile, isHuman: true });
});

function openCharacterModal(isEdit) {
  draftCharacter = cloneCharacter(characterProfile);
  if (!isEdit && !characterProfile.name) draftCharacter.name = "Nawab";

  $("#creatorTitle").textContent = isEdit ? "Edit Your Character" : "Create Your Character";
  $("#charNameInput").value = draftCharacter.name;
  $("#charColorSelect").value = draftCharacter.color;
  $("#charThrowSelect").value = draftCharacter.throwStyle;
  $("#throwSoundPreset").value = draftCharacter.throwSound;
  $("#accountHandleInput").value = draftCharacter.accountHandle || "";

  updateVoiceStatusLabels();
  renderCreatorChoices();
  updateLivePreview();
  $("#characterModal").classList.remove("hidden");
}

function renderCreatorChoices() {
  const faceRow = $("#faceChoices");
  faceRow.innerHTML = "";
  FACES.forEach(f => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `choice-btn${draftCharacter.face === f ? " active" : ""}`;
    btn.textContent = f;
    btn.addEventListener("click", () => {
      draftCharacter.face = f;
      renderCreatorChoices();
      updateLivePreview();
    });
    faceRow.append(btn);
  });

  const handsRow = $("#handsChoices");
  handsRow.innerHTML = "";
  HANDS_SETS.forEach(h => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `choice-btn${draftCharacter.handsId === h.id ? " active" : ""}`;
    btn.textContent = `${h.left} ${h.right} ${h.label}`;
    btn.addEventListener("click", () => {
      draftCharacter.handsId = h.id;
      renderCreatorChoices();
      updateLivePreview();
    });
    handsRow.append(btn);
  });
}

$("#charNameInput").addEventListener("input", e => {
  draftCharacter.name = e.target.value;
  updateLivePreview();
});
$("#charColorSelect").addEventListener("change", e => {
  draftCharacter.color = e.target.value;
  updateLivePreview();
});
$("#charThrowSelect").addEventListener("change", e => {
  draftCharacter.throwStyle = e.target.value;
  updateLivePreview();
});
$("#throwSoundPreset").addEventListener("change", e => {
  draftCharacter.throwSound = e.target.value;
  unlockAudio();
  playThrowPresetSound(draftCharacter.throwSound);
});
$("#accountHandleInput").addEventListener("input", e => {
  draftCharacter.accountHandle = e.target.value.trim();
});

$("#livePreviewThrowBtn").addEventListener("click", () => {
  unlockAudio();
  playThrowPresetSound(draftCharacter.throwSound);
  const handsEl = $("#liveHands");
  handsEl.classList.remove("pop");
  void handsEl.offsetWidth;
  handsEl.classList.add("pop");
  setTimeout(() => handsEl.classList.remove("pop"), 350);
});

function updateLivePreview() {
  const h = getHandsSet(draftCharacter.handsId);
  $("#liveHands").textContent = `${h.left}  ${h.right}`;
  $("#liveFace").textContent = draftCharacter.face;
  $("#liveName").textContent = draftCharacter.name.trim() || "Unnamed Hero";
  $("#liveThrowLabel").textContent = THROW_LABELS[draftCharacter.throwStyle] || "Classic Glide";
  $("#livePreviewCard").style.borderColor = draftCharacter.color;
}

// --- Voice Upload & Recording (Tholla & Win) ---
$("#thollaAudioFile").addEventListener("change", e => handleAudioUpload(e.target.files?.[0], "tholla"));
$("#winAudioFile").addEventListener("change", e => handleAudioUpload(e.target.files?.[0], "win"));

function handleAudioUpload(file, kind) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || "");
    if (kind === "tholla") {
      voiceAudioStore.thollaDataUrl = dataUrl;
      try { localStorage.setItem("tholla_voice_tholla", dataUrl); } catch {}
    } else {
      voiceAudioStore.winDataUrl = dataUrl;
      try { localStorage.setItem("tholla_voice_win", dataUrl); } catch {}
    }
    updateVoiceStatusLabels();
  };
  reader.readAsDataURL(file);
}

$("#recThollaBtn").addEventListener("click", () => toggleVoiceRecording("tholla"));
$("#recWinBtn").addEventListener("click", () => toggleVoiceRecording("win"));

async function toggleVoiceRecording(kind) {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    alert("Microphone recording is not supported in this browser; please use Upload.");
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recChunks = [];
    recTarget = kind;
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = ev => {
      if (ev.data.size > 0) recChunks.push(ev.data);
    };
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(recChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        if (recTarget === "tholla") {
          voiceAudioStore.thollaDataUrl = dataUrl;
          try { localStorage.setItem("tholla_voice_tholla", dataUrl); } catch {}
        } else {
          voiceAudioStore.winDataUrl = dataUrl;
          try { localStorage.setItem("tholla_voice_win", dataUrl); } catch {}
        }
        recTarget = null;
        updateVoiceStatusLabels();
      };
      reader.readAsDataURL(blob);
    };
    mediaRecorder.start();
    updateVoiceStatusLabels(kind);
  } catch {
    alert("Microphone permission denied or unavailable.");
  }
}

$("#playThollaPreviewBtn").addEventListener("click", () => playPlayerThollaVoice({ ...draftCharacter, isHuman: true }));
$("#playWinPreviewBtn").addEventListener("click", () => playPlayerWinVoice({ ...draftCharacter, isHuman: true }));

function updateVoiceStatusLabels(recordingKind = null) {
  $("#recThollaBtn").textContent = recordingKind === "tholla" ? "Stop" : "Record";
  $("#recWinBtn").textContent = recordingKind === "win" ? "Stop" : "Record";
  $("#thollaVoiceStatus").textContent = recordingKind === "tholla"
    ? "Recording Tholla voice…"
    : voiceAudioStore.thollaDataUrl
      ? "Custom Tholla voice saved"
      : "Default synth voice";
  $("#winVoiceStatus").textContent = recordingKind === "win"
    ? "Recording Win voice…"
    : voiceAudioStore.winDataUrl
      ? "Custom Win voice saved"
      : "Default fanfare";
}

$("#saveCharacterBtn").addEventListener("click", () => {
  const cleanName = $("#charNameInput").value.trim() || "Player 1";
  saveCharacterProfile({
    ...draftCharacter,
    name: cleanName,
    color: $("#charColorSelect").value,
    throwStyle: $("#charThrowSelect").value,
    throwSound: $("#throwSoundPreset").value,
    accountHandle: $("#accountHandleInput").value.trim() || cleanName.toLowerCase().replace(/\s+/g, "_")
  });
  $("#characterModal").classList.add("hidden");
  renderSideCharacterCard();
  if (roomSession) {
    updateMyRoomSeatProfile();
  }
});

function renderSideCharacterCard() {
  if (!characterProfile.created) {
    $("#charExistsView").classList.add("hidden");
    $("#charEmptyView").classList.remove("hidden");
    return;
  }
  $("#charEmptyView").classList.add("hidden");
  $("#charExistsView").classList.remove("hidden");
  const h = getHandsSet(characterProfile.handsId);
  $("#sideCharHands").textContent = `${h.left} ${h.right}`;
  $("#sideCharFace").textContent = characterProfile.face;
  $("#sideCharName").textContent = characterProfile.name;
  $("#sideCharPreviewBox").style.borderColor = characterProfile.color;
  const voiceTag = (voiceAudioStore.thollaDataUrl || voiceAudioStore.winDataUrl) ? "Custom Voice" : "Default Voice";
  $("#sideCharMeta").textContent = `${THROW_LABELS[characterProfile.throwStyle] || "Glide"} · ${voiceTag}`;
}

renderSideCharacterCard();

// --- Sound & Player Voice Playback ---
function unlockAudio() {
  if (!soundEnabled) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  if (!audioCtx) audioCtx = new AudioContextClass();
  if (audioCtx.state === "suspended") audioCtx.resume();
}

function playThrowPresetSound(preset) {
  if (!soundEnabled) return;
  unlockAudio();
  if (!audioCtx) return;

  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  if (preset === "whoosh") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.18);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.2);
  } else if (preset === "thud") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.16);
  } else if (preset === "chime") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.setValueAtTime(880, now + 0.06);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.19);
  } else {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.065);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.075);
  }
}

function playPlayerThollaVoice(playerObj) {
  if (!soundEnabled) return;
  const customUrl = playerObj?.thollaVoiceDataUrl || (playerObj?.isHuman ? voiceAudioStore.thollaDataUrl : "");
  if (customUrl) {
    const audio = new Audio(customUrl);
    audio.play().catch(() => playDefaultThollaSound());
    return;
  }
  playDefaultThollaSound();
}

function playPlayerWinVoice(playerObj) {
  if (!soundEnabled) return;
  const customUrl = playerObj?.winVoiceDataUrl || (playerObj?.isHuman ? voiceAudioStore.winDataUrl : "");
  if (customUrl) {
    const audio = new Audio(customUrl);
    audio.play().catch(() => playDefaultWinSound());
    return;
  }
  playDefaultWinSound();
}

function playDefaultThollaSound() {
  unlockAudio();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const notes = [
    { freq: 190, start: 0, dur: 0.22, type: "sawtooth", vol: 0.22 },
    { freq: 130, start: 0.14, dur: 0.38, type: "sawtooth", vol: 0.26 },
    { freq: 98, start: 0.14, dur: 0.42, type: "triangle", vol: 0.28 }
  ];
  notes.forEach(n => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = n.type;
    osc.frequency.setValueAtTime(n.freq, now + n.start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(55, n.freq * 0.65), now + n.start + n.dur);
    gain.gain.setValueAtTime(n.vol, now + n.start);
    gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now + n.start); osc.stop(now + n.start + n.dur + 0.02);
  });
}

function playDefaultWinSound() {
  unlockAudio();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now + idx * 0.09);
    gain.gain.setValueAtTime(0.14, now + idx * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.22);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now + idx * 0.09); osc.stop(now + idx * 0.09 + 0.24);
  });
}

// --- Multiplayer Room Sync ---
function getFirebaseBaseUrl() {
  const url = window.THOLLA_ONLINE_CONFIG?.databaseURL || "";
  return url.replace(/\/+$/, "");
}

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "THL";
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

async function writeRoomRecord(code, record) {
  localStorage.setItem(STORAGE_ROOM_PREFIX + code, JSON.stringify(record));
  roomChannel?.postMessage({ type: "room_update", code, record });
  const base = getFirebaseBaseUrl();
  if (base) {
    try {
      await fetch(`${base}/tholla_rooms/${code}.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record)
      });
    } catch {}
  }
}

async function readRoomRecord(code) {
  const base = getFirebaseBaseUrl();
  if (base) {
    try {
      const res = await fetch(`${base}/tholla_rooms/${code}.json`);
      if (res.ok) {
        const data = await res.json();
        if (data) return data;
      }
    } catch {}
  }
  const raw = localStorage.getItem(STORAGE_ROOM_PREFIX + code);
  return raw ? JSON.parse(raw) : null;
}

function buildMemberSnapshot() {
  return {
    clientId: localClientId,
    name: characterProfile.created ? characterProfile.name : "Player 1",
    face: characterProfile.face,
    color: characterProfile.color,
    handsId: characterProfile.handsId,
    throwStyle: characterProfile.throwStyle,
    throwSound: characterProfile.throwSound,
    thollaVoiceDataUrl: voiceAudioStore.thollaDataUrl || "",
    winVoiceDataUrl: voiceAudioStore.winDataUrl || ""
  };
}

$("#createRoomBtn").addEventListener("click", async () => {
  unlockAudio();
  const code = generateRoomCode();
  const maxSeats = Number($("#onlineSeatCount").value);
  const difficulty = $("#onlineDifficulty").value;
  const record = {
    code,
    hostClientId: localClientId,
    maxSeats,
    difficulty,
    started: false,
    members: [buildMemberSnapshot()],
    updatedAt: Date.now()
  };
  roomSession = { code, isHost: true, maxSeats, difficulty };
  await writeRoomRecord(code, record);
  openRoomLounge(record);
  startRoomPolling(code);
});

$("#joinRoomBtn").addEventListener("click", async () => {
  unlockAudio();
  const code = ($("#joinCodeInput").value || "").trim().toUpperCase();
  if (!code) {
    alert("Please enter a room code.");
    return;
  }
  const existing = await readRoomRecord(code);
  if (!existing) {
    alert("Room not found. Create a room first or check the room code.");
    return;
  }
  if (existing.members.length >= existing.maxSeats && !existing.members.some(m => m.clientId === localClientId)) {
    alert("Room is full.");
    return;
  }
  const filtered = existing.members.filter(m => m.clientId !== localClientId);
  filtered.push(buildMemberSnapshot());
  existing.members = filtered;
  existing.updatedAt = Date.now();
  roomSession = { code, isHost: existing.hostClientId === localClientId, maxSeats: existing.maxSeats, difficulty: existing.difficulty };
  await writeRoomRecord(code, existing);
  openRoomLounge(existing);
  startRoomPolling(code);
});

async function updateMyRoomSeatProfile() {
  if (!roomSession) return;
  const rec = await readRoomRecord(roomSession.code);
  if (!rec) return;
  rec.members = rec.members.map(m => (m.clientId === localClientId ? buildMemberSnapshot() : m));
  rec.updatedAt = Date.now();
  await writeRoomRecord(roomSession.code, rec);
}

function openRoomLounge(record) {
  $("#roomLounge").classList.remove("hidden");
  $("#displayRoomCode").textContent = record.code;
  $("#syncStatusPill").textContent = getFirebaseBaseUrl() ? "Firebase Live" : "Local Room Sync";
  $("#startOnlineGameBtn").classList.toggle("hidden", record.hostClientId !== localClientId);

  const membersDiv = $("#loungeMembers");
  membersDiv.innerHTML = "";
  for (let i = 0; i < record.maxSeats; i++) {
    const m = record.members[i];
    const pill = document.createElement("span");
    pill.className = "member-pill";
    if (m) {
      pill.style.borderColor = m.color;
      pill.textContent = `${m.face} ${m.name}${m.clientId === record.hostClientId ? " (Host)" : ""}`;
    } else {
      pill.textContent = `Seat ${i + 1}: Bot Slot`;
    }
    membersDiv.append(pill);
  }
}

function startRoomPolling(code) {
  clearInterval(roomPollTimer);
  roomPollTimer = setInterval(async () => {
    const rec = await readRoomRecord(code);
    if (!rec) return;
    openRoomLounge(rec);
    if (rec.started && rec.matchConfig && $("#game").classList.contains("hidden")) {
      launchMatchFromConfig(rec.matchConfig, true);
    }
  }, 1200);
}

roomChannel?.addEventListener("message", async ev => {
  if (!roomSession || ev.data?.code !== roomSession.code) return;
  const rec = ev.data.record;
  if (!rec) return;
  openRoomLounge(rec);
  if (rec.started && rec.matchConfig && $("#game").classList.contains("hidden")) {
    launchMatchFromConfig(rec.matchConfig, true);
  }
});

$("#copyCodeBtn").addEventListener("click", () => {
  if (!roomSession) return;
  navigator.clipboard?.writeText(roomSession.code);
  $("#copyCodeBtn").textContent = "Copied!";
  setTimeout(() => ($("#copyCodeBtn").textContent = "Copy"), 1200);
});

$("#leaveRoomBtn").addEventListener("click", async () => {
  clearInterval(roomPollTimer);
  if (roomSession) {
    const rec = await readRoomRecord(roomSession.code);
    if (rec) {
      rec.members = rec.members.filter(m => m.clientId !== localClientId);
      rec.updatedAt = Date.now();
      await writeRoomRecord(roomSession.code, rec);
    }
  }
  roomSession = null;
  $("#roomLounge").classList.add("hidden");
});

$("#startOnlineGameBtn").addEventListener("click", async () => {
  unlockAudio();
  if (!roomSession) return;
  const rec = await readRoomRecord(roomSession.code);
  if (!rec) return;
  const matchConfig = {
    mode: "online",
    roomCode: rec.code,
    seatCount: rec.maxSeats,
    difficulty: rec.difficulty || "medium",
    members: rec.members
  };
  rec.started = true;
  rec.matchConfig = matchConfig;
  rec.updatedAt = Date.now();
  await writeRoomRecord(rec.code, rec);
  launchMatchFromConfig(matchConfig, true);
});

// --- Offline & Match Controls ---
$("#startBtn").addEventListener("click", () => {
  unlockAudio();
  const count = Number($("#playerCount").value);
  const difficulty = $("#difficulty").value;
  launchMatchFromConfig({
    mode: "offline",
    seatCount: count,
    difficulty,
    members: [buildMemberSnapshot()]
  }, false);
});

$("#newGameBtn").addEventListener("click", returnToLobby);
$("#playAgainBtn").addEventListener("click", () => {
  unlockAudio();
  if (roomSession?.isHost) {
    $("#startOnlineGameBtn").click();
  } else if (!roomSession) {
    $("#startBtn").click();
  } else {
    returnToLobby();
  }
});

$("#inGameThrowSelect").addEventListener("change", e => {
  const newStyle = e.target.value;
  characterProfile.throwStyle = newStyle;
  saveCharacterProfile(characterProfile);
  if (state && state.players[0]) {
    state.players[0].throwStyle = newStyle;
    render();
  }
});

$("#sortBtn").addEventListener("click", () => {
  sortByRank = !sortByRank;
  if (state) render();
});
$("#rulesBtn").addEventListener("click", () => $("#rulesPanel").classList.toggle("hidden"));
$("#soundBtn").addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  $("#soundBtn").textContent = soundEnabled ? "Sound: ON" : "Sound: OFF";
  if (soundEnabled) {
    unlockAudio();
    playThrowPresetSound(characterProfile.throwSound);
  }
});

function clearTimers() {
  clearTimeout(botTimer);
  clearTimeout(resolveTimer);
  botTimer = null;
  resolveTimer = null;
}

function returnToLobby() {
  clearTimers();
  state = null;
  $("#game").classList.add("hidden");
  $("#lobby").classList.remove("hidden");
  renderSideCharacterCard();
}

function makeDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${rank}-${suit.name}`,
        rank,
        suit: suit.name,
        symbol: suit.symbol,
        color: suit.color
      });
    }
  }
  return deck;
}

function shuffle(deck) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function launchMatchFromConfig(config, isOnlineRoom) {
  clearTimers();
  sortByRank = false;

  const count = config.seatCount;
  const difficulty = config.difficulty || "medium";
  const deck = shuffle(makeDeck());

  const botFaces = ["🥷🏽", "👑", "🤖", "🦊", "🐉", "🎭", "🦉", "⚡"];
  const botColors = ["#4a5568", "#744210", "#234e52", "#553c9a", "#702459", "#22543d", "#742a2a", "#2a4365"];
  const throwKeys = Object.keys(THROW_LABELS);

  const players = Array.from({ length: count }, (_, i) => {
    const member = config.members?.[i];
    const isHumanSeat = member ? member.clientId === localClientId : i === 0;

    if (member) {
      return {
        id: i,
        name: member.name || (isHumanSeat ? "Player 1" : `Player ${i + 1}`),
        isHuman: isHumanSeat,
        isBot: false,
        face: member.face || "🧔🏽‍♂️",
        color: member.color || "#2b6cb0",
        handsId: member.handsId || "warm",
        throwStyle: member.throwStyle || "glide",
        throwSound: member.throwSound || "snap",
        thollaVoiceDataUrl: member.thollaVoiceDataUrl || "",
        winVoiceDataUrl: member.winVoiceDataUrl || "",
        hand: [],
        out: false,
        place: null,
        loser: false
      };
    }

    return {
      id: i,
      name: `Bot ${i}`,
      isHuman: false,
      isBot: true,
      face: botFaces[i % botFaces.length],
      color: botColors[i % botColors.length],
      handsId: i % 3 === 0 ? "paws" : "warm",
      throwStyle: throwKeys[i % throwKeys.length],
      throwSound: "snap",
      thollaVoiceDataUrl: "",
      winVoiceDataUrl: "",
      hand: [],
      out: false,
      place: null,
      loser: false
    };
  });

  const myIdx = players.findIndex(p => p.isHuman);
  if (myIdx > 0) {
    const temp = players[0];
    players[0] = players[myIdx];
    players[myIdx] = temp;
    players.forEach((p, idx) => (p.id = idx));
  }

  deck.forEach((card, i) => players[i % count].hand.push(card));

  const starter = Math.floor(Math.random() * count);

  state = {
    players,
    difficulty,
    starter,
    current: starter,
    firstSur: true,
    aceOfSpadesStarter: null,
    leadSuit: null,
    leadPlayerIndex: null,
    trick: [],
    playSeq: 0,
    surNumber: 1,
    thollaPlayerIndex: null,
    thollaBannerText: "",
    thollaSuits: new Set(),
    finished: [],
    standings: [],
    loserId: null,
    message: `${players[starter].name} starts Sur 1. Follow Hukam (♠) if held; A♠ is compulsory.`,
    gameOver: false,
    turnToken: 0,
    surExpected: count
  };

  const human = state.players[0];
  $("#inGameThrowSelect").value = human.throwStyle;
  $("#modeBadge").textContent = isOnlineRoom ? `ROOM · ${config.roomCode}` : "OFFLINE · BOTS";
  $("#tableEyebrow").textContent = isOnlineRoom ? `ONLINE ROOM · ${config.roomCode}` : "OFFLINE TABLE";
  $("#tableTitle").textContent = `${human.name}'s table`;
  $("#handTitle").textContent = `${human.name}'s cards`;

  const hSet = getHandsSet(human.handsId);
  $("#humanHandAvatar").textContent = human.face;
  $("#humanHandAvatar").style.borderColor = human.color;
  $(".left-hand").textContent = hSet.left;
  $(".right-hand").textContent = hSet.right;

  $("#resultBox").classList.add("hidden");
  $("#lobby").classList.add("hidden");
  $("#game").classList.remove("hidden");

  render();
  if (!players[starter].isHuman) scheduleBot();
}

function activePlayers() {
  return state.players.filter(p => !p.out && p.hand.length > 0);
}

function nextActive(index) {
  for (let step = 1; step <= state.players.length; step++) {
    const idx = (index + step) % state.players.length;
    const p = state.players[idx];
    if (!p.out && p.hand.length > 0) return idx;
  }
  return -1;
}

function aceHolderIndex() {
  return state.players.findIndex(p => !p.out && p.hand.some(c => c.id === "A-Spades"));
}

function legalCards(player) {
  if (player.out || player.hand.length === 0) return [];

  if (state.firstSur) {
    const aceHolder = aceHolderIndex();
    if (aceHolder === player.id) {
      return player.hand.filter(c => c.id === "A-Spades");
    }
    const spades = player.hand.filter(c => c.suit === "Spades");
    if (spades.length > 0) return spades;
    return [...player.hand];
  }

  if (state.trick.length === 0) return [...player.hand];
  const matching = player.hand.filter(c => c.suit === state.leadSuit);
  return matching.length > 0 ? matching : [...player.hand];
}

function handRankSum(player) {
  return player.hand.reduce((sum, c) => sum + rankValue(c.rank), 0);
}

function windUpGame() {
  clearTimers();
  if (!state) return;
  state.gameOver = true;
  state.current = -1;
  state.thollaPlayerIndex = null;
  state.thollaBannerText = "";

  const orderedIds = [...state.finished];

  const remainingWithCards = state.players
    .filter(p => !orderedIds.includes(p.id))
    .sort((a, b) => {
      if (a.hand.length !== b.hand.length) {
        return a.hand.length - b.hand.length;
      }
      return handRankSum(a) - handRankSum(b);
    });

  remainingWithCards.forEach(p => {
    orderedIds.push(p.id);
  });

  const loser = remainingWithCards.length > 0 ? remainingWithCards[remainingWithCards.length - 1] : null;
  state.loserId = loser ? loser.id : null;

  state.standings = orderedIds.map((id, idx) => {
    const p = state.players[id];
    const isLoser = id === state.loserId;
    p.place = idx + 1;
    p.loser = isLoser;
    return {
      player: p,
      place: idx + 1,
      isLoser,
      cardsLeft: p.hand.length
    };
  });

  const human = state.players[0];
  if (loser) {
    state.message = human.hand.length === 0
      ? `${human.name} ke cards khatam! ${loser.name} sab se zyada cards (${loser.hand.length}) ke saath haar gaya.`
      : `Game khatam! ${loser.name} haar gaya.`;
  } else {
    state.message = "Game khatam!";
  }

  const firstFinisherId = state.finished[0];
  if (firstFinisherId !== undefined) {
    playPlayerWinVoice(state.players[firstFinisherId]);
  }

  render();
}

function markOut(player) {
  if (player.out) return;
  player.out = true;
  player.place = state.finished.length + 1;
  if (!state.finished.includes(player.id)) {
    state.finished.push(player.id);
  }
  state.message += ` ${player.name} ke cards khatam (out)!`;
  playPlayerWinVoice(player);
}

function triggerHandThrowAnim(player) {
  throwingPlayerId = player.id;
  if (player.isHuman) {
    const hv = $("#humanHandsVisual");
    hv?.classList.remove("throwing");
    void hv?.offsetWidth;
    hv?.classList.add("throwing");
    setTimeout(() => hv?.classList.remove("throwing"), 360);
  }
  setTimeout(() => {
    if (throwingPlayerId === player.id) {
      throwingPlayerId = null;
      renderPlayers();
    }
  }, 420);
}

function playCard(playerIndex, cardId) {
  if (!state || state.gameOver || playerIndex !== state.current) return;
  if (state.thollaPlayerIndex !== null) return;

  const player = state.players[playerIndex];
  if (!player || player.out || player.hand.length === 0) {
    const nextIdx = nextActive(playerIndex);
    if (nextIdx === -1) {
      windUpGame();
      return;
    }
    state.current = nextIdx;
    render();
    if (!state.players[nextIdx].isHuman) scheduleBot();
    return;
  }

  const legal = legalCards(player);
  if (!legal.some(c => c.id === cardId)) {
    state.message = cardId === "A-Spades"
      ? "Pehle Sur mein Hukam ka Ace chalna compulsory hai."
      : state.firstSur
        ? "Pehle Sur mein Hukam (♠) chalna zaroori hai jab tak aapke paas Hukam ho."
        : `Aapke paas ${state.leadSuit} hai, pehle wohi chalein.`;
    render();
    return;
  }

  const cardIndex = player.hand.findIndex(c => c.id === cardId);
  if (cardIndex < 0) return;

  const [card] = player.hand.splice(cardIndex, 1);

  const isLeadPlay = state.trick.length === 0;
  if (isLeadPlay) {
    state.leadSuit = card.suit;
    state.leadPlayerIndex = playerIndex;
    state.surExpected = activePlayers().length + (player.hand.length === 0 ? 1 : 0);
  }

  if (state.firstSur && card.id === "A-Spades") {
    state.aceOfSpadesStarter = playerIndex;
  }

  state.playSeq += 1;
  state.trick.push({
    playerIndex,
    card,
    seq: state.playSeq,
    throwStyle: player.throwStyle || "glide"
  });
  state.message = `${player.name} played ${card.rank} of ${card.suit}.`;
  triggerHandThrowAnim(player);

  if (!state.firstSur && !isLeadPlay && card.suit !== state.leadSuit) {
    clearTimers();
    state.thollaSuits.add(state.leadSuit);
    state.thollaPlayerIndex = state.leadPlayerIndex;
    const leadPlayer = state.players[state.leadPlayerIndex];
    state.thollaBannerText = `${leadPlayer.name} gets THOLLA! Sur khatam.`;
    state.message = `THOLLA! ${player.name} ke paas ${state.leadSuit} nahi hai. ${leadPlayer.name} ko Tholla pada aur Sur wahin khatam!`;
    playPlayerThollaVoice(leadPlayer);
    render();
    resolveTimer = setTimeout(resolveSur, THOLLA_HOLD_DELAY);
    return;
  }

  playThrowPresetSound(player.throwSound || "snap");

  if (player.hand.length === 0) {
    markOut(player);

    if (player.isHuman) {
      windUpGame();
      return;
    }

    const remainingActive = activePlayers();
    if (remainingActive.length === 0 || (remainingActive.length === 1 && remainingActive[0].isHuman)) {
      windUpGame();
      return;
    }
  }

  if (state.trick.length >= state.surExpected) {
    render();
    resolveTimer = setTimeout(resolveSur, SUR_END_DELAY);
    return;
  }

  const nextIdx = nextActive(playerIndex);
  if (nextIdx === -1) {
    windUpGame();
    return;
  }

  state.current = nextIdx;
  render();
  if (!state.players[state.current].isHuman) scheduleBot();
}

function resolveSur() {
  if (!state || state.gameOver) return;

  const hadTholla = !state.firstSur && state.thollaPlayerIndex !== null;
  let nextStarterIndex;

  if (hadTholla) {
    const thollaPlayer = state.players[state.thollaPlayerIndex];
    if (thollaPlayer.out) {
      thollaPlayer.out = false;
      thollaPlayer.place = null;
      state.finished = state.finished.filter(id => id !== thollaPlayer.id);
    }
    for (const item of state.trick) {
      thollaPlayer.hand.push(item.card);
    }
    nextStarterIndex = thollaPlayer.id;
    state.message = `THOLLA! ${thollaPlayer.name} ne ${state.trick.length} cards uthaye aur Sur ${state.surNumber + 1} start karega.`;
  } else if (state.firstSur) {
    const aceStarter = state.aceOfSpadesStarter !== null
      ? state.aceOfSpadesStarter
      : state.leadPlayerIndex;
    nextStarterIndex = state.players[aceStarter].out ? nextActive(aceStarter) : aceStarter;
    state.message = `Sur 1 mukammal. ${state.players[nextStarterIndex].name} (A♠ player) Sur 2 start karega.`;
  } else {
    const highestPlay = state.trick.reduce((best, item) =>
      !best || rankValue(item.card.rank) > rankValue(best.card.rank) ? item : best,
      null
    );
    const highPlayerIdx = highestPlay ? highestPlay.playerIndex : state.leadPlayerIndex;
    nextStarterIndex = state.players[highPlayerIdx].out ? nextActive(highPlayerIdx) : highPlayerIdx;
    state.message = `Sur ${state.surNumber} mukammal. ${state.players[nextStarterIndex].name} (${highestPlay.card.rank}) Sur ${state.surNumber + 1} start karega.`;
  }

  state.trick = [];
  state.leadSuit = null;
  state.leadPlayerIndex = null;
  state.thollaPlayerIndex = null;
  state.thollaBannerText = "";
  state.firstSur = false;
  state.surNumber++;

  const remaining = activePlayers();
  if (remaining.length === 0 || (remaining.length === 1 && remaining[0].isHuman)) {
    windUpGame();
    return;
  }

  if (nextStarterIndex === -1 || state.players[nextStarterIndex]?.out || state.players[nextStarterIndex]?.hand.length === 0) {
    nextStarterIndex = nextActive(0);
  }
  if (nextStarterIndex === -1) {
    windUpGame();
    return;
  }

  state.current = nextStarterIndex;
  render();
  if (!state.players[state.current].isHuman) scheduleBot();
}

function scheduleBot() {
  clearTimeout(botTimer);
  if (!state || state.gameOver || state.current < 0) return;
  const token = ++state.turnToken;
  const delay = BOT_DELAY_MIN + Math.floor(Math.random() * BOT_DELAY_VAR);
  botTimer = setTimeout(() => {
    if (!state || state.gameOver || token !== state.turnToken) return;
    if (state.thollaPlayerIndex !== null) return;

    let player = state.players[state.current];
    if (!player || player.out || player.hand.length === 0) {
      const nextIdx = nextActive(state.current);
      if (nextIdx === -1) {
        windUpGame();
        return;
      }
      state.current = nextIdx;
      player = state.players[state.current];
      render();
    }

    if (!player || player.isHuman || player.out || player.hand.length === 0) return;
    const choices = legalCards(player);
    if (!choices.length) return;
    const card = chooseBotCard(player, choices);
    playCard(player.id, card.id);
  }, delay);
}

function chooseBotCard(player, choices) {
  if (choices.length === 1) return choices[0];
  const difficulty = state.difficulty;
  const sortedAsc = [...choices].sort((a, b) => rankValue(a.rank) - rankValue(b.rank));
  const sortedDesc = [...choices].sort((a, b) => rankValue(b.rank) - rankValue(a.rank));
  const isLeading = state.trick.length === 0;

  if (isLeading && !state.firstSur) {
    const suitCounts = {};
    for (const c of player.hand) {
      suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
    }
    const nonThollaChoices = choices.filter(c => !state.thollaSuits.has(c.suit));
    const candidatePool = nonThollaChoices.length > 0 ? nonThollaChoices : choices;

    if (difficulty === "easy") {
      return candidatePool[Math.floor(Math.random() * candidatePool.length)];
    }

    const sortedCandidates = [...candidatePool].sort((a, b) => {
      const countDiff = (suitCounts[a.suit] || 0) - (suitCounts[b.suit] || 0);
      if (difficulty === "hard" && countDiff !== 0) return countDiff;
      return rankValue(a.rank) - rankValue(b.rank);
    });
    return sortedCandidates.find(c => c.rank !== "A") || sortedCandidates[0];
  }

  if (difficulty === "easy") {
    return choices[Math.floor(Math.random() * choices.length)];
  }

  if (!state.firstSur && !isLeading && choices[0].suit !== state.leadSuit) {
    return sortedDesc[0];
  }

  if (difficulty === "medium") {
    return sortedAsc[Math.min(1, sortedAsc.length - 1)];
  }

  const highestOnTable = state.trick.reduce(
    (max, item) => Math.max(max, rankValue(item.card.rank)),
    0
  );
  const underCards = sortedDesc.filter(c => rankValue(c.rank) < highestOnTable);
  if (underCards.length > 0) return underCards[0];

  return sortedAsc[0];
}

// --- UI Rendering ---
function render() {
  if (!state) return;
  renderPlayers();
  renderTrick();
  renderHand();
  renderResultBox();

  const isTholla = !state.gameOver && state.thollaPlayerIndex !== null;
  $("#tableCenter").classList.toggle("tholla-flash", isTholla);

  const banner = $("#thollaBanner");
  banner.classList.toggle("hidden", !isTholla);
  if (isTholla) {
    $("#thollaSub").textContent = state.thollaBannerText || "Sur khatam — cards uthaye gaye";
  }

  const msgEl = $("#tableMessage");
  msgEl.textContent = state.message;
  msgEl.classList.toggle("tholla-text", isTholla);

  if (state.gameOver) {
    $("#turnStatus").textContent = "Game khatam (Wind-up)";
  } else if (isTholla) {
    $("#turnStatus").textContent = `THOLLA · Sur ${state.surNumber} khatam`;
  } else {
    const current = state.players[state.current];
    if (current && !current.out && current.hand.length > 0) {
      $("#turnStatus").textContent = `${current.name}'s turn · Sur ${state.surNumber}`;
    } else {
      $("#turnStatus").textContent = `Sur ${state.surNumber}`;
    }
  }
}

function renderResultBox() {
  const box = $("#resultBox");
  if (!state.gameOver || !state.standings.length) {
    box.classList.add("hidden");
    return;
  }

  box.classList.remove("hidden");
  const loserItem = state.standings.find(s => s.isLoser);
  $("#loserHeadline").textContent = loserItem
    ? `${loserItem.player.name} haar gaya (${loserItem.cardsLeft} cards baqi)`
    : "Game khatam";

  const list = $("#standingsList");
  list.innerHTML = "";
  state.standings.forEach(item => {
    const li = document.createElement("li");
    if (item.isLoser) li.classList.add("is-loser");
    const labelSuffix = item.isLoser
      ? ` — Haar gaya (${item.cardsLeft} cards)`
      : item.cardsLeft === 0
        ? " — Nikal gaya"
        : ` (${item.cardsLeft} cards)`;
    li.textContent = `${item.player.name}${item.player.isHuman ? " (You)" : ""}${labelSuffix}`;
    list.append(li);
  });
}

function renderPlayers() {
  const root = $("#players");
  root.innerHTML = "";
  state.players.forEach(p => {
    const chip = document.createElement("div");
    const isActive = !state.gameOver && state.thollaPlayerIndex === null && p.id === state.current && !p.out && p.hand.length > 0;
    const isThollaTarget = !state.gameOver && state.thollaPlayerIndex === p.id;
    const isLoser = state.gameOver && p.id === state.loserId;
    const isThrowing = throwingPlayerId === p.id;
    const hands = getHandsSet(p.handsId);

    chip.className = `player-chip${p.isHuman ? " you" : ""}${isActive ? " active" : ""}${p.out ? " out" : ""}${isThollaTarget ? " tholla-alert" : ""}${isLoser ? " loser-chip" : ""}${isThrowing ? " throwing" : ""}`;
    chip.style.setProperty("--char-color", p.color || "#e6be6a");

    const top = document.createElement("div");
    top.className = "chip-top";

    const avatarWrap = document.createElement("div");
    avatarWrap.className = "chip-avatar-wrap";
    avatarWrap.style.borderColor = p.color || "#e6be6a";

    const faceEl = document.createElement("span");
    faceEl.className = "chip-face";
    faceEl.textContent = p.face || "🧔🏽‍♂️";

    const handsEl = document.createElement("span");
    handsEl.className = "chip-hands";
    handsEl.innerHTML = `<span>${hands.left}</span><span>${hands.right}</span>`;

    avatarWrap.append(faceEl, handsEl);

    const meta = document.createElement("div");
    meta.className = "chip-meta";

    const name = document.createElement("strong");
    name.textContent = p.name + (p.isHuman ? " (You)" : "");

    const info = document.createElement("span");
    info.className = "sub";
    if (isLoser) {
      info.textContent = `Haar gaya · ${p.hand.length} cards`;
    } else if (p.out) {
      info.textContent = `Nikal gaya · Rank #${p.place || ""}`;
    } else {
      info.textContent = `${p.hand.length} cards · ${p.isHuman ? "You" : (p.isBot ? `${state.difficulty} bot` : "Online")}`;
    }

    meta.append(name, info);
    top.append(avatarWrap, meta);

    const badge = document.createElement("span");
    badge.className = "throw-badge";
    badge.textContent = THROW_LABELS[p.throwStyle] || "Classic Glide";

    chip.append(top, badge);
    root.append(chip);
  });
}

function renderTrick() {
  const root = $("#trick");
  root.innerHTML = "";
  const latestSeq = state.playSeq;

  state.trick.forEach((item, idx) => {
    const p = state.players[item.playerIndex];
    const c = item.card;
    const isLatest = item.seq === latestSeq;
    const animClass = isLatest ? ` anim-${item.throwStyle || p.throwStyle || "glide"}` : "";

    const card = document.createElement("div");
    card.className = `played${c.color === "red" ? " red" : ""}${idx === 0 ? " lead-card" : ""}${animClass}`;
    card.style.setProperty("--from-y", p.isHuman ? "70px" : "-68px");

    const who = document.createElement("span");
    who.className = "who";
    who.textContent = `${p.face} ${p.name}`;

    const face = document.createElement("span");
    face.className = "face";
    face.textContent = c.rank;

    const sym = document.createElement("span");
    sym.className = "sym";
    sym.textContent = c.symbol;

    card.append(who, face, sym);
    root.append(card);
  });
}

function renderHand() {
  const root = $("#hand");
  root.innerHTML = "";
  const player = state.players[0];
  $("#handCount").textContent = `${player.hand.length} cards`;

  const cards = [...player.hand].sort((a, b) => {
    if (sortByRank) {
      return RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank) ||
        SUITS.findIndex(s => s.name === a.suit) - SUITS.findIndex(s => s.name === b.suit);
    }
    return SUITS.findIndex(s => s.name === a.suit) - SUITS.findIndex(s => s.name === b.suit) ||
      RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank);
  });

  const isHumanTurn = !state.gameOver && state.thollaPlayerIndex === null && state.current === 0 && !player.out && player.hand.length > 0;
  const legal = isHumanTurn ? legalCards(player) : [];

  cards.forEach(c => {
    const canPlay = legal.some(x => x.id === c.id);
    const isForced = state.firstSur && c.id === "A-Spades" && canPlay;
    const el = document.createElement("button");
    el.type = "button";
    el.className = `card ${c.color === "red" ? "red" : ""}${canPlay ? " playable" : " unplayable"}${isForced ? " forced" : ""}`;
    el.disabled = !canPlay;

    const rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = c.rank;

    const center = document.createElement("span");
    center.className = "center-suit";
    center.textContent = c.symbol;

    const suit = document.createElement("span");
    suit.className = "suit";
    suit.textContent = c.symbol;

    el.append(rank, center, suit);
    if (["A", "K", "Q", "J"].includes(c.rank)) {
      const crown = document.createElement("span");
      crown.className = "court-crown";
      crown.textContent = c.rank === "A" ? "✦" : "♛";
      el.append(crown);
    }

    el.title = `${c.rank} of ${c.suit}`;
    el.addEventListener("click", () => {
      unlockAudio();
      playCard(0, c.id);
    });
    root.append(el);
  });

  if (player.hand.length === 0) {
    const msg = document.createElement("p");
    msg.className = "muted tiny";
    msg.textContent = "Aapke cards khatam — aap nikal gaye!";
    root.append(msg);
  }
}