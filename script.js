const WORD_BANK = {
  "أكل وشرب": {
    easy: ["بيتزا", "قهوة", "شاورما", "عصير", "تمر", "كسكس", "شاي", "كبسة"],
    medium: ["منسف", "مقلوبة", "حريرة", "فلافل", "كنافة", "مندي", "بسبوسة", "محشي"],
    hard: ["سماق", "زعتر", "هريس", "محمرة", "مسخن", "جلاب", "رشتة", "مجدرة"]
  },
  أماكن: {
    easy: ["مدرسة", "مطار", "شاطئ", "سوق", "حديقة", "مكتبة", "مطعم", "ملعب"],
    medium: ["متحف", "محطة", "مخيم", "مزرعة", "مسرح", "ميناء", "قصر", "صحراء"],
    hard: ["واحة", "مرصد", "أرشيف", "خان", "قلعة", "سد", "منارة", "ورشة"]
  },
  أشياء: {
    easy: ["هاتف", "مفتاح", "كرسي", "كتاب", "ساعة", "حقيبة", "قلم", "نظارة"],
    medium: ["بوصلة", "خريطة", "مصباح", "مطرقة", "خوذة", "دفتر", "سجادة", "ميكروفون"],
    hard: ["مسبار", "مخطوط", "منظار", "إزميل", "رقاقة", "مغزل", "قارورة", "مزلاج"]
  },
  حيوانات: {
    easy: ["أسد", "قطة", "حصان", "جمل", "سمكة", "طائر", "فيل", "كلب"],
    medium: ["غزال", "نسر", "ثعلب", "سلحفاة", "دلفين", "نحلة", "بطريق", "زرافة"],
    hard: ["وعل", "يمامة", "ضب", "نمس", "مرجان", "أخطبوط", "لاما", "راكون"]
  },
  أفعال: {
    easy: ["طبخ", "ضحك", "ركض", "رسم", "سفر", "قراءة", "تصوير", "سباحة"],
    medium: ["تخييم", "مساومة", "تسلق", "تمثيل", "ترميم", "استكشاف", "تطريز", "تدريب"],
    hard: ["مناورة", "مقايضة", "تنقيب", "تشفير", "مجادلة", "تأمل", "مراجعة", "مداواة"]
  }
};

const screens = {
  home: document.querySelector("#homeScreen"),
  lobby: document.querySelector("#lobbyScreen"),
  card: document.querySelector("#cardScreen"),
  play: document.querySelector("#playScreen"),
  result: document.querySelector("#resultScreen")
};

const connectionStatus = document.querySelector("#connectionStatus");
const nameInput = document.querySelector("#nameInput");
const roomCodeInput = document.querySelector("#roomCodeInput");
const createRoomBtn = document.querySelector("#createRoomBtn");
const joinRoomBtn = document.querySelector("#joinRoomBtn");
const roomCodeLabel = document.querySelector("#roomCodeLabel");
const copyLinkBtn = document.querySelector("#copyLinkBtn");
const hostSettings = document.querySelector("#hostSettings");
const categorySelect = document.querySelector("#categorySelect");
const startGameBtn = document.querySelector("#startGameBtn");
const lobbyNotice = document.querySelector("#lobbyNotice");
const playerList = document.querySelector("#playerList");
const secretCard = document.querySelector("#secretCard");
const cardBack = document.querySelector("#cardBack");
const roleLabel = document.querySelector("#roleLabel");
const secretWord = document.querySelector("#secretWord");
const hintLabel = document.querySelector("#hintLabel");
const readyBtn = document.querySelector("#readyBtn");
const readyNotice = document.querySelector("#readyNotice");
const timerToggle = document.querySelector("#timerToggle");
const timerText = document.querySelector("#timerText");
const voteGrid = document.querySelector("#voteGrid");
const voteNotice = document.querySelector("#voteNotice");
const revealAnswerBtn = document.querySelector("#revealAnswerBtn");
const newRoundBtn = document.querySelector("#newRoundBtn");
const answerText = document.querySelector("#answerText");
const resultList = document.querySelector("#resultList");
const resultNewRoundBtn = document.querySelector("#resultNewRoundBtn");

let socket;
let state = {
  clientId: "",
  room: null,
  role: null,
  selectedVote: "",
  readySent: false
};

