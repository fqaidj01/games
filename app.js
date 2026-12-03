(() => {
  "use strict";

  const GAME_CATS = Array.isArray(window.BONFIRE_GAMES_DATA) ? window.BONFIRE_GAMES_DATA : [];
  const COMM = window.BONFIRE_COMMUNITY_DATA || { posts: [], lfg: [], topRated: [] };

  const WISH_KEY = "bonfire_wishlist_v1";
  const LIKES_KEY = "bonfire_likes_v1";
  const USER_POSTS_KEY = "bonfire_user_posts_v1";
  const USER_COMMENTS_KEY = "bonfire_user_comments_v1";
  const USER_LFG_KEY = "bonfire_user_lfg_v1";
  const SCHEME_KEY = "color-scheme";

  const state = {
    q: "",
    plat: "all",
    tag: "all",
    wish: new Set(),
    likes: new Set(),
    userPosts: [],
    userComments: {},
    userLfg: [],
    composeMode: "post"
  };

  const flatGames = [];
  for (const cat of GAME_CATS) {
    for (const g of cat.games) {
      flatGames.push({ ...g, catId: cat.id, catName: cat.name });
    }
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("is-show"), 2000);
  }

  function loadStore() {
    try {
      const w = JSON.parse(localStorage.getItem(WISH_KEY) || "[]");
      if (Array.isArray(w)) state.wish = new Set(w);
      const l = JSON.parse(localStorage.getItem(LIKES_KEY) || "[]");
      if (Array.isArray(l)) state.likes = new Set(l);
      const p = JSON.parse(localStorage.getItem(USER_POSTS_KEY) || "[]");
      if (Array.isArray(p)) state.userPosts = p;
      const c = JSON.parse(localStorage.getItem(USER_COMMENTS_KEY) || "{}");
      if (c && typeof c === "object") state.userComments = c;
      const f = JSON.parse(localStorage.getItem(USER_LFG_KEY) || "[]");
      if (Array.isArray(f)) state.userLfg = f;
    } catch (_) {}
  }

  function saveKey(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  // Dark mode two-state toggle following modern-web-guidance/dark-mode-toggle
  function initTheme() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const btn = document.getElementById("themeToggle");
    if (!meta || !btn) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const getStored = () => {
      try {
        const v = localStorage.getItem(SCHEME_KEY);
        return v === "light" || v === "dark" ? v : null;
      } catch (_) { return null; }
    };

    btn.addEventListener("click", () => {
      const sys = mq.matches ? "dark" : "light";
      const cur = getStored() || sys;
      const next = cur === "dark" ? "light" : "dark";
      if (next === sys) {
        try { localStorage.removeItem(SCHEME_KEY); } catch (_) {}
        meta.content = "light dark";
      } else {
        try { localStorage.setItem(SCHEME_KEY, next); } catch (_) {}
        meta.content = next;
      }
    });

    window.addEventListener("storage", (e) => {
      if (e.key === SCHEME_KEY) {
        meta.content = (e.newValue === "light" || e.newValue === "dark") ? e.newValue : "light dark";
      }
    });
  }

  // Light-dismiss fallback for browsers without <dialog closedby="any"> (Safari)
  function attachLightDismissFallback(dialog) {
    if (!dialog || ("closedBy" in HTMLDialogElement.prototype)) return;
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside = (
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width
      );
      if (!inside) dialog.close();
    });
  }

  function allPosts() {
    return [...state.userPosts, ...COMM.posts];
  }

  function renderPosts() {
    const grid = document.getElementById("postsGrid");
    const list = allPosts();
    document.getElementById("statPosts").textContent = String(list.length);

    grid.innerHTML = list.map((p) => {
      const extraC = (state.userComments[p.id] || []).length;
      const totalC = (p.comments || []).length + extraC;
      const liked = state.likes.has(p.id);
      const likes = (p.likes || 0) + (liked ? 1 : 0);
      return `
        <article class="post-card">
          <div class="post-meta-top">
            <span class="post-tag">${esc(p.tag)}</span>
            <span>${esc(p.time)} · ${esc(p.views || 1)} 浏览</span>
          </div>
          <button type="button" class="post-title-btn" data-open-post="${esc(p.id)}">${esc(p.title)}</button>
          <p class="post-summary">${esc(p.summary)}</p>
          <div class="post-foot">
            <span class="post-author">
              <strong>${esc(p.author)}</strong>
              <span class="badge-rank">${esc(p.badge || "玩家")}</span>
            </span>
            <span class="post-foot-right">
              <span>赞 ${likes}</span>
              <span>评 ${totalC}</span>
              ${p.relatedGame ? `<a class="post-go" href="${esc(p.relatedGame.u)}" target="_blank" rel="noopener noreferrer">${esc(p.relatedGame.n)} ↗</a>` : ""}
            </span>
          </div>
        </article>
      `;
    }).join("");
  }

  function openPostModal(postId) {
    const post = allPosts().find((p) => p.id === postId);
    if (!post) return;

    const dlg = document.getElementById("postDialog");
    document.getElementById("dlgPostTag").textContent = `${post.tag} · ${post.author} · ${post.time}`;
    document.getElementById("dlgPostTitle").textContent = post.title;

    const liked = state.likes.has(post.id);
    const likes = (post.likes || 0) + (liked ? 1 : 0);
    const comments = [...(post.comments || []), ...(state.userComments[post.id] || [])];

    const linkBox = post.linkCard ? `
      <div class="dlg-link-box">
        <div>
          <strong>${esc(post.linkCard.n)}</strong>
          <div style="font-size:12.5px;color:var(--muted);margin-top:2px;">${esc(post.linkCard.note)}</div>
        </div>
        <a class="btn btn--ember" href="${esc(post.linkCard.u)}" target="_blank" rel="noopener noreferrer">直达访问 ↗</a>
      </div>
    ` : (post.relatedGame ? `
      <div class="dlg-link-box">
        <div><strong>关联直达：${esc(post.relatedGame.n)}</strong></div>
        <a class="btn btn--ember" href="${esc(post.relatedGame.u)}" target="_blank" rel="noopener noreferrer">前往官网 / 游戏 ↗</a>
      </div>
    ` : "");

    document.getElementById("dlgPostBody").innerHTML = `
      ${(post.body || []).map((para) => `<p>${esc(para)}</p>`).join("")}
      ${linkBox}
      <div style="display:flex;align-items:center;gap:10px;margin-top:14px;">
        <button type="button" class="btn${liked ? " btn--ember" : ""}" id="dlgLikeBtn">
          ${liked ? "已点赞" : "点赞支持"} (${likes})
        </button>
      </div>
      <div class="comments-wrap">
        <h3 style="margin:0 0 12px;font-size:15px;">玩家回复 (${comments.length})</h3>
        <div id="dlgCommentsList">
          ${comments.length ? comments.map((c) => `
            <div class="comment-item">
              <div class="comment-meta"><strong>${esc(c.author)}</strong> · ${esc(c.time)}</div>
              <div>${esc(c.text)}</div>
            </div>
          `).join("") : '<p style="color:var(--muted);font-size:13px;">还没有回复，来抢个沙发吧。</p>'}
        </div>
        <form id="commentForm" style="margin-top:12px;">
          <div class="form-field">
            <label for="cAuthor">昵称</label>
            <input id="cAuthor" type="text" placeholder="你的玩家昵称（默认：篝火旅人）">
          </div>
          <div class="form-field">
            <label for="cText">发表评论</label>
            <textarea id="cText" required placeholder="聊聊你的看法或推荐一款同类神作..."></textarea>
          </div>
          <button type="submit" class="btn btn--ember">提交回复</button>
        </form>
      </div>
    `;

    document.getElementById("dlgLikeBtn").addEventListener("click", () => {
      if (state.likes.has(post.id)) state.likes.delete(post.id);
      else state.likes.add(post.id);
      saveKey(LIKES_KEY, [...state.likes]);
      renderPosts();
      openPostModal(post.id);
    });

    document.getElementById("commentForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const author = (document.getElementById("cAuthor").value || "").trim() || "篝火旅人";
      const text = (document.getElementById("cText").value || "").trim();
      if (!text) return;
      if (!state.userComments[post.id]) state.userComments[post.id] = [];
      state.userComments[post.id].push({ author, time: "刚刚", text });
      saveKey(USER_COMMENTS_KEY, state.userComments);
      renderPosts();
      openPostModal(post.id);
      showToast("评论已发布");
    });

    if (!dlg.open) dlg.showModal();
  }

  function renderLfg() {
    const grid = document.getElementById("lfgGrid");
    const list = [...state.userLfg, ...COMM.lfg];
    grid.innerHTML = list.map((item) => `
      <article class="lfg-card">
        <div class="lfg-top">
          <a class="lfg-game" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.game)} ↗</a>
          <span class="lfg-slots">${esc(item.slots)}</span>
        </div>
        <p class="lfg-mode">${esc(item.mode)}</p>
        <div class="lfg-tags">
          <span>${esc(item.platform)}</span>
          <span>· ${esc(item.voice)}</span>
          <span>· 房主：${esc(item.host)}</span>
        </div>
        <div class="lfg-acts">
          <button type="button" class="mini-btn" data-copy-code="${esc(item.code)}">复制房号 ${esc(item.code)}</button>
          <a class="mini-btn" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">进入游戏 ↗</a>
        </div>
      </article>
    `).join("");
  }

  function renderSidebar() {
    const rankList = document.getElementById("rankList");
    rankList.innerHTML = COMM.topRated.map((item, i) => `
      <li class="rank-item">
        <a href="${esc(item.u)}" target="_blank" rel="noopener noreferrer">
          <span class="rank-left">
            <span class="rank-num">0${i + 1}</span>
            <span class="rank-name">${esc(item.n)}</span>
          </span>
          <span class="rank-score">${esc(item.s)}</span>
        </a>
      </li>
    `).join("");

    const quickWeb = [
      { n: "Poki 游戏厅", u: "https://poki.com" },
      { n: "TETR.IO", u: "https://tetr.io" },
      { n: "Gartic Phone", u: "https://garticphone.com" },
      { n: "Slow Roads", u: "https://slowroads.io" },
      { n: "无限合成", u: "https://neal.fun/infinite-craft" },
      { n: "Lichess 象棋", u: "https://lichess.org" }
    ];
    document.getElementById("quickWebList").innerHTML = quickWeb.map((w) => `
      <a class="quick-web-item" href="${esc(w.u)}" target="_blank" rel="noopener noreferrer">
        <span>${esc(w.n)}</span><span aria-hidden="true">↗</span>
      </a>
    `).join("");
  }

  function updateCounts() {
    let web = 0, free = 0, coop = 0, multi = 0, single = 0, hot = 0;
    for (const g of flatGames) {
      const t = g.t || [];
      if (t.includes("web")) web++;
      if (t.includes("free")) free++;
      if (t.includes("coop")) coop++;
      if (t.includes("multi")) multi++;
      if (t.includes("single")) single++;
      if (t.includes("hot")) hot++;
    }
    document.getElementById("statGames").textContent = String(flatGames.length);
    document.getElementById("statWish").textContent = String(state.wish.size);
    document.getElementById("cntAll").textContent = String(flatGames.length);
    document.getElementById("cntWeb").textContent = String(web);
    document.getElementById("cntFree").textContent = String(free);
    document.getElementById("cntCoop").textContent = String(coop);
    document.getElementById("cntMulti").textContent = String(multi);
    document.getElementById("cntSingle").textContent = String(single);
    document.getElementById("cntHot").textContent = String(hot);
    document.getElementById("cntWish").textContent = String(state.wish.size);
  }

  function matchesGame(g, cat) {
    if (state.plat !== "all" && !(g.p || []).includes(state.plat)) return false;
    if (state.tag === "wish" && !state.wish.has(g.u)) return false;
    if (state.tag !== "all" && state.tag !== "wish" && !(g.t || []).includes(state.tag)) return false;
    if (state.q) {
      const hay = `${g.n} ${g.d} ${g.u} ${(g.p || []).join(" ")} ${cat.name} ${cat.en}`.toLowerCase();
      for (const word of state.q.toLowerCase().split(/\s+/).filter(Boolean)) {
        if (!hay.includes(word)) return false;
      }
    }
    return true;
  }

  function renderGames() {
    const rail = document.getElementById("catRail");
    const container = document.getElementById("gameSections");
    const status = document.getElementById("gamesStatus");

    let shown = 0;
    const railHtml = [];
    const secHtml = [];

    GAME_CATS.forEach((cat, idx) => {
      const num = String(idx + 1).padStart(2, "0");
      const matched = cat.games.filter((g) => matchesGame(g, cat));
      shown += matched.length;

      if (matched.length > 0) {
        railHtml.push(`<a class="cat-jump" href="#gsec-${esc(cat.id)}">${num} ${esc(cat.name)} (${matched.length})</a>`);

        // Defer rendering strictly on below-the-fold sections (idx >= 2)
        const deferCls = idx >= 2 ? " game-sec--deferred" : "";
        const cards = matched.map((g) => {
          const saved = state.wish.has(g.u);
          const isWeb = (g.t || []).includes("web");
          const plats = (g.p || []).slice(0, 3).map((p) => `<span class="plat-tag">${esc(p)}</span>`).join("");
          return `
            <article class="gcard">
              <a class="gcard-link" href="${esc(g.u)}" target="_blank" rel="noopener noreferrer">
                <div class="gcard-top">
                  <span class="score-pill">${esc(g.s.toFixed(1))}</span>
                  <span class="gcard-name">${esc(g.n)}</span>
                </div>
                <p class="gcard-desc">${esc(g.d)}</p>
                <div class="gcard-foot">
                  <span class="plat-list">${plats}</span>
                  <span class="go-badge${isWeb ? " go-badge--web" : ""}">${esc(g.a || "直达官网")} ↗</span>
                </div>
              </a>
              <button type="button" class="wish-btn" data-wish="${esc(g.u)}" aria-pressed="${saved ? "true" : "false"}" aria-label="${saved ? "移出想玩" : "加入想玩"} ${esc(g.n)}" title="${saved ? "移出想玩" : "加入想玩"}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="${saved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
              </button>
            </article>
          `;
        }).join("");

        secHtml.push(`
          <section class="game-sec${deferCls}" id="gsec-${esc(cat.id)}">
            <div class="gsec-head">
              <div class="gsec-left">
                <span class="gsec-num">${num}</span>
                <h3 class="gsec-title">${esc(cat.name)}</h3>
                <span class="gsec-en">${esc(cat.en)}</span>
              </div>
              <span class="sec-sub">${matched.length} 款</span>
              <p class="gsec-desc">${esc(cat.desc)}</p>
            </div>
            <div class="games-grid">${cards}</div>
          </section>
        `);
      }
    });

    rail.innerHTML = railHtml.join("");
    if (!secHtml.length) {
      container.innerHTML = `
        <div class="empty-box">
          <h3 style="margin:0 0 8px;">未找到符合条件的游戏</h3>
          <p style="margin:0 0 16px;color:var(--muted);font-size:13.5px;">${state.tag === "wish" && state.wish.size === 0 ? "你还没有收藏想玩的游戏，点击任意卡片右上角星标即可加入清单。" : "试试切换平台或清空搜索关键词。"}</p>
          <button type="button" class="btn btn--ember" id="resetGamesBtn">恢复显示全部游戏</button>
        </div>
      `;
      document.getElementById("resetGamesBtn").addEventListener("click", resetFilters);
    } else {
      container.innerHTML = secHtml.join("");
    }

    status.textContent = `当前显示 ${shown} / ${flatGames.length} 款游戏`;
    document.getElementById("statWish").textContent = String(state.wish.size);
    document.getElementById("cntWish").textContent = String(state.wish.size);
  }

  function resetFilters() {
    state.q = "";
    state.plat = "all";
    state.tag = "all";
    document.getElementById("searchInput").value = "";
    document.getElementById("clearSearchBtn").classList.remove("is-on");
    document.querySelectorAll("#platFilters .pill").forEach((b) => b.classList.toggle("is-active", b.dataset.plat === "all"));
    document.querySelectorAll("#tagFilters .pill").forEach((b) => b.classList.toggle("is-active", b.dataset.tag === "all"));
    renderGames();
  }

  function pickRandomGame() {
    if (!flatGames.length) return;
    const g = flatGames[Math.floor(Math.random() * flatGames.length)];
    document.getElementById("randCat").textContent = `今晚抽中 · ${g.catName} · 评分 ${g.s.toFixed(1)}`;
    document.getElementById("randName").textContent = g.n;
    document.getElementById("randDesc").textContent = `${g.d}（平台：${(g.p || []).join(" / ")}）`;
    const link = document.getElementById("randLink");
    link.href = g.u;
    link.textContent = `${g.a || "直达官网"} ↗`;
    document.getElementById("randomBox").hidden = false;
  }

  function openCompose(mode) {
    state.composeMode = mode;
    const dlg = document.getElementById("composeDialog");
    document.getElementById("postFields").hidden = mode !== "post";
    document.getElementById("lfgFields").hidden = mode !== "lfg";
    document.getElementById("modePostBtn").classList.toggle("is-active", mode === "post");
    document.getElementById("modeLfgBtn").classList.toggle("is-active", mode === "lfg");
    if (!dlg.open) dlg.showModal();
  }

  function bindEvents() {
    const postDlg = document.getElementById("postDialog");
    const composeDlg = document.getElementById("composeDialog");
    attachLightDismissFallback(postDlg);
    attachLightDismissFallback(composeDlg);

    document.getElementById("closePostDlg").addEventListener("click", () => postDlg.close());
    document.getElementById("closeComposeDlg").addEventListener("click", () => composeDlg.close());
    document.getElementById("cancelComposeBtn").addEventListener("click", () => composeDlg.close());

    document.getElementById("openComposeBtn").addEventListener("click", () => openCompose("post"));
    document.getElementById("newPostBtn").addEventListener("click", () => openCompose("post"));
    document.getElementById("newLfgBtn").addEventListener("click", () => openCompose("lfg"));
    document.getElementById("modePostBtn").addEventListener("click", () => openCompose("post"));
    document.getElementById("modeLfgBtn").addEventListener("click", () => openCompose("lfg"));

    document.getElementById("composeForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (state.composeMode === "post") {
        const title = document.getElementById("fTitle").value.trim();
        const tag = document.getElementById("fTag").value;
        const author = document.getElementById("fAuthor").value.trim() || "篝火玩家";
        const bodyRaw = document.getElementById("fBody").value.trim();
        if (!title || !bodyRaw) { showToast("请填写帖子标题与正文"); return; }
        const paragraphs = bodyRaw.split(/\n+/).map((x) => x.trim()).filter(Boolean);
        state.userPosts.unshift({
          id: "user-" + Date.now(),
          tag,
          title,
          author,
          badge: "社区玩家",
          time: "刚刚",
          views: 1,
          likes: 1,
          summary: paragraphs[0].slice(0, 90),
          body: paragraphs,
          comments: []
        });
        saveKey(USER_POSTS_KEY, state.userPosts);
        renderPosts();
        e.target.reset();
        composeDlg.close();
        showToast("讨论帖已发布到篝火茶馆");
      } else {
        const game = document.getElementById("lGame").value.trim();
        const mode = document.getElementById("lMode").value.trim();
        const plat = document.getElementById("lPlat").value.trim() || "PC 联机";
        const code = document.getElementById("lCode").value.trim() || "BONFIRE";
        if (!game || !mode) { showToast("请填写游戏名与玩法说明"); return; }
        const matched = flatGames.find((g) => g.n.toLowerCase().includes(game.toLowerCase()));
        state.userLfg.unshift({
          game,
          url: matched ? matched.u : "https://store.steampowered.com",
          mode,
          platform: plat,
          slots: "招募中",
          voice: "可开麦",
          host: "我",
          code
        });
        saveKey(USER_LFG_KEY, state.userLfg);
        renderLfg();
        e.target.reset();
        composeDlg.close();
        showToast("组队招募已发布");
      }
    });

    const searchInput = document.getElementById("searchInput");
    const clearBtn = document.getElementById("clearSearchBtn");
    let tid = 0;
    searchInput.addEventListener("input", () => {
      state.q = searchInput.value.trim();
      clearBtn.classList.toggle("is-on", state.q.length > 0);
      clearTimeout(tid);
      tid = setTimeout(renderGames, 80);
    });

    clearBtn.addEventListener("click", () => {
      searchInput.value = "";
      state.q = "";
      clearBtn.classList.remove("is-on");
      searchInput.focus();
      renderGames();
    });

    document.getElementById("platFilters").addEventListener("click", (e) => {
      const b = e.target.closest(".pill");
      if (!b) return;
      state.plat = b.dataset.plat || "all";
      document.querySelectorAll("#platFilters .pill").forEach((x) => x.classList.toggle("is-active", x === b));
      renderGames();
    });

    document.getElementById("tagFilters").addEventListener("click", (e) => {
      const b = e.target.closest(".pill");
      if (!b) return;
      state.tag = b.dataset.tag || "all";
      document.querySelectorAll("#tagFilters .pill").forEach((x) => x.classList.toggle("is-active", x === b));
      renderGames();
    });

    document.getElementById("randomGameBtn").addEventListener("click", pickRandomGame);
    document.getElementById("randNextBtn").addEventListener("click", pickRandomGame);
    document.getElementById("randCloseBtn").addEventListener("click", () => {
      document.getElementById("randomBox").hidden = true;
    });

    document.addEventListener("click", (e) => {
      const openPost = e.target.closest("[data-open-post]");
      if (openPost) {
        openPostModal(openPost.getAttribute("data-open-post"));
        return;
      }

      const copyBtn = e.target.closest("[data-copy-code]");
      if (copyBtn) {
        const code = copyBtn.getAttribute("data-copy-code") || "";
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(() => showToast(`已复制房号：${code}`)).catch(() => showToast(`房号：${code}`));
        } else {
          showToast(`房号：${code}`);
        }
        return;
      }

      const wishBtn = e.target.closest("[data-wish]");
      if (wishBtn) {
        const u = wishBtn.getAttribute("data-wish");
        if (state.wish.has(u)) state.wish.delete(u);
        else state.wish.add(u);
        saveKey(WISH_KEY, [...state.wish]);
        if (state.tag === "wish") {
          renderGames();
        } else {
          const on = state.wish.has(u);
          wishBtn.setAttribute("aria-pressed", String(on));
          const svg = wishBtn.querySelector("svg");
          if (svg) svg.setAttribute("fill", on ? "currentColor" : "none");
          document.getElementById("statWish").textContent = String(state.wish.size);
          document.getElementById("cntWish").textContent = String(state.wish.size);
        }
      }
    });

    document.addEventListener("keydown", (e) => {
      if (postDlg.open || composeDlg.open) return;
      const tag = (document.activeElement && document.activeElement.tagName) || "";
      if ((e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      } else if (e.key === "Escape" && document.activeElement === searchInput) {
        if (state.q) {
          searchInput.value = "";
          state.q = "";
          clearBtn.classList.remove("is-on");
          renderGames();
        } else {
          searchInput.blur();
        }
      }
    });
  }

  loadStore();
  initTheme();
  renderPosts();
  renderLfg();
  renderSidebar();
  updateCounts();
  renderGames();
  bindEvents();
})();
