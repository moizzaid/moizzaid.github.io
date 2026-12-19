// CekResiKu client script. No dependencies. API data is only rendered with textContent.
(function () {
  "use strict";

  const COURIER_META = {
    lion: { name: "Lion Parcel", short: "LP", accent: 1, officialUrl: "https://lionparcel.com/track", officialLabel: "Lacak resmi di Lion Parcel" },
    jnt_cargo: { name: "J&T Cargo", short: "JC", accent: 2, officialUrl: "https://jtcargo.id/networkQuery", officialLabel: "Lacak resmi di J&T Cargo" },
    jne: { name: "JNE", short: "JNE", accent: 3, officialUrl: "https://www.jne.co.id/tracking-package", officialLabel: "Lacak resmi di JNE" },
    jnt: { name: "J&T Express", short: "JT", accent: 4, officialUrl: "https://jet.co.id/track", officialLabel: "Lacak resmi di J&T Express" },
    sicepat: { name: "SiCepat Express", short: "SC", accent: 5, officialUrl: "https://www.sicepat.com/checkAwb", officialLabel: "Lacak resmi di SiCepat" },
    anteraja: { name: "AnterAja", short: "AA", accent: 6, officialUrl: "https://anteraja.id/tracking", officialLabel: "Lacak resmi di AnterAja" },
    ninja: { name: "Ninja Xpress", short: "NX", accent: 7, officialUrl: "https://www.ninjaxpress.co/id-id/tracking", officialLabel: "Lacak resmi di Ninja Xpress" },
    sap: { name: "SAP Express", short: "SAP", accent: 8, officialUrl: "https://www.sapx.id/id/cek-awb", officialLabel: "Lacak resmi di SAP Express" },
    spx: { name: "SPX (Shopee Express)", short: "SPX", accent: 9, officialUrl: "https://spx.co.id/track", officialLabel: "Lacak resmi di SPX" },
    idx: { name: "ID Express", short: "IDX", accent: 10, officialUrl: "https://idexpress.com/lacak-paket", officialLabel: "Lacak resmi di ID Express" },
    paxel: { name: "Paxel", short: "PX", accent: 11, officialUrl: "https://paxel.co/tracking", officialLabel: "Lacak resmi di Paxel" },
  };

  const ICON_PATHS = {
    check: '<path d="m5 12.5 4.2 4.2L19 6.8"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
    external: '<path d="M14 4h6v6"/><path d="M10 14 20 4"/><path d="M14 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h4"/>',
    pin: '<path d="M12 21s7-5.3 7-11a7 7 0 1 0-14 0c0 5.7 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    truck: '<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  };

  const RECENT_KEY = "cekkresiku_recent_v1";
  const RESI_PATTERN = /^[A-Za-z0-9-]{6,40}$/;
  // GitHub Pages is a static preview and has no Node.js backend.
  const STATIC_PREVIEW = /\.github\.io$/i.test(window.location.hostname) || window.location.protocol === "file:";

  let requestSeq = 0;
  let activeContext = null;
  let toastTimer = null;

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $all(selector, root) {
    return Array.from((root || document).querySelectorAll(selector));
  }

  function iconEl(name, className) {
    const tpl = document.createElement("template");
    tpl.innerHTML = `<svg class="${className || "icon"}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ""}</svg>`;
    return tpl.content.firstElementChild;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function showToast(message) {
    const toast = $("[data-toast]");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 2400);
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  // ---------- Clipboard ----------
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall through to the legacy path.
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.className = "copy-helper";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  // ---------- Recent searches (localStorage only) ----------
  function readRecent() {
    try {
      const raw = window.localStorage.getItem(RECENT_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && typeof item.resi === "string" && RESI_PATTERN.test(item.resi))
        .slice(0, 6);
    } catch {
      return [];
    }
  }

  function writeRecent(list) {
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 6)));
    } catch {
      // Storage can be blocked or full. Recent searches are optional.
    }
  }

  function courierNameFor(code) {
    if (!code) return "Deteksi otomatis";
    return (COURIER_META[code] && COURIER_META[code].name) || code;
  }

  function saveRecent(resi, courier, data) {
    const code = courier || (data && data.courier && data.courier.code) || "";
    let name = (data && data.courier && data.courier.name) || courierNameFor(code);
    if (!courier && !name) name = "Deteksi otomatis";
    const clean = String(resi).toUpperCase();
    const list = readRecent().filter((item) => !(item.resi === clean && (item.courier || "") === (code || "")));
    list.unshift({ resi: clean, courier: code || "", name, at: new Date().toISOString() });
    writeRecent(list.slice(0, 6));
    renderRecent();
  }

  function renderRecent() {
    const list = readRecent();
    $all("[data-recent]").forEach((box) => {
      const ul = $("[data-recent-list]", box);
      if (!ul) return;
      ul.replaceChildren();
      if (!list.length) {
        box.hidden = true;
        return;
      }
      box.hidden = false;
      list.forEach((item) => {
        const li = el("li", "recent-item");
        const load = el("button", "recent-load");
        load.type = "button";
        load.dataset.recentResi = item.resi;
        load.dataset.recentCourier = item.courier || "";
        load.title = `Lacak ulang ${item.resi}`;
        load.appendChild(el("span", "recent-resi", item.resi));
        load.appendChild(el("span", "recent-courier", item.name || courierNameFor(item.courier)));

        const copy = el("button", "recent-copy", "Salin");
        copy.type = "button";
        copy.dataset.copy = item.resi;
        copy.setAttribute("aria-label", `Salin nomor resi ${item.resi}`);

        li.appendChild(load);
        li.appendChild(copy);
        ul.appendChild(li);
      });
    });
  }

  // ---------- Dates and status ----------
  function parseDate(value) {
    if (!value) return null;
    let s = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s) && !/([zZ]|[+-]\d{2}:?\d{2})$/.test(s)) {
      s = s.replace(" ", "T") + "+07:00";
    }
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function formatDate(value) {
    const d = parseDate(value);
    if (!d) return value ? String(value) : "Waktu tidak tersedia";
    try {
      const formatted = new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }).format(d);
      return `${formatted} WIB`;
    } catch {
      return d.toISOString();
    }
  }

  function normalizeStatus(rawStatus) {
    const raw = typeof rawStatus === "string" ? rawStatus.trim() : "";
    const s = raw.toLowerCase();
    if (!s) return { tone: "unknown", label: "Status tidak tersedia" };
    if (/(deliver|terkirim|diterima|received|selesai)/.test(s)) return { tone: "delivered", label: "Terkirim" };
    if (/(return|retur|kembali)/.test(s)) return { tone: "returned", label: "Dikembalikan" };
    if (/(fail|gagal|cancel|batal|exception|problem)/.test(s)) return { tone: "failed", label: "Gagal" };
    if (/(shipping|transit|perjalanan|dikirim|in progress|out for delivery|diantar|kurir)/.test(s)) {
      return { tone: "transit", label: "Dalam pengiriman" };
    }
    if (/(pending|created|dibuat|pickup|dijemput|wait|menunggu|process|diproses|order)/.test(s)) {
      return { tone: "process", label: "Diproses" };
    }
    return { tone: "unknown", label: `Status: ${raw}` };
  }

  function providerLabel(source) {
    const p = source && source.provider;
    if (p === "apico") return "api.co.id";
    if (p === "binderbyte") return "BinderByte";
    return "penyedia pelacakan";
  }

  function statusErrorInfo(code) {
    switch (code) {
      case "INVALID_RESI":
        return {
          title: "Format nomor resi belum tepat",
          text: "Gunakan 6–40 karakter berupa huruf, angka, atau tanda hubung. Jangan menambahkan spasi.",
        };
      case "INVALID_COURIER":
        return { title: "Kurir belum dikenali", text: "Pilih kurir dari daftar yang tersedia, atau gunakan deteksi otomatis." };
      case "NOT_FOUND":
        return {
          title: "Nomor resi tidak ditemukan",
          text: "Penyedia pelacakan tidak menemukan data untuk nomor ini. Nomor mungkin salah ketik, paket belum dipindai, atau data belum tersedia di penyedia. Coba lagi beberapa saat lagi dan bandingkan dengan situs resmi kurir.",
        };
      case "QUOTA_EXCEEDED":
        return {
          title: "Kuota pelacakan sedang penuh",
          text: "Penyedia pelacakan sedang membatasi permintaan. Silakan coba lagi nanti atau gunakan tautan resmi kurir.",
        };
      case "COURIER_REQUIRED":
        return {
          title: "Kurir perlu dipilih",
          text: "Penyedia pelacakan membutuhkan pilihan kurir untuk permintaan ini. Pilih kurir yang tertera pada label paket, lalu coba lagi.",
        };
      case "TRACKING_TEST_STAGE":
        return {
          title: "Pelacakan langsung masih dalam tahap pengujian",
          text: "Pelacakan langsung belum diaktifkan untuk publik karena izin penyedia dan uji resi nyata belum selesai. Gunakan tautan resmi kurir di bawah untuk cek status paket Anda.",
        };
      case "NO_PROVIDER_CONFIGURED":
      case "MISSING_CREDENTIALS":
        return {
          title: "Layanan pelacakan belum siap",
          text: "Server pelacakan belum dikonfigurasi dengan kunci penyedia. Gunakan tautan resmi kurir untuk sementara.",
        };
      case "AUTH_FAILED":
        return {
          title: "Akses ke penyedia pelacakan gagal",
          text: "Server tidak dapat diautentikasi oleh penyedia. Pengelola perlu memeriksa konfigurasi server. Gunakan tautan resmi kurir untuk sementara.",
        };
      case "UPSTREAM_UNAVAILABLE":
        return {
          title: "Penyedia pelacakan tidak dapat dihubungi",
          text: "Koneksi ke penyedia pelacakan sedang terganggu. Coba lagi beberapa saat lagi atau buka tautan resmi kurir.",
        };
      case "UPSTREAM_ERROR":
        return {
          title: "Penyedia pelacakan sedang bermasalah",
          text: "Penyedia mengembalikan kesalahan saat memproses nomor resi ini. Coba lagi nanti atau gunakan tautan resmi kurir.",
        };
      case "TIMEOUT":
        return {
          title: "Permintaan terlalu lama",
          text: "Penyedia pelacakan tidak menjawab dalam batas waktu. Periksa koneksi internet Anda, lalu coba lagi.",
        };
      case "NETWORK":
        return {
          title: "Tidak dapat terhubung ke server",
          text: "Periksa koneksi internet Anda, lalu coba lagi. Jika masalah berlanjut, gunakan tautan resmi kurir.",
        };
      default:
        return {
          title: "Pelacakan belum berhasil",
          text: "Terjadi kendala saat memproses permintaan. Coba lagi beberapa saat lagi atau gunakan tautan resmi kurir.",
        };
    }
  }

  // ---------- Result rendering ----------
  function buildOfficialLink(form, courierCode) {
    let url = form && form.dataset.officialUrl;
    let label = form && form.dataset.officialLabel;
    if (!url && courierCode && COURIER_META[courierCode]) {
      url = COURIER_META[courierCode].officialUrl;
      label = COURIER_META[courierCode].officialLabel;
    }
    if (!url) return null;
    const a = el("a", "btn btn-outline btn-sm");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.appendChild(iconEl("external", "icon icon-sm"));
    a.appendChild(document.createTextNode(label || "Buka situs resmi kurir"));
    return a;
  }

  function renderResult(data, form, fallbackResi, fallbackCourier) {
    const output = $("[data-result-output]");
    if (!output) return;
    output.replaceChildren();

    const resi = data.resi || fallbackResi;
    const status = normalizeStatus(data.status || (data.summary && data.summary.status));
    const code = (data.courier && data.courier.code) || fallbackCourier || "";
    const meta = COURIER_META[code];
    const courierName = (data.courier && data.courier.name) || (meta && meta.name) || (code ? courierNameFor(code) : "Kurir tidak disebutkan");
    const markText = (meta && meta.short) || courierName.slice(0, 2).toUpperCase();
    const accent = (meta && meta.accent) || 2;

    const card = el("article", "result-card");
    card.dataset.tone = status.tone;

    const top = el("div", "result-top");
    const identity = el("div", "result-identity");
    identity.appendChild(el("span", `courier-mark result-mark courier-accent-${accent}`, markText));
    const idText = el("div");
    idText.appendChild(el("p", "result-kurir", courierName));
    const resiRow = el("div", "result-resi-row");
    resiRow.appendChild(el("h3", "result-resi", resi));
    const copyBtn = el("button", "copy-btn");
    copyBtn.type = "button";
    copyBtn.dataset.copy = resi;
    copyBtn.setAttribute("aria-label", `Salin nomor resi ${resi}`);
    copyBtn.appendChild(iconEl("copy", "icon"));
    copyBtn.appendChild(el("span", "copy-label", "Salin"));
    resiRow.appendChild(copyBtn);
    idText.appendChild(resiRow);
    identity.appendChild(idText);
    top.appendChild(identity);
    top.appendChild(el("span", `status-badge status-${status.tone}`, status.label));
    card.appendChild(top);

    const body = el("div", "result-body");

    const metaList = el("ul", "result-meta");
    const addMeta = (label, value) => {
      if (value === undefined || value === null || value === "") return;
      const li = el("li");
      li.appendChild(document.createTextNode(`${label}: `));
      li.appendChild(el("strong", "", value));
      metaList.appendChild(li);
    };
    addMeta("Sumber", providerLabel(data.source));
    addMeta("Diambil", formatDate(data.fetched_at));
    if (Array.isArray(data.history)) addMeta("Peristiwa", String(data.history.length));
    if (metaList.childElementCount) body.appendChild(metaList);

    const latestDesc = data.summary && typeof data.summary.desc === "string" ? data.summary.desc.trim() : "";
    if (latestDesc) {
      const latest = el("div", `result-latest${status.tone === "delivered" ? "" : " is-transit"}`);
      latest.appendChild(iconEl(status.tone === "delivered" ? "check" : "clock", "icon"));
      const p = el("p");
      p.appendChild(el("strong", "", "Keterangan terbaru: "));
      p.appendChild(document.createTextNode(latestDesc));
      latest.appendChild(p);
      body.appendChild(latest);
    }

    const detail = data.detail || {};
    const detailEntries = [
      ["Asal", detail.origin],
      ["Tujuan", detail.destination],
      ["Pengirim", detail.shipper],
      ["Penerima", detail.receiver],
    ].filter((entry) => entry[1] !== undefined && entry[1] !== null && String(entry[1]).trim() !== "");
    if (detailEntries.length) {
      body.appendChild(el("h4", "result-section-title", "Detail kiriman"));
      const dl = el("ul", "detail-grid");
      detailEntries.forEach(([label, value]) => {
        const li = el("li");
        li.appendChild(el("span", "", label));
        li.appendChild(el("strong", "", value));
        dl.appendChild(li);
      });
      body.appendChild(dl);
    }

    const history = Array.isArray(data.history) ? data.history.slice() : [];
    body.appendChild(el("h4", "result-section-title", history.length ? `Riwayat perjalanan (${history.length})` : "Riwayat perjalanan"));

    if (!history.length) {
      body.appendChild(el("p", "empty-inline", "Penyedia tidak mengirim riwayat perjalanan untuk kiriman ini."));
    } else {
      const items = history
        .map((h, i) => {
          const d = parseDate(h.date);
          return { ...h, _i: i, _t: d ? d.getTime() : NaN };
        })
        .sort((a, b) => {
          if (Number.isNaN(a._t) || Number.isNaN(b._t)) return a._i - b._i;
          return b._t - a._t;
        });
      const timeline = el("ol", "timeline");
      items.forEach((h, index) => {
        const li = el("li", `timeline-item${index === 0 ? " is-latest" : ""}`);
        li.appendChild(el("span", "timeline-dot"));
        const content = el("div", "timeline-content");
        const dateRow = el("div", "timeline-date");
        dateRow.appendChild(el("span", "", formatDate(h.date)));
        if (index === 0) dateRow.appendChild(el("span", "timeline-new", "Terbaru"));
        content.appendChild(dateRow);
        content.appendChild(el("p", "timeline-desc", h.desc || "Keterangan tidak tersedia"));
        if (h.location && String(h.location).trim()) {
          const loc = el("span", "timeline-location");
          loc.appendChild(iconEl("pin", "icon"));
          loc.appendChild(document.createTextNode(String(h.location).trim()));
          content.appendChild(loc);
        }
        li.appendChild(content);
        timeline.appendChild(li);
      });
      body.appendChild(timeline);
    }

    body.appendChild(
      el(
        "p",
        "result-source",
        `Status dan riwayat berasal dari data ${providerLabel(data.source)} dan ditampilkan tanpa diubah. Data dapat tertunda atau tidak lengkap. Selalu cek tautan resmi kurir untuk kepastian.`,
      ),
    );

    const foot = el("div", "result-foot");
    const official = buildOfficialLink(form, code);
    if (official) {
      foot.appendChild(official);
    } else {
      const a = el("a", "btn btn-outline btn-sm");
      a.href = "/kurir/";
      a.appendChild(iconEl("external", "icon icon-sm"));
      a.appendChild(document.createTextNode("Pilih kurir untuk tautan resmi"));
      foot.appendChild(a);
    }
    body.appendChild(foot);
    card.appendChild(body);
    output.appendChild(card);
  }

  function renderError(payload, ctx) {
    const output = $("[data-result-output]");
    if (!output) return;
    const err = (payload && payload.error) || {};
    let code = err.code || "UNKNOWN";
    if (ctx.networkError) code = ctx.networkError.name === "AbortError" ? "TIMEOUT" : "NETWORK";
    if (!ctx.networkError && ctx.httpStatus === 404 && code === "UNKNOWN") {
      // A 404 without a JSON API error means the static preview has no backend.
      code = payload ? "NOT_FOUND" : "TRACKING_TEST_STAGE";
    }
    const info = statusErrorInfo(code);

    const card = el("div", "error-card");
    const head = el("div", "error-head");
    const iconBox = el("span", "error-icon");
    iconBox.appendChild(iconEl("info", "icon"));
    head.appendChild(iconBox);
    head.appendChild(el("h3", "", info.title));
    card.appendChild(head);
    card.appendChild(el("p", "", info.text));

    const subject = el("p", "error-subject");
    subject.appendChild(document.createTextNode("Resi: "));
    subject.appendChild(el("strong", "", ctx.resi));
    subject.appendChild(document.createTextNode(" · Kurir: "));
    subject.appendChild(el("strong", "", ctx.courier ? courierNameFor(ctx.courier) : "Deteksi otomatis"));
    card.appendChild(subject);

    const foot = el("div", "result-foot");
    const retry = el("button", "btn btn-primary btn-sm");
    retry.type = "button";
    retry.dataset.retryTrack = "1";
    retry.textContent = "Coba lagi";
    foot.appendChild(retry);
    const official = buildOfficialLink(ctx.form, ctx.courier);
    if (official) {
      foot.appendChild(official);
    } else {
      const a = el("a", "btn btn-outline btn-sm");
      a.href = "/kurir/";
      a.appendChild(document.createTextNode("Buka daftar kurir"));
      foot.appendChild(a);
    }
    card.appendChild(foot);
    output.replaceChildren(card);
  }

  // ---------- Tracking forms ----------
  function setFormLoading(form, loading) {
    const btn = $(".btn-track", form);
    const label = $(".btn-track-label", form);
    const loadingEl = $(".btn-track-loading", form);
    $all("input, select, button", form).forEach((node) => {
      node.disabled = loading;
    });
    if (btn) btn.setAttribute("aria-busy", loading ? "true" : "false");
    if (label) label.hidden = loading;
    if (loadingEl) loadingEl.hidden = !loading;
  }

  function showFormError(form, message) {
    const box = $(".form-error", form);
    if (!box) return;
    if (!message) {
      box.hidden = true;
      box.textContent = "";
      return;
    }
    box.textContent = message;
    box.hidden = false;
  }

  async function runTrack(form, resi, courier) {
    const section = $("[data-result-section]");
    const skeleton = $("[data-result-skeleton]");
    const output = $("[data-result-output]");
    if (!section || !skeleton || !output) return;

    const seq = ++requestSeq;
    activeContext = { form, resi, courier };
    showFormError(form, "");
    setFormLoading(form, true);

    section.hidden = false;
    skeleton.hidden = false;
    skeleton.setAttribute("aria-hidden", "false");
    output.replaceChildren();

    const reduce = prefersReducedMotion();
    const top = section.getBoundingClientRect().top;
    if (top < 70 || top > window.innerHeight * 0.6) {
      window.setTimeout(() => {
        section.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      }, 40);
    }

    let payload = null;
    let httpStatus = 0;
    let networkError = null;
    if (STATIC_PREVIEW) {
      // Static preview: show the test-stage notice without calling a backend.
      payload = { ok: false, error: { code: "TRACKING_TEST_STAGE" } };
      httpStatus = 200;
    } else {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 20000);

      try {
        const query = new URLSearchParams({ resi });
        if (courier) query.set("courier", courier);
        const res = await fetch(`/api/track?${query.toString()}`, {
          headers: { accept: "application/json" },
          signal: controller.signal,
        });
        httpStatus = res.status;
        payload = await res.json().catch(() => null);
      } catch (err) {
        networkError = err;
      } finally {
        window.clearTimeout(timeout);
      }
    }

    if (seq !== requestSeq) return;

    skeleton.hidden = true;
    skeleton.setAttribute("aria-hidden", "true");
    setFormLoading(form, false);

    const ok = !networkError && payload && payload.ok === true && payload.data;
    if (ok) {
      renderResult(payload.data, form, resi, courier);
    } else {
      renderError(payload, { resi, courier, form, networkError, httpStatus });
    }
    saveRecent(resi, courier, ok ? payload.data : null);
  }

  function initForms() {
    $all("[data-track-form]").forEach((form) => {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const input = $('input[name="resi"]', form);
        const select = $('select[name="courier"]', form);
        if (!input || !select) return;
        const resi = input.value.trim().toUpperCase();
        const courier = select.value || "";
        input.value = resi;

        if (!resi) {
          showFormError(form, "Masukkan nomor resi terlebih dahulu.");
          input.focus();
          return;
        }
        if (!RESI_PATTERN.test(resi)) {
          showFormError(form, "Nomor resi harus 6–40 karakter berupa huruf, angka, atau tanda hubung, tanpa spasi.");
          input.focus();
          return;
        }
        runTrack(form, resi, courier);
      });
    });
  }

  // ---------- Global events ----------
  function initEvents() {
    document.addEventListener("click", async (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      const copyEl = target.closest("[data-copy]");
      if (copyEl) {
        const value = copyEl.dataset.copy || "";
        if (!value) return;
        const ok = await copyText(value);
        if (ok) {
          showToast("Nomor resi disalin.");
          const label = $(".copy-label", copyEl);
          if (label) {
            const previous = label.textContent;
            label.textContent = "Tersalin";
            window.setTimeout(() => {
              label.textContent = previous || "Salin";
            }, 1500);
          }
        } else {
          showToast("Tidak dapat menyalin otomatis. Salin secara manual.");
        }
        return;
      }

      const clearEl = target.closest("[data-clear-recent]");
      if (clearEl) {
        try {
          window.localStorage.removeItem(RECENT_KEY);
        } catch {
          // Ignore storage errors.
        }
        renderRecent();
        showToast("Riwayat pencarian dihapus.");
        return;
      }

      const recentEl = target.closest(".recent-load");
      if (recentEl) {
        const resi = recentEl.dataset.recentResi || "";
        const courier = recentEl.dataset.recentCourier || "";
        const form = $("[data-track-form]");
        if (!form) return;
        const input = $('input[name="resi"]', form);
        const select = $('select[name="courier"]', form);
        if (!input || !select) return;
        input.value = resi;
        if (courier && Array.from(select.options).some((opt) => opt.value === courier)) {
          select.value = courier;
        } else {
          select.value = "";
        }
        showFormError(form, "");
        form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
        return;
      }

      const retryEl = target.closest("[data-retry-track]");
      if (retryEl && activeContext && activeContext.form) {
        activeContext.form.requestSubmit
          ? activeContext.form.requestSubmit()
          : activeContext.form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
        return;
      }

      const resetEl = target.closest("[data-reset-result]");
      if (resetEl) {
        requestSeq += 1;
        const section = $("[data-result-section]");
        const output = $("[data-result-output]");
        if (output) output.replaceChildren();
        if (section) section.hidden = true;
        return;
      }

      const navLink = target.closest(".site-nav a");
      if (navLink) closeNav();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeNav();
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 960) closeNav();
    });

    window.addEventListener(
      "scroll",
      () => {
        const header = $("[data-site-header]");
        if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
      },
      { passive: true },
    );
  }

  function closeNav() {
    const nav = $("#site-nav");
    const toggle = $("[data-nav-toggle]");
    if (!nav || !toggle) return;
    nav.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Buka menu");
  }

  function initNav() {
    const toggle = $("[data-nav-toggle]");
    const nav = $("#site-nav");
    if (!toggle || !nav) return;
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu");
    });
  }

  function init() {
    initNav();
    initForms();
    initEvents();
    renderRecent();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
