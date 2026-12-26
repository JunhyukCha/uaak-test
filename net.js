// 친구와 잇기. A line between two browsers: what one sends arrives at the other, and each hears the other's voice. Knows nothing of the game.
// The two browsers talk to each other directly (WebRTC). A small public server (PeerJS, 0.peerjs.com) only introduces them: the address of a room goes through it, never a word or a voice.
// It is free and promises nothing, which is enough to try the game with a friend; the Steam version will use Steam's own rooms (CLAUDE.md).
// lib/peerjs.min.js comes only when somebody opens or enters a room.
(() => {
  "use strict";
  const PREFIX = "uaak-", ROOM = /^[a-z0-9]{8,24}$/;
  const PATIENCE = 25, SILENCE = 12;          // seconds: until a room that does not answer is given up; without a sign of life until the friend counts as gone
  let lib = null;
  const load = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement("script"); s.src = new URL("lib/peerjs.min.js", location.href).href; s.onload = ok; s.onerror = () => { lib = null; s.remove(); no(new Error("peerjs")); }; document.head.append(s); }));
  const name = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b & 31]).join("");      // 60 bits: nobody walks into a room by chance

  // room: "" opens one, otherwise its name. voice: the microphone, or null.  on: { open(room) the room stands, join() the friend is there, message(m), leave(why), fail(why) nothing came of it }
  // why: "bye" the friend left, "lost" no sign of life; "none" no such room, "full", "server" nobody to introduce the two, "path" no way from one to the other, "old" this browser cannot
  async function connect(room, voice, on) {
    const host = !room; let peer = null, conn = null, call = null, over = false, heard = 0, rtt = 0, beat = 0, wait = 0, met = false, stood = false;      // stood: the room was open once. From then on a server out of reach is only waited for
    const ear = new Audio(); ear.autoplay = true;
    const line = {
      host, get room() { return room; }, get rtt() { return rtt; }, get joined() { return !!conn && conn.open; }, get ear() { return ear; },      // ear: what the friend's voice comes out of
     
      send(m) { if (conn && conn.open) try { conn.send(m); } catch (e) { /* it is closing: silence tells */ } },
      hear(yes) { ear.muted = !yes; },
      close() { if (over) return; line.send({ t: "bye" }); over = true; clearInterval(beat); clearTimeout(wait); removeEventListener("pagehide", line.close); drop(); if (peer) { const p = peer; setTimeout(() => p.destroy(), 150); } },
    };
    const drop = () => { const c = conn, k = call; conn = call = null; ear.srcObject = null; if (k) k.close(); if (c) setTimeout(() => c.close(), 100); };      // the goodbye still has to get out
    const fail = (why) => { if (over) return; line.close(); on.fail(why); };
    const gone = (why) => { if (over || !conn) return; drop(); met = false; if (!host) line.close(); on.leave(why); };
    addEventListener("pagehide", line.close);
    try { await load(); } catch (e) { fail("server"); return line; }
    if (over) return line;
    if (!window.Peer || !(window.RTCPeerConnection)) { fail("old"); return line; }

    const listen = (stream) => { ear.srcObject = stream; ear.play().catch(() => {}); };
    function take(c) {                         // the friend is at the door
      if (conn) { if (performance.now() - heard < 4000) { c.on("open", () => { c.send({ t: "full" }); setTimeout(() => c.close(), 500); }); return; } gone("lost"); }
      conn = c; heard = performance.now();
      const enter = () => { if (conn !== c || met) return; met = true; heard = performance.now(); clearTimeout(wait); if (voice) call = peer.call(c.peer, voice); on.join(); };
      c.on("open", enter); if (c.open) enter();
      c.on("data", (m) => {
        if (conn !== c || !m || typeof m !== "object") return; heard = performance.now();
        if (m.t === "ping") line.send({ t: "pong", at: m.at }); else if (m.t === "pong") rtt = performance.now() - m.at;
        else if (m.t === "bye") gone("bye"); else if (m.t === "full") fail("full"); else on.message(m);
      });
      c.on("close", () => conn === c && (met ? gone("lost") : fail("path"))); c.on("error", () => conn === c && !met && !host && fail("path"));
    }
    function start() {
      peer = new window.Peer(host ? PREFIX + (room = name()) : PREFIX + "g-" + name(), { debug: 0 });
      peer.on("open", () => { if (over) return; if (host) { clearTimeout(wait); if (!stood) on.open(room); stood = true; } else if (!conn) take(peer.connect(PREFIX + room, { reliable: true, serialization: "json" })); });
      peer.on("connection", (c) => (host && !over ? take(c) : c.close()));
      peer.on("call", (k) => { if (!conn || k.peer !== conn.peer) return k.close(); k.answer(); k.on("stream", listen); });
      peer.on("disconnected", () => { if (!over) setTimeout(() => { if (!over && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 2000); });      // only the server is out of reach: the two still talk
      peer.on("error", (e) => {
        if (over) return;
        if (e.type === "unavailable-id" && host && !stood) { peer.destroy(); return start(); }
        if (e.type === "browser-incompatible") return fail("old");
        if (e.type === "peer-unavailable") { if (!host && !met) fail("none"); return; }
        if (!met && !stood) fail(e.type === "webrtc" ? "path" : "server");
      });
    }
    start();
    wait = setTimeout(() => { if (!met) fail(peer.open ? "path" : "server"); }, PATIENCE * 1000);
    beat = setInterval(() => { if (!conn || !met) return; if (performance.now() - heard > SILENCE * 1000) return gone("lost"); line.send({ t: "ping", at: performance.now() }); }, 1000);
    return line;
  }
  window.Net = { connect, isRoom: (s) => ROOM.test(s || "") };
})();
