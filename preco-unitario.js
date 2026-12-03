/* Valores em centavos e conteúdo em gramas, mililitros ou unidades. */
(() => {
    "use strict";

    const measureSuffix = /\s+(?:(\d+)\s*(?:[x×]\s*|unidades?\s+de\s+))?(\d+(?:[,.]\d+)?)\s*(quilogramas?|quilos?|kg|gramas?|g|mililitros?|ml|litros?|l|unidades?|un\.?|unid\.?)$/u;
    const countSuffix = /\s+(duzia|unidade)$/u;
    const normalized = name => String(name ?? "").normalize("NFD")
        .replace(/[\u0300-\u036f]/gu, "").toLowerCase().trim().replace(/\s+/gu, " ");

    function measure(name) {
        const text = normalized(name);
        const size = measureSuffix.exec(text);
        if (!size) {
            const count = countSuffix.exec(text);
            return count ? {unit: "un", amount: count[1] === "duzia" ? 12 : 1, suffixAt: count.index} : null;
        }
        const [, multipack, raw, kind] = size;
        const unit = /^(?:kg|g|grama|quilo)/u.test(kind) ? "kg"
            : /^(?:ml|mililitro|l)/u.test(kind) ? "l" : "un";
        const factor = /^(?:kg|quilo|l)/u.test(kind) ? 1000 : 1;
        const count = Number(multipack ?? 1);
        const amount = count * Math.round(Number(raw.replace(",", ".")) * factor);
        if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000000) return null;
        if (unit === "un" && !Number.isInteger(Number(raw.replace(",", ".")))) return null;
        return {unit, amount, suffixAt: size.index};
    }

    function family(name) {
        const root = normalized(name);
        const size = measure(name);
        return (size ? root.slice(0, size.suffixAt) : root).replace(/\s*[-–—:]\s*$/u, "").trim();
    }

    function priceCents(product) {
        const amount = product?.price;
        if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0 || amount > 10000000) return null;
        return Math.round((amount + Number.EPSILON) * 100);
    }

    function price(product) {
        const size = measure(product?.name);
        const cents = priceCents(product);
        if (!size || cents === null) return null;
        const reference = size.unit === "un" ? 1 : 1000;
        return {unit: size.unit, cents: Math.round(cents * reference / size.amount)};
    }

    function replacement(original, alternative, oldQuantity, cap = 99) {
        const from = measure(original?.name);
        const to = measure(alternative?.name);
        if (!Number.isSafeInteger(oldQuantity) || oldQuantity < 1 ||
            !Number.isSafeInteger(cap) || cap < 1 ||
            priceCents(original) === null || priceCents(alternative) === null) return null;
        if (Boolean(from) !== Boolean(to) || (from && from.unit !== to.unit)) return null;
        const comparable = Boolean(from);
        const target = from ? from.amount * oldQuantity : oldQuantity;
        const quantity = to ? Math.ceil(target / to.amount) : oldQuantity;
        if (quantity > cap) return null;
        return {
            quantity,
            previousCents: priceCents(original) * oldQuantity,
            nextCents: priceCents(alternative) * quantity,
            over: to ? quantity * to.amount - target : 0,
            unit: to?.unit ?? null,
            comparable
        };
    }

    window.MercadoUnit = Object.freeze({price, measure, family, replacement});
})();
