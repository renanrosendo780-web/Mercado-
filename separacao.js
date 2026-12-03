(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const ordersMenu = $("prepOrders");
    const progress = $("prepProgress");
    const source = $("prepSource");
    const statusNote = $("prepStatus");
    const sectors = $("prepSectors");
    const allStates = { pending: "Pendente", separated: "Separado", weighed: "Pesado", missing: "Em falta" };
    const policies = { ask: "Perguntar antes de substituir", none: "Não substituir", plus2: "Pode substituir até R$ 2 a mais" };
    const keys = { history: ["mc_PREVIEW60_mercadoConfiancaHistory"], marks: "mc_PREVIEW60_mercadoConfiancaSeparacao_v1" };
    const locale = new Intl.NumberFormat("pt-BR");
    const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
    const peso = window.MercadoPeso;
    const showGrams = value => `${locale.format(value)} g`;
    const showMoney = cents => money.format(cents / 100);
    const validReal = value => Number.isInteger(value) && value > 0 && value <= (peso?.MAX || 20000);
    const tolerances = { both5: "Até 5% para mais ou para menos", down5: "Até 5% para menos, sem exceder o pedido", exact: "Peso exato" };
    const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
    const sample = {
        id: "exemplo",
        items: [
            { id: "exemplo-carne", name: "Carne bovina", category: "Açougue", grams: 500, price: 39.90, quality: "Bifes finos", policy: "ask" },
            { id: "exemplo-banana", name: "Banana-prata", category: "Hortifruti", grams: 800, price: 7.99, quality: "Madura pra hoje", policy: "none" },
            { id: "exemplo-arroz", name: "Arroz tipo 1, 1 kg", category: "Mercearia", quantity: 2, policy: "plus2" }
        ]
    };

    function read(key, fallback) {
        try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
        catch { return fallback; }
    }

    function make(tag, className, text) {
        const elem = document.createElement(tag);
        if (className) elem.className = className;
        if (text) elem.textContent = text;
        return elem;
    }

    function asText(value, fallback, max) {
        const s = typeof value === "string" ? value.trim().slice(0, max) : "";
        return s || fallback;
    }

    function normalizeItem(item, index) {
        if (!item || typeof item !== "object" || !asText(item.name, "", 100)) return null;
        return {
            key: JSON.stringify([String(item.id ?? ""), index]),
            name: asText(item.name, "Produto", 100),
            category: asText(item.category, "Outros", 70),
            grams: validReal(item.grams) ? item.grams : null,
            price: Number.isFinite(item.price) && item.price > 0 ? item.price : null,
            tolerance: Object.hasOwn(tolerances, item.tolerance) ? item.tolerance : "both5",
            budgetCapCents: Number.isSafeInteger(item.budgetCapCents) && item.budgetCapCents > 0 ? item.budgetCapCents : null,
            keepDiscount: typeof item.keepDiscount === "boolean" ? item.keepDiscount : item.grams >= (peso?.THRESHOLD || 1000),
            packages: Number.isInteger(item.packages) && item.packages > 0 && item.packages <= 20 ? item.packages : 1,
            quantity: Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99 ? item.quantity : 1,
            quality: asText(item.quality, "", 80),
            policy: Object.hasOwn(policies, item.policy) ? item.policy : "ask"
        };
    }

    function normalizeOrder(order, demo = false) {
        if (!Array.isArray(order?.items)) return null;
        const date = new Date(order.date);
        const items = order.items.slice(0, 100).map(normalizeItem).filter(Boolean);
        if (!items.length) return null;
        const id = typeof order.id === "string" || Number.isSafeInteger(order.id) ? String(order.id).slice(0, 75) : "";
        const requestId = asText(order.requestId, "", 100);
        const dateKey = Number.isFinite(date.getTime()) ? date.toISOString() : "";
        return {
            key: demo ? "sample" : JSON.stringify([requestId || id, dateKey]),
            label: demo ? "Exemplo de treinamento" : dateKey ? `Resumo salvo · ${dateFormat.format(date)}` : "Resumo salvo neste navegador",
            items, demo,
        };
    }

    function getOrders() {
        const saved = new Map();
        for (const key of keys.history) {
            const entries = read(key, []);
            if (!Array.isArray(entries)) continue;
            for (const entry of entries.slice(0, 50)) {
                const order = normalizeOrder(entry);
                if (order && !saved.has(order.key)) saved.set(order.key, order);
            }
        }
        return [...saved.values(), normalizeOrder(sample, true)];
    }

    function assess(item, grams) {
        if (!peso?.assess || !item.price || !validReal(grams)) return null;
        return peso.assess(item, grams);
    }

    function getState(order, item) {
        const data = currentMarks[order.key]?.[item.key];
        const grams = validReal(data?.grams) ? data.grams : null;
        const assessment = assess(item, grams);
        let state = Object.hasOwn(allStates, data?.state) ? data.state : "pending";
        if (state === "weighed" && !assessment?.ok) state = "pending";
        if (item.grams && grams && !assessment?.ok && state !== "missing") state = "pending";
        return { state, grams };
    }

    function putState(order, item, next) {
        const marks = currentMarks[order.key] ||= {};
        marks[item.key] = next;
        try {
            localStorage.setItem(keys.marks, JSON.stringify(currentMarks));
            statusNote.textContent = "";
        } catch {
            statusNote.textContent = "Não foi possível gravar a marcação. Ela está visível só nesta aba.";
        }
    }

    function updateProgress(order) {
        const count = { pending: 0, separated: 0, weighed: 0, missing: 0 };
        let resolved = 0;
        order.items.forEach(item => {
            const { state } = getState(order, item);
            count[state]++;
            if (state === "weighed" || state === "missing" || (!item.grams && state === "separated")) resolved++;
        });
        const total = order.items.length;
        progress.max = total;
        progress.value = resolved;
        $("prepProgressLabel").textContent = `${resolved} de ${total} ${total===1?"item conferido":"itens conferidos"}`;
        $("prepProgressBreakdown").textContent = `${count.separated} separado(s) · ${count.weighed} pesado(s) · ${count.missing} em falta`;
    }

    function row(order, item) {
        const li = make("li", "prep-item");
        const visibleName = item.grams ? item.name.replace(/\s+1kg$/i, "") : item.name;
        const details = make("div");
        const tags = make("p", "prep-tags");
        const amount = item.grams ? `${locale.format(item.grams)} g solicitados` : `${item.quantity} ${item.quantity === 1 ? "unidade" : "unidades"}`;
        tags.append(make("span", "prep-tag", amount));
        if (item.quality) tags.append(make("span", "prep-tag", item.quality));
        details.append(make("h4", "", visibleName), tags, make("p", "prep-item-policy", policies[item.policy]));

        const controls = make("div");
        const label = make("label", "", "Situação");
        const select = make("select");
        select.setAttribute("aria-label", `Situação de ${item.name}`);
        select.id = `prep-state-${order.items.indexOf(item)}`;
        label.htmlFor = select.id;
        for (const [value, name] of Object.entries(allStates)) {
            if (value === "weighed" && !item.grams) continue;
            select.add(new Option(name, value));
        }
        const saved = getState(order, item);
        select.value = select.dataset.state = saved.state;
        controls.append(label, select);
        if (!item.grams) {
            select.addEventListener("change", () => {
                select.dataset.state = select.value;
                putState(order, item, { state: select.value, grams: null });
                updateProgress(order);
            });
        } else {
            const rt = assess(item, item.grams);
            const weight = make("div", "prep-weigh");
            const inputLabel = make("label", "", "Peso total na balança (g)");
            const input = make("input");
            input.type = "number";
            input.inputMode = "numeric";
            input.min = 1;
            input.max = peso?.MAX || 20000;
            input.step = 1;
            input.value = saved.grams ?? "";
            input.id = `prep-weigh-${order.items.indexOf(item)}`;
            inputLabel.htmlFor = input.id;
            const confirm = make("button", "prep-confirm-weight", "Conferir pesagem");
            confirm.type = "button";
            const outcome = make("div", "prep-weight-outcome");
            outcome.setAttribute("aria-live", "polite");
            const data = make("div", "prep-weight-data");
            data.append(make("p", "", tolerances[item.tolerance]));
            if (rt?.ranges?.length) {
                const intervals=rt.ranges.map(({min,max})=>min===max?showGrams(min):`${showGrams(min)} a ${showGrams(max)}`);
                data.append(make("p", "", `Faixa autorizada: ${intervals.join(" ou ")}`));
            }
            if (Number.isInteger(rt?.estimatedCents)) {
                data.append(make("p", "", `Total previsto: ${showMoney(rt.estimatedCents)}`));
            }
            if (item.budgetCapCents !== null) data.append(make("p", "", `Teto de gasto: ${showMoney(item.budgetCapCents)}`));
            if (item.packages > 1) data.append(make("p", "", `${item.packages} embalagens solicitadas`));
            if (rt?.discountRequested && item.keepDiscount) data.append(make("p", "", "O desconto do pedido deve ser preservado."));
            details.append(data);
            const actions = make("div", "prep-weigh-actions");
            actions.append(input, confirm);
            weight.append(inputLabel, actions, outcome);
            weight.hidden = saved.state === "missing";
            controls.append(weight);

            function showOutcome(grams, result) {
                outcome.replaceChildren();
                outcome.dataset.result = grams ? result?.ok ? "accepted" : "blocked" : "";
                if (!grams) return;
                outcome.append(make("strong", "", result?.ok ? "Pesagem dentro do combinado" : "Pesagem pendente"));
                const comparison=make("div","prep-weight-comparison");
                const requested=make("div");
                requested.append(make("span","","Pedido"),make("b","",showGrams(item.grams)));
                if (Number.isInteger(result?.estimatedCents)) requested.append(make("small","",`${showMoney(result.estimatedCents)} estimados`));
                const weighed=make("div");
                weighed.append(make("span","","Na balança"),make("b","",showGrams(grams)));
                if (Number.isInteger(result?.actualCents)) weighed.append(make("small","",`${showMoney(result.actualCents)} após pesagem`));
                comparison.append(requested,weighed);
                outcome.append(comparison);
                if (Number.isInteger(result?.deltaCents)) {
                    const delta = result.deltaCents;
                    outcome.append(make("p", "", delta === 0 ? "Sem diferença no preço." : `Diferença: ${showMoney(Math.abs(delta))} ${delta > 0 ? "a mais" : "a menos"}`));
                }
                if (result?.discountRequested) {
                    outcome.append(make("p", "", result.discountActual ? "Desconto mantido." : "Desconto não mantido."));
                } else if (result?.discountActual) {
                    outcome.append(make("p", "", "Peso real atingiu a faixa de desconto."));
                }
                if (result?.ok && Array.isArray(result.splits) && result.splits.length > 1) {
                    outcome.append(make("p", "", `Divisão sugerida: ${result.splits.map(showGrams).join(" + ")}`));
                }
                if (!result?.ok) {
                    const list = make("ul");
                    const reasons = Array.isArray(result?.reasons) && result.reasons.length ? result.reasons : ["Não foi possível validar as regras de preço e peso deste resumo."];
                    list.append(...reasons.map(reason => make("li", "", String(reason))));
                    outcome.append(list);
                }
            }

            function setVisibleState(state) {
                select.value = select.dataset.state = state;
                weight.hidden = state === "missing";
            }

            function checkWeight() {
                const grams = input.valueAsNumber;
                if (!validReal(grams) || !input.checkValidity()) {
                    input.setCustomValidity(`Informe um peso inteiro entre 1 e ${peso?.MAX || 20000} gramas.`);
                    input.reportValidity();
                    setVisibleState(getState(order, item).state);
                    return;
                }
                const result = assess(item, grams);
                const state = result?.ok ? "weighed" : "pending";
                putState(order, item, { state, grams });
                setVisibleState(state);
                showOutcome(grams, result);
                updateProgress(order);
            }

            input.addEventListener("input", () => {
                input.setCustomValidity("");
                const current = getState(order, item);
                if (current.grams === null || input.valueAsNumber === current.grams) return;
                putState(order, item, { state: "pending", grams: null });
                setVisibleState("pending");
                showOutcome(null, null);
                outcome.append(make("p", "", "Peso editado. Confira novamente para concluir."));
                updateProgress(order);
            });
            input.addEventListener("keydown", event => {
                if (event.key === "Enter") { event.preventDefault(); checkWeight(); }
            });
            confirm.addEventListener("click", checkWeight);
            select.addEventListener("change", () => {
                const current = getState(order, item);
                const chosen = select.value;
                if (chosen === "weighed") {
                    setVisibleState(current.state === "missing" ? "pending" : current.state);
                    checkWeight();
                    return;
                }
                const assessed = assess(item, current.grams);
                const state = chosen !== "missing" && current.grams && !assessed?.ok ? "pending" : chosen;
                putState(order, item, { state, grams: current.grams });
                setVisibleState(state);
                showOutcome(current.grams, assessed);
                updateProgress(order);
            });
            showOutcome(saved.grams, assess(item, saved.grams));
        }
        li.append(details, controls);
        return li;
    }

    function render() {
        const order = orders[ordersMenu.selectedIndex] || orders[0];
        source.textContent = order.demo ? "Exemplo de treinamento · Nenhuma compra é registrada." : "Resumo salvo · Itens deste navegador.";
        const groups = new Map();
        for (const item of order.items) {
            if (!groups.has(item.category)) groups.set(item.category, []);
            groups.get(item.category).push(item);
        }
        $("prepSectorCount").textContent = `${groups.size} ${groups.size === 1 ? "setor" : "setores"} · ${order.items.length} ${order.items.length === 1 ? "item" : "itens"}`;
        sectors.replaceChildren(...[...groups].sort((a,b) => a[0].localeCompare(b[0],"pt-BR")).map(([sector, items]) => {
            const section = make("section", "prep-sector");
            const heading = make("h3", "", sector);
            heading.append(make("span", "", `${items.length} ${items.length === 1 ? "item" : "itens"}`));
            const list = make("ul");
            list.append(...items.map(item => row(order, item)));
            section.append(heading, list);
            return section;
        }));
        statusNote.textContent = "";
        updateProgress(order);
    }

    const marksInStorage = read(keys.marks, {});
    const currentMarks = marksInStorage && typeof marksInStorage === "object" && !Array.isArray(marksInStorage) ? marksInStorage : {};
    const orders = getOrders();
    orders.forEach((order, i) => ordersMenu.add(new Option(order.label, String(i))));
    ordersMenu.addEventListener("change", render);
    render();
})();
