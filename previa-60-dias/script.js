
/* =========================================================
   MERCADO CONFIANÇA — SMART MARKET
   SCRIPT PRINCIPAL 2.1
   Funcionalidades, animações e interatividade
========================================================= */


/* =========================================================
   1. CONFIGURAÇÕES
========================================================= */

const $ = (selector, parent = document) =>
    parent.querySelector(selector);

const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];

const STORAGE = {
    cart: "mc_PREVIEW60_mercadoConfiancaCart",
    favorites: "mc_PREVIEW60_mercadoConfiancaFavorites",
    history: "mc_PREVIEW60_mercadoConfiancaHistory",
    prePurchases: "mc_PREVIEW60_mercadoConfiancaPrePurchases"
};

const catalogSearch = $("#catalogSearch");
const headerSearch = $("#searchInput");

const categoryFilter = $("#categoryFilter");
const letterFilter = $("#letterFilter");
const clearFilters = $("#clearFilters");
const filterResults = $("#filterResults");

const filterToggle = $("#toggleCatalogFilters");
const catalogFilters = $("#catalogFilters");

const openCartButton = $("#openCart");

const detailsPanel = $("#productDetailsPanel");
const detailsOverlay = $("#detailsOverlay");

const menuButton = $("#openMarketMenu");
const menuOverlay = $("#marketMenuOverlay");
const menuPanel = $("#marketMenuPanel");

let selectedGridColumns = 4;
let onlyFavorites = false;
const comparedProducts = new Map();
const compareDialog = $("#compareDialog");
const sortMenu = $("#catalogSort");
const budgetCap = $("#budgetCap");
const originalCardOrder = new WeakMap();
const demoApi = window.MERCADO_API_ENABLED === true;
let serverCatalog = new Map();
const panelFocus = new WeakMap();
function rememberFocus(panel) {
    if (panel && !panel.classList.contains("open")) panelFocus.set(panel, document.activeElement);
}
function restoreFocus(panel) {
    const target = panel && panelFocus.get(panel);
    if (target?.isConnected && !target.closest("[inert]")) target.focus({ preventScroll: true });
    if (panel) panelFocus.delete(panel);
}


/* =========================================================
   2. ARMAZENAMENTO
========================================================= */

function loadStorage(key, fallback) {
    try {
        const data = JSON.parse(localStorage.getItem(key));
        return data ?? fallback;
    } catch (error) {
        console.warn("Erro ao carregar armazenamento:", error);
        return fallback;
    }
}

function saveStorage(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
        return true;
    } catch (error) {
        console.error("Erro ao salvar dados:", error);
        showNotification("Não foi possível salvar os dados.", "error");
        return false;
    }
}

let cart = loadStorage(STORAGE.cart, {});
let favorites = loadStorage(STORAGE.favorites, []);
let purchaseHistory = loadStorage(STORAGE.history, []);
let prePurchases = loadStorage(STORAGE.prePurchases, []);

// Garante que os dados carregados tenham o formato esperado.
if (!cart || typeof cart !== "object" || Array.isArray(cart)) {
    cart = {};
}

if (!Array.isArray(favorites)) favorites = [];
if (!Array.isArray(purchaseHistory)) purchaseHistory = [];
if (!Array.isArray(prePurchases)) prePurchases = [];


/* =========================================================
   3. FUNÇÕES AUXILIARES
========================================================= */

