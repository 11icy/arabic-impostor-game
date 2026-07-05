const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");

const PORT = Number(process.env.PORT || 4173);
const PUBLIC_DIR = __dirname;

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

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

const clients = new Map();
const rooms = new Map();

const server = http.createServer((req, res) => {
  const safeUrl = new URL(req.url, `http://${req.headers.host}`);

  if (safeUrl.pathname === "/healthz") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("ok");
    return;
  }

  const requested = safeUrl.pathname === "/" ? "/index.html" : safeUrl.pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requested));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    res.writeHead(200, {
      "Content-Type": MIME_TYPES[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(data);
  });
});

server.on("upgrade", (req, socket) => {
  const key = req.headers["sec-websocket-key"];
  if (!key) {
    socket.destroy();
    return;
  }

  const accept = crypto
    .createHash("sha1")
    .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
    .digest("base64");

  socket.write([
    "HTTP/1.1 101 Switching Protocols",
    "Upgrade: websocket",
    "Connection: Upgrade",
    `Sec-WebSocket-Accept: ${accept}`,
    "",
    ""
  ].join("\r\n"));

  const client = {
    id: crypto.randomUUID(),
    name: "",
    roomCode: "",
    socket,
    buffer: Buffer.alloc(0)
  };

  clients.set(client.id, client);
  send(client, "hello", { clientId: client.id });

  socket.on("data", (chunk) => receive(client, chunk));
  socket.on("close", () => removeClient(client));
  socket.on("error", () => removeClient(client));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Impostor game running at http://127.0.0.1:${PORT}/`);
});

function receive(client, chunk) {
  client.buffer = Buffer.concat([client.buffer, chunk]);

  while (client.buffer.length >= 2) {
    const first = client.buffer[0];
    const second = client.buffer[1];
    const opcode = first & 0x0f;
    const masked = (second & 0x80) !== 0;
    let length = second & 0x7f;
    let offset = 2;

    if (length === 126) {
      if (client.buffer.length < offset + 2) return;
      length = client.buffer.readUInt16BE(offset);
      offset += 2;
    } else if (length === 127) {
      closeSocket(client.socket);
      return;
    }

    if (!masked || client.buffer.length < offset + 4 + length) return;

    const mask = client.buffer.subarray(offset, offset + 4);
    offset += 4;
    const payload = client.buffer.subarray(offset, offset + length);
    client.buffer = client.buffer.subarray(offset + length);

    if (opcode === 8) {
      closeSocket(client.socket);
      return;
    }

    if (opcode !== 1) continue;

    const unmasked = Buffer.alloc(payload.length);
    for (let index = 0; index < payload.length; index += 1) {
      unmasked[index] = payload[index] ^ mask[index % 4];
    }

    try {
      handleMessage(client, JSON.parse(unmasked.toString("utf8")));
    } catch {
      sendError(client, "رسالة غير مفهومة.");
    }
  }
}

function handleMessage(client, message) {
  if (message.type === "create") {
    const room = createRoom();
    client.name = cleanName(message.name);
    client.roomCode = room.code;
    room.players.set(client.id, createPlayer(client));
    room.hostId = client.id;
    rooms.set(room.code, room);
    broadcast(room);
    return;
  }

  if (message.type === "join") {
    const code = String(message.code || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      sendError(client, "الغرفة غير موجودة.");
      return;
    }
    if (room.phase !== "lobby") {
      sendError(client, "الجولة بدأت بالفعل.");
      return;
    }
    client.name = cleanName(message.name);
    client.roomCode = room.code;
    room.players.set(client.id, createPlayer(client));
    broadcast(room);
    return;
  }

  const room = rooms.get(client.roomCode);
  if (!room || !room.players.has(client.id)) {
    sendError(client, "أنشئ غرفة أو ادخل غرفة أولا.");
    return;
  }

  if (message.type === "settings") {
    if (client.id !== room.hostId || room.phase !== "lobby") return;
    if (WORD_BANK[message.category]) room.settings.category = message.category;
    if (["easy", "medium", "hard"].includes(message.difficulty)) room.settings.difficulty = message.difficulty;
    broadcast(room);
    return;
  }

  if (message.type === "start") {
    if (client.id !== room.hostId) return;
    startRound(room, client);
    return;
  }

  if (message.type === "ready") {
    const player = room.players.get(client.id);
    player.ready = true;
    if ([...room.players.values()].every((item) => item.ready)) room.phase = "play";
    broadcast(room);
    return;
  }

  if (message.type === "vote") {
    const player = room.players.get(client.id);
    if (room.phase !== "play" || !room.players.has(message.targetId) || message.targetId === client.id) return;
    player.vote = message.targetId;
    broadcast(room);
    return;
  }

  if (message.type === "reveal_answer") {
    if (client.id !== room.hostId || room.phase !== "play") return;
    finishRound(room);
    return;
  }

  if (message.type === "new_round") {
    if (client.id !== room.hostId) return;
    room.phase = "lobby";
    room.word = "";
    room.impostorId = "";
    room.answer = null;
    for (const player of room.players.values()) {
      player.ready = false;
      player.vote = "";
    }
    broadcast(room);
  }
}