let timerId = null;
let secondsLeft = 180;

Object.keys(WORD_BANK).forEach((category) => {
  const option = document.createElement("option");
  option.value = category;
  option.textContent = category;
  categorySelect.append(option);
});

const params = new URLSearchParams(window.location.search);
const codeFromUrl = params.get("room");
if (codeFromUrl) roomCodeInput.value = codeFromUrl.toUpperCase();
nameInput.value = localStorage.getItem("impostorName") || "";

connect();

function connect() {
  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  socket = new WebSocket(`${protocol}://${window.location.host}`);

  socket.addEventListener("open", () => setStatus("متصل", true));
  socket.addEventListener("close", () => {
    setStatus("انقطع الاتصال", false);
    setTimeout(connect, 1200);
  });
  socket.addEventListener("message", (event) => handleMessage(JSON.parse(event.data)));
}

function send(type, payload = {}) {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    setStatus("انتظر الاتصال...", false);
    return;
  }
  socket.send(JSON.stringify({ type, ...payload }));
}

function setStatus(text, ok) {
  connectionStatus.textContent = text;
  connectionStatus.classList.toggle("ok", ok);
}

function showScreen(name) {
  Object.values(screens).forEach((screen) => screen.classList.remove("active"));
  screens[name].classList.add("active");
}

function playerName() {
  const fallback = `لاعب ${Math.floor(Math.random() * 90) + 10}`;
  const clean = nameInput.value.trim() || fallback;
  localStorage.setItem("impostorName", clean);
  return clean;
}

function getDifficulty() {
  return document.querySelector("input[name='difficulty']:checked").value;
}

function handleMessage(message) {
  if (message.type === "hello") {
    state.clientId = message.clientId;
    return;
  }

  if (message.type === "error") {
    lobbyNotice.textContent = message.message;
    voteNotice.textContent = message.message;
    setStatus(message.message, false);
    return;
  }

  if (message.type === "role") {
    state.role = message;
    renderCard();
    return;
  }

  if (message.type === "room") {
    state.room = message.room;
    renderRoom();
  }
}

function renderRoom() {
  const room = state.room;
  if (!room) return;

  roomCodeLabel.textContent = room.code;
  hostSettings.hidden = !room.isHost || room.phase !== "lobby";
  startGameBtn.hidden = !room.isHost || room.phase !== "lobby";
  revealAnswerBtn.hidden = !room.isHost || room.phase !== "play";
  newRoundBtn.hidden = !room.isHost || room.phase !== "play";
  resultNewRoundBtn.hidden = !room.isHost;

  if (room.phase === "lobby") {
    showScreen("lobby");
    renderPlayers(playerList, room.players, room.hostId);
    lobbyNotice.textContent = room.players.length < 3 ? "نحتاج 3 لاعبين على الأقل." : "جاهزون؟ المضيف يضغط ابدأ.";
    startGameBtn.disabled = room.players.length < 3;
    categorySelect.value = room.settings.category;
    document.querySelector(`input[name="difficulty"][value="${room.settings.difficulty}"]`).checked = true;
  }

  if (room.phase === "reveal") {
    renderCard();
  }

  if (room.phase === "play") {
    showScreen("play");
    renderVotes(room);
    voteNotice.textContent = `${room.voteCount} من ${room.players.length} صوّتوا`;
  }

  if (room.phase === "result") {
    showScreen("result");
    renderResult(room);
  }
}

function renderPlayers(container, players, hostId) {
  container.innerHTML = "";
  players.forEach((player) => {
    const row = document.createElement("div");
    row.className = "player-row";
    const name = document.createElement("span");
    name.textContent = player.name;
    const meta = document.createElement("small");
    const tags = [];
    if (player.id === hostId) tags.push("المضيف");
    if (player.ready) tags.push("جاهز");
    if (!player.online) tags.push("خرج");
    meta.textContent = tags.join(" • ");
    row.append(name, meta);
    container.append(row);
  });
}

