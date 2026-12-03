(() => {
    "use strict";
    window.saveMarketTextList = function(filename, title, lines) {
        const clean = value => String(value ?? "").replace(/[\r\n\t]+/g," ").trim();
        const data = ["Mercado Confiança",clean(title),"",...lines.map(clean),"","Lista preparada no navegador. Não é um pedido confirmado."].join("\r\n");
        const url = URL.createObjectURL(new Blob(["\ufeff",data],{type:"text/plain;charset=utf-8"}));
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url),1000);
    };
})();
