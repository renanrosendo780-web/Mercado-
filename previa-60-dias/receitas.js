(() => {
    "use strict";

    const ingredients = {
        massa: { name: "Espaguete", product: "Macarrão espaguete 500g", size: 500, unit: "g", aliases: { "macarrao": 0, "macarrao espaguete": 0, "espaguete": 0 } },
        mucarela: { name: "Muçarela", product: "Queijo muçarela 300g", size: 300, unit: "g", aliases: { "mucarela": 0, "queijo mucarela": 0 } },
        leite: { name: "Leite integral", product: "Leite integral 500ml", size: 500, unit: "ml", aliases: { "leite integral": 0, "leite": 0, "leite integral 1l": 1000 } },
        manteiga: { name: "Manteiga", product: "Manteiga 200g", size: 200, unit: "g", aliases: { "manteiga": 0 } },
        ovos: { name: "Ovos", product: "Ovos brancos dúzia", size: 12, unit: "un", aliases: { "ovo": 0, "ovos": 0, "ovos brancos": 0 } },
        farinha: { name: "Farinha de trigo", product: "Farinha de trigo 1kg", size: 1000, unit: "g", aliases: { "farinha de trigo": 0 } },
        arroz: { name: "Arroz", product: "Arroz tipo 1 1kg", size: 1000, unit: "g", aliases: { "arroz": 0, "arroz tipo 1": 0, "arroz tipo 1 2kg": 2000, "arroz tipo 1 5kg": 5000 } },
        feijao: { name: "Feijão carioca", product: "Feijão carioca 500g", size: 500, unit: "g", aliases: { "feijao carioca": 0, "feijao carioca 1kg": 1000 } },
    };

    const recipes = [
        {
            id: "espaguete", badge: "ALMOÇO RÁPIDO", number: "01", name: "Espaguete gratinado",
            description: "Massa com molho cremoso e muçarela dourada.",
            time: "30 min", items: { massa: 100, mucarela: 45, leite: 75, manteiga: 8, farinha: 8 },
            extras: "Use água, sal e pimenta a gosto da sua cozinha. Não entram na sacola.",
            steps: ["Cozinhe o espaguete em água e sal seguindo as instruções da embalagem.", "Em outra panela, aqueça a manteiga e misture a farinha. Acrescente o leite aos poucos, mexendo até engrossar, e tempere.", "Misture o molho à massa. Cubra com a muçarela e leve ao forno preaquecido a 200 °C até dourar."],
        },
        {
            id: "panquecas", badge: "CAFÉ OU LANCHE", number: "02", name: "Panquecas de frigideira",
            description: "Uma massa fininha que vai bem com recheio doce ou salgado.",
            time: "25 min", items: { farinha: 45, leite: 80, ovos: .5, manteiga: 5 },
            extras: "Sal e recheios a gosto ficam por sua conta e não entram na sacola.",
            steps: ["Misture os ovos, o leite, a farinha e uma pitada de sal até ficar liso.", "Unte uma frigideira com manteiga. Espalhe uma pequena concha de massa em fogo médio.", "Vire quando as bordas soltarem e cozinhe o outro lado. Repita até acabar a massa e sirva com o recheio que preferir."],
        },
        {
            id: "arroz", badge: "O CLÁSSICO", number: "03", name: "Arroz com feijão",
            description: "O básico do almoço, calculado para a mesa inteira.",
            time: "60 min + molho", items: { arroz: 75, feijao: 65 },
            extras: "Separe água e sal. Alho, cebola e óleo são opcionais e não entram na sacola.",
            steps: ["Escolha e lave o feijão. Deixe de molho por 8 horas na geladeira, escorra e cozinhe em água nova até ficar macio.", "Cozinhe o arroz em água e sal até ficar macio. Se quiser, refogue com alho e cebola antes.", "Tempere o feijão e deixe ferver destampado por alguns minutos para o caldo encorpar. Sirva com o arroz."],
        },
    ];

    const $ = id => document.getElementById(id);
    const choices = $("recipeChoices");
    const list = $("recipeIngredients");
    const status = $("recipeStatus");
    const addButton = $("recipeAddCart");
    const portions = $("recipePortions");
    const selection = new Map();
    const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
    const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
    let active = recipes[0];
    let rows = [];
    let completed = false;

    const normalize = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s*-\s*/g, " ").replace(/(\d)\s+(kg|g|ml|l)\b/g, "$1$2").replace(/\s+/g, " ").trim();
    const amount = (qty, unit) => unit === "un" ? `${number.format(qty)} ${qty === 1 ? "unidade" : "unidades"}` : `${number.format(qty)} ${unit}`;
    const packageCount = qty => `${qty} ${qty === 1 ? "embalagem" : "embalagens"}`;

    function readPantry() {
        try {
            const key = window.MERCADO_PANTRY_STORAGE_KEY || "mc_PREVIEW60_mercadoConfiancaDespensa_v1";
            const stored = JSON.parse(localStorage.getItem(key) || "[]");
            return Array.isArray(stored) ? stored : [];
        } catch {
            return [];
        }
    }

    function getLocalAvailable(ingredient, pantry) {
        const today = new Date();
        const year = today.getFullYear(), month = String(today.getMonth() + 1).padStart(2, "0"), day = String(today.getDate()).padStart(2, "0");
        const localDate = `${year}-${month}-${day}`;
        return pantry.reduce((sum, item) => {
            const key = normalize(item?.name), qty = Number(item?.quantity), unit = normalize(item?.unit);
            if (!(qty > 0 && Number.isFinite(qty)) || (item.expiry && item.expiry < localDate)) return sum;
            const exactSku = key === normalize(ingredient.product);
            if (!exactSku && !Object.hasOwn(ingredient.aliases, key)) return sum;
            const declaredSize = exactSku ? ingredient.size : ingredient.aliases[key];
            if (unit === "pacote" || unit === "caixa") return sum + qty * declaredSize;
            if (ingredient.unit === unit) return sum + qty;
            if (unit === "un" && declaredSize > 0) return sum + qty * declaredSize;
            if (ingredient.unit === "g" && unit === "kg" || ingredient.unit === "ml" && unit === "l") return sum + qty * 1000;
            return sum;
        }, 0);
    }

    function getProduct(name) {
        return (window.MERCADO_CATALOGO || []).filter(product => product.name === name && Number(product.price) > 0)
            .sort((a, b) => a.price - b.price)[0];
    }

    function announce(message) {
        status.hidden = !message;
        status.textContent = message || "";
    }

    function updateSummary() {
        let packages = 0, cents = 0;
        for (const row of rows) {
            row.activeCount = row.input.checked ? Math.ceil((row.missing > 0 ? row.missing : row.required) / row.ingredient.size) : 0;
            row.packagesNode.textContent = !row.product ? "Fora do catálogo" : row.activeCount ? packageCount(row.activeCount) : "Não adicionar";
            row.priceNode.textContent = row.product && row.activeCount ? money.format(row.activeCount * row.product.price) : "";
            row.element.classList.toggle("recipe-line-selected", row.input.checked);
            if (row.input.checked && row.product) {
                packages += row.activeCount;
                cents += row.activeCount * Math.round(row.product.price * 100);
            }
        }
        $("recipeSelection").textContent = packages ? `${packageCount(packages)} na seleção` : "Nenhuma embalagem selecionada";
        $("recipeTotal").textContent = money.format(cents / 100);
        addButton.disabled = completed || !packages || typeof window.addToCart !== "function";
    }

    function renderIngredients() {
        const people = Number(portions.value) || 4, pantry = readPantry();
        rows = Object.entries(active.items).map(([key, perPerson]) => {
            const ingredient = ingredients[key], product = getProduct(ingredient.product);
            const required = Math.ceil(people * perPerson), available = getLocalAvailable(ingredient, pantry), missing = Math.max(0, required - available);
            const element = $("recipeIngredient").content.firstElementChild.cloneNode(true);
            element.dataset.recipeIngredient = key;
            element.querySelector(".recipe-item-name").textContent = ingredient.name;
            element.querySelector(".recipe-line-amount").textContent = `A receita usa ${amount(required, ingredient.unit)}`;
            const pantryLine = element.querySelector(".recipe-line-pantry");
            if (available && !missing) pantryLine.textContent = `Você já tem ${amount(available, ingredient.unit)} na despensa`;
            else if (available) pantryLine.textContent = `Despensa: ${amount(available, ingredient.unit)} · faltam ${amount(missing, ingredient.unit)}`;
            else pantryLine.hidden = true;
            const input = element.querySelector("input");
            input.disabled = !product;
            input.checked = Boolean(product && (selection.get(key) ?? (missing > 0)));
            input.addEventListener("input", () => {
                selection.set(key, input.checked);
                completed = false;
                announce("");
                updateSummary();
            });
            return { ingredient, product, required, missing, element, input, packagesNode: element.querySelector(".recipe-packs"), priceNode: element.querySelector(".recipe-line-price") };
        });
        list.replaceChildren(...rows.map(row => row.element));
        updateSummary();
    }

    function showRecipe(recipe) {
        active = recipe;
        selection.clear();
        completed = false;
        for (const button of choices.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.recipe === active.id));
        $("recipeCurrent").textContent = `${active.name} · ${active.time}`;
        $("recipeSeasoning").textContent = active.extras;
        $("recipeSteps").replaceChildren(...active.steps.map(step => {
            const li = document.createElement("li");
            li.textContent = step;
            return li;
        }));
        announce("");
        renderIngredients();
    }

    choices.replaceChildren(...recipes.map(recipe => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "recipe-choice";
        button.dataset.recipe = recipe.id;
        for (const [tag, style, copy] of [["span", "recipe-choice-number", recipe.number], ["span", "recipe-choice-category", recipe.badge], ["strong", "recipe-choice-name", recipe.name], ["span", "recipe-choice-description", recipe.description], ["span", "recipe-choice-time", recipe.time]]) {
            const element = document.createElement(tag);
            element.className = style;
            element.textContent = copy;
            button.append(element);
        }
        button.addEventListener("click", () => showRecipe(recipe));
        return button;
    }));

    portions.addEventListener("change", () => {
        completed = false;
        announce("");
        renderIngredients();
    });

    addButton.addEventListener("click", () => {
        if (completed) return;
        let items = 0, blocked = 0;
        for (const row of rows) {
            if (!row.product || !row.activeCount) continue;
            const saved = window.addToCart(row.product, row.activeCount);
            if (saved === true) items++;
            else blocked++;
        }
        completed = items > 0;
        announce(items
            ? blocked ? `${items} tipo(s) de ingrediente adicionado(s). Alguns itens não puderam ser incluídos; confira a sacola.` : "Ingredientes adicionados! Sua despensa não foi alterada."
            : "Não foi possível adicionar os ingredientes. Confira a sua sacola e tente de novo.");
        updateSummary();
    });

    showRecipe(active);
})();
