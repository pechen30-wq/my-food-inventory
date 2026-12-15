const InventoryCore = (function core(){
 const categories={none:"Без категории",meat:"Мясо и птица",fish:"Рыба и морепродукты",veg:"Овощи и зелень",fruit:"Фрукты и ягоды",dairy:"Молочные продукты",eggs:"Яйца",prepared:"Готовые блюда",semi:"Полуфабрикаты",bread:"Хлеб и выпечка",sauce:"Соусы и заправки",drinks:"Напитки",other:"Прочее"};
 function dateValid(v){return v==="" || (typeof v==="string" && /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v)}
 function product(p){if(!p||typeof p.name!=="string"||!p.name.trim()||p.name.length>150||typeof p.qty!=="string"||p.qty.length>80||!["fridge","freezer"].includes(p.place)||!Object.hasOwn(categories,p.category)||typeof p.expiry!=="string"||!dateValid(p.expiry))return null;return {name:p.name.trim(),qty:p.qty.trim(),place:p.place,category:p.category,expiry:p.expiry}}
 function validOp(o){return !!(o&&typeof o.id==="string"&&o.id.length>0&&o.id.length<160&&typeof o.itemId==="string"&&o.itemId.length>0&&o.itemId.length<160&&Number.isSafeInteger(o.rev)&&o.rev>0&&(o.value===null||product(o.value)))}
 function compare(a,b){return a.rev-b.rev||(a.id<b.id?-1:a.id>b.id?1:0)}
 function union(a,b){const map=new Map();for(const o of [...a,...b])if(validOp(o))map.set(o.id,o);return [...map.values()]}
 function latest(ops){const map=new Map();for(const o of ops){if(!validOp(o))continue;const old=map.get(o.itemId);if(!old||compare(o,old)>0)map.set(o.itemId,o)}return map}
 function visible(ops){return [...latest(ops).values()].filter(o=>o.value!==null).map(o=>({...product(o.value),id:o.itemId})).sort((a,b)=>a.id.localeCompare(b.id))}
 function nextRev(ops,id){return (latest(ops).get(id)?.rev||0)+1}
 function empty(){return {ops:[],sent:[],seen:[]}}
 function mergeState(a,b){return {ops:union(a.ops||[],b.ops||[]),sent:[...new Set([...(a.sent||[]),...(b.sent||[])])],seen:[...new Set([...(a.seen||[]),...(b.seen||[])])]}}
 function days(exp,now=new Date()){if(!exp||!dateValid(exp))return null;return Math.round((Date.parse(exp)-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000)}
 function importList(raw){const rows=Array.isArray(raw)?raw:raw?.items??raw?.products;if(!Array.isArray(rows)||rows.length>3000)throw Error("Неизвестный формат списка");const out=rows.map(product);if(out.some(x=>!x))throw Error("В файле есть некорректные продукты");return out}
 return {categories,product,validOp,union,visible,nextRev,empty,mergeState,days,importList};
})();
if(typeof module!=='undefined')module.exports=InventoryCore;
