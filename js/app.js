/* ===== Логика сайта-приглашения ===== */
(function () {
  const CFG = window.SITE_CONFIG;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  /* ---------- Переключение экранов ---------- */
  const SCREENS = ["gate", "confession", "counter", "ask", "activities", "reasons", "gallery", "ticket"];
  let current = "gate";

  function show(id) {
    if (!SCREENS.includes(id)) return;
    $$(".screen").forEach((s) => s.classList.remove("active"));
    const el = document.getElementById(id);
    el.classList.add("active");
    current = id;
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (id === "gallery") loadGalleryPhotos();
    // стрелка на кнопку музыки — только на первом экране
    document.querySelector(".music-arrow").classList.toggle("show", id === "gate");
  }

  /* ---------- Защита фото: расшифровка после ввода даты ----------
     Файлы вида *.jpg.enc зашифрованы AES-256-GCM.
     Ключ выводится из даты, которую она ввела на первом экране.
     Пока фото не прислали — работает обратный путь на обычные .jpg (заглушки). */
  let photoPass = null; // запоминаем только после успешного ввода даты

  async function deriveKey(passphrase, salt) {
    const base = await window.crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(passphrase),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    return window.crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 200000, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
  }

  async function decryptFile(url, passphrase) {
    const resp = await fetch(url);
    if (!resp.ok) {
      const err = new Error("not found");
      err.name = "NotFoundError";
      throw err;
    }
    const buf = new Uint8Array(await resp.arrayBuffer());
    if (buf.length < 4 + 1 + 16 + 12 + 16) throw new Error("файл повреждён");
    const magic = String.fromCharCode(buf[0], buf[1], buf[2], buf[3]);
    if (magic !== "KXPH") throw new Error("не тот формат");
    // раскладка: magic(4) + version(1) + salt(16) + iv(12) + ciphertext+tag
    const salt = buf.slice(5, 21);
    const iv = buf.slice(21, 33);
    const data = buf.slice(33);
    const key = await deriveKey(passphrase, salt);
    const plain = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    return new Blob([plain], { type: "image/jpeg" });
  }

  async function loadPhoto(name, box) {
    // путь 1: зашифрованное фото (только если введена верная дата)
    if (photoPass && window.crypto && window.crypto.subtle) {
      try {
        const blob = await decryptFile(`assets/photos/${name}.jpg.enc`, photoPass);
        box.innerHTML = "";
        const img = document.createElement("img");
        img.src = URL.createObjectURL(blob);
        img.alt = "";
        box.appendChild(img);
        return;
      } catch (e) {
        if (e.name !== "NotFoundError") console.warn("Расшифровка не удалась:", e.message);
        // not found — пробуем обычный файл ниже
      }
    }
    // путь 2: обычный .jpg (заглушка, пока фото не подключены)
    const img = new Image();
    img.src = `assets/photos/${name}.jpg`;
    img.alt = "";
    img.onload = () => {
      box.innerHTML = "";
      box.appendChild(img);
    };
  }

  /* ---------- Падающие стикеры + сердечки и лапки на фоне ---------- */
  const RAIN_ON = true;
  const rainEl = $("#rain");
  const RAIN_STICKER_COUNT = 6;
  const RAIN_EMOJI = ["❤️", "💕", "🐾", "🐱", "💗"];
  if (RAIN_ON)
    setInterval(() => {
      if (document.hidden || rainEl.children.length > 22) return;
      const stickers = rainEl.querySelectorAll("img").length;
      const emojis = rainEl.querySelectorAll("span").length;
      if (stickers < 8 && (emojis >= 12 || Math.random() < 0.5)) {
        // стикер-котик
        const img = document.createElement("img");
        img.src = `assets/stickers/rain-${1 + Math.floor(Math.random() * RAIN_STICKER_COUNT)}.webp`;
        img.alt = "";
        img.style.left = Math.random() * 90 + "vw";
        const size = 38 + Math.random() * 42;
        img.style.width = size + "px";
        img.style.height = size + "px";
        img.style.animationDuration = 9 + Math.random() * 8 + "s";
        rainEl.appendChild(img);
        img.addEventListener("animationend", () => img.remove());
      } else if (emojis < 12) {
        // сердечко или лапка
        const span = document.createElement("span");
        span.textContent = RAIN_EMOJI[Math.floor(Math.random() * RAIN_EMOJI.length)];
        span.style.left = Math.random() * 92 + "vw";
        span.style.fontSize = 14 + Math.random() * 14 + "px";
        span.style.animationDuration = 8 + Math.random() * 8 + "s";
        rainEl.appendChild(span);
        span.addEventListener("animationend", () => span.remove());
      }
    }, 700);

  /* ---------- Музыка ---------- */
  const bgm = $("#bgm");
  const musicBtn = $("#music-btn");
  if (CFG.musicSrc) bgm.src = CFG.musicSrc;
  musicBtn.addEventListener("click", () => {
    if (bgm.paused) {
      bgm.play().then(() => musicBtn.classList.add("playing")).catch(() => {});
    } else {
      bgm.pause();
      musicBtn.classList.remove("playing");
    }
  });

  /* ---------- Экран 1: дата ---------- */
  const MONTHS = [
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря",
  ];
  const daySel = $("#d-day");
  const monthSel = $("#d-month");
  const yearSel = $("#d-year");

  for (let d = 1; d <= 31; d++) {
    daySel.insertAdjacentHTML("beforeend", `<option value="${d}">${d}</option>`);
  }
  MONTHS.forEach((m, i) => {
    monthSel.insertAdjacentHTML("beforeend", `<option value="${i + 1}">${m}</option>`);
  });
  for (let y = 2024; y <= 2026; y++) {
    yearSel.insertAdjacentHTML("beforeend", `<option value="${y}">${y}</option>`);
  }
  // По умолчанию — «выбрать», дату она подставит сама
  [daySel, monthSel, yearSel].forEach((sel) => {
    sel.insertAdjacentHTML("afterbegin", `<option value="" selected disabled>выбрать</option>`);
  });

  $("#gate-btn").addEventListener("click", () => {
    const d = Number(daySel.value);
    const m = Number(monthSel.value);
    const y = Number(yearSel.value);
    const ok = d === CFG.correctDate.day && m === CFG.correctDate.month && y === CFG.correctDate.year;
    const wrong = $("#gate-wrong");
    if (ok) {
      wrong.classList.add("hidden");
      // ключ от фото = та самая дата (ровно в таком виде, каким шифровали)
      const pad = (n) => String(n).padStart(2, "0");
      photoPass = `${pad(d)}.${pad(m)}.${y}`;
      show("confession");
      startConfession();
    } else {
      wrong.classList.remove("hidden");
      wrong.style.animation = "none";
      void wrong.offsetWidth; // перезапуск анимации тряски
      wrong.style.animation = "";
    }
  });

  /* ---------- Экран 2: признание (печатная машинка) ---------- */
  const confText = $("#confession-text");
  const heartBtn = $("#heart-btn");

  function startConfession() {
    confText.textContent = "";
    confText.classList.remove("done");
    heartBtn.classList.add("hidden");

    let i = 0;
    const type = () => {
      if (current !== "confession") return;
      confText.textContent = CFG.confession.slice(0, i);
      i++;
      if (i <= CFG.confession.length) {
        setTimeout(type, CFG.confession[i - 1] === "\n" ? 260 : 42);
      } else {
        confText.classList.add("done");
        setTimeout(() => {
          if (current === "confession") heartBtn.classList.remove("hidden");
        }, 1000);
      }
    };
    type();
  }

  heartBtn.addEventListener("click", () => {
    show("counter");
    startCounter();
  });

  /* ---------- Экран 3: счётчик ---------- */
  let counterTimer = null;

  function startCounter() {
    const start = new Date(CFG.startDate + "T00:00:00");
    const tick = () => {
      const diff = Date.now() - start.getTime();
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const minutes = Math.floor((diff % 3600000) / 60000);
      $("#cnt-days").textContent = days.toLocaleString("ru-RU");
      $("#cnt-rest").textContent = `${hours} часов и ${minutes} минут`;
    };
    tick();
    clearInterval(counterTimer);
    counterTimer = setInterval(tick, 20000);
  }

  $("#to-ask").addEventListener("click", () => show("ask"));

  /* ---------- Экран 4: свидание, кнопка «Нет» убегает ---------- */
  const noBtn = $("#no-btn");
  const sadCat = $("#sad-cat");
  const noNote = $("#no-note");
  let noAttempts = 0;

  function escapeNo() {
    if (noAttempts >= 5) return;
    noAttempts++;
    const card = noBtn.closest(".card");
    const rect = card.getBoundingClientRect();
    const maxX = rect.width - noBtn.offsetWidth - 16;
    const maxY = rect.height - noBtn.offsetHeight - 16;
    const x = 8 + Math.random() * Math.max(maxX, 0);
    const y = 8 + Math.random() * Math.max(maxY, 0);
    noBtn.style.position = "absolute";
    noBtn.style.left = x + "px";
    noBtn.style.top = y + "px";
    noBtn.style.zIndex = "5";

    sadCat.classList.remove("hidden");
    if (noAttempts >= 5) {
      noBtn.classList.add("hidden");
      noNote.textContent = "Похоже, ты уже согласна 😸";
      noNote.classList.remove("hidden");
    }
  }

  noBtn.addEventListener("mouseenter", escapeNo);
  noBtn.addEventListener("click", escapeNo);
  noBtn.addEventListener("touchstart", escapeNo, { passive: true });

  $("#yes-btn").addEventListener("click", () => {
    show("activities");
  });

  /* ---------- Экран 5: выбор активности + Telegram ---------- */
  async function notifyTelegram(text) {
    if (!CFG.telegramToken || !CFG.telegramChatId) return;
    try {
      await fetch(`https://api.telegram.org/bot${CFG.telegramToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: CFG.telegramChatId, text }),
      });
    } catch (e) {
      console.warn("Telegram notify failed", e);
    }
  }

  $$(".act-card").forEach((card) => {
    card.addEventListener("click", () => {
      $$(".act-card").forEach((c) => c.classList.remove("selected"));
      card.classList.add("selected");
      const choice = card.dataset.act;
      $("#act-status").classList.remove("hidden");
      $("#to-reasons").classList.remove("hidden");
      notifyTelegram(`🐾 Кися выбрала свидание: ${choice}`);
    });
  });

  $("#to-reasons").addEventListener("click", () => show("reasons"));

  /* ---------- ЭКРАН 6: конвертики с причинами ---------- */
  const openedReasons = new Set();

  $$(".env").forEach((env) => {
    env.addEventListener("click", () => {
      const idx = Number(env.dataset.idx);
      const box = $("#reason-photo");
      box.innerHTML = '<img class="icon icon-lg" src="assets/icons/photo.svg" alt="" />';
      loadPhoto(`reason-${idx + 1}`, box);
      $("#reason-text").textContent = CFG.reasons[idx];
      $("#reason-card").classList.remove("hidden");
      openedReasons.add(idx);
      env.classList.add("opened");
      if (openedReasons.size === 5) {
        $("#to-gallery").classList.remove("hidden");
      }
    });
  });

  $("#reason-close").addEventListener("click", () => {
    $("#reason-card").classList.add("hidden");
    if (openedReasons.size === 5) $("#to-gallery").classList.remove("hidden");
  });

  $("#to-gallery").addEventListener("click", () => show("gallery"));

  /* ---------- ЭКРАН 7: галерея ---------- */
  // Собираем слайды по конфигу (по числу зашифрованных gallery-N.jpg.enc)
  const slider = $("#slider");
  const slideTotal = CFG.galleryCount || 5;
  const slideBoxes = [];
  const loadedSlides = new Set();
  $("#slide-total").textContent = slideTotal;
  for (let i = 1; i <= slideTotal; i++) {
    const slide = document.createElement("div");
    slide.className = "slide";
    slide.innerHTML = '<div class="photo"><img class="icon icon-lg" src="assets/icons/photo.svg" alt="" /></div>';
    slider.appendChild(slide);
    slideBoxes.push(slide.querySelector(".photo"));
  }
  // счётчик «N / 31» + подгрузка фото по мере листания
  function ensureSlide(i) {
    if (i < 0 || i >= slideTotal || loadedSlides.has(i) || !slideBoxes[i]) return;
    loadedSlides.add(i);
    loadPhoto(`gallery-${i + 1}`, slideBoxes[i]);
  }

  slider.addEventListener(
    "scroll",
    () => {
      const w = slider.firstElementChild ? slider.firstElementChild.offsetWidth + 14 : 1;
      const idx = Math.min(slideTotal, Math.max(1, Math.round(slider.scrollLeft / w) + 1));
      $("#slide-idx").textContent = idx;
      ensureSlide(idx - 2);
      ensureSlide(idx - 1);
      ensureSlide(idx);
      ensureSlide(idx + 1);
    },
    { passive: true }
  );

  let galleryLoaded = false;
  function loadGalleryPhotos() {
    if (galleryLoaded) return;
    galleryLoaded = true;
    ensureSlide(0);
    ensureSlide(1);
  }

  $("#to-ticket").addEventListener("click", () => show("ticket"));

  /* ---------- ЭКРАН 8: билет ---------- */
  $("#restart").addEventListener("click", () => {
    location.reload();
  });

  /* ---------- Старт ---------- */
  show("gate");
})();
