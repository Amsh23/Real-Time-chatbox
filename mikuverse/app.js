(() => {
  "use strict";
  const $ = (s, root=document) => root.querySelector(s);
  const config = window.MIKUVERSE_CONFIG || {};
  const db = config.supabaseUrl && config.supabaseAnonKey && window.supabase
    ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
        realtime: { params: { eventsPerSecond: 10 } }
      }) : null;

  const uidKey = "mikuverse:device-id";
  let deviceId = localStorage.getItem(uidKey);
  if (!deviceId) {
    deviceId = crypto.randomUUID ? crypto.randomUUID() : "device-" + Date.now() + Math.random().toString(36).slice(2);
    localStorage.setItem(uidKey, deviceId);
  }
  let username = localStorage.getItem("mikuverse:name") || "MikuFan";
  let activeRoom = "midnight";
  let roomTitle = "Midnight Anime Club";
  let roomData = null;
  let channel = null;
  let video = null;
  let hls = null;
  let videoSource = "";
  let isHost = false;
  let applyingRemote = false;
  let lastHeartbeat = 0;
  let unseen = 0;
  let toastTimer = 0;
  const seen = new Set();
  const reactions = new Map();
  const quickReactions = ["💙","💖","😂","✨","🔥","😭"];

  function toast(message) {
    let el = $(".toast");
    if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.append(el); }
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }
  function setConnection(ok) {
    $("#connectionText").textContent = ok ? "Live connected" : "Connecting / offline";
    $(".connection")?.classList.toggle("offline", !ok);
    if ($("#connectionDot")) $("#connectionDot").style.background = ok ? "#65dca9" : "#ffbf69";
  }
  function roomLink() { return location.origin + location.pathname + "#room=" + encodeURIComponent(activeRoom); }
  async function copyInvite() {
    try { await navigator.clipboard.writeText(roomLink()); toast("Invite link copied ♡"); }
    catch { prompt("Copy this room link:", roomLink()); }
  }
  function safeText(el, value) { el.textContent = value == null ? "" : String(value); }
  function isNearBottom(el) { return el.scrollHeight - el.scrollTop - el.clientHeight < 90; }
  function scrollChat(force=false) {
    const box = $("#messages");
    if (force || isNearBottom(box)) {
      box.scrollTop = box.scrollHeight;
      unseen = 0;
      updateNewMessages();
    } else {
      unseen++;
      updateNewMessages();
    }
  }
  function updateNewMessages() {
    const btn = $("#newMessages");
    if (!btn) return;
    btn.hidden = unseen === 0;
    btn.textContent = unseen ? unseen + " new message" + (unseen > 1 ? "s" : "") + " ↓" : "";
  }
  function renderMessage(m) {
    const id = m.id == null ? "local-" + m.created_at + "-" + m.nickname + "-" + m.content : String(m.id);
    if (seen.has(id)) return;
    seen.add(id);
    const box = $("#messages");
    const wasBottom = isNearBottom(box);
    $(".empty-chat", box)?.remove();
    const row = document.createElement("article");
    row.className = "message" + (m.nickname === username ? " own-message" : "");
    row.dataset.messageId = id;
    const avatar = document.createElement("span");
    avatar.className = "message-avatar " + (m.nickname === username ? "blue" : "mint");
    avatar.textContent = (m.nickname || "?").slice(0,1).toUpperCase();
    const body = document.createElement("div");
    body.className = "message-body";
    const meta = document.createElement("div");
    meta.className = "message-meta";
    const name = document.createElement("b"); name.textContent = m.nickname || "Guest";
    const time = document.createElement("time");
    time.textContent = new Date(m.created_at || Date.now()).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
    meta.append(name,time);
    const bubble = document.createElement("div");
    bubble.className = m.kind === "sticker" ? "bubble sticker-bubble" : "bubble";
    if (m.kind === "sticker" && /^https:/.test(m.content)) {
      const img = document.createElement("img"); img.src = m.content; img.alt = "Sticker"; img.loading = "lazy"; bubble.append(img);
    } else bubble.textContent = m.content;
    body.append(meta,bubble);
    if (m.kind !== "sticker") {
      const bar = document.createElement("div"); bar.className = "reaction-row"; bar.dataset.reactionFor = id;
      quickReactions.forEach(emoji => {
        const b = document.createElement("button"); b.type = "button"; b.className = "reaction-chip";
        b.dataset.react = emoji; b.dataset.messageId = id; b.textContent = emoji; bar.append(b);
      });
      body.append(bar);
    }
    row.append(avatar,body); box.append(row);
    if (wasBottom) { box.scrollTop = box.scrollHeight; unseen = 0; updateNewMessages(); }
    else { unseen++; updateNewMessages(); }
  }
  async function loadHistory() {
    const box = $("#messages"); box.innerHTML = '<div class="day-divider"><span>ROOM CHAT</span></div><div class="empty-chat"><span>✦</span><b>Welcome to the room</b><small>Say hi to everyone ♡</small></div>';
    seen.clear(); unseen = 0; updateNewMessages();
    if (!db) { toast("Supabase connection is required for shared chat."); return; }
    const {data,error} = await db.from("messages").select("id,nickname,content,kind,created_at")
      .eq("room_key",activeRoom).order("created_at",{ascending:true}).limit(150);
    if (error) { console.error(error); toast("Could not load chat. Check Supabase SQL setup."); return; }
    (data || []).forEach(renderMessage);
    box.scrollTop = box.scrollHeight; unseen = 0; updateNewMessages();
  }
  async function sendMessage(content,kind="text") {
    const clean = String(content || "").trim();
    if (!clean || clean.length > 800 || !db) return;
    const {data,error} = await db.from("messages").insert({
      room_key:activeRoom,nickname:username,content:clean,kind
    }).select("id,nickname,content,kind,created_at").single();
    if (error) { console.error(error); toast("Message failed: " + error.message); return; }
    renderMessage(data);
    if (kind === "text") $("#messageInput").value = "";
  }
  function applyReaction(payload,broadcast) {
    if (!payload || !payload.messageId || !quickReactions.includes(payload.emoji)) return;
    const key=payload.messageId+":"+payload.emoji;
    const count=(reactions.get(key)||0)+1; reactions.set(key,count);
    const row=document.querySelector('[data-reaction-for="'+CSS.escape(String(payload.messageId))+'"]');
    const button=row?.querySelector('[data-react="'+payload.emoji+'"]');
    if (button) { button.textContent=payload.emoji+" "+count; button.classList.add("reacted"); }
    if (broadcast && channel) channel.send({type:"broadcast",event:"reaction",payload});
  }
  function updatePresence() {
    if (!channel) return;
    const people = Object.values(channel.presenceState()).flat();
    safeText($("#watchingCount"),people.length);
    safeText($("#onlineCount"),String(people.length).padStart(2,"0"));
    const list = $("#memberList"); list.innerHTML = "";
    people.forEach(p => {
      const item = document.createElement("span"); item.className = "member-chip";
      const dot = document.createElement("i"); const name = document.createElement("b");
      name.textContent = p.nickname || "Guest"; item.append(dot,name); list.append(item);
    });
  }
  function renderHostUI() {
    const controls = $("#hostControls");
    if (controls) controls.hidden = !isHost;
    const badge = $("#hostBadge");
    if (badge) { badge.hidden = !isHost; }
    const guest = $("#guestNotice");
    if (guest) guest.hidden = isHost;
    if (video) video.controls = isHost;
    $("#videoUrl").disabled = !isHost;
    $("#loadVideo").disabled = !isHost;
    $("#playlistInput") && ($("#playlistInput").disabled = !isHost);
    $("#addToPlaylist") && ($("#addToPlaylist").disabled = !isHost);
    renderPlaylist();
  }
  function renderPlaylist() {
    const list = $("#playlist"); if (!list) return;
    list.innerHTML = "";
    const items = Array.isArray(roomData?.playlist) ? roomData.playlist : [];
    items.forEach((item,index) => {
      const li = document.createElement("li");
      const label = document.createElement("button"); label.type = "button"; label.className = "playlist-item";
      label.textContent = (index+1) + ". " + (item.title || "Video " + (index+1));
      label.disabled = !isHost;
      label.addEventListener("click",() => hostLoadVideo(item.url));
      li.append(label);
      if (isHost) {
        const remove = document.createElement("button"); remove.type="button"; remove.className="playlist-remove"; remove.textContent="×";
        remove.addEventListener("click",() => removePlaylistItem(index)); li.append(remove);
      }
      list.append(li);
    });
    if (!items.length) list.innerHTML = '<li class="playlist-empty">Playlist is empty — add a direct video link.</li>';
  }
  async function addPlaylistItem() {
    if (!isHost || !db) return;
    const url = normalizeUrl($("#playlistInput").value);
    if (!url) return;
    const items = Array.isArray(roomData.playlist) ? [...roomData.playlist] : [];
    items.push({url,title:$("#playlistTitle").value.trim() || "Episode " + (items.length+1)});
    const {data,error} = await db.from("rooms").update({playlist:items}).eq("room_key",activeRoom).select("room_key,title,host_id,playlist").single();
    if (error) { toast("Playlist SQL migration may be missing."); console.error(error); return; }
    roomData = data; $("#playlistInput").value=""; $("#playlistTitle").value=""; renderPlaylist();
    toast("Added to playlist ♡");
  }
  async function removePlaylistItem(index) {
    if (!isHost || !db) return;
    const items = [...(roomData.playlist || [])]; items.splice(index,1);
    const {data,error} = await db.from("rooms").update({playlist:items}).eq("room_key",activeRoom).select("room_key,title,host_id,playlist").single();
    if (error) { toast("Could not update playlist."); return; }
    roomData=data; renderPlaylist();
  }
  function normalizeUrl(raw) {
    try {
      const u = new URL(String(raw || "").trim());
      if (!["https:","http:"].includes(u.protocol)) throw new Error();
      return u.href;
    } catch { toast("Please paste a valid direct HTTP(S) video link."); return ""; }
  }
  function destroyVideo() {
    if (hls) { hls.destroy(); hls=null; }
    if (video) { video.pause(); video.remove(); video=null; }
    $("#videoFrame iframe")?.remove();
  }
  function updateTime() {
    if (!video) return;
    const s = Math.floor(video.currentTime || 0);
    $("#videoTime").textContent = String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");
    $("#playState").textContent = video.paused ? "● PAUSED" : "● PLAYING";
  }
  async function saveWatch(action) {
    if (!db || !isHost || !video || !videoSource || applyingRemote) return;
    const state = {
      room_key:activeRoom,source_url:videoSource,source_type:"direct",
      is_playing:!video.paused,playback_time:Number(video.currentTime || 0),
      updated_by:username,updated_at:new Date().toISOString()
    };
    const {error} = await db.from("watch_state").upsert(state,{onConflict:"room_key"});
    if (error) console.warn("Watch state save failed:",error.message);
    if (channel) channel.send({type:"broadcast",event:"watch",payload:{...state,action}});
  }
  function attachVideoEvents(v) {
    v.addEventListener("play",() => { updateTime(); if (!applyingRemote) saveWatch("play"); });
    v.addEventListener("pause",() => { updateTime(); if (!applyingRemote) saveWatch("pause"); });
    v.addEventListener("seeked",() => { if (!applyingRemote) saveWatch("seek"); });
    v.addEventListener("timeupdate",() => {
      updateTime();
      if (isHost && !v.paused && Date.now()-lastHeartbeat > 4000) {
        lastHeartbeat=Date.now(); saveWatch("heartbeat");
      }
    });
    v.addEventListener("ended",() => {
      if (!isHost) return;
      const items = roomData?.playlist || [];
      if (items.length) {
        const idx = items.findIndex(x => x.url === videoSource);
        if (idx >= 0 && items[idx+1]) hostLoadVideo(items[idx+1].url);
      }
    });
    v.addEventListener("error",() => {
      $("#watchStatus").textContent = "This link is not playable in the browser. Use a direct MP4, WebM, or HLS (.m3u8) URL that permits cross-origin playback.";
      toast("Video source could not be played.");
    });
  }
  function loadVideo(source,announce=false,restoreTime=0,shouldPlay=false) {
    const url = normalizeUrl(source); if (!url) return;
    destroyVideo(); videoSource=url;
    const v=document.createElement("video");
    v.playsInline=true; v.preload="metadata"; v.controls=isHost; v.disablePictureInPicture=false;
    v.style.zIndex="2";
    $("#videoFrame").append(v); video=v; attachVideoEvents(v);
    const isHls = /\.m3u8(?:$|[?#])/i.test(url);
    if (isHls && window.Hls && window.Hls.isSupported()) {
      hls = new window.Hls({enableWorker:true,lowLatencyMode:true});
      hls.loadSource(url); hls.attachMedia(v);
    } else v.src=url;
    $("#videoFrame .video-placeholder")?.remove();
    $("#videoUrl").value=url;
    $("#watchStatus").textContent = isHost
      ? "You are the host. Your playback controls are shared with everyone in this room."
      : "The host controls playback. Sit back and watch together ♡";
    v.addEventListener("loadedmetadata",() => {
      if (restoreTime > 0) { try { v.currentTime=restoreTime; } catch {} }
      if (shouldPlay) v.play().catch(() => toast("Tap the player once to allow playback."));
    },{once:true});
    renderHostUI();
    if (announce && isHost) saveWatch("load");
  }
  function hostLoadVideo(raw) {
    if (!isHost) { toast("Only the room host can change the video."); return; }
    const url=normalizeUrl(raw); if (!url) return;
    loadVideo(url,false);
    saveWatch("load");
    toast("Shared video changed for everyone ♡");
  }
  async function applyRemote(payload) {
    if (!payload || isHost || payload.updated_by === username && payload.sender === deviceId) return;
    const sourceChanged = payload.source_url && payload.source_url !== videoSource;
    if (sourceChanged) loadVideo(payload.source_url,false,Number(payload.playback_time || 0),!!payload.is_playing);
    if (!video) return;
    const target=video;
    const sync=async () => {
      if (target !== video) return;
      applyingRemote=true;
      const desired=Number(payload.playback_time || 0);
      if (Number.isFinite(desired) && Math.abs(target.currentTime-desired)>1.4) {
        try { target.currentTime=desired; } catch {}
      }
      if (payload.is_playing) {
        try { await target.play(); } catch { toast("Press play once to allow synchronized playback."); }
      } else target.pause();
      applyingRemote=false; updateTime();
    };
    if (sourceChanged) {
      target.addEventListener("loadedmetadata",sync,{once:true});
    } else await sync();
  }
  async function restoreWatchState() {
    if (!db) return;
    const {data,error}=await db.from("watch_state").select("*").eq("room_key",activeRoom).maybeSingle();
    if (error) { console.warn(error); return; }
    if (data?.source_url) {
      loadVideo(data.source_url,false,Number(data.playback_time || 0),!!data.is_playing);
    }
  }
  async function subscribeRoom() {
    if (!db) { setConnection(false); toast("Connect Supabase to enable shared rooms."); return; }
    if (channel) { await db.removeChannel(channel); channel=null; }
    channel=db.channel("mikuverse-room-"+activeRoom,{
      config:{presence:{key:deviceId},broadcast:{self:false}}
    });
    channel
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:"room_key=eq."+activeRoom},p=>renderMessage(p.new))
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"rooms",filter:"room_key=eq."+activeRoom},p=>{
        roomData=p.new; roomTitle=p.new.title; $("#activeRoomTitle").textContent=roomTitle; renderHostUI();
      })
      .on("presence",{event:"sync"},updatePresence)
      .on("broadcast",{event:"watch"},({payload})=>applyRemote(payload))
      .on("broadcast",{event:"reaction"},({payload})=>applyReaction(payload,false))
      .subscribe(async status=>{
        if (status==="SUBSCRIBED") {
          setConnection(true);
          await channel.track({nickname,device_id:deviceId,joined_at:new Date().toISOString()});
          updatePresence(); await restoreWatchState();
        } else if (["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(status)) setConnection(false);
      });
  }
  async function joinRoom(key) {
    if (!db) { toast("Supabase is required."); return; }
    const {data,error}=await db.from("rooms").select("room_key,title,host_id,playlist").eq("room_key",key).maybeSingle();
    if (error || !data) { toast("Room not found. Create a new room first."); return; }
    activeRoom=key; roomData=data; roomTitle=data.title;
    if (!data.host_id) {
      const claim=await db.from("rooms").update({host_id:deviceId}).eq("room_key",key).is("host_id",null);
      if (!claim.error) {
        const refreshed=await db.from("rooms").select("room_key,title,host_id,playlist").eq("room_key",key).single();
        if (refreshed.data) roomData=refreshed.data;
      }
    }
    isHost=roomData.host_id===deviceId;
    history.replaceState(null,"","#room="+encodeURIComponent(activeRoom));
    $("#activeRoomTitle").textContent=roomTitle;
    $("#chatRoomLabel").textContent="# "+roomTitle.toLowerCase().replace(/[^a-z0-9]+/g,"-");
    $("#roomDialog")?.close();
    renderHostUI();
    await loadHistory();
    await subscribeRoom();
    toast("Joined "+roomTitle+(isHost?" · HOST":"")+" ♡");
  }
  async function createRoom(title) {
    const clean=String(title || "").trim().slice(0,48);
    if (!clean || !db) return;
    const key="room-"+(crypto.randomUUID ? crypto.randomUUID().replace(/-/g,"").slice(0,14) : Date.now().toString(36));
    const {data,error}=await db.from("rooms").insert({
      room_key:key,title:clean,created_by:username,host_id:deviceId,playlist:[]
    }).select("room_key,title,host_id,playlist").single();
    if (error) { console.error(error); toast("Room creation failed. Run the new SQL migration."); return; }
    await joinRoom(data.room_key); await copyInvite();
  }
  async function loadDirectory() {
    if (!db) { setConnection(false); toast("Supabase is not configured."); return; }
    const {data,error}=await db.from("rooms").select("room_key,title,host_id").order("created_at",{ascending:false}).limit(12);
    if (error) { console.error(error); toast("Run mikuverse-v2-migration.sql in Supabase."); return; }
    const grid=$("#roomGrid"); grid.innerHTML="";
    (data || []).forEach(room=>{
      const card=document.createElement("article"); card.className="room-card";
      const art=document.createElement("div"); art.className="room-art art-violet";
      art.innerHTML='<span class="art-kicker">WATCH PARTY</span><div class="art-sigil">初</div><div class="art-lines"></div><span class="art-bottom">MIKUVERSE ROOM</span>';
      const info=document.createElement("div"); info.className="room-info";
      const details=document.createElement("div"); const h=document.createElement("h3"); h.textContent=room.title;
      const p=document.createElement("p"); p.textContent=room.host_id===deviceId?"Your room":"Community room";
      details.append(h,p);
      const join=document.createElement("button"); join.className="join-room"; join.textContent="Join room →"; join.addEventListener("click",()=>joinRoom(room.room_key));
      info.append(details,join); card.append(art,info); grid.append(card);
    });
  }
  $("#chatForm").addEventListener("submit",e=>{e.preventDefault();sendMessage($("#messageInput").value);});
  $("#stickerToggle").addEventListener("click",()=>{$("#stickerTray").hidden=!$("#stickerTray").hidden;});
  $("#stickerTray").addEventListener("click",e=>{const b=e.target.closest("[data-sticker]");if(b){sendMessage(b.dataset.sticker,"sticker");$("#stickerTray").hidden=true;}});
  $("#messages").addEventListener("click",e=>{
    const b=e.target.closest("[data-react][data-message-id]"); if(!b || !channel) return;
    applyReaction({messageId:b.dataset.messageId,emoji:b.dataset.react},true);
  });
  $("#messages").addEventListener("scroll",()=>{if(isNearBottom($("#messages"))){unseen=0;updateNewMessages();}});
  $("#newMessages").addEventListener("click",()=>scrollChat(true));
  $("#createRoom").addEventListener("click",()=>$("#roomDialog").showModal());
  $("#roomForm").addEventListener("submit",e=>{e.preventDefault();createRoom($("#roomInput").value);});
  $("#quickJoin").addEventListener("click",()=>$("#watch").scrollIntoView({behavior:"smooth"}));
  $("#bannerJoin").addEventListener("click",()=>$("#chat").scrollIntoView({behavior:"smooth"}));
  $("#profileButton").addEventListener("click",()=>{$("#nameInput").value=username;$("#nameDialog").showModal();});
  $("#nameForm").addEventListener("submit",async e=>{
    e.preventDefault(); username=$("#nameInput").value.trim().slice(0,24)||"MikuFan";
    localStorage.setItem("mikuverse:name",username); $("#profileName").textContent=username;
    $("#nameDialog").close(); if(channel){await channel.track({nickname:username,device_id:deviceId});}
    toast("Name updated.");
  });
  $("#loadVideo").addEventListener("click",()=>hostLoadVideo($("#videoUrl").value));
  $("#videoUrl").addEventListener("keydown",e=>{if(e.key==="Enter")hostLoadVideo($("#videoUrl").value);});
  $("#copyInvite").addEventListener("click",copyInvite);
  $("#copyRoomLink").addEventListener("click",copyInvite);
  $("#addToPlaylist").addEventListener("click",addPlaylistItem);
  $("#playToggle").addEventListener("click",()=>{if(!isHost){toast("Only the host can control playback.");return;} if(!video){hostLoadVideo($("#videoUrl").value);return;} video.paused?video.play().catch(()=>toast("Playback was blocked.")):video.pause();});
  $("#fullscreenButton").addEventListener("click",()=>$("#videoFrame").requestFullscreen?.().catch(()=>{}));
  $("#profileName").textContent=username;
  window.addEventListener("hashchange",()=>{const key=new URLSearchParams(location.hash.slice(1)).get("room");if(key&&key!==activeRoom)joinRoom(key);});
  setConnection(false);
  loadDirectory().then(()=>{
    const fromHash=new URLSearchParams(location.hash.slice(1)).get("room");
    if(fromHash) joinRoom(fromHash);
    else toast("Create a room to start your watch party ♡");
  });
})();