function formatPrice(value) {
    return Number(value || 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function getProductData(card) {
    const name =
        card.dataset.name ||
        $("h3", card)?.textContent.trim() ||
        "Produto";

    const category =
        card.dataset.category ||
        $(".product-category", card)?.textContent.trim() ||
        "Outros";

    const priceText =
        card.dataset.price ||
        $(".product-price", card)?.textContent ||
        "0";

    let normalized = String(priceText)
        .replace(/[^\d,.-]/g, "")
        .trim();

    if (normalized.includes(",")) {
        normalized = normalized
            .replace(/\./g, "")
            .replace(",", ".");
    }

    const originalPrice = Number(normalized) || 0;
    const id = `${name}|${category}|${originalPrice}`;
    const record = serverCatalog.get(id);
    const price = record ? record.price_cents / 100 : originalPrice;

    const image =
        card.dataset.image ||
        $("img", card)?.src ||
        "";

    const description =
        card.dataset.description ||
        $(".product-description", card)?.textContent.trim() ||
        "Produto disponível no Mercado Confiança.";


    return {
        id,
        name,
        category,
        price,
        image,
        description
    };
}

function getAllProductCards() {
    return $$(".product-card");
}


/* =========================================================
   4. NOTIFICAÇÕES ANIMADAS
========================================================= */

let notificationTimer;

function showNotification(message, type = "success") {
    let notification = $(".market-notification");

    if (!notification) {
        notification = document.createElement("div");
        notification.className = "market-notification";
        notification.setAttribute("role", "status");
        notification.setAttribute("aria-live", "polite");

        document.body.appendChild(notification);
    }

    notification.textContent = message;

    notification.classList.remove("success", "error", "show");
    notification.classList.add(type);

    requestAnimationFrame(() => {
        notification.classList.add("show");
    });

    clearTimeout(notificationTimer);

    notificationTimer = setTimeout(() => {
        notification.classList.remove("show");
    }, 1500);
}


/* =========================================================
   5. CONTROLE DE ROLAGEM
========================================================= */

function lockPage() {
    document.body.classList.add("panel-open");
    document.body.style.overflow = "hidden";
}

function unlockPageIfPossible() {
    const cartOpen = $("#cartPanel")?.classList.contains("open");
    const detailsOpen = detailsPanel?.classList.contains("open");
    const menuOpen = menuOverlay?.classList.contains("open");
    const informationOpen = $("#informationPanel")?.classList.contains("open");
    if ($("#checkoutReview")?.open || compareDialog?.open) return;

    if (!cartOpen && !detailsOpen && !menuOpen && !informationOpen) {
        document.body.classList.remove("panel-open");
        document.body.style.overflow = "";
    }
}


/* =========================================================
   6. MENU LATERAL
========================================================= */

function openMarketMenu() {
    if (!menuOverlay) {
        showNotification("Menu lateral não encontrado no HTML.", "error");
        return;
    }

    rememberFocus(menuPanel);
    if (menuPanel) menuPanel.inert = false;
    menuButton?.setAttribute("aria-expanded", "true");
    menuOverlay.classList.add("open");
    menuOverlay.setAttribute("aria-hidden", "false");

    menuPanel?.classList.add("open");
    $("#closeMarketMenu")?.focus({ preventScroll: true });

    lockPage();
}

function closeMarketMenu() {
    const wasOpen = menuPanel?.classList.contains("open");
    if (menuPanel) menuPanel.inert = true;
    menuButton?.setAttribute("aria-expanded", "false");
    menuOverlay?.classList.remove("open", "active", "show");
    menuOverlay?.setAttribute("aria-hidden", "true");

    menuPanel?.classList.remove("open", "active", "show");
    if (wasOpen) restoreFocus(menuPanel);

    unlockPageIfPossible();
}

menuButton?.addEventListener("click", openMarketMenu);

$("#closeMarketMenu")?.addEventListener("click", closeMarketMenu);

menuOverlay?.addEventListener("click", event => {
    if (event.target === menuOverlay) {
        closeMarketMenu();
    }
});

$$(".market-menu-item", menuPanel || document).forEach(item => {
    item.addEventListener("click", () => {
        if (item.tagName === "A") {
            closeMarketMenu();
        }
    });
});


/* =========================================================
   7. FILTROS — ABRIR E FECHAR
========================================================= */

function toggleCatalogFilters() {
    if (!catalogFilters) return;

    const isHidden = catalogFilters.hidden;

    catalogFilters.hidden = !isHidden;

    if (filterToggle) {
        filterToggle.setAttribute("aria-expanded", String(isHidden));

        filterToggle.textContent = isHidden
            ? "✕ Fechar filtros"
            : "☷ Filtrar produtos";
    }

    if (isHidden) {
        setTimeout(() => {
            catalogFilters.scrollIntoView({
                behavior: "smooth",
                block: "nearest"
            });
        }, 100);
    }
}

filterToggle?.addEventListener("click", toggleCatalogFilters);


/* =========================================================
   8. FAVORITOS — CORRIGIDO
========================================================= */

// Atualiza os corações de todos os produtos.
function updateFavoriteButtons() {
    getAllProductCards().forEach(card => {
        const button = $(".favorite-button", card);

        if (!button) return;

        const product = getProductData(card);
        const active = favorites.includes(product.id);

        button.classList.toggle("active", active);
        button.textContent = active ? "♥" : "♡";

        button.setAttribute(
            "aria-label",
            active
                ? "Remover dos favoritos"
                : "Adicionar aos favoritos"
        );

        button.setAttribute("aria-pressed", String(active));
    });
}

// Atualiza o coração do painel de detalhes.
function updateDetailsFavoriteButton(product) {
    const button = $("#detailsFavorite");

    if (!button || !product) return;

    const active = favorites.includes(product.id);

    button.classList.toggle("active", active);
    button.textContent = active ? "♥" : "♡";

    button.setAttribute(
        "aria-label",
        active
            ? "Remover dos favoritos"
            : "Adicionar aos favoritos"
    );

    button.setAttribute("aria-pressed", String(active));
}

// Adiciona ou remove um produto dos favoritos.
function toggleFavorite(product) {
    if (!product || !product.id) return;

    const index = favorites.indexOf(product.id);

    if (index !== -1) {
        favorites.splice(index, 1);

        showNotification(
            `${product.name} removido dos favoritos.`
        );
    } else {
        favorites.push(product.id);

        showNotification(
            `${product.name} adicionado aos favoritos!`
        );
    }

    saveStorage(STORAGE.favorites, favorites);

    updateFavoriteButtons();
    if (onlyFavorites) filterProducts();

    if (
        detailsPanel?.classList.contains("open") &&
        String(detailsPanel.dataset.productId) === String(product.id)
    ) {
        updateDetailsFavoriteButton(product);
    }
}

// Favorito dentro do painel de detalhes.
$("#detailsFavorite")?.addEventListener("click", () => {
    const id = detailsPanel?.dataset.productId;

    if (!id) {
        showNotification("Produto não encontrado.", "error");
        return;
    }

    const card = getAllProductCards().find(item =>
        String(getProductData(item).id) === String(id)
    );

    if (!card) {
        showNotification(
            "Não foi possível localizar o produto.",
            "error"
        );
        return;
    }

    toggleFavorite(getProductData(card));
});


/* =========================================================
   9. CRIAÇÃO DO CARRINHO
========================================================= */

function createCartPanel() {
    if ($("#cartPanel")) return;

    const overlay = document.createElement("div");

    overlay.id = "cartOverlay";
    overlay.className = "panel-overlay";
    overlay.setAttribute("aria-hidden", "true");

    const panel = document.createElement("aside");

    panel.id = "cartPanel";
    panel.className = "cart-panel";
    panel.setAttribute("aria-label", "Minha sacola");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.inert = true;

    panel.innerHTML = `
        <div class="panel-header">
            <h2>Minha sacola</h2>

            <button
                class="panel-close"
                id="closeCart"
                aria-label="Fechar carrinho"
            >
                ×
            </button>
        </div>

        <div class="cart-content" id="cartItems"></div>

        <div class="cart-footer">
            <p>
                Subtotal
                <strong id="cartSubtotal">R$ 0,00</strong>
            </p>

            <button class="checkout-button" id="checkoutButton">
                Revisar pedido
            </button>
            <button type="button" id="saveShoppingList" class="review-back save-list">Salvar como lista</button>
        </div>
    `;

    document.body.append(overlay, panel);

    overlay.addEventListener("click", closeCart);

    $("#closeCart", panel).addEventListener("click", closeCart);

    $("#checkoutButton", panel).addEventListener("click", checkout);

    $("#saveShoppingList", panel).addEventListener("click", () => {
        const items = Object.values(cart).map(item => ({...item}));
        if (!items.length) return;
        if (saveStorage(STORAGE.prePurchases, items)) {
            prePurchases = items;
            showNotification("Lista atualizada. Acesse Listas salvas no menu.");
        }
    });
    panel.addEventListener("click", handleCartClick);
}


/* =========================================================
   10. ABRIR E FECHAR CARRINHO
========================================================= */

function openCart() {
    createCartPanel();

    const panel = $("#cartPanel");
    const overlay = $("#cartOverlay");

    closeDetailsPanel();
    closeMarketMenu();

    rememberFocus(panel);
    panel.inert = false;
    panel.classList.add("open");
    overlay.classList.add("show");

    overlay.setAttribute("aria-hidden", "false");

    lockPage();

    renderCart();

    $("#closeCart")?.focus({ preventScroll: true });
}

function closeCart({restore = true} = {}) {
    const panel = $("#cartPanel");
    const wasOpen = panel?.classList.contains("open");
    panel?.classList.remove("open");
    if (panel) panel.inert = true;
    if (restore && wasOpen) restoreFocus(panel);
    $("#cartOverlay")?.classList.remove("show");

    $("#cartOverlay")?.setAttribute("aria-hidden", "true");

    unlockPageIfPossible();
}

openCartButton?.addEventListener("click", openCart);

$("#menuOpenCart")?.addEventListener("click", () => {
    closeMarketMenu();
    openCart();
});


/* =========================================================
   11. ADICIONAR PRODUTOS AO CARRINHO
========================================================= */

function addToCart(product, quantity = 1) {
    if (!product?.id || product.price <= 0) {
        showNotification(
            "Não foi possível adicionar esse produto.",
            "error"
        );
        return;
    }

    let safeQuantity = Math.max(
        1,
        Math.min(99, Math.floor(Number(quantity) || 1))
    );

    if (cart[product.id]) {
        const remaining = 99 - cart[product.id].quantity;
        if (remaining <= 0) {
            showNotification("O limite é 99 unidades por produto.", "error");
            return;
        }
        safeQuantity = Math.min(remaining, safeQuantity);
        cart[product.id].quantity += safeQuantity;
    } else {
        cart[product.id] = {
            ...product,
            quantity: safeQuantity
        };
    }

    if (!saveStorage(STORAGE.cart, cart)) return false;

    updateCartCount();
    renderCart();

    const unitLabel = safeQuantity === 1 ? "unidade" : "unidades";

    showNotification(
        `${safeQuantity} ${unitLabel} de ${product.name} adicionado(s) ao carrinho!`
    );
    return true;
}


/* =========================================================
   12. RENDERIZAR CARRINHO
========================================================= */

// Atualiza a quantidade exibida no ícone do carrinho.
function updateCartCount() {
    const total = Object.values(cart).reduce(
        (sum, item) => sum + Math.max(0, Number(item.quantity) || 0),
        0
    );

    $$(".cart-count").forEach(element => {
        element.textContent = total;
        element.setAttribute("aria-label", `${total} itens no carrinho`);
        element.hidden = false;
    });
}

function renderCart() {
    const container = $("#cartItems");
    const subtotalElement = $("#cartSubtotal");

    if (!container || !subtotalElement) return;

    const items = Object.values(cart);
    $("#checkoutButton").disabled = items.length === 0;
    $("#saveShoppingList").disabled = items.length === 0;
    openCartButton?.setAttribute("aria-label", `Minha sacola, ${items.reduce((sum, item) => sum + item.quantity, 0)} itens`);

    if (items.length === 0) {
        container.innerHTML = `
            <div class="empty-cart">
                <h3>Seu carrinho está vazio</h3>

                <p>
                    Adicione produtos para começar suas compras!
                </p>
            </div>
        `;

        subtotalElement.textContent = formatPrice(0);

        return;
    }

    let subtotal = 0;

    container.innerHTML = items.map(item => {
        const itemTotal = item.price * item.quantity;

        subtotal += itemTotal;

        return `
            <div class="cart-item" data-id="${escapeHTML(item.id)}">

                <img
                    src="${escapeHTML(item.image)}"
                    alt="${escapeHTML(item.name)}"
                >

                <div class="cart-item-info">

                    <h3>${escapeHTML(item.name)}</h3>

                    <p>${formatPrice(item.price)}</p>

                    <div class="quantity-controls">

                        <button
                            data-action="decrease"
                            aria-label="Diminuir quantidade"
                        >−</button>

                        <span>${item.quantity}</span>

                        <button
                            data-action="increase"
                            aria-label="Aumentar quantidade"
                        >+</button>

                        <button
                            class="remove-cart-item"
                            data-action="remove"
                        >
                            Remover
                        </button>

                    </div>

                </div>
            </div>
        `;
    }).join("");

    subtotalElement.textContent = formatPrice(subtotal);
}


/* =========================================================
   13. ALTERAR QUANTIDADE E REMOVER PRODUTOS
========================================================= */

function handleCartClick(event) {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const itemElement = button.closest(".cart-item");

    if (!itemElement) return;

    const id = itemElement.dataset.id;
    const action = button.dataset.action;

    if (!cart[id]) return;

    if (action === "increase") {
        if (cart[id].quantity >= 99) return;
        cart[id].quantity++;
    }

    if (action === "decrease") {
        cart[id].quantity--;

        if (cart[id].quantity <= 0) {
            delete cart[id];
        }
    }

    if (action === "remove") {
        delete cart[id];

        showNotification("Produto removido do carrinho.");
    }

    saveStorage(STORAGE.cart, cart);

    updateCartCount();
    renderCart();
}


/* =========================================================
   14. FINALIZAÇÃO E HISTÓRICO
========================================================= */

const reviewDialog = $("#checkoutReview");
let reviewSnapshot = null;

function checkout() {
    const items = Object.values(cart).map(item => ({ ...item }));
    if (!items.length || !reviewDialog) return;
    const cents = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0);
    reviewSnapshot = { items, total: cents / 100, requestId: globalThis.crypto?.randomUUID?.() || `mc-${Date.now()}-${Math.random().toString(36).slice(2)}` };
    $("#reviewStorage").textContent = demoApi
        ? "Salve seu resumo no banco de demonstração deste computador. Não é um pedido confirmado."
        : "Salve sua lista de compras neste navegador. Ela não é um pedido confirmado.";
    $("#reviewItems").replaceChildren(...items.map(item => {
        const row = document.createElement("li");
        const description = document.createElement("span");
        const total = document.createElement("strong");
        description.textContent = `${item.quantity} × ${item.name}`;
        total.textContent = formatPrice(Math.round(item.price * 100) * item.quantity / 100);
        row.append(description, total);
        return row;
    }));
    $("#reviewTotal").textContent = formatPrice(reviewSnapshot.total);
    $("#saveOrderSummary").disabled = false;
    $("#reviewStatus").hidden = true;
    closeCart({ restore: false });
    reviewDialog.showModal();
    lockPage();
}

$("#returnToCart")?.addEventListener("click", () => {
    reviewDialog.close();
    openCart();
});

reviewDialog?.addEventListener("close", () => {
    unlockPageIfPossible();
    if (!$("#cartPanel")?.classList.contains("open")) openCartButton?.focus({ preventScroll: true });
});

$("#saveOrderSummary")?.addEventListener("click", async () => {
    if (!reviewSnapshot) return;
    const snapshot = reviewSnapshot;
    const button = $("#saveOrderSummary");
    const status = $("#reviewStatus");
    button.disabled = true;
    const signature = items => JSON.stringify(items.map(x => [x.id, x.quantity]).sort((a,b) => a[0].localeCompare(b[0])));
    const last = purchaseHistory[0];
    const same = last && Array.isArray(last.items) && signature(last.items) === signature(snapshot.items)
        && (!demoApi || last.fromDemoDatabase);
    let entry = { ...snapshot, id: Date.now(), date: new Date().toISOString() };
    try {
        if (demoApi && !same) {
            const response = await fetch("api/resumos", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    request_id: snapshot.requestId,
                    items: snapshot.items.map(({id, quantity}) => ({id, quantity}))
                }),
                signal: AbortSignal.timeout(7000)
            });
            if (!response.ok) throw new Error("Resumo não salvo no banco local.");
            const saved = await response.json();
            entry = { ...entry, id: saved.id, total: saved.total_cents / 100, fromDemoDatabase: true };
        }
        const history = same ? purchaseHistory : [entry, ...purchaseHistory].slice(0, 50);
        const savedOnDevice = same || saveStorage(STORAGE.history, history);
        if (!savedOnDevice && !demoApi) throw new Error("Não foi possível salvar no navegador.");
        purchaseHistory = history;
        if (snapshot === reviewSnapshot && reviewDialog.open) {
            $("#reviewTotal").textContent = formatPrice(same ? last.total : entry.total);
            status.textContent = demoApi
                ? "Resumo salvo no banco local de demonstração. Nenhum pagamento foi realizado."
                : "Resumo salvo neste navegador. Nenhum pagamento foi realizado.";
            status.hidden = false;
        }
    } catch (error) {
        if (snapshot === reviewSnapshot && reviewDialog.open) {
            status.textContent = "Não deu para salvar o resumo. A sua sacola foi mantida. Tente novamente.";
            status.hidden = false;
            button.disabled = false;
        }
    }
});

