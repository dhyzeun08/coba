// kedai.js - extracted behavior and added feather + lightbox

document.addEventListener("DOMContentLoaded", function () {
  // Initialize Feather icons if available
  if (window.feather && typeof feather.replace === "function") {
    try {
      feather.replace();
    } catch (e) {
      console.warn("feather init failed", e);
    }
  }

  const hambBtn = document.getElementById("hambBtn");
  const sidebar = document.getElementById("sidebar");

  // Toggle sidebar
  hambBtn.addEventListener("click", () => {
    const open = sidebar.classList.toggle("open");
    sidebar.setAttribute("aria-hidden", !open);
    if (open) {
      sidebar.querySelector("a")?.focus();
    } else {
      hambBtn.focus();
    }
  });

  // Close sidebar on link click (mobile)
  // Sidebar link behavior: show the target page (only accessible via sidebar)
  function showPage(pageId) {
    const pages = document.querySelectorAll(".page");
    pages.forEach((p) => p.classList.remove("active"));
    const el = document.getElementById(pageId);
    if (el) {
      el.classList.add("active");
      try {
        el.scrollIntoView({ behavior: "auto", block: "start" });
      } catch (e) {}
      // move focus for accessibility
      try {
        el.focus({ preventScroll: true });
      } catch (e) {}
      // update URL hash without jumping
      history.replaceState(null, "", "#" + pageId);
    }
  }

  sidebar.querySelectorAll("a").forEach((a) => {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      const target = a.dataset.target;
      if (target) showPage(target);
      sidebar.classList.remove("open");
      sidebar.setAttribute("aria-hidden", "true");
    });
  });

  // Remove scroll-spy: pages are mutually exclusive (only one visible at a time)
  // Instead, mark active nav link when showPage is called

  // Logo fallback: mark .logo as missing if it fails to load
  const logo = document.querySelector(".logo");
  if (logo) {
    logo.addEventListener("error", () => logo.classList.add("missing"));
    // some browsers may have already failed to load
    if (logo.complete && logo.naturalWidth === 0) logo.classList.add("missing");
  }

  // Lightbox: open when clicking gallery images
  const lightbox = document.createElement("div");
  lightbox.className = "lightbox";
  lightbox.id = "lightbox";
  lightbox.innerHTML =
    '<div class="close" aria-label="Tutup">&times;</div><img id="lightbox-img" alt="">';
  document.body.appendChild(lightbox);
  const lbImg = document.getElementById("lightbox-img");
  const lbClose = lightbox.querySelector(".close");

  function openLightbox(src, alt) {
    lbImg.src = src;
    lbImg.alt = alt || "";
    lightbox.classList.add("open");
    document.body.style.overflow = "hidden";
    lbClose.focus();
  }
  function closeLightbox() {
    lightbox.classList.remove("open");
    document.body.style.overflow = "";
    lbImg.src = "";
  }

  document.querySelectorAll("#gallery img").forEach((img) => {
    img.style.cursor = "pointer";
    img.addEventListener("click", () => openLightbox(img.src, img.alt));
  });
  lbClose.addEventListener("click", closeLightbox);
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lightbox.classList.contains("open"))
      closeLightbox();
  });

  // Form handler (same as before)
  const form = document.getElementById("contactForm");
  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      const name = this.name.value.trim();
      const email = this.email.value.trim();
      const message = this.message.value.trim();
      const res = document.getElementById("contactResult");
      if (!name || !email || !message) {
        res.textContent = "Mohon isi semua kolom.";
        res.style.color = "crimson";
        return;
      }
      res.style.color = "#0a7";
      res.textContent = "Terima kasih — pesan Anda telah diterima.";
      this.reset();
    });
  }

  // keyboard: close sidebar with Escape
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sidebar.classList.contains("open")) {
      sidebar.classList.remove("open");
      sidebar.setAttribute("aria-hidden", "true");
      hambBtn.focus();
    }
  });

  // Scroll fade-in animation for sections using IntersectionObserver
  const observerOptions = {
    threshold: 0.1,
    rootMargin: "0px 0px -50px 0px",
  };
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in-view");
      }
    });
  }, observerOptions);

  // Observe all section elements for scroll animation
  document.querySelectorAll("section").forEach((section) => {
    section.classList.add("scroll-fade");
    observer.observe(section);
  });

  /* ----------------------
     Shopping cart (client-side)
     - Inject add-to-cart buttons into each `.card`
     - Maintain cart in localStorage under `dhy_cart`
     - Render cart panel and support qty/remove
     - Checkout uses `mailto:` to prefill an order email
     ---------------------- */

  const CART_KEY = "dhy_cart";
  const headerEl = document.querySelector("header");

  // create cart button in header
  const cartBtn = document.createElement("button");
  cartBtn.className = "cart-btn";
  cartBtn.type = "button";
  cartBtn.innerHTML = `<span aria-hidden="true">🛒</span> Cart <span class="cart-count">0</span>`;
  headerEl.appendChild(cartBtn);

  // create cart panel
  const cartPanel = document.createElement("aside");
  cartPanel.className = "cart-panel";
  cartPanel.innerHTML = `
    <header>
      <strong>Keranjang Anda</strong>
      <button class="btn close-cart" aria-label="Tutup Keranjang">✕</button>
    </header>
    <div class="cart-items" role="list"></div>
    <div class="cart-total">
      <div><strong>Total:</strong> <span class="total-amt">Rp 0</span></div>
      <div style="display:flex;gap:8px"><button class="btn clear-cart">Kosongkan</button><button class="btn checkout">Checkout</button></div>
    </div>
  `;
  document.body.appendChild(cartPanel);

  const cartCountEl = cartBtn.querySelector(".cart-count");
  const cartItemsEl = cartPanel.querySelector(".cart-items");
  const totalAmtEl = cartPanel.querySelector(".total-amt");

  // utility to parse price string like "Rp 35.000" to number (35000)
  function parsePrice(priceText) {
    if (!priceText) return 0;
    return Number(priceText.replace(/[^0-9\.,]/g, "").replace(/\./g, ""));
  }

  // format number to Rp with thousands
  function formatRp(n) {
    if (!n && n !== 0) return "Rp 0";
    return "Rp " + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  // Cart state
  let cart = [];
  function loadCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      cart = raw ? JSON.parse(raw) : [];
    } catch (e) {
      cart = [];
    }
  }
  function saveCart() {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }

  function getTotal() {
    return cart.reduce((s, it) => s + it.price * it.qty, 0);
  }

  function renderCart() {
    // update count badge
    const itemsCount = cart.reduce((s, it) => s + it.qty, 0);
    cartCountEl.textContent = itemsCount;

    // render items
    cartItemsEl.innerHTML = "";
    if (cart.length === 0) {
      cartItemsEl.innerHTML =
        "<div style='padding:12px;color:#666'>Keranjang kosong.</div>";
    } else {
      cart.forEach((it) => {
        const row = document.createElement("div");
        row.className = "cart-item";
        row.innerHTML = `
          <img src="${it.image || ""}" alt="${it.name}">
          <div class="ci-info"><h5>${it.name}</h5><p>${formatRp(
          it.price
        )}</p></div>
          <div class="ci-actions">
            <div class="qty">
              <button class="qty-dec" data-id="${it.id}">-</button>
              <div>${it.qty}</div>
              <button class="qty-inc" data-id="${it.id}">+</button>
            </div>
            <button class="remove-item" data-id="${it.id}">Hapus</button>
          </div>
        `;
        cartItemsEl.appendChild(row);
      });
    }
    totalAmtEl.textContent = formatRp(getTotal());
    saveCart();
  }

  function addToCart(item) {
    const existing = cart.find((c) => c.id === item.id);
    if (existing) existing.qty += 1;
    else cart.push({ ...item, qty: 1 });
    renderCart();
    // flash open cart briefly
    cartPanel.classList.add("open");
    setTimeout(() => cartPanel.classList.remove("open"), 1100);
  }

  function updateQty(id, delta) {
    const entry = cart.find((c) => c.id === id);
    if (!entry) return;
    entry.qty = Math.max(0, entry.qty + delta);
    if (entry.qty === 0) cart = cart.filter((c) => c.id !== id);
    renderCart();
  }

  function removeItem(id) {
    cart = cart.filter((c) => c.id !== id);
    renderCart();
  }

  function clearCart() {
    cart = [];
    renderCart();
  }

  // Attach add-to-cart button into each `.card`
  document.querySelectorAll(".menu-grid .card").forEach((card, idx) => {
    // create button only once
    if (card.querySelector(".add-to-cart")) return;
    const btn = document.createElement("button");
    btn.className = "add-to-cart";
    btn.type = "button";
    btn.title = "Tambah ke keranjang";
    btn.textContent = "🛒";
    card.style.position = "relative";
    card.appendChild(btn);

    // extract item data
    const name = (card.querySelector("h4")?.textContent || "Produk").trim();
    const priceText = (
      card.querySelector(".price")?.textContent || "Rp 0"
    ).trim();
    const price = parsePrice(priceText);
    const image = card.querySelector("img")?.src || "";
    const id = `${name.replace(/[^a-z0-9]/gi, "").toLowerCase()}-${idx}`;

    btn.addEventListener("click", () => {
      addToCart({ id, name, price, image });
    });
  });

  // load saved cart and render
  loadCart();
  renderCart();

  // events: open/close cart panel
  cartBtn.addEventListener("click", () => cartPanel.classList.toggle("open"));
  cartPanel
    .querySelector(".close-cart")
    .addEventListener("click", () => cartPanel.classList.remove("open"));

  // delegate cart item actions
  cartItemsEl.addEventListener("click", (e) => {
    const id = e.target.dataset?.id;
    if (e.target.classList.contains("qty-inc")) updateQty(id, 1);
    if (e.target.classList.contains("qty-dec")) updateQty(id, -1);
    if (e.target.classList.contains("remove-item")) removeItem(id);
  });

  // clear cart
  cartPanel.querySelector(".clear-cart").addEventListener("click", () => {
    if (confirm("Kosongkan keranjang?")) clearCart();
  });

  // Checkout: simple email-based order (mailto)
  cartPanel.querySelector(".checkout").addEventListener("click", () => {
    if (cart.length === 0) {
      alert("Keranjang kosong.");
      return;
    }
    // Build a small checkout prompt (collect name,email,address)
    const buyerName = prompt("Nama lengkap untuk pesanan:");
    if (!buyerName) return;
    const buyerEmail = prompt("Email untuk konfirmasi:");
    if (!buyerEmail) return;
    const buyerAddr = prompt(
      "Alamat / Catatan pengiriman (opsional):",
      "Ambil di lokasi"
    );

    // build order text
    let body = `Pesanan dari ${buyerName}%0D%0AEmail: ${buyerEmail}%0D%0AAlamat: ${
      buyerAddr || ""
    }%0D%0A%0D%0AItems:%0D%0A`;
    cart.forEach((it) => {
      body += `- ${it.name} x ${it.qty} = ${formatRp(it.price * it.qty)}%0D%0A`;
    });
    body += `%0D%0ASubtotal: ${formatRp(getTotal())}%0D%0A`;
    body += `%0D%0ATerima kasih, mohon konfirmasi pembayaran via email ini.`;

    // open mail client; user will send order to shop email (placeholder)
    const shopEmail = "orders@example.com";
    const subject = encodeURIComponent("Pesanan Dhy Café — " + buyerName);
    window.location.href = `mailto:${shopEmail}?subject=${subject}&body=${body}`;
    // optionally clear cart after starting mail
    // clearCart();
  });

  // Footer icon actions: copy current URL and download page HTML
  function showToast(msg) {
    const t = document.createElement("div");
    t.className = "f-toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => {
      t.style.opacity = "0";
      setTimeout(() => t.remove(), 350);
    }, 1600);
  }

  document.querySelectorAll(".fi-action").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      const action = btn.dataset.action;
      if (action === "copy") {
        try {
          await navigator.clipboard.writeText(location.href);
          showToast("Tautan disalin ke clipboard");
        } catch (err) {
          // fallback
          prompt("Salin link berikut:", location.href);
        }
      }
      if (action === "download") {
        try {
          const html =
            "<!-- Saved from Serene Sip -->\n" +
            document.documentElement.outerHTML;
          const blob = new Blob([html], { type: "text/html" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "serene-sip.html";
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 3000);
          showToast("Halaman berhasil diunduh");
        } catch (err) {
          alert("Gagal mengunduh halaman.");
        }
      }
    });
  });
});
