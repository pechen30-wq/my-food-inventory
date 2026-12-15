(function app(){
 "use strict";
 const C=InventoryCore,$=id=>document.getElementById(id);
 const PREFIX="food-inventory-v1:", SCOPE="https://www.googleapis.com/auth/drive.appdata", CLIENT="238233338696-eq4h5e08rm3465v9ck72s1hcj6gbq4v6.apps.googleusercontent.com";
 const API="https://www.googleapis.com/drive/v3", UP="https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";
 let key="guest",label="Без аккаунта",state=C.empty(),token=null,expires=0,busy=false,connecting=false,editId=null,lastDeleted=null,filter="all",storageOk=true,timer=null,cloudNote="";
 const uid=()=>crypto.randomUUID();
 function read(k){try{const raw=localStorage.getItem(PREFIX+k);if(!raw)return C.empty();const s=JSON.parse(raw);if(!Array.isArray(s.ops)||!Array.isArray(s.sent)||!Array.isArray(s.seen)||s.ops.some(o=>!C.validOp(o)))throw Error("Повреждены локальные данные");return s}catch(e){storageOk=false;notice("Не удалось прочитать локальные данные. Не очищайте браузер; экспортируйте доступный список.");return C.empty()}}
 function persist(){state=C.mergeState(read(key),state);try{localStorage.setItem(PREFIX+key,JSON.stringify(state));storageOk=true}catch(e){storageOk=false;notice("Не удалось записать данные в браузер. Скачайте резервную копию.");}updateStatus()}
 function notice(s){$("notice").textContent=s;$("notice").hidden=!s}
 function pending(){const sent=new Set(state.sent);return state.ops.filter(o=>!sent.has(o.id))}
 function updateStatus(){
  $("account").textContent=label;
  $("connect").textContent=key==="guest"?"Подключить Google Диск":token?"Сменить аккаунт":"Восстановить подключение Google";
  $("connect").disabled=busy||connecting;
  $("disconnect").hidden=key==="guest";$("disconnect").disabled=busy||connecting;
  $("sync").disabled=busy||connecting||!token;
  $("status").textContent=!storageOk?"Локальное сохранение недоступно":busy?"Синхронизация…":connecting?"Подключение…":key==="guest"?"Локальный режим · экспортируйте копию":!token||Date.now()>=expires?"Офлайн / требуется подключение · "+pending().length+" изменений ожидают":pending().length?"Ожидают синхронизации: "+pending().length:cloudNote||"Подключено · проверка облака";
  $("status").dataset.kind=storageOk&&token&&!busy&&cloudNote.startsWith("Синхронизировано")&&!pending().length?"ok":"neutral";
 }
 function changeAccount(k,name){key=k;label=name;state=read(k);editId=null;lastDeleted=null;resetForm();try{localStorage.setItem(PREFIX+"active",JSON.stringify({key,label}))}catch(e){}render()}
 function mergeLocal(){state=C.mergeState(state,read(key))}
 function append(itemId,value){mergeLocal();state.ops.push({id:uid(),itemId,rev:C.nextRev(state.ops,itemId),value});persist();render();schedule()}
 function schedule(){clearTimeout(timer);if(token)timer=setTimeout(sync,600)}
 function resetForm(){editId=null;$("form").reset();$("formTitle").textContent="Добавить продукт";$("save").textContent="+ Добавить";$("cancel").hidden=true}
 function textEl(tag,txt,cls){const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;return e}
 function dateText(s){return s?s.split("-").reverse().join("."):"не указан"}
 function render(){
  const all=C.visible(state.ops);$("total").textContent=all.length;$("fridges").textContent=all.filter(p=>p.place==="fridge").length;$("freezers").textContent=all.filter(p=>p.place==="freezer").length;$("urgent").textContent=all.filter(p=>{const d=C.days(p.expiry);return d!==null&&d<=3}).length;
  const q=$("search").value.trim().toLowerCase(),cat=$("catFilter").value;
  const list=all.filter(p=>{const d=C.days(p.expiry);return (filter==="all"||p.place===filter||filter==="urgent"&&d!==null&&d<=3)&&(cat==="all"||p.category===cat)&&(!q||[p.name,p.qty,C.categories[p.category]].join(" ").toLowerCase().includes(q))}).sort((a,b)=>(a.expiry||"9999").localeCompare(b.expiry||"9999")||a.name.localeCompare(b.name,"ru"));
  $("list").replaceChildren();
  if(!list.length)$("list").append(textEl("p","Нет продуктов по выбранным условиям.","muted empty"));
  for(const p of list){const d=C.days(p.expiry),item=textEl("article","","item"),detail=textEl("div","","details");
   detail.append(textEl("strong",p.name),textEl("div",[p.qty||"Количество не указано",p.place==="fridge"?"Холодильник":"Морозилка",C.categories[p.category]].join(" · "),"meta"));
   const status=d===null?"Срок неизвестен":d<0?"Срок истёк: "+dateText(p.expiry):d===0?"До сегодня: "+dateText(p.expiry):"До "+dateText(p.expiry)+" · "+d+" дн.";
   detail.append(textEl("span",status,"tag "+(d===null?"unknown":d<0?"expired":d<=3?"soon":"ok")));
   const actions=textEl("div","","actions"),e=textEl("button","Изменить"),del=textEl("button","Съел / убрать","remove");
   e.type=del.type="button";e.onclick=()=>{editId=p.id;$("name").value=p.name;$("qty").value=p.qty;$("place").value=p.place;$("category").value=p.category;$("expiry").value=p.expiry;$("formTitle").textContent="Изменить продукт";$("save").textContent="Сохранить";$("cancel").hidden=false;$("editor").scrollIntoView({behavior:"smooth"})};
   del.onclick=()=>{lastDeleted={id:p.id,value:C.product(p)};append(p.id,null);$("undoBox").hidden=false;$("undoText").textContent="Убрано: "+p.name;if(editId===p.id)resetForm()};
   actions.append(e,del);item.append(detail,actions);$("list").append(item);
  }
  $("undoBox").hidden=!lastDeleted;updateStatus();
 }
 async function request(url,opts={}){
  if(!token||Date.now()>=expires){token=null;throw Error("Срок авторизации истёк. Подключите Google снова.")}
  const r=await fetch(url,{...opts,headers:{...(opts.headers||{}),Authorization:"Bearer "+token}});
  if(r.status===401){token=null;throw Error("Google требует повторного подключения.")}
  if(!r.ok)throw Error("Google Drive: HTTP "+r.status+(r.status===403?" — проверьте Drive API и разрешения":""));
  return r.json();
 }
 async function listFiles(){let page="",out=[];do{const params=new URLSearchParams({spaces:"appDataFolder",q:"name = 'food-inventory-ops-v1.json'",fields:"nextPageToken,files(id)",pageSize:"100"});if(page)params.set("pageToken",page);const r=await request(API+"/files?"+params);out.push(...(r.files||[]));page=r.nextPageToken||"";}while(page);return out}
 async function upload(ops){const boundary="inventory_"+uid();const metadata={name:"food-inventory-ops-v1.json",parents:["appDataFolder"],mimeType:"application/json"};const body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify(metadata)+"\r\n--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify({version:1,ops})+"\r\n--"+boundary+"--\r\n";return request(UP,{method:"POST",headers:{"Content-Type":"multipart/related; boundary="+boundary},body})}
 async function sync(){
  if(!token||busy||connecting||key==="guest")return;
  if(Date.now()>=expires){token=null;updateStatus();return}
  if(!navigator.onLine){updateStatus();return}
  busy=true;updateStatus();cloudNote="";
  try{
   mergeLocal();const files=await listFiles();let seen=new Set(state.seen);
   for(const f of files){if(seen.has(f.id))continue;const data=await request(API+"/files/"+encodeURIComponent(f.id)+"?alt=media");if(data.version!==1||!Array.isArray(data.ops)||data.ops.some(o=>!C.validOp(o)))throw Error("Некорректный облачный файл. Запись остановлена.");state=C.mergeState(state,{ops:data.ops,sent:data.ops.map(o=>o.id),seen:[f.id]});seen.add(f.id);persist()}
   mergeLocal();const waiting=pending();
   for(let i=0;i<waiting.length;i+=100){const part=waiting.slice(i,i+100),r=await upload(part);if(!r.id)throw Error("Google не подтвердил запись");state=C.mergeState(state,{ops:part,sent:part.map(o=>o.id),seen:[r.id]});persist()}
   cloudNote="Синхронизировано · "+new Date().toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});notice("");
  }catch(e){cloudNote="Ошибка синхронизации";notice(e.message+" Изменения остаются на устройстве, если локальное сохранение доступно.")}
  finally{busy=false;render();if(token&&pending().length&&cloudNote.startsWith("Синхронизировано"))schedule()}
 }
 function connect(){
  if(busy||connecting)return;
  if(!window.google?.accounts?.oauth2){notice("Google Identity не загрузился. Проверьте интернет и откройте сайт в обычном браузере.");return}
  connecting=true;updateStatus();const previousToken=token,previousExpires=expires;token=null;
  const fail=e=>{token=previousToken;expires=previousExpires;connecting=false;notice(e?.message||e?.type||e?.error||"Вход отменён");updateStatus()};
  try{const client=google.accounts.oauth2.initTokenClient({client_id:CLIENT,scope:SCOPE,include_granted_scopes:false,error_callback:fail,callback:async r=>{
   if(r.error){fail(r);return}
   if(!google.accounts.oauth2.hasGrantedAllScopes(r,SCOPE)){fail({message:"Не предоставлено разрешение на хранилище приложения"});return}
   token=r.access_token;expires=Date.now()+Number(r.expires_in||3600)*1000-30000;
   try{const a=await request(API+"/about?fields=user(permissionId,displayName,emailAddress)");if(!a.user?.permissionId)throw Error("Google не вернул идентификатор аккаунта");const k="google:"+a.user.permissionId;
    if(key!==k)changeAccount(k,a.user.emailAddress||a.user.displayName||"Google аккаунт");else label=a.user.emailAddress||a.user.displayName||label;
    connecting=false;notice("");await sync();
   }catch(e){fail(e)}
  }});client.requestAccessToken({prompt:"select_account"});}catch(e){fail(e)}
 }
 $("connect").onclick=connect;$("sync").onclick=sync;
 $("disconnect").onclick=()=>{if(busy||connecting)return;if(pending().length&&!confirm("Есть изменения, не отправленные в Google. Они останутся в локальном списке этого аккаунта. Выйти?"))return;token=null;expires=0;cloudNote="";changeAccount("guest","Без аккаунта");notice("Вы вышли из облачного режима. Локальные данные аккаунта сохранены на этом устройстве.");};
 $("form").onsubmit=e=>{e.preventDefault();const p=C.product({name:$("name").value,qty:$("qty").value,place:$("place").value,category:$("category").value,expiry:$("expiry").value});if(!p){notice("Проверьте название и дату.");return}append(editId||uid(),p);resetForm()};
 $("cancel").onclick=resetForm;$("undo").onclick=()=>{if(!lastDeleted)return;const d=lastDeleted;lastDeleted=null;append(d.id,d.value);};
 $("tabs").onclick=e=>{const b=e.target.closest("button[data-filter]");if(!b)return;filter=b.dataset.filter;for(const x of $("tabs").querySelectorAll("button"))x.classList.toggle("active",x===b);render()};
 $("search").oninput=render;$("catFilter").onchange=render;
 for(const [v,t] of Object.entries(C.categories)){for(const id of ["category","catFilter"]){const o=document.createElement("option");o.value=v;o.textContent=t;$(id).append(o)}}
 $("export").onclick=()=>{mergeLocal();const blob=new Blob([JSON.stringify(C.visible(state.ops),null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="products-"+new Date().toISOString().slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)};
 $("import").onclick=()=>$("file").click();$("file").onchange=async e=>{const file=e.target.files[0];e.target.value="";if(!file)return;const initialKey=key;try{const p=C.importList(JSON.parse(await file.text()));if(key!==initialKey)throw Error("Аккаунт изменился, повторите импорт");if(!confirm("Добавить "+p.length+" позиций в текущий список? Повторный импорт может создать дубликаты."))return;mergeLocal();for(const value of p)state.ops.push({id:uid(),itemId:uid(),rev:1,value});persist();render();schedule()}catch(err){notice("Импорт: "+err.message)}};
 addEventListener("online",()=>{updateStatus();sync()});addEventListener("offline",updateStatus);addEventListener("focus",()=>{mergeLocal();render();sync()});addEventListener("storage",e=>{if(e.key===PREFIX+key){mergeLocal();render();schedule()}});
 try{const a=JSON.parse(localStorage.getItem(PREFIX+"active")||"null");if(a&&typeof a.key==="string"&&a.key.startsWith("google:")){key=a.key;label=String(a.label||"Google аккаунт")+" (локальная копия)"}}catch(e){}
 state=read(key);render();setInterval(()=>{if(document.visibilityState==="visible"){mergeLocal();render();sync()}},45000);
 if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>notice("Офлайн-загрузка сайта недоступна в этом браузере."));
})();