/* =========================================================
   15. PAINEL DE DETALHES
========================================================= */

function openDetailsPanel(card) {
    if (!detailsPanel) {
        showNotification("Painel de detalhes não encontrado.", "error");
        return;
    }

    const product = getProductData(card);

    closeCart();
    closeMarketMenu();

    detailsPanel.dataset.productId = product.id;

    const image = $("#detailsImage");
    const category = $("#detailsCategory");
    const name = $("#detailsName");
    const description = $("#detailsDescription");
    const price = $("#detailsPrice");

    if (image) {
        delete image.dataset.fallback;
        image.src = product.image || "produto-sem-foto.svg";
        image.alt = product.name;
    }

    if (category) category.textContent = product.category;
    if (name) name.textContent = product.name;
    if (description) description.textContent = product.description;
    if (price) price.textContent = formatPrice(product.price);

    setDetailsQuantity(1);

    rememberFocus(detailsPanel);
    detailsPanel.inert = false;
    detailsPanel.classList.add("open");
    $("#closeDetails")?.focus({ preventScroll: true });

    if (detailsOverlay) {
        detailsOverlay.classList.add("show");
        detailsOverlay.setAttribute("aria-hidden", "false");
    }

    lockPage();

    updateDetailsFavoriteButton(product);
}

function closeDetailsPanel() {
    const wasOpen = detailsPanel?.classList.contains("open");
    detailsPanel?.classList.remove("open");
    if (detailsPanel) detailsPanel.inert = true;
    if (wasOpen) restoreFocus(detailsPanel);

    detailsOverlay?.classList.remove("show", "active", "open");

    detailsOverlay?.setAttribute("aria-hidden", "true");

    unlockPageIfPossible();
}