function renderCard() {
  if (!state.role || !state.room) return;
  showScreen("card");
  secretCard.classList.remove("revealed");
  readyBtn.disabled = true;
  state.readySent = state.room.players.find((player) => player.id === state.clientId)?.ready || false;
  readyBtn.textContent = state.readySent ? "تم تسجيل الجاهزية" : "أنا جاهز";
  readyNotice.textContent = `${state.room.readyCount || 0} من ${state.room.players.length} جاهزون`;
  roleLabel.textContent = state.role.isImpostor ? "أنت الدخيل" : "كلمتك";
  secretWord.textContent = state.role.isImpostor ? "دخيل" : state.role.word;
  hintLabel.textContent = state.role.isImpostor ? "راقب إجاباتهم وحاول تخمين الكلمة" : `الفئة: ${state.role.category}`;
}

function revealCard() {
  if (!state.role) return;
  secretCard.classList.add("revealed");
  readyBtn.disabled = state.readySent;
}

function renderVotes(room) {
  voteGrid.innerHTML = "";
  room.players.forEach((player) => {
    const button = document.createElement("button");
    button.className = "vote-button";
    button.type = "button";
    button.textContent = player.name;
    button.disabled = player.id === state.clientId;
    button.classList.toggle("selected", state.selectedVote === player.id);
    button.addEventListener("click", () => {
      state.selectedVote = player.id;
      send("vote", { targetId: player.id });
      renderVotes(room);
    });
    voteGrid.append(button);
  });
}

function renderResult(room) {
  const answer = room.answer;
  answerText.textContent = `الدخيل هو ${answer.impostorName}. الكلمة كانت: ${answer.word}.`;
  resultList.innerHTML = "";
  room.players.forEach((player) => {
    const row = document.createElement("div");
    row.className = "player-row";
    const name = document.createElement("span");
    name.textContent = player.name;
    const meta = document.createElement("small");
    const votes = answer.votes[player.id] || 0;
    meta.textContent = `${votes} صوت`;
    row.append(name, meta);
    resultList.append(row);
  });
}

function updateSettings() {
  send("settings", {
    category: categorySelect.value,
    difficulty: getDifficulty()
  });
}

function formatTime(value) {
  const minutes = String(Math.floor(value / 60)).padStart(2, "0");
  const seconds = String(value % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function resetTimer() {
  clearInterval(timerId);
  timerId = null;
  secondsLeft = 180;
  timerText.textContent = formatTime(secondsLeft);
  timerToggle.setAttribute("aria-label", "تشغيل المؤقت");
  timerToggle.setAttribute("title", "تشغيل المؤقت");
  timerToggle.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>`;
}

function toggleTimer() {
  if (timerId) {
    resetTimer();
    return;
  }

  timerToggle.setAttribute("aria-label", "إيقاف المؤقت");
  timerToggle.setAttribute("title", "إيقاف المؤقت");
  timerToggle.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>`;
  timerId = setInterval(() => {
    secondsLeft = Math.max(0, secondsLeft - 1);
    timerText.textContent = formatTime(secondsLeft);
    if (secondsLeft === 0) resetTimer();
  }, 1000);
}

createRoomBtn.addEventListener("click", () => send("create", { name: playerName() }));
joinRoomBtn.addEventListener("click", () => send("join", { name: playerName(), code: roomCodeInput.value.trim().toUpperCase() }));
startGameBtn.addEventListener("click", () => send("start"));
copyLinkBtn.addEventListener("click", async () => {
  const url = `${window.location.origin}${window.location.pathname}?room=${state.room.code}`;
  await navigator.clipboard.writeText(url);
  lobbyNotice.textContent = "تم نسخ رابط الغرفة.";
});
categorySelect.addEventListener("change", updateSettings);
document.querySelectorAll("input[name='difficulty']").forEach((input) => input.addEventListener("change", updateSettings));
cardBack.addEventListener("click", revealCard);
cardBack.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") revealCard();
});
readyBtn.addEventListener("click", () => {
  state.readySent = true;
  readyBtn.disabled = true;
  readyBtn.textContent = "تم تسجيل الجاهزية";
  send("ready");
});
timerToggle.addEventListener("click", toggleTimer);
revealAnswerBtn.addEventListener("click", () => send("reveal_answer"));
newRoundBtn.addEventListener("click", () => {
  resetTimer();
  state.role = null;
  state.selectedVote = "";
  send("new_round");
});
resultNewRoundBtn.addEventListener("click", () => {
  state.role = null;
  state.selectedVote = "";
  send("new_round");
});
