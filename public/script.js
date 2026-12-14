(() => {
  "use strict";

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const chatViewport = document.getElementById("chat-viewport");
  const chatStream = document.getElementById("chat");
  const welcomeHero = document.getElementById("welcome-hero");
  const suggestionGrid = document.getElementById("suggestion-grid");

  const composerForm = document.getElementById("composer-form");
  const input = document.getElementById("input");
  const sendBtn = document.getElementById("send");
  const charCount = document.getElementById("char-count");

  const newChatBtn = document.getElementById("new-chat-btn");
  const clearBtn = document.getElementById("clear-btn");
  const exportBtn = document.getElementById("export-btn");
  const themeToggle = document.getElementById("theme-toggle");
  const scrollBottomBtn = document.getElementById("scroll-bottom-btn");

  const sidebar = document.getElementById("sidebar");
  const sidebarScrim = document.getElementById("sidebar-scrim");
  const openSidebarBtn = document.getElementById("open-sidebar-btn");
  const closeSidebarBtn = document.getElementById("close-sidebar-btn");

  const sessionListEl = document.getElementById("session-list");
  const sessionCountEl = document.getElementById("session-count");
  const sessionBadgeEl = document.getElementById("session-badge");
  const chatTitleEl = document.getElementById("chat-title");
  const msgCountEl = document.getElementById("msg-count");
  const toastEl = document.getElementById("toast");

  // ---------------------------------------------------------------------------
  // Constants & State
  // ---------------------------------------------------------------------------
  const STORAGE_SESSIONS_KEY = "lumina_study_sessions_v1";
  const STORAGE_ACTIVE_KEY = "lumina_active_session_v1";
  const STORAGE_THEME_KEY = "lumina_theme_v1";

  const THINKING_PHRASES = [
    "Thinking through your question...",
    "Synthesizing key points...",
    "Formatting clear takeaways..."
  ];

  let sessions = loadSessions();
  let activeSessionId = loadActiveSessionId();
  let isSending = false;
  let toastTimer = null;

  // Ensure at least one valid session exists
  if (!sessions.length) {
    const initial = createSessionObject();
    sessions.unshift(initial);
    activeSessionId = initial.id;
    saveSessions();
  } else if (!sessions.some((s) => s.id === activeSessionId)) {
    activeSessionId = sessions[0].id;
    saveActiveSessionId();
  }

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  function generateSessionId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    return "sess-" + Date.now() + "-" + Math.random().toString(16).slice(2, 10);
  }

  function createSessionObject() {
    return {
      id: generateSessionId(),
      title: "New Study Session",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: []
    };
  }

  function loadSessions() {
    try {
      const raw = localStorage.getItem(STORAGE_SESSIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveSessions() {
    try {
      localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(sessions.slice(0, 25)));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  function loadActiveSessionId() {
    try {
      return localStorage.getItem(STORAGE_ACTIVE_KEY) || "";
    } catch {
      return "";
    }
  }

  function saveActiveSessionId() {
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, activeSessionId);
    } catch {
      // Ignore storage errors
    }
  }

  function getActiveSession() {
    return sessions.find((s) => s.id === activeSessionId) || sessions[0];
  }

  function formatTime(timestamp) {
    try {
      return new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2400);
  }

  function createSvgIcon(paths, viewBox = "0 0 24 24") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    for (const def of paths) {
      const el = document.createElementNS("http://www.w3.org/2000/svg", def.tag);
      for (const [k, v] of Object.entries(def.attrs)) {
        el.setAttribute(k, v);
      }
      svg.appendChild(el);
    }
    return svg;
  }

  function getSparkleIcon() {
    return createSvgIcon([
      {
        tag: "path",
        attrs: {
          d: "M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"
        }
      }
    ]);
  }

  function getCopyIcon() {
    return createSvgIcon([
      { tag: "rect", attrs: { x: "9", y: "9", width: "13", height: "13", rx: "2", ry: "2" } },
      { tag: "path", attrs: { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" } }
    ]);
  }

  function getCheckIcon() {
    return createSvgIcon([{ tag: "polyline", attrs: { points: "20 6 9 17 4 12" } }]);
  }

  // ---------------------------------------------------------------------------
  // Safe Rich Text & Point Formatter (Zero innerHTML injection)
  // ---------------------------------------------------------------------------
  function appendInlineFormattedText(parent, text) {
    const regex = /\*\*(.+?)\*\*/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const strong = document.createElement("strong");
      strong.className = "inline-strong";
      strong.textContent = match[1];
      parent.appendChild(strong);
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderStructuredReply(container, rawText) {
    container.textContent = "";
    const contentWrap = document.createElement("div");
    contentWrap.className = "msg-content";

    const lines = String(rawText || "").split(/\r?\n/);
    let currentList = null;
    let pointIndex = 0;

    const flushList = () => {
      if (currentList) {
        contentWrap.appendChild(currentList);
        currentList = null;
      }
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        flushList();
        continue;
      }

      const bulletMatch = trimmed.match(/^(?:[-*•]|(\d+)[.)])\s+(.+)$/);
      if (bulletMatch) {
        if (!currentList) {
          currentList = document.createElement("ul");
          currentList.className = "msg-points";
        }
        pointIndex += 1;

        const li = document.createElement("li");
        li.className = "msg-point-item";

        const marker = document.createElement("span");
        marker.className = "point-marker";
        marker.textContent = bulletMatch[1] ? bulletMatch[1] : String(pointIndex);

        const body = document.createElement("span");
        body.className = "point-text";
        appendInlineFormattedText(body, bulletMatch[2]);

        li.appendChild(marker);
        li.appendChild(body);
        currentList.appendChild(li);
      } else {
        flushList();
        const p = document.createElement("p");
        p.className = "msg-paragraph";
        appendInlineFormattedText(p, trimmed);
        contentWrap.appendChild(p);
      }
    }

    flushList();

    if (!contentWrap.childNodes.length) {
      const p = document.createElement("p");
      p.className = "msg-paragraph";
      p.textContent = rawText;
      contentWrap.appendChild(p);
    }

    container.appendChild(contentWrap);
  }

  // ---------------------------------------------------------------------------
  // Message Rendering
  // ---------------------------------------------------------------------------
  function buildMessageRow({ who, text, timestamp, latencyMs, isError = false, retryText = "" }) {
    const row = document.createElement("div");
    row.className = `msg-row ${who}${isError ? " error" : ""}`;

    if (who === "bot") {
      const avatar = document.createElement("div");
      avatar.className = "bot-avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.appendChild(getSparkleIcon());
      row.appendChild(avatar);
    }

    const bundle = document.createElement("div");
    bundle.className = "msg-bundle";

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";

    if (who === "user") {
      bubble.textContent = text;
    } else {
      renderStructuredReply(bubble, text);
    }

    bundle.appendChild(bubble);

    const meta = document.createElement("div");
    meta.className = "msg-meta";

    const timeSpan = document.createElement("span");
    timeSpan.textContent = formatTime(timestamp || Date.now());
    meta.appendChild(timeSpan);

    if (who === "bot" && typeof latencyMs === "number") {
      const lat = document.createElement("span");
      lat.className = "latency-badge";
      lat.textContent = `${(latencyMs / 1000).toFixed(1)}s`;
      meta.appendChild(lat);
    }

    if (who === "bot" && !isError && text) {
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "msg-action-btn";
      copyBtn.appendChild(getCopyIcon());
      const label = document.createElement("span");
      label.textContent = "Copy";
      copyBtn.appendChild(label);

      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(text);
          copyBtn.classList.add("copied");
          copyBtn.replaceChild(getCheckIcon(), copyBtn.firstChild);
          label.textContent = "Copied";
          showToast("Answer copied to clipboard");
          setTimeout(() => {
            copyBtn.classList.remove("copied");
            copyBtn.replaceChild(getCopyIcon(), copyBtn.firstChild);
            label.textContent = "Copy";
          }, 1800);
        } catch {
          showToast("Unable to copy text");
        }
      });

      meta.appendChild(copyBtn);
    }

    if (isError && retryText) {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "msg-action-btn retry-btn";
      retryBtn.textContent = "Retry";
      retryBtn.addEventListener("click", () => {
        if (isSending) return;
        row.remove();
        sendMessage(retryText, { skipUserAppend: true });
      });
      meta.appendChild(retryBtn);
    }

    bundle.appendChild(meta);
    row.appendChild(bundle);
    return row;
  }

  function createThinkingRow() {
    const row = document.createElement("div");
    row.className = "msg-row bot";

    const avatar = document.createElement("div");
    avatar.className = "bot-avatar thinking";
    avatar.setAttribute("aria-hidden", "true");
    avatar.appendChild(getSparkleIcon());

    const bundle = document.createElement("div");
    bundle.className = "msg-bundle";

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";

    const wrap = document.createElement("div");
    wrap.className = "thinking-wrap";

    const typingRow = document.createElement("div");
    typingRow.className = "typing-row";

    const dots = document.createElement("div");
    dots.className = "typing-dots";
    dots.appendChild(document.createElement("span"));
    dots.appendChild(document.createElement("span"));
    dots.appendChild(document.createElement("span"));

    const label = document.createElement("span");
    label.className = "thinking-label";
    label.textContent = THINKING_PHRASES[0];

    typingRow.appendChild(dots);
    typingRow.appendChild(label);

    const shimmer = document.createElement("div");
    shimmer.className = "shimmer-bar";

    wrap.appendChild(typingRow);
    wrap.appendChild(shimmer);
    bubble.appendChild(wrap);
    bundle.appendChild(bubble);

    row.appendChild(avatar);
    row.appendChild(bundle);

    let phraseIndex = 0;
    const intervalId = setInterval(() => {
      phraseIndex = (phraseIndex + 1) % THINKING_PHRASES.length;
      label.textContent = THINKING_PHRASES[phraseIndex];
    }, 1800);

    return {
      row,
      avatar,
      bundle,
      bubble,
      stop: () => {
        clearInterval(intervalId);
        avatar.classList.remove("thinking");
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Session & UI Rendering
  // ---------------------------------------------------------------------------
  function renderSessionList() {
    sessionListEl.textContent = "";
    sessionCountEl.textContent = String(sessions.length);

    for (const sess of sessions) {
      const item = document.createElement("div");
      item.className = `session-item${sess.id === activeSessionId ? " active" : ""}`;
      item.setAttribute("role", "button");
      item.setAttribute("tabindex", "0");

      const dot = document.createElement("span");
      dot.className = "session-dot";
      dot.setAttribute("aria-hidden", "true");

      const info = document.createElement("div");
      info.className = "session-info";

      const name = document.createElement("span");
      name.className = "session-name";
      name.textContent = sess.title;

      const sub = document.createElement("span");
      sub.className = "session-sub";
      const count = sess.messages.length;
      sub.textContent = count === 0 ? "No messages yet" : `${count} ${count === 1 ? "message" : "messages"}`;

      info.appendChild(name);
      info.appendChild(sub);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "session-delete";
      delBtn.title = "Delete session";
      delBtn.setAttribute("aria-label", `Delete ${sess.title}`);
      delBtn.appendChild(
        createSvgIcon([
          { tag: "path", attrs: { d: "M18 6L6 18M6 6l12 12" } }
        ])
      );

      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteSession(sess.id);
      });

      item.addEventListener("click", () => switchSession(sess.id));
      item.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          switchSession(sess.id);
        }
      });

      item.appendChild(dot);
      item.appendChild(info);
      item.appendChild(delBtn);
      sessionListEl.appendChild(item);
    }
  }

  function renderActiveChat() {
    const sess = getActiveSession();
    chatStream.textContent = "";

    chatTitleEl.textContent = sess.title;
    sessionBadgeEl.textContent = sess.id.slice(0, 8);
    msgCountEl.textContent = String(sess.messages.length);

    if (sess.messages.length === 0) {
      welcomeHero.classList.remove("hidden");
    } else {
      welcomeHero.classList.add("hidden");
      for (const msg of sess.messages) {
        chatStream.appendChild(buildMessageRow(msg));
      }
    }

    renderSessionList();
    scrollToBottom(true);
    updateScrollButton();
  }

  function switchSession(id) {
    if (isSending) return;
    if (id === activeSessionId) {
      closeMobileSidebar();
      return;
    }
    activeSessionId = id;
    saveActiveSessionId();
    renderActiveChat();
    closeMobileSidebar();
    input.focus();
  }

  function startNewSession() {
    if (isSending) return;
    const current = getActiveSession();
    // Reuse current session if it is already empty
    if (current && current.messages.length === 0) {
      closeMobileSidebar();
      input.focus();
      showToast("Ready for a new question");
      return;
    }
    const fresh = createSessionObject();
    sessions.unshift(fresh);
    activeSessionId = fresh.id;
    saveSessions();
    saveActiveSessionId();
    renderActiveChat();
    closeMobileSidebar();
    input.focus();
    showToast("Started a fresh study session");
  }

  function deleteSession(id) {
    if (isSending) return;
    sessions = sessions.filter((s) => s.id !== id);
    if (!sessions.length) {
      const fresh = createSessionObject();
      sessions.push(fresh);
      activeSessionId = fresh.id;
    } else if (activeSessionId === id) {
      activeSessionId = sessions[0].id;
    }
    saveSessions();
    saveActiveSessionId();
    renderActiveChat();
    showToast("Session removed");
  }

  function clearCurrentChat() {
    if (isSending) return;
    const sess = getActiveSession();
    if (!sess.messages.length) {
      showToast("Chat is already empty");
      return;
    }
    // Give the cleared conversation a fresh backend session_id
    sess.id = generateSessionId();
    sess.title = "New Study Session";
    sess.messages = [];
    sess.updatedAt = Date.now();
    activeSessionId = sess.id;
    saveSessions();
    saveActiveSessionId();
    renderActiveChat();
    showToast("Cleared conversation");
  }

  function exportTranscript() {
    const sess = getActiveSession();
    if (!sess.messages.length) {
      showToast("Nothing to export yet");
      return;
    }
    const lines = [
      `Lumina Study Companion — ${sess.title}`,
      `Session ID: ${sess.id}`,
      `Exported: ${new Date().toLocaleString()}`,
      "",
      ...sess.messages.map((m) => {
        const speaker = m.who === "user" ? "You" : "Lumina";
        return `[${formatTime(m.timestamp)}] ${speaker}:\n${m.text}\n`;
      })
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `study-chat-${sess.id.slice(0, 8)}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Transcript downloaded");
  }

  // ---------------------------------------------------------------------------
  // Scrolling & Composer Autosize
  // ---------------------------------------------------------------------------
  function scrollToBottom(instant = false) {
    chatViewport.scrollTo({
      top: chatViewport.scrollHeight,
      behavior: instant ? "auto" : "smooth"
    });
  }

  function updateScrollButton() {
    const distanceFromBottom =
      chatViewport.scrollHeight - chatViewport.scrollTop - chatViewport.clientHeight;
    scrollBottomBtn.classList.toggle("visible", distanceFromBottom > 120);
  }

  function autoResizeInput() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";

    const len = input.value.length;
    charCount.textContent = `${len} / 2000`;
    charCount.classList.toggle("visible", len > 0);
  }

  // ---------------------------------------------------------------------------
  // Theme & Mobile Sidebar
  // ---------------------------------------------------------------------------
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }

  function initTheme() {
    let saved = "dark";
    try {
      const stored = localStorage.getItem(STORAGE_THEME_KEY);
      if (stored === "light" || stored === "dark") saved = stored;
    } catch {
      // Default dark
    }
    applyTheme(saved);
  }

  function openMobileSidebar() {
    sidebar.classList.add("open");
    sidebarScrim.classList.add("open");
  }

  function closeMobileSidebar() {
    sidebar.classList.remove("open");
    sidebarScrim.classList.remove("open");
  }

  // ---------------------------------------------------------------------------
  // Send Message to FastAPI POST /chat
  // ---------------------------------------------------------------------------
  async function sendMessage(rawText, options = {}) {
    const message = rawText.trim();
    if (!message || isSending) return;

    const sess = getActiveSession();
    welcomeHero.classList.add("hidden");

    if (!options.skipUserAppend) {
      const userMsg = { who: "user", text: message, timestamp: Date.now() };
      sess.messages.push(userMsg);

      if (sess.title === "New Study Session") {
        sess.title = message.length > 36 ? message.slice(0, 36).trim() + "..." : message;
        chatTitleEl.textContent = sess.title;
      }

      sess.updatedAt = Date.now();
      saveSessions();

      chatStream.appendChild(buildMessageRow(userMsg));
      msgCountEl.textContent = String(sess.messages.length);
      renderSessionList();
    }

    input.value = "";
    autoResizeInput();

    isSending = true;
    sendBtn.disabled = true;

    const thinking = createThinkingRow();
    chatStream.appendChild(thinking.row);
    scrollToBottom();

    const startedAt = performance.now();

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message,
          session_id: sess.id
        })
      });

      if (!response.ok) {
        throw new Error(`Server error (${response.status})`);
      }

      const data = await response.json();
      const answer = typeof data.answer === "string" && data.answer.trim()
        ? data.answer.trim()
        : "I received an empty response.";
      const latencyMs = Math.round(performance.now() - startedAt);

      thinking.stop();
      thinking.row.remove();

      const botMsg = {
        who: "bot",
        text: answer,
        timestamp: Date.now(),
        latencyMs
      };
      sess.messages.push(botMsg);
      sess.updatedAt = Date.now();
      saveSessions();

      chatStream.appendChild(buildMessageRow(botMsg));
      msgCountEl.textContent = String(sess.messages.length);
      renderSessionList();
    } catch (error) {
      thinking.stop();
      thinking.row.remove();

      const errRow = buildMessageRow({
        who: "bot",
        text: `Unable to get a response: ${error.message}`,
        timestamp: Date.now(),
        isError: true,
        retryText: message
      });
      chatStream.appendChild(errRow);
    } finally {
      isSending = false;
      sendBtn.disabled = false;
      scrollToBottom();
      input.focus();
    }
  }

  // ---------------------------------------------------------------------------
  // Event Listeners
  // ---------------------------------------------------------------------------
  composerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage(input.value);
  });

  input.addEventListener("input", autoResizeInput);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input.value);
    }
  });

  suggestionGrid.addEventListener("click", (e) => {
    const card = e.target.closest(".suggestion-card");
    if (!card) return;
    const prompt = card.getAttribute("data-prompt");
    if (prompt) sendMessage(prompt);
  });

  newChatBtn.addEventListener("click", startNewSession);
  clearBtn.addEventListener("click", clearCurrentChat);
  exportBtn.addEventListener("click", exportTranscript);

  themeToggle.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    showToast(next === "light" ? "Prism Daylight theme" : "Cosmic Aurora theme");
  });

  scrollBottomBtn.addEventListener("click", () => scrollToBottom(false));
  chatViewport.addEventListener("scroll", updateScrollButton);

  openSidebarBtn.addEventListener("click", openMobileSidebar);
  closeSidebarBtn.addEventListener("click", closeMobileSidebar);
  sidebarScrim.addEventListener("click", closeMobileSidebar);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMobileSidebar();
  });

  // ---------------------------------------------------------------------------
  // Initialize
  // ---------------------------------------------------------------------------
  initTheme();
  renderActiveChat();
  autoResizeInput();
  input.focus();
})();