$("#closeDetails")?.addEventListener("click", closeDetailsPanel);

detailsOverlay?.addEventListener("click", event => {
    if (event.target === detailsOverlay) {
        closeDetailsPanel();
    }
});


/* =========================================================
   16. QUANTIDADE NOS DETALHES
========================================================= */

const decreaseDetails = $("#decreaseDetailsQuantity");
const increaseDetails = $("#increaseDetailsQuantity");
const detailsQuantity = $("#detailsQuantity");

function getDetailsQuantity() {
    const value = detailsQuantity?.tagName === "INPUT"
        ? detailsQuantity.value
        : detailsQuantity?.textContent;

    return Math.max(1, Math.min(99, Math.floor(Number(value) || 1)));
}

function setDetailsQuantity(value) {
    if (!detailsQuantity) return;

    const quantity = Math.max(
        1,
        Math.min(99, Math.floor(Number(value) || 1))
    );

    if (detailsQuantity.tagName === "INPUT") {
        detailsQuantity.value = quantity;
    } else {
        detailsQuantity.textContent = quantity;
    }
}

decreaseDetails?.addEventListener("click", () => {
    setDetailsQuantity(getDetailsQuantity() - 1);
});

increaseDetails?.addEventListener("click", () => {
    setDetailsQuantity(getDetailsQuantity() + 1);
});