function createRoom() {
  let code = "";
  do {
    code = crypto.randomBytes(3).toString("hex").slice(0, 4).toUpperCase();
  } while (rooms.has(code));

  return {
    code,
    hostId: "",
    players: new Map(),
    phase: "lobby",
    settings: {
      category: "أكل وشرب",
      difficulty: "easy"
    },
    word: "",
    impostorId: "",
    answer: null
  };
}

function createPlayer(client) {
  return {
    id: client.id,
    name: client.name,
    ready: false,
    vote: "",
    online: true
  };
}

function cleanName(value) {
  return String(value || "لاعب").trim().slice(0, 18) || "لاعب";
}

function startRound(room, client) {
  if (room.players.size < 3) {
    sendError(client, "نحتاج 3 لاعبين على الأقل.");
    return;
  }

  const players = [...room.players.values()];
  const words = WORD_BANK[room.settings.category][room.settings.difficulty];
  room.word = sample(words);
  room.impostorId = sample(players).id;
  room.phase = "reveal";
  room.answer = null;

  for (const player of players) {
    player.ready = false;
    player.vote = "";
    const target = clients.get(player.id);
    if (!target) continue;
    send(target, "role", {
      isImpostor: player.id === room.impostorId,
      word: player.id === room.impostorId ? "" : room.word,
      category: room.settings.category
    });
  }

  broadcast(room);
}

function finishRound(room) {
  const votes = {};
  for (const player of room.players.values()) {
    if (player.vote) votes[player.vote] = (votes[player.vote] || 0) + 1;
  }

  room.phase = "result";
  room.answer = {
    word: room.word,
    impostorId: room.impostorId,
    impostorName: room.players.get(room.impostorId)?.name || "غير معروف",
    votes
  };

  broadcast(room);
}

function broadcast(room) {
  for (const player of room.players.values()) {
    const client = clients.get(player.id);
    if (client) send(client, "room", { room: publicRoom(room, player.id) });
  }
}

function publicRoom(room, clientId) {
  const players = [...room.players.values()].map((player) => ({
    id: player.id,
    name: player.name,
    ready: player.ready,
    online: player.online
  }));

  return {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    isHost: clientId === room.hostId,
    settings: room.settings,
    players,
    readyCount: players.filter((player) => player.ready).length,
    voteCount: [...room.players.values()].filter((player) => player.vote).length,
    answer: room.phase === "result" ? room.answer : null
  };
}

function removeClient(client) {
  clients.delete(client.id);
  const room = rooms.get(client.roomCode);
  if (!room) return;

  const player = room.players.get(client.id);
  if (player) player.online = false;

  if (client.id === room.hostId) {
    const nextHost = [...room.players.values()].find((item) => item.online);
    room.hostId = nextHost ? nextHost.id : "";
  }

  if (![...room.players.values()].some((item) => item.online)) {
    rooms.delete(room.code);
    return;
  }

  broadcast(room);
}

function send(client, type, payload = {}) {
  if (client.socket.destroyed) return;
  const body = Buffer.from(JSON.stringify({ type, ...payload }), "utf8");
  client.socket.write(frame(body));
}

function sendError(client, message) {
  send(client, "error", { message });
}

function frame(body) {
  if (body.length < 126) {
    return Buffer.concat([Buffer.from([0x81, body.length]), body]);
  }

  const header = Buffer.alloc(4);
  header[0] = 0x81;
  header[1] = 126;
  header.writeUInt16BE(body.length, 2);
  return Buffer.concat([header, body]);
}

function sample(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function closeSocket(socket) {
  if (!socket.destroyed) socket.end();
}
