((root) => {
    'use strict';
    const MIN=100, MAX=20000, STEP=50, THRESHOLD=1000, DISCOUNT=5;
    const preferences=Object.freeze({
        corte: Object.freeze(["Bifes finos","Bifes grossos","Em cubos","Peça inteira"]),
        moida: Object.freeze(["Moagem fina","Moagem grossa"]),
        frango: Object.freeze(["Em filés","Em cubos","Peça inteira"]),
        fruta: Object.freeze(["Mais verde","Maduro para hoje","Misto"]),
        legume: Object.freeze(["Mais firme","Maduro para hoje","Misto"]),
    });
    const policies=Object.freeze({
        ask:"Me pergunte", none:"Não substitua", plus2:"Pode trocar até R$ 2 a mais",
    });
    function valid(g) {return Number.isInteger(g) && g>=MIN && g<=MAX && g%STEP===0;}
    function total(priceCents,grams, discount=true) {
        if (!(Number.isSafeInteger(priceCents) && priceCents>0 && valid(grams))) return 0;
        return measuredTotal(priceCents, grams, discount);
    }
    function measuredTotal(priceCents,grams,discount=true) {
        if (!(Number.isSafeInteger(priceCents) && priceCents>0 && Number.isInteger(grams) && grams>0 && grams<=MAX)) return 0;
        const factor = discount && grams>=THRESHOLD ? 100-DISCOUNT : 100;
        return Math.floor((priceCents * grams * factor + 50000)/100000);
    }
    const tolerances=Object.freeze({
        both5:"Até 5% para mais ou menos",
        down5:"Só até 5% a menos",
        exact:"Somente o peso pedido",
    });
    function toleranceKey(value) {return Object.hasOwn(tolerances,value) ? value : "both5";}
    function bounds(g,value) {
        const mode=toleranceKey(value);
        const weightMin=mode==="exact" ? g : Math.ceil(g*95/100);
        return {weightMin,min:g>=THRESHOLD ? Math.max(THRESHOLD,weightMin) : weightMin,
            max:mode==="both5" ? Math.min(MAX,Math.floor(g*105/100)) : g};
    }
    function allowedRanges(item) {
        const g=item?.grams;
        if (!valid(g)) return [];
        const {min,max}=bounds(g,item.tolerance);
        const cap=item.budgetCapCents;
        if(cap==null) return [{min,max}];
        const cents=Math.round(Number(item.price)*100);
        if(!Number.isSafeInteger(cap)||cap<1||cap>10000000||!Number.isSafeInteger(cents)||cents<=0) return [];
        const ranges=[];
        for(let actual=min;actual<=max;actual++){
            if(measuredTotal(cents,actual)>cap) continue;
            const previous=ranges.at(-1);
            if(previous && previous.max===actual-1) previous.max=actual;
            else ranges.push({min:actual,max:actual});
        }
        return ranges;
    }
    function maxPackages(g,tolerance) {
        return valid(g) ? Math.min(10,Math.floor(bounds(g,tolerance).min/STEP)) : 1;
    }
    function split(g,n) {
        if(!Number.isInteger(n)||n<1||n>10||!Number.isInteger(g)||g<1||g>MAX||g<n*STEP) return [];
        const quotient=Math.floor(g/n), remainder=g%n;
        return Array.from({length:n},(_,i)=>quotient+(i<remainder?1:0));
    }
    function assess(item,actualGrams) {
        const grams=item?.grams, mode=toleranceKey(item?.tolerance), price=Math.round(Number(item?.price)*100);
        const n=item?.packages ?? 1;
        const cap=item?.budgetCapCents;
        const discountRequested=valid(grams) && grams>=THRESHOLD;
        const discountActual=Number.isInteger(actualGrams) && actualGrams>=THRESHOLD && actualGrams<=MAX;
        const range=valid(grams) ? bounds(grams,mode) : {weightMin:null,min:null,max:null};
        const reasons=[];
        const estimatedCents=total(price,grams);
        if(!valid(grams) || !Number.isSafeInteger(price) || price<=0) reasons.push("Não foi possível conferir o pedido original.");
        if(!Number.isInteger(actualGrams) || actualGrams<1 || actualGrams>MAX) reasons.push("Informe o peso inteiro da balança, em gramas, até 20 kg.");
        const validActual=Number.isInteger(actualGrams) && actualGrams>=1 && actualGrams<=MAX;
        const actualCents=validActual && Number.isSafeInteger(price) && price>0 ? measuredTotal(price,actualGrams) : null;
        if(validActual && valid(grams) && (actualGrams<range.weightMin || actualGrams>range.max)) reasons.push("Peso fora da faixa aceita pelo cliente.");
        if(validActual && discountRequested && !discountActual) reasons.push("O peso perderia o desconto prometido. Pese novamente.");
        if(cap!=null && (!Number.isSafeInteger(cap) || cap<1 || cap>10000000 || (actualCents!=null && actualCents>cap))) reasons.push("O valor pesado passa do teto autorizado em reais.");
        if(!Number.isInteger(n)||n<1||n>maxPackages(grams,mode)) reasons.push("A divisão em pacotes não cabe no peso aceito.");
        const splits=validActual ? split(actualGrams,n) : [];
        if (validActual && !splits.length && Number.isInteger(n) && n>1) reasons.push("O peso não permite a quantidade de pacotes solicitada.");
        return {ok:reasons.length===0,reasons,min:range.min,max:range.max,estimatedCents,actualCents,
            deltaCents:actualCents===null?null:actualCents-estimatedCents,splits,discountRequested,discountActual,ranges:allowedRanges(item)};
    }

    function fromBudget(priceCents,cents) {
        if(!Number.isSafeInteger(cents)||cents<=0||!Number.isSafeInteger(priceCents)||priceCents<=0) return 0;
        for(let g=MAX;g>=MIN;g-=STEP) if(total(priceCents,g)<=cents) return g;
        return 0;
    }
    function weightLabel(g) {
        return g<1000 ? `${g} g` : `${(g/1000).toLocaleString("pt-BR",{maximumFractionDigits:3})} kg`;
    }
    function policy(p) {return Object.hasOwn(policies,p) ? p : "ask";}
    const api = Object.freeze({MIN,MAX,STEP,THRESHOLD,DISCOUNT,preferences,policies,policy,valid,total,fromBudget,weightLabel,tolerances,toleranceKey,bounds,allowedRanges,maxPackages,split,measuredTotal,assess});
    if(typeof module!=="undefined" && module.exports) module.exports=api;
    if(root) root.MercadoPeso=api;
})(typeof window !== "undefined" ? window : null);