detailsQuantity?.addEventListener("change", () => {
    setDetailsQuantity(getDetailsQuantity());
});


/* =========================================================
   17. ADICIONAR A PARTIR DOS DETALHES
========================================================= */

$("#detailsAddCart")?.addEventListener("click", () => {
    const id = detailsPanel?.dataset.productId;

    const card = getAllProductCards().find(
        item => String(getProductData(item).id) === String(id)
    );

    if (!card) {
        showNotification("Produto não encontrado.", "error");
        return;
    }

    const product = getProductData(card);
    const quantity = getDetailsQuantity();

    closeDetailsPanel();

    addToCart(product, quantity);
});


/* =========================================================
   18. BOTÕES DOS PRODUTOS
========================================================= */

document.addEventListener("click", event => {
    const target = event.target;

    if (!(target instanceof Element)) return;

    const addButton = target.closest(
        ".add-cart, .add-cart-button, .add-button"
    );

    const favoriteButton = target.closest(".favorite-button");

    const detailsButton = target.closest(".details-button");

    if (!addButton && !favoriteButton && !detailsButton) return;

    const card = target.closest(".product-card");

    if (!card) return;

    const product = getProductData(card);

    if (addButton) {
        addToCart(product);
    }

    if (favoriteButton) {
        toggleFavorite(product);
    }

    if (detailsButton) {
        openDetailsPanel(card);
    }
});


/* =========================================================
   19. FILTROS DO CATÁLOGO
========================================================= */

