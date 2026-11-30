(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const config = window.MIKUVERSE_CONFIG || {};
  const hasSupabase = Boolean(config.supabaseUrl && config.supabaseAnonKey && window.supabase);
  const db = hasSupabase ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey) : null;
  const rooms = {
    midnight: "Midnight Anime Club",
    teto: "Teto's Chaos Zone",
    opening: "Opening Theme Party"
  };
  const imageStickers = [
    "https://piapro.net/intl/images/official_cos_miku.jpg",
    "https://kasaneteto.jp/assets/download/illust-logo/official_illust_teto_new.png"
  ];
  let activeRoom = "midnight";
  let username = localStorage.getItem("mikuverse:name") || "MikuFan";
  let channel = null;
  let video = null;
  let videoSource = "";
  let applyingRemoteWatch = false;
  let toastTimer = null;
  const seen = new Set();

  function toast(message) {
    let node = $(".toast");
    if (!node) { node = document.createElement("div"); node.className = "toast"; document.body.append(node); }
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 2400);
  }
  function setConnection(connected) {
    $("#connectionText").textContent = connected ? "Live connected" : "Offline / local only";
    $(".connection").classList.toggle("offline", !connected);
    $("#connectionDot").style.background = connected ? "#65dca9" : "#ffbf69";
  }
  function roomLink(key) { return location.origin + location.pathname + "#room=" + encodeURIComponent(key); }
  async function copyRoomLink() {
    const link = roomLink(activeRoom);
    try { await navigator.clipboard.writeText(link); toast("Room invite link copied!"); }
    catch { prompt("Copy this room link:", link); }
  }
  function renderRoomCard(key, title) {
    let card = document.querySelector('[data-room="' + CSS.escape(key) + '"]');
    if (!card) {
      card = document.createElement("article");
      card.className = "room-card dynamic-room";
      card.dataset.room = key;
      card.innerHTML = '<div class="room-art art-violet"><span class="art-kicker">COMMUNITY ROOM</span><div class="art-sigil">♡</div><div class="art-lines"></div><span class="art-bottom">OPEN ROOM</span></div><div class="room-info"><div><h3></h3><p><span class="live-dot"></span> <b>—</b> here now</p></div><button class="join-room" data-join>Join room <span>→</span></button></div>';
      $("#roomGrid").append(card);
    }
    card.querySelector("h3").textContent = title;
    card.querySelector("[data-join]").dataset.join = key;
  }
  function renderMessage(message) {
    if (message.id && seen.has(String(message.id))) return;
    if (message.id) seen.add(String(message.id));
    const own = message.nickname === username;
    const node = document.createElement("div");
    if (message.kind === "sticker") {
      node.className = "sticker-message" + (imageStickers.includes(message.content) ? " image-sticker-message" : "");
      if (imageStickers.includes(message.content)) {
        const img = document.createElement("img");
        img.className = "sticker-image";
        img.src = message.content;
        img.alt = "Character sticker";
        img.loading = "lazy";
        node.append(img);
      } else {
        const sticker = document.createElement("span");
        sticker.textContent = message.content;
        node.append(sticker);
      }
      const caption = document.createElement("span");
      caption.className = "sticker-caption";
      caption.textContent = (message.nickname || "Guest") + " · sticker";
      node.append(caption);
    } else {
      node.className = "message" + (own ? " own-message" : "");
      const avatar = document.createElement("div");
      avatar.className = "message-avatar " + (own ? "blue" : "mint");
      avatar.textContent = (message.nickname || "?").slice(0, 1).toUpperCase();
      const body = document.createElement("div");
      const meta = document.createElement("div");
      meta.className = "message-meta";
      const name = document.createElement("b");
      name.textContent = message.nickname || "Guest";
      const time = document.createElement("time");
      time.textContent = new Date(message.created_at || Date.now()).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
      meta.append(name, time);
      const bubble = document.createElement("div");
      bubble.className = "bubble";
      bubble.textContent = message.content;
      body.append(meta, bubble);
      node.append(avatar, body);
    }
    $("#messages .empty-chat")?.remove();
    $("#messages").append(node);
    $("#messages").scrollTop = $("#messages").scrollHeight;
  }
  function showEmptyChat() {
    seen.clear();
    $("#messages").innerHTML = '<div class="day-divider"><span>ROOM CHAT</span></div><div class="empty-chat"><span>✦</span><b>Your room, your moment.</b><small>Be the first to say hello.</small></div>';
  }
  async function loadHistory() {
    showEmptyChat();
    if (!db) {
      let messages = [];
      try { messages = JSON.parse(localStorage.getItem("mikuverse:messages:" + activeRoom) || "[]"); } catch {}
      messages.forEach(renderMessage);
      return;
    }
    const { data, error } = await db.from("messages").select("id,room_key,nickname,content,kind,created_at").eq("room_key", activeRoom).order("created_at", {ascending:true}).limit(100);
    if (error) { toast("Chat database needs setup. Run supabase-schema.sql."); console.warn(error); return; }
    (data || []).forEach(renderMessage);
  }
  async function sendMessage(content, kind) {
    const clean = String(content || "").trim();
    if (!clean) return;
    if (kind === "sticker" && clean.length > 800) return;
    if (!db) {
      const msg = {nickname:username,content:clean,kind,created_at:new Date().toISOString()};
      const key = "mikuverse:messages:" + activeRoom;
      let list = [];
      try { list = JSON.parse(localStorage.getItem(key) || "[]"); } catch {}
      list.push(msg);
      localStorage.setItem(key, JSON.stringify(list.slice(-100)));
      renderMessage(msg);
      toast("Offline mode: saved only on this device.");
    } else {
      const {data,error} = await db.from("messages").insert({room_key:activeRoom,nickname:username,content:clean,kind}).select().single();
      if (error) { toast("Message not sent: " + error.message); return; }
      renderMessage(data);
    }
    if (kind === "text") $("#messageInput").value = "";
  }
  function updatePresence() {
    if (!channel) return;
    const state = channel.presenceState();
    const people = Object.values(state).flat();
    $("#watchingCount").textContent = String(people.length);
    $("#onlineCount").textContent = String(people.length).padStart(2, "0");
    const avatars = $("#watchAvatars");
    avatars.innerHTML = "";
    people.slice(0, 5).forEach((person, i) => {
      const avatar = document.createElement("b");
      avatar.textContent = (person.nickname || "?").slice(0,1).toUpperCase();
      avatar.title = person.nickname || "Guest";
      if (i % 2) avatar.style.background = "#f38bb5";
      avatars.append(avatar);
    });
    const count = document.querySelector('[data-room-count="' + CSS.escape(activeRoom) + '"]');
    if (count) count.textContent = String(people.length) + " here";
  }
  async function subscribeRoom() {
    if (channel && db) { await db.removeChannel(channel); channel = null; }
    if (!db) { setConnection(false); $("#watchingCount").textContent = "1"; $("#onlineCount").textContent = "00"; return; }
    channel = db.channel("mikuverse-room-" + activeRoom, {config:{presence:{key:crypto.randomUUID ? crypto.randomUUID() : username + "-" + Date.now()},broadcast:{self:false}}});
    channel
      .on("postgres_changes", {event:"INSERT",schema:"public",table:"messages",filter:"room_key=eq." + activeRoom}, payload => renderMessage(payload.new))
      .on("presence", {event:"sync"}, updatePresence)
      .on("broadcast", {event:"watch"}, ({payload}) => applyRemoteWatch(payload))
      .subscribe(async status => {
        if (status === "SUBSCRIBED") {
          setConnection(true);
          await channel.track({nickname:username,joined_at:new Date().toISOString()});
          updatePresence();
          await restoreWatchState();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") setConnection(false);
      });
  }
  async function joinRoom(key) {
    if (!rooms[key]) {
      if (!db) { toast("Shared room links require the database."); return; }
      const {data,error} = await db.from("rooms").select("room_key,title").eq("room_key",key).maybeSingle();
      if (error || !data) { toast("Room not found. Check the invite link."); return; }
      rooms[key] = data.title;
      renderRoomCard(key,data.title);
    }
    activeRoom = key;
    history.replaceState(null,"","#room=" + encodeURIComponent(key));
    const title = rooms[key];
    $("#activeRoomTitle").textContent = title;
    $("#chatRoomLabel").textContent = "# " + title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
    $("#stickerTray").hidden = true;
    await loadHistory();
    await subscribeRoom();
    toast("Joined " + title + " ♡");
  }
  async function loadRoomDirectory() {
    if (db) {
      const {data,error} = await db.from("rooms").select("room_key,title").order("created_at",{ascending:true});
      if (error) { console.warn(error); toast("Run the updated Supabase SQL to enable shared rooms."); }
      else (data || []).forEach(room => { rooms[room.room_key] = room.title; });
    }
    Object.entries(rooms).forEach(([key,title]) => renderRoomCard(key,title));
    const fromHash = new URLSearchParams(location.hash.slice(1)).get("room");
    await joinRoom(fromHash || "midnight");
  }
  async function createRoom(title) {
    const clean = String(title || "").trim().slice(0,48);
    if (!clean) return;
    if (!db) { toast("Shared room creation needs Supabase setup."); return; }
    const key = "room-" + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g,"").slice(0,12) : Date.now().toString(36));
    const {data,error} = await db.from("rooms").insert({room_key:key,title:clean,created_by:username}).select("room_key,title").single();
    if (error) { toast("Room creation failed: " + error.message); return; }
    rooms[data.room_key] = data.title;
    renderRoomCard(data.room_key,data.title);
    $("#roomDialog").close();
    $("#roomInput").value = "";
    await joinRoom(data.room_key);
    await copyRoomLink();
  }
  function clearVideo() {
    if (video) { video.pause(); video.remove(); video = null; }
    $("#videoFrame iframe")?.remove();
  }
  async function persistWatchState(action) {
    if (!db || !video || !videoSource) return;
    const state = {room_key:activeRoom,source_url:videoSource,source_type:"direct",is_playing:!video.paused,playback_time:Number(video.currentTime||0),updated_by:username};
    const {error}=await db.from("watch_state").upsert(state,{onConflict:"room_key"});
    if(error) console.warn("Watch state was not saved:",error.message);
    if(channel) channel.send({type:"broadcast",event:"watch",payload:{...state,action,sender:username}});
  }
  async function applyRemoteWatch(payload) {
    if (!payload || payload.sender === username) return;
    if (payload.source_url && payload.source_url !== videoSource) {
      loadVideo(payload.source_url,false);
      if (!video) return;
    }
    if (!video) return;
    if (Number.isFinite(Number(payload.playback_time)) && Math.abs(video.currentTime-Number(payload.playback_time))>1.25) {
      try { video.currentTime=Number(payload.playback_time); } catch {}
    }
    applyingRemoteWatch=true;
    if (payload.action==="play" || payload.is_playing===true) video.play().catch(()=>{}).finally(()=>{applyingRemoteWatch=false;});
    else if (payload.action==="pause" || payload.is_playing===false) { video.pause(); applyingRemoteWatch=false; }
    else applyingRemoteWatch=false;
  }
  function loadVideo(source, announce=true) {
    const raw=String(source || $("#videoUrl").value || "").trim();
    let url;
    try { url=new URL(raw); } catch { toast("Enter a valid video URL."); return; }
    if (!["http:","https:"].includes(url.protocol)) { toast("Only HTTP and HTTPS links are supported."); return; }
    const youtubeId=url.hostname==="youtu.be"?url.pathname.slice(1):url.hostname.endsWith("youtube.com")?url.searchParams.get("v"):null;
    if (youtubeId) {
      toast("YouTube embeds can load, but their native playback controls cannot yet be synchronized.");
      const frame=document.createElement("iframe");
      frame.src="https://www.youtube-nocookie.com/embed/"+encodeURIComponent(youtubeId);
      frame.allow="accelerometer; autoplay; encrypted-media; picture-in-picture";
      frame.allowFullscreen=true;
      frame.title="Shared YouTube video";
      clearVideo();
      $("#videoFrame").append(frame);
      videoSource=url.href;
      $("#videoUrl").value=url.href;
      $("#videoFrame .video-placeholder")?.remove();
      return;
    }
    clearVideo();
    const v=document.createElement("video");
    v.src=url.href; v.controls=true; v.playsInline=true; v.preload="metadata";
    v.addEventListener("play",()=>{ $("#playState").textContent="● PLAYING"; if(announce && !applyingRemoteWatch) persistWatchState("play"); });
    v.addEventListener("pause",()=>{ $("#playState").textContent="● PAUSED"; if(announce && !applyingRemoteWatch) persistWatchState("pause"); });
    v.addEventListener("seeked",()=>{ if(announce && !applyingRemoteWatch) persistWatchState("seek"); });
    v.addEventListener("timeupdate",()=>{$("#videoTime").textContent=new Date(v.currentTime*1000).toISOString().slice(14,19)});
    $("#videoFrame").append(v);
    video=v; videoSource=url.href; $("#videoUrl").value=url.href;
    $("#videoFrame .video-placeholder")?.remove();
    if(announce) persistWatchState("load");
    toast("Video loaded for this room.");
  }
  async function restoreWatchState() {
    if(!db) return;
    const {data,error}=await db.from("watch_state").select("*").eq("room_key",activeRoom).maybeSingle();
    if(error) { console.warn("Watch state unavailable:",error.message); return; }
    if(!data || !data.source_url) return;
    loadVideo(data.source_url,false);
    if(video) {
      const restore=()=> {
        try { video.currentTime=Number(data.playback_time||0); } catch {}
        if(data.is_playing) video.play().catch(()=>{});
      };
      if(video.readyState>=1) restore(); else video.addEventListener("loadedmetadata",restore,{once:true});
    }
  }

  $("#chatForm").addEventListener("submit",event=>{event.preventDefault();sendMessage($("#messageInput").value,"text");});
  $("#stickerToggle").addEventListener("click",()=>{$("#stickerTray").hidden=!$("#stickerTray").hidden;});
  $("#stickerTray").addEventListener("click",event=>{const b=event.target.closest("[data-sticker]");if(b){sendMessage(b.dataset.sticker,"sticker");$("#stickerTray").hidden=true;}});
  $("#roomGrid").addEventListener("click",event=>{const b=event.target.closest("[data-join]");if(b)joinRoom(b.dataset.join);});
  $("#createRoom").addEventListener("click",()=>$("#roomDialog").showModal());
  $("#roomForm").addEventListener("submit",event=>{event.preventDefault();createRoom($("#roomInput").value);});
  $("#quickJoin").addEventListener("click",()=>$("#chat").scrollIntoView({behavior:"smooth"}));
  $("#bannerJoin").addEventListener("click",()=>$("#chat").scrollIntoView({behavior:"smooth"}));
  $("#profileButton").addEventListener("click",()=>{$("#nameInput").value=username;$("#nameDialog").showModal();});
  $("#nameForm").addEventListener("submit",async event=>{
    event.preventDefault();
    username=$("#nameInput").value.trim().slice(0,24)||"MikuFan";
    localStorage.setItem("mikuverse:name",username);
    $("#profileName").textContent=username;
    $("#nameDialog").close();
    await subscribeRoom();
    toast("Name updated.");
  });
  $("#loadVideo").addEventListener("click",()=>loadVideo());
  $("#videoUrl").addEventListener("keydown",event=>{if(event.key==="Enter")loadVideo();});
  $("#playToggle").addEventListener("click",()=>{if(!video){toast("Load a direct MP4/WebM video first.");return;}video.paused?video.play().catch(()=>toast("Playback was blocked.")):video.pause();});
  $("#fullscreenButton").addEventListener("click",()=>$("#videoFrame").requestFullscreen?.().catch(()=>{}));
  $("#copyInvite").addEventListener("click",copyRoomLink);
  $("#copyRoomLink")?.addEventListener("click",copyRoomLink);
  window.addEventListener("hashchange",()=>{const key=new URLSearchParams(location.hash.slice(1)).get("room");if(key&&key!==activeRoom)joinRoom(key);});
  $("#profileName").textContent=username;
  setConnection(false);
  loadRoomDirectory();
})();