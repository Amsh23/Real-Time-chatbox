(() => {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const config = window.MIKUVERSE_CONFIG || {};
  const hasSupabase = Boolean(config.supabaseUrl && config.supabaseAnonKey && window.supabase);
  const supabase = hasSupabase ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey) : null;
  const rooms = {
    midnight: "Midnight Anime Club",
    teto: "Teto's Chaos Zone",
    opening: "Opening Theme Party"
  };
  let activeRoom = "midnight";
  let username = localStorage.getItem("mikuverse:name") || "MikuFan";
  let channel = null;
  let onlineUsers = new Set();
  let videoElement = null;
  let toastTimer;
  const localKey = (room) => "mikuverse:messages:" + room;
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const timeLabel = (date) => new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  function toast(message) {
    let node = $(".toast");
    if (!node) {
      node = document.createElement("div");
      node.className = "toast";
      document.body.appendChild(node);
    }
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 2300);
  }

  function setConnection(connected) {
    $("#connectionText").textContent = connected ? "Live connected" : "Local mode";
    $(".connection").classList.toggle("offline", !connected);
    $("#connectionDot").style.background = connected ? "#65dca9" : "#ffbf69";
  }

  function loadLocalMessages() {
    try { return JSON.parse(localStorage.getItem(localKey(activeRoom)) || "[]"); }
    catch { return []; }
  }

  function saveLocalMessage(message) {
    const messages = loadLocalMessages();
    messages.push(message);
    localStorage.setItem(localKey(activeRoom), JSON.stringify(messages.slice(-150)));
  }

  function renderMessage(message) {
    const node = document.createElement("div");
    const own = message.nickname === username;
    if (message.kind === "sticker") {
      node.className = "sticker-message";
      const imageStickers = ["https://piapro.net/intl/images/official_cos_miku.jpg", "https://kasaneteto.jp/assets/download/illust-logo/official_illust_teto_new.png"];
      if (imageStickers.includes(message.content)) {
        node.innerHTML = '<img class="sticker-image" src="' + message.content + '" alt="Character sticker" loading="lazy"><span class="sticker-caption">' + escapeHtml(message.nickname) + ' sent a sticker</span>';
      } else {
        node.innerHTML = '<span>' + escapeHtml(message.content) + '</span><span class="sticker-caption">' + escapeHtml(message.nickname) + ' sent a sticker</span>';
      }
    } else {
      const initial = escapeHtml((message.nickname || "?").slice(0, 1).toUpperCase());
      node.className = "message" + (own ? " own-message" : "");
      node.innerHTML = '<div class="message-avatar ' + (own ? "blue" : "mint") + '">' + initial + '</div><div><div class="message-meta"><b>' + escapeHtml(message.nickname || "Guest") + '</b><time>' + timeLabel(message.created_at || Date.now()) + '</time></div><div class="bubble">' + escapeHtml(message.content) + '</div></div>';
    }
    $("#messages").appendChild(node);
    $("#messages").scrollTop = $("#messages").scrollHeight;
  }

  function showHistory(messages) {
    $("#messages").innerHTML = '<div class="day-divider"><span>ROOM HISTORY</span></div>';
    messages.forEach(renderMessage);
  }

  async function loadHistory() {
    if (supabase) {
      const { data, error } = await supabase.from("messages").select("id,room_key,nickname,content,kind,created_at").eq("room_key", activeRoom).order("created_at", { ascending: true }).limit(100);
      if (!error && data) { showHistory(data); return; }
      console.warn("MikuVerse history:", error?.message);
    }
    showHistory(loadLocalMessages());
  }

  async function sendMessage(content, kind = "text") {
    const clean = String(content).trim();
    if (!clean) return;
    const message = { room_key: activeRoom, nickname: username, content: clean, kind, created_at: new Date().toISOString() };
    if (supabase) {
      const { error } = await supabase.from("messages").insert(message);
      if (error) {
        console.warn("MikuVerse send:", error.message);
        toast("Could not sync. Saved on this device.");
        saveLocalMessage(message);
        renderMessage(message);
      } else {
        renderMessage(message);
      }
    } else {
      saveLocalMessage(message);
      renderMessage(message);
    }
    if (kind === "text") $("#messageInput").value = "";
  }

  async function joinRoom(roomKey) {
    if (!rooms[roomKey]) {
      if (!supabase) { toast("Shared room links require the database."); return; }
      const result = await supabase.from("rooms").select("room_key,title").eq("room_key", roomKey).maybeSingle();
      if (!result.data) { toast("Room not found. Check the invite link."); return; }
      rooms[roomKey] = result.data.title;
      addRoomCard(roomKey, result.data.title);
    }
    activeRoom = roomKey;
    history.replaceState(null, "", "#room=" + encodeURIComponent(roomKey));
    const title = rooms[roomKey];
    $("#activeRoomTitle").textContent = title;
    $("#chatRoomLabel").textContent = "# " + title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    $("#stickerTray").hidden = true;
    if (channel && supabase) { await supabase.removeChannel(channel); channel = null; }
    await loadHistory();
    if (supabase) subscribeToRoom();
    else { setConnection(false); updateOnline(1); }
    toast("Joined " + title + " ♡");
  }

  function updateOnline(count) {
    const safeCount = Math.max(0, count);
    $("#watchingCount").textContent = String(safeCount);
    $("#onlineCount").textContent = String(count).padStart(2, "0");
  }

  function subscribeToRoom() {
    channel = supabase.channel("mikuverse-room-" + activeRoom, { config: { presence: { key: username + "-" + Math.random().toString(36).slice(2, 7) }, broadcast: { self: false } } });
    channel
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: "room_key=eq." + activeRoom }, (payload) => {
        const msg = payload.new;
        if (msg.nickname === username) return;
        renderMessage(msg);
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        updateOnline(Object.keys(state).length);
      })
      .on("broadcast", { event: "watch" }, ({ payload }) => applyRemoteWatch(payload))
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          setConnection(true);
          await channel.track({ nickname: username, joined_at: new Date().toISOString() });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnection(false);
        }
      });
  }

  function broadcastWatch(action, currentTime) {
    if (!channel) return;
    channel.send({ type: "broadcast", event: "watch", payload: { action, currentTime, sender: username } });
  }

  function applyRemoteWatch(payload) {
    if (!videoElement || !payload || payload.sender === username) return;
    if (Number.isFinite(payload.currentTime)) {
      try { videoElement.currentTime = payload.currentTime; } catch { /* metadata may not be ready yet */ }
    }
    if (payload.action === "play") videoElement.play().catch(() => {});
    if (payload.action === "pause") videoElement.pause();
    $("#playState").textContent = payload.action === "play" ? "● LIVE" : "● PAUSED";
  }

  function clearVideo() {
    if (videoElement) { videoElement.pause(); videoElement.remove(); videoElement = null; }
  }

  function loadVideo() {
    const url = $("#videoUrl").value.trim();
    if (!url) { toast("Paste a video link first"); return; }
    let parsed;
    try { parsed = new URL(url); } catch { toast("That doesn't look like a valid URL"); return; }
    if (!["http:", "https:"].includes(parsed.protocol)) { toast("Only http and https links are supported"); return; }
    clearVideo();
    const youtubeId = parsed.hostname.includes("youtu.be") ? parsed.pathname.slice(1) : parsed.hostname.includes("youtube.com") ? parsed.searchParams.get("v") : null;
    if (youtubeId) {
      const frame = document.createElement("iframe");
      frame.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(youtubeId) + "?enablejsapi=1";
      frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      frame.allowFullscreen = true;
      frame.title = "Shared YouTube video";
      $("#videoFrame").appendChild(frame);
      toast("YouTube loaded. Playback sync depends on the platform player.");
    } else {
      const video = document.createElement("video");
      video.src = url;
      video.controls = true;
      video.playsInline = true;
      video.addEventListener("play", () => { $("#playState").textContent = "● LIVE"; broadcastWatch("play", video.currentTime); });
      video.addEventListener("pause", () => { $("#playState").textContent = "● PAUSED"; broadcastWatch("pause", video.currentTime); });
      video.addEventListener("seeked", () => broadcastWatch(video.paused ? "pause" : "play", video.currentTime));
      video.addEventListener("timeupdate", () => { $("#videoTime").textContent = timeLabel(video.currentTime * 1000).replace(/^0?(d+):/, "$1:"); });
      $("#videoFrame").appendChild(video);
      videoElement = video;
      toast("Video loaded. Press play when you're ready.");
    }
    $("#videoFrame .video-placeholder")?.remove();
  }

  function addRoomCard(key, title) {
    const card = document.createElement("article");
    card.className = "room-card";
    card.innerHTML = '<div class="room-art art-violet"><span class="art-kicker">COMMUNITY ROOM</span><div class="art-sigil">♡</div><div class="art-lines"></div><span class="art-bottom">YOUR LITTLE HIDEOUT</span></div><div class="room-info"><div><h3>' + escapeHtml(title) + '</h3><p><span class="live-dot"></span> <b>just created</b> · come say hi</p></div><button class="join-room" data-join="' + escapeHtml(key) + '">Join room <span>→</span></button></div>';
    $("#roomGrid").prepend(card);
    card.querySelector("[data-join]").addEventListener("click", () => joinRoom(key));
  }

  $("#chatForm").addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage($("#messageInput").value, "text");
  });
  $("#stickerToggle").addEventListener("click", () => { $("#stickerTray").hidden = !$("#stickerTray").hidden; });
  $("#stickerTray").addEventListener("click", (event) => {
    const button = event.target.closest("[data-sticker]");
    if (button) { sendMessage(button.dataset.sticker, "sticker"); $("#stickerTray").hidden = true; }
  });
  document.querySelectorAll("[data-join]").forEach((button) => button.addEventListener("click", () => joinRoom(button.dataset.join)));
  $("#quickJoin").addEventListener("click", () => $("#chat").scrollIntoView({ behavior: "smooth" }));
  $("#bannerJoin").addEventListener("click", () => $("#chat").scrollIntoView({ behavior: "smooth" }));
  $("#createRoom").addEventListener("click", () => $("#roomDialog").showModal());
  async function createRoom(title) {
    const clean = title.trim().slice(0, 48);
    if (!clean) return;
    if (!supabase) { toast("Set up Supabase before creating shared rooms."); return; }
    const key = "room-" + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "").slice(0, 12) : Date.now().toString(36));
    const { data, error } = await supabase.from("rooms").insert({ room_key: key, title: clean, created_by: username }).select("room_key,title").single();
    if (error) { toast("Room creation failed: " + error.message); return; }
    rooms[data.room_key] = data.title;
    $("#roomDialog").close();
    $("#roomInput").value = "";
    addRoomCard(data.room_key, data.title);
    await joinRoom(data.room_key);
  }
  async function createRoom(title) {
    const clean = title.trim().slice(0, 48);
    if (!clean) return;
    if (!supabase) { toast("Set up Supabase before creating shared rooms."); return; }
    const key = "room-" + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "").slice(0, 12) : Date.now().toString(36));
    const { data, error } = await supabase.from("rooms").insert({ room_key: key, title: clean, created_by: username }).select("room_key,title").single();
    if (error) { toast("Room creation failed: " + error.message); return; }
    rooms[data.room_key] = data.title;
    $("#roomDialog").close(); $("#roomInput").value = "";
    addRoomCard(data.room_key, data.title);
    await joinRoom(data.room_key);
  }
  $("#roomForm").addEventListener("submit", event => { event.preventDefault(); createRoom($("#roomInput").value); });
  $("#profileButton").addEventListener("click", () => {
    $("#nameInput").value = username;
    $("#nameDialog").showModal();
  });
  $("#nameForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    username = $("#nameInput").value.trim().slice(0, 24) || "MikuFan";
    localStorage.setItem("mikuverse:name", username);
    $("#profileName").textContent = username;
  setConnection(false);
  async function boot() {
    if (supabase) {
      const { data, error } = await supabase.from("rooms").select("room_key,title").order("created_at", { ascending: true });
      if (!error && data) {
        data.forEach(room => { rooms[room.room_key] = room.title; });
        Object.entries(rooms).forEach(([key, title]) => {
          if (!document.querySelector('[data-join="' + key + '"]')) addRoomCard(key, title);
        });
      } else if (error) { toast("Run the updated Supabase SQL to enable shared rooms."); console.warn(error); }
    }
    const linkedRoom = new URLSearchParams(location.hash.slice(1)).get("room");
    await joinRoom(linkedRoom || "midnight");
  }
  window.addEventListener("hashchange", () => {
    const key = new URLSearchParams(location.hash.slice(1)).get("room");
    if (key && key !== activeRoom) joinRoom(key);
  });
  boot();
  if (!localStorage.getItem("mikuverse:welcomed")) {
    localStorage.setItem("mikuverse:welcomed", "1");
    setTimeout(() => toast("Welcome to MikuVerse! Find your vibe ♡"), 650);
  }
})();