function normalizeSearch(text) {
    return String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

function filterProducts() {
    const search = normalizeSearch(catalogSearch?.value);
    const category = categoryFilter?.value || "";
    const letter = normalizeSearch(letterFilter?.value);
    const limit = Number(budgetCap?.value) || Infinity;
    const visible = new Set();
    const displayedGroups = new Set();

    getAllProductCards().forEach(card => {
        const product = getProductData(card);
        const name = normalizeSearch(product.name);
        const searchText = `${name} ${normalizeSearch(product.category)}`;
        const show = search.split(/\s+/).every(part => searchText.includes(part))
            && (!category || product.category === category)
            && (!letter || name.startsWith(letter))
            && (!onlyFavorites || favorites.includes(product.id))
            && product.price <= limit;
        card.hidden = !show;
        card.style.display = show ? "" : "none";
        if (show) {
            visible.add(product.id);
            displayedGroups.add(card.closest("section"));
        }
    });
    for (const group of $$(".product-section")) {
        if (group) group.hidden = !displayedGroups.has(group);
    }
    const empty = $("#catalogEmpty");
    if (empty) empty.hidden = visible.size !== 0;
    if (filterResults) {
        filterResults.textContent = visible.size === 1 ? "1 produto encontrado" : `${visible.size} produtos encontrados`;
    }
    $$(".category-card[data-category]").forEach(card => {
        const active = !!category && card.dataset.category === category;
        card.classList.toggle("active", active);
        card.setAttribute("aria-pressed", String(active));
    });
}

$("#favoritosOnly")?.addEventListener("click", event => {
    onlyFavorites = !onlyFavorites;
    event.currentTarget.setAttribute("aria-pressed", String(onlyFavorites));
    filterProducts();
});
$("#resetEmpty")?.addEventListener("click", () => {
    clearFilters?.click();
    $("#toggleCatalogFilters")?.focus({ preventScroll: true });
});

function sortCatalog() {
    const order = sortMenu?.value || "featured";
    for (const grid of $$(".products-grid")) {
        const cards = $$(".product-card", grid);
        cards.forEach((card, index) => {
            if (!originalCardOrder.has(card)) originalCardOrder.set(card,index);
        });
        cards.sort((a,b) => {
            const first = getProductData(a), second = getProductData(b);
            if (order === "priceAsc") return first.price - second.price;
            if (order === "priceDesc") return second.price - first.price;
            if (order === "name") return first.name.localeCompare(second.name,"pt-BR");
            return originalCardOrder.get(a) - originalCardOrder.get(b);
        });
        grid.append(...cards);
    }
}

sortMenu?.addEventListener("change", () => {
    sortCatalog();
    filterProducts();
});
budgetCap?.addEventListener("input", filterProducts);
$("#shortcutFavorites")?.addEventListener("click", () => {
    onlyFavorites = true;
    $("#favoritosOnly")?.setAttribute("aria-pressed","true");
    filterProducts();
});

function updateComparison() {
    const count = comparedProducts.size;
    $("#comparisonBar").hidden = count === 0;
    $("#compareCount").textContent = count === 1 ? "1 de 3 produtos" : `${count} de 3 produtos`;
    $("#openComparison").disabled = count < 2;
    for (const card of getAllProductCards()) {
        const button = $(".compare-product",card);
        if (!button) continue;
        const item = getProductData(card);
        const selected = comparedProducts.has(item.id);
        button.setAttribute("aria-pressed",String(selected));
        button.setAttribute("aria-label",`${selected ? "Remover da comparação" : "Comparar"}: ${item.name}`);
        button.textContent = selected ? "Selecionado" : "Comparar";
    }
}
function installComparison() {
    if (!compareDialog) return;
    for (const card of getAllProductCards()) {
        const item = getProductData(card);
        const target = $(".product-actions",card);
        if (!target) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "compare-product";
        button.addEventListener("click", () => {
            if (comparedProducts.has(item.id)) comparedProducts.delete(item.id);
            else if (comparedProducts.size === 3) return showNotification("Você pode comparar até três produtos.","error");
            else comparedProducts.set(item.id,getProductData(card));
            updateComparison();
        });
        target.append(button);
    }

    $("#resetComparison").addEventListener("click", () => {
        comparedProducts.clear();
        updateComparison();
        $("#favoritosOnly")?.focus({preventScroll:true});
    });

    $("#openComparison").addEventListener("click", () => {
        const items = [...comparedProducts.values()].sort((a,b) => a.price - b.price);
        if (items.length < 2) return;
        $("#compareRows").replaceChildren(...items.map((item,index) => {
            const row=document.createElement("li");
            const text=document.createElement("span");
            const name=document.createElement("b");
            const cat=document.createElement("small");
            const price=document.createElement("strong");
            name.textContent=item.name;
            cat.textContent=item.category + (index === 0 && items[1].price > item.price ? " · Menor preço" : "");
            price.textContent=formatPrice(item.price);
            text.append(name,cat);
            row.append(text,price);
            return row;
        }));
        compareDialog.showModal();
        lockPage();
    });
    compareDialog.addEventListener("close",unlockPageIfPossible);
    updateComparison();
}

catalogSearch?.addEventListener("input", () => {
    if (headerSearch) {
        headerSearch.value = catalogSearch.value;
    }

    filterProducts();
});

headerSearch?.addEventListener("input", () => {
    if (catalogSearch) {
        catalogSearch.value = headerSearch.value;
    }

    filterProducts();
});

$("#searchForm")?.addEventListener("submit", event => {
    event.preventDefault();

    if (catalogSearch && headerSearch) {
        catalogSearch.value = headerSearch.value;
    }

    filterProducts();

    $("#produtos")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
});

categoryFilter?.addEventListener("change", filterProducts);
letterFilter?.addEventListener("change", filterProducts);

clearFilters?.addEventListener("click", () => {
    if (catalogSearch) catalogSearch.value = "";
    if (headerSearch) headerSearch.value = "";

    if (categoryFilter) categoryFilter.value = "";
    if (letterFilter) letterFilter.value = "";
    if (budgetCap) budgetCap.value = "";
    if (sortMenu) sortMenu.value = "featured";
    sortCatalog();
    onlyFavorites = false;
    $("#favoritosOnly")?.setAttribute("aria-pressed", "false");

    $$(".category-card").forEach(card => {
        card.classList.remove("active");
    });

    filterProducts();

    showNotification("Filtros limpos!");
});


/* =========================================================
   20. CATEGORIAS
========================================================= */

$$(".category-card[data-category]").forEach(card => {
    card.addEventListener("click", () => {
        const category = card.dataset.category;

        if (categoryFilter) {
            categoryFilter.value = category;
        }

        $$(".category-card").forEach(item => {
            item.classList.remove("active");
        });

        card.classList.add("active");

        filterProducts();

        $("#produtos")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    });
});


/* =========================================================
   21. VISUALIZAÇÃO 2X, 4X E 5X
========================================================= */

function applyGridColumns(columns) {
    selectedGridColumns = columns;

    $$(".products-grid").forEach(grid => {
        grid.style.setProperty("--requested-columns", columns);
    });

    $$(".grid-option").forEach(button => {
        const active =
            Number(button.dataset.columns) === columns;

        button.classList.toggle("active", active);

        button.setAttribute("aria-pressed", String(active));
    });
}

$$(".grid-option").forEach(button => {
    button.addEventListener("click", () => {
        const columns = Number(button.dataset.columns);

        if (![2, 4, 5].includes(columns)) return;

        applyGridColumns(columns);
    });
});

applyGridColumns(
    window.innerWidth <= 700 ? 2 : 4
);


/* =========================================================
   22. HISTÓRICO DE COMPRAS
========================================================= */

function openHistory() {
    closeMarketMenu();

    const historyHTML = purchaseHistory.length
        ? purchaseHistory.map(purchase => `
            <div class="history-item">
                <div>
                    <h3>Resumo #${escapeHTML(purchase.id)}</h3>
                    <p>${new Date(purchase.date).toLocaleString("pt-BR")}</p>
                    <p>${purchase.items.length} tipo(s) de produto</p>
                </div>

                <strong>${formatPrice(purchase.total)}</strong>
            </div>
        `).join("")
        : `
            <div class="empty-state">
                <h3>Nenhum resumo salvo</h3>
                <p>Os resumos salvos neste navegador aparecem aqui.</p>
            </div>
        `;

    openInformationPanel("Resumos de compra", historyHTML);
}


/* =========================================================
   23. PRÉ-COMPRAS
========================================================= */

function openPrePurchases() {
    closeMarketMenu();

    const content = prePurchases.length
        ? prePurchases.map(item => `
            <div class="pre-purchase-item">
                <div>
                    <h3>${escapeHTML(item.name)}</h3>
                    <p>${Math.max(1, Number(item.quantity) || 1)} un. · ${formatPrice(item.price)} por unidade</p>
                </div>

                <button
                    class="primary-button"
                    data-prepurchase-add="${escapeHTML(item.id)}"
                >
                    Adicionar
                </button>
            </div>
        `).join("") + `<button type="button" id="restoreShoppingList" class="checkout-button">Adicionar toda a lista à sacola</button>`
        : `
            <div class="empty-state">
                <h3>Nenhuma lista salva</h3>
                <p>Na sua sacola, toque em Salvar como lista para guardar os produtos neste navegador.</p>
            </div>
        `;

    openInformationPanel("Listas salvas", content);
    $("#restoreShoppingList")?.addEventListener("click", () => {
        for (const item of prePurchases) addToCart(item, item.quantity);
        closeInformationPanel();
        openCart();
    });
}

function openInformationPanel(title, content) {
    let overlay = $("#informationOverlay");
    let panel = $("#informationPanel");

    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "informationOverlay";
        overlay.className = "panel-overlay";

        panel = document.createElement("aside");
        panel.id = "informationPanel";
        panel.className = "market-panel";

        document.body.append(overlay, panel);

        overlay.addEventListener("click", closeInformationPanel);
    }

    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", title);
    panel.innerHTML = `
        <div class="panel-header">
            <h2>${escapeHTML(title)}</h2>
            <button id="closeInformationPanel" aria-label="Fechar">×</button>
        </div>

        <div class="information-content">
            ${content}
        </div>
    `;

    rememberFocus(panel);
    panel.inert = false;
    panel.classList.add("open");
    overlay.classList.add("show");

    lockPage();

    $("#closeInformationPanel").addEventListener(
        "click",
        closeInformationPanel
    );
    $("#closeInformationPanel")?.focus({ preventScroll: true });

    panel.querySelectorAll("[data-prepurchase-add]").forEach(button => {
        button.addEventListener("click", () => {
            const item = prePurchases.find(
                product => String(product.id) === String(button.dataset.prepurchaseAdd)
            );

            if (!item) return;

            addToCart(item, item.quantity);
            closeInformationPanel();
        });
    });
}

function closeInformationPanel() {
    const panel = $("#informationPanel");
    const wasOpen = panel?.classList.contains("open");
    panel?.classList.remove("open");
    if (panel) panel.inert = true;
    if (wasOpen) restoreFocus(panel);
    $("#informationOverlay")?.classList.remove("show");

    unlockPageIfPossible();
}

$("#menuPurchaseHistory")?.addEventListener("click", openHistory);

$("#menuPrePurchases")?.addEventListener("click", openPrePurchases);


/* =========================================================
   24. ANIMAÇÕES DE ENTRADA DAS SEÇÕES
========================================================= */

function initializeRevealAnimations() {
    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    if (reducedMotion) return;

    const elements = $$(
        ".section-heading, .benefit-card, .category-card, .product-card, " +
        ".smart-shopping-card, .pantry-card, .about-content"
    );

    if (!("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;

            entry.target.animate(
                [
                    {
                        opacity: 0,
                        transform: "translateY(22px)"
                    },
                    {
                        opacity: 1,
                        transform: "translateY(0)"
                    }
                ],
                {
                    duration: 550,
                    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                    fill: "both"
                }
            );

            observer.unobserve(entry.target);
        });
    }, {
        threshold: 0.12
    });

    elements.forEach(element => {
        observer.observe(element);
    });
}


/* =========================================================
   25. INDICADOR DE SEÇÃO
========================================================= */

function updateSectionTracker() {
    const currentName = $("#currentSectionName");
    const nextName = $("#nextSectionName");

    if (!currentName || !nextName) return;

    const sections = [
        ...$$("main section[id]"),
        ...$$("footer[id]")
    ];

    if (!sections.length) return;

    let currentIndex = 0;

    sections.forEach((section, index) => {
        if (section.getBoundingClientRect().top <= 180) {
            currentIndex = index;
        }
    });

    const current = sections[currentIndex];
    const next = sections[currentIndex + 1];

    currentName.textContent =
        current.dataset.sectionName ||
        $("h1, h2", current)?.textContent.trim() ||
        current.id;

    nextName.textContent = next
        ? "Próxima: " + (
            next.dataset.sectionName ||
            $("h1, h2", next)?.textContent.trim() ||
            next.id
        )
        : "Última seção";
}

let scrollTicking = false;

window.addEventListener("scroll", () => {
    if (scrollTicking) return;

    scrollTicking = true;

    requestAnimationFrame(() => {
        updateSectionTracker();
        scrollTicking = false;
    });
});


/* =========================================================
   26. NAVEGAÇÃO — FECHAR MENU AO CLICAR
========================================================= */

$$(".main-navigation a").forEach(link => {
    link.addEventListener("click", () => {
        closeMarketMenu();
    });
});


/* =========================================================
   27. TECLADO — ESCAPE
========================================================= */

document.addEventListener("click", event => {
    const link = event.target.closest('a[href="#ofertas"], a[href="#mais-vendidos"], a[href="#mais-opcoes"]');
    const group = link && document.querySelector(link.hash);
    if (group?.hidden) clearFilters?.click();
});

document.addEventListener("keydown", event => {
    if (reviewDialog?.open) return;
    if (event.key === "Tab") {
        const openPanel = $(".market-panel.open, .cart-panel.open, .product-details-panel.open, .market-menu-panel.open");
        if (openPanel) {
            const items = $$("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled])", openPanel).filter(x => x.getClientRects().length);
            if (!items.length) return;
            const [first, last] = [items[0], items.at(-1)];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
    }
    if (event.key === "Escape") {
        closeCart();
        closeDetailsPanel();
        closeMarketMenu();
        closeInformationPanel();
    }
});


/* =========================================================
   28. INICIALIZAÇÃO
========================================================= */

function initializeMarket() {
    if (!document.querySelector(".product-catalog")) return;
    document.addEventListener("error", event => {
        const img = event.target;
        if (!(img instanceof HTMLImageElement) || img.dataset.fallback) return;
        if (!img.closest(".product-card, .cart-item, .details-image-container")) return;
        img.dataset.fallback = "1";
        const category = img.closest(".product-card")?.dataset.category ||
            (img.closest(".details-image-container") ? $("#detailsCategory")?.textContent :
             Object.values(cart).find(item => item.id === img.closest(".cart-item")?.dataset.id)?.category);
        const kind = normalizeSearch(category);
        const allowed = ["hortifruti","acougue","laticinios","padaria","mercearia","bebidas","limpeza","higiene"];
        if (allowed.includes(kind)) {
            img.src = `produto-ilustracao-${kind}.svg`;
            img.alt = `Ilustração da categoria ${category}`;
        } else {
            img.src = "produto-sem-foto.svg";
            img.alt = "Imagem indisponível";
        }
    }, true);
    createCartPanel();

    updateFavoriteButtons();
    updateCartCount();
    renderCart();
    installComparison();
    filterProducts();

    if (demoApi) {
        fetch("api/catalogo", { signal: AbortSignal.timeout(5000) })
            .then(response => response.ok ? response.json() : Promise.reject())
            .then(data => {
                serverCatalog = new Map(data.products.map(product => [product.id, product]));
                for (const card of getAllProductCards()) {
                    const product = getProductData(card);
                    const price = $(".product-price", card);
                    if (price && serverCatalog.has(product.id)) price.textContent = formatPrice(product.price);
                    if (cart[product.id]) cart[product.id].price = product.price;
                }
                renderCart();
                if (sortMenu?.value !== "featured") sortCatalog();
                filterProducts();
            })
            .catch(() => console.warn("Catálogo local não carregou; mantendo a vitrine estática."));
    }
    initializeRevealAnimations();
    updateSectionTracker();

    if (new URLSearchParams(location.search).get("sacola") === "1") {
        openCart();
    }
    if (catalogFilters) {
        const hidden = catalogFilters.hidden;

        filterToggle?.setAttribute(
            "aria-expanded",
            String(!hidden)
        );
    }

    console.log(
        "Mercado Confiança — Smart Market 2.1 iniciado com sucesso!"
    );
}

initializeMarket();
