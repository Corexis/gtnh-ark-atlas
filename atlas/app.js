'use strict';
const $ = id => document.getElementById(id);
const {rooms, revision, version, serverDimension} = window.ARK;
const url = new URL(location.href);
const local = url.searchParams.get('world') === 'local';
const dimension = local ? window.ARK.dimension : serverDimension;
const world = local ? window.ARK.world : 'Сервер Ark';
const destination = $('destination');
destination.add(new Option('Сервер · DIM '+serverDimension, 'server'));
destination.add(new Option('Локально · DIM '+window.ARK.dimension, 'local'));
destination.value = local ? 'local' : 'server';
destination.onchange = () => {
  const target = new URL(location.href);
  if (destination.value === 'local') target.searchParams.set('world','local');
  else target.searchParams.delete('world');
  location.assign(target.href);
};
const number = value => value.toLocaleString('ru-RU');
const escapeHTML = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const normalize = value => value.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]/g,'');
const sum = room => room.machines.reduce((n, machine) => n + machine.count, 0);
const catalog = [];
for (const room of rooms) {
  const context = [room.id, room.name, room.purpose, room.reserve, room.slots.length?'резерв свободно':'', ...room.warps];
  catalog.push({room, type:'section', index: normalize(context.join(' '))});
  for (const machine of room.machines) {
    const fields = [machine.name, machine.role, machine.aliases, 'mID', machine.mid, ...machine.recipes.map(recipe => recipe.text)];
    catalog.push({room, machine, type:'machine', index:normalize([...context, ...fields].join(' '))});
  }
}
catalog.sort((a,b) => a.type === b.type
  ? (a.machine?.name || a.room.id).localeCompare(b.machine?.name || b.room.id,'en',{numeric:true})
  : a.machine ? 1 : -1);
let current = catalog[0], filter = 'all', deck = 'all', nick = '', matches = new Set();
$('summary').innerHTML = '<b>' + escapeHTML(revision) + '</b> · ' + rooms.length + ' секций · ' +
  number(rooms.reduce((n,r) => n + sum(r), 0)) + ' мест под машины<br> ' + escapeHTML(world) + ' · DIM ' + dimension + ' · ' + escapeHTML(version);

// Project the measured X/Z footprints. Stack labels of overlapping sections by Y.
const width = 468, height = 600;
const minX = Math.min(...rooms.map(r=>r.bounds[0])), minZ = Math.min(...rooms.map(r=>r.bounds[2]));
const spanX = Math.max(...rooms.map(r=>r.bounds[3])) - minX + 1;
const spanZ = Math.max(...rooms.map(r=>r.bounds[5])) - minZ + 1;
const scale = Math.min((width-22)/spanX,(height-36)/spanZ);
const shapes = rooms.map(room => {
  const [x,y,z,X,Y,Z] = room.bounds;
  const cx = width/2 + ((x+X+1)/2 - minX - spanX/2)*scale;
  const cy = height/2 + ((z+Z+1)/2 - minZ - spanZ/2)*scale;
  return {room,cx,cy,w:(X-x+1)*scale,h:(Z-z+1)*scale,elevation:(y+Y)/2};
});
const labels = [];
for (const s of shapes) {
  const stack = shapes.filter(t =>
    Math.abs(t.cx-s.cx) < (s.w+t.w)/2 - Math.min(s.w,t.w)*.55 &&
    Math.abs(t.cy-s.cy) < (s.h+t.h)/2 - Math.min(s.h,t.h)*.55
  ).sort((a,b) => b.elevation-a.elevation);
  const i = stack.indexOf(s);
  s.level = stack.length === 1 ? 'single' : i < stack.length/2 ? 'up' : 'down';
  s.target = s.cy + (i-(stack.length-1)/2)*34;
}
// Move small annex labels to the nearest free position and retain a leader line.
for (const s of shapes.sort((a,b) => b.w*b.h - a.w*a.h)) {
  let cost = Infinity;
  for (let y=16;y<=height-16;y+=3) {
    for (let x=32;x<=width-32;x+=3) {
      const d = (x-s.cx)**2 + (y-s.target)**2;
      if (d >= cost || labels.some(t => Math.abs(x-t.x)<64 && Math.abs(y-t.y)<33)) continue;
      Object.assign(s,{x,y});
      cost = d;
    }
  }
  labels.push(s);
}
function draw() {
  const visible = shapes.filter(s => deck==='all' || s.level==='single' || s.level===deck);
  const state = s => s.room === current.room ? 'selected' : matches.has(s.room) ? 'hit' : '';
  const footprints = [...visible].sort((a,b)=>state(a).length-state(b).length).map(s => '<rect class="'+state(s)+'" x="'+(s.cx-s.w/2)+'" y="'+(s.cy-s.h/2)+
    '" width="'+s.w+'" height="'+s.h+'" rx="4"/>').join('');
  const leaders = visible.filter(s => Math.abs(s.x-s.cx)>s.w/2 || Math.abs(s.y-s.cy)>s.h/2)
    .map(s => '<line x1="'+s.cx+'" y1="'+s.cy+'" x2="'+s.x+'" y2="'+s.y+'"/>').join('');
  $('map').innerHTML = '<svg viewBox="0 0 468 600" aria-hidden="true">'+footprints+leaders+'</svg>';
  for (const s of visible) {
    const button = document.createElement('button');
    button.style.left = s.x/width*100+'%';
    button.style.top = s.y/height*100+'%';
    button.className = s.level+' '+state(s);
    button.textContent = s.room.id;
    button.title = s.room.name+' · '+s.room.purpose;
    button.setAttribute('aria-label',s.room.id+' '+button.title);
    button.setAttribute('aria-pressed',String(s.room===current.room));
    button.onclick = () => select(catalog.find(entry => entry.room===s.room && !entry.machine));
    $('map').append(button);
  }
}
function row(entry) {
  const {room,machine} = entry;
  const node = document.createElement('button');
  node.className = 'row'+(entry===current?' selected':'');
  node.innerHTML = '<b>'+escapeHTML(room.id)+'</b><span>'+escapeHTML(machine?.name || room.name)+
    '<small>'+escapeHTML(machine ? 'mID '+machine.mid+' · '+room.purpose : room.purpose)+'</small></span><strong>×'+
    number(machine?.count ?? sum(room))+'</strong>';
  node.onclick = () => select(entry);
  return node;
}
function search() {
  const words = $('query').value.split(/\s+/).map(normalize).filter(Boolean);
  const results = catalog.filter(entry => (filter==='all'||entry.type===filter) && words.every(word => entry.index.includes(word)));
  matches = new Set(words.length ? results.map(r=>r.room) : []);
  $('matches').textContent = results.length ? 'Найдено записей · '+results.length : 'Нет совпадений. Попробуйте часть названия.';
  $('results').replaceChildren(...results.map(row));
  draw();
}
function mark(group,value) {
  for (const button of $(group).children) button.setAttribute('aria-pressed',String(button.value===value));
}
$('query').oninput = () => {search(); $('results').scrollTop=0};
$('filters').onclick = event => {
  if (!event.target.value) return;
  filter = event.target.value;
  mark('filters',filter);
  $('query').oninput();
};
$('decks').onclick = event => {
  if (!event.target.value) return;
  deck = event.target.value;
  mark('decks',deck);
  draw();
};
document.addEventListener('keydown',event => {
  if (event.target.tagName==='INPUT') return;
  if (event.key==='/') {event.preventDefault(); $('query').focus()}
});
let timer;
function notify(message) {
  clearTimeout(timer);
  $('notice').textContent=message;
  timer=setTimeout(()=>$('notice').textContent='',2800);
}
function copyLine(value,enabled=true) {
  return '<div class="command"><code>'+escapeHTML(value)+'</code><button '+(enabled?'':'disabled')+'>Копировать</button></div>';
}
$('detail').onclick = async event => {
  if (!event.target.matches('.command button')) return;
  const code = event.target.previousElementSibling;
  try {
    await navigator.clipboard.writeText(code.textContent);
    notify('Скопировано');
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(code);
    notify(document.execCommand('copy')?'Скопировано':'Текст выделен. Скопируйте вручную.');
  }
};
function teleport(room) {
  const valid = /^[a-zA-Z0-9_]{0,16}$/.test(nick);
  $('tp').innerHTML = copyLine('/cofh tpx '+(nick ? (valid?nick:'<ник>')+' ' : '')+room.tp.join(' ')+' '+dimension,valid);
}
const canvas=$('plan'), ctx=canvas.getContext('2d');
let layer, floorImage, selected, marks=[], zoom=1, cx, cz, unit, drag;
let mode='ship', frame, preferPlan=false;
function sendFocus(){
  const {room}=current;
  frame.contentWindow.postMessage({key:frame.dataset.key,room:room.id,offset:ARK.offset[1],
    point:selected?.map((v,i)=>v-ARK.offset[i]),xyz:selected,index:$('point')?.value},'*');
}
function view(next){
  mode=next;
  const local=mode==='local', model=mode==='model', space=model||mode==='overview';
  mark('view',mode);
  $('floor').hidden=!local;
  $('space').hidden=!space;
  document.querySelector('.chart').classList.toggle('local',mode!=='ship');
  if(local)paint();
  if(!space){
    $('stage').replaceChildren();frame=null;
    $('space').classList.remove('expanded');
    $('expand').textContent='Развернуть';
    return;
  }
  const key=model?current.room.id:'ship';
  $('modelTitle').textContent=model?key+' · '+(current.machine?.name||current.room.name):'Корабль · '+current.room.id;
  $('help3d').textContent=(model?'Выберите контроллер кликом. Бирюзовые блоки — позиции оборудования.':'Выберите отсек кликом по его объёму. Оранжевая рамка показывает текущий отсек.')+' Вращение мышью · ПКМ для сдвига · колесо для масштаба.';
  if(frame?.dataset.key===key){sendFocus();return}
  frame=document.createElement('iframe');
  frame.title='3D · '+key;frame.dataset.key=key;
  frame.src='models/viewer.html?'+key;
  $('stage').replaceChildren(frame);
}
window.addEventListener('message',event=>{
  if(!frame||event.source!==frame.contentWindow||!event.data)return;
  if(event.data.collapse&&$('space').classList.contains('expanded'))$('expand').click();
  const {loaded,section,block}=event.data;
  if(loaded===frame.dataset.key){sendFocus();return}
  if(mode==='overview'&&section){
    const entry=catalog.find(e=>!e.machine&&e.room.id===section);
    if(entry){preferPlan=false;mode='model';select(entry)}
  }else if(mode==='model'&&Array.isArray(block)){
    for(const m of current.room.machines){
      const index=m.points.findIndex(p=>p.every((v,i)=>v===block[i]+ARK.offset[i]));
      if(index>=0){select(catalog.find(e=>e.machine===m),true,index+1);break}
    }
  }
});
$('expand').onclick=()=>{
  $('expand').textContent=$('space').classList.toggle('expanded')?'Свернуть':'Развернуть';
};
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('space').classList.contains('expanded'))$('expand').click();
});
function fitFloor(){
  const [x,,z,X,,Z]=current.room.bounds;
  cx=(x+X)/2; cz=(z+Z)/2; zoom=1;
}
function floorAt(y, point, reset=true){
  const {room,machine}=current;
  selected=point;
  const levels=(machine?[...new Set(machine.points.map(p=>p[1]))]:Object.keys(room.slices).map(Number)).sort((a,b)=>b-a);
  $('level').replaceChildren(...levels.map(h=>{
    const count=machine?.points.filter(p=>p[1]===h).length;
    return new Option('Y '+h+(count?' · ×'+count:''),h);
  }));
  $('level').value=y;
  $('locate').hidden=!point;

  $('floorTitle').textContent=room.id+' · Срез сверху';
  $('pin').textContent=point ? '◎ № '+$('point').value+' · '+machine.name+' · '+point.join('  ') : room.name+' · Y '+y;
  $('cursor').textContent='Вход · '+room.tp.join('  ')+'   |   Срез Y '+y;
  if(reset)fitFloor();
  marks=[];
  for(const m of room.machines)m.points.forEach((p,i)=>{
    if(p[1]===y)marks.push({p,m,i});
  });
  if(layer!==room.slices[y]){
    layer=room.slices[y];
    floorImage=new Image();
    floorImage.onload=paint;
    floorImage.src='data:image/png;base64,'+layer;
  }
  paint();
}
function paint(){
  if($('floor').hidden || !floorImage?.naturalWidth)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,d=devicePixelRatio;
  canvas.width=w*d;canvas.height=h*d;
  ctx.scale(d,d);
  const {room,machine}=current;
  const [x,,z,X,,Z]=room.bounds;
  unit=zoom*Math.min((w-36)/(X-x+1),(h-64)/(Z-z+1));
  const px=a=>w/2+(a-cx)*unit,pz=a=>h/2+(a-cz)*unit;
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(floorImage,px(x-.5),pz(z-.5),(X-x+1)*unit,(Z-z+1)*unit);
  ctx.fillStyle='#cbe8ff20';
  for(let a=Math.ceil(x/16)*16;a<=X;a+=16)ctx.fillRect(px(a),pz(z),1,(Z-z)*unit);
  for(let a=Math.ceil(z/16)*16;a<=Z;a+=16)ctx.fillRect(px(x),pz(a),(X-x)*unit,1);
  if(unit>=10){
    ctx.fillStyle='#bfe8ff29';
    for(let a=x;a<=X;a++)ctx.fillRect(px(a-.5),pz(z-.5),1,(Z-z+1)*unit);
    for(let a=z;a<=Z;a++)ctx.fillRect(px(x-.5),pz(a-.5),(X-x+1)*unit,1);
  }
  ctx.strokeStyle='#89a6bb';
  ctx.strokeRect(px(x-.5),pz(z-.5),(X-x+1)*unit,(Z-z+1)*unit);
  for(const {bounds:b} of room.slots){
    if(b[1]<=$('level').value && b[4]>=$('level').value){
      ctx.strokeStyle='#c399ff';ctx.strokeRect(px(b[0]-.5),pz(b[2]-.5),(b[3]-b[0]+1)*unit,(b[5]-b[2]+1)*unit);
    }
  }
  for(const {p,m} of marks){
    const r=Math.max(1.6,Math.min(5,unit*.8));
    ctx.fillStyle=m===machine?'#63ebcb':'#b9cddd';
    ctx.beginPath();ctx.arc(px(p[0]),pz(p[2]),r,0,Math.PI*2);ctx.fill();
  }
  function pin(p,color,label){
    const a=px(p[0]),b=pz(p[2]);
    ctx.strokeStyle=color;ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(a,b,9,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle=color;ctx.fillRect(a-2,b-2,4,4);
    ctx.font='bold 12px monospace';
    const len=ctx.measureText(label).width+10;
    const left=Math.min(w-len,Math.max(0,a-len/2)),top=b<36?b+14:b-34;
    ctx.fillRect(left,top,len,19);ctx.fillStyle='#09121a';ctx.fillText(label,left+5,top+14);
  }
  pin(room.tp,'#d7e4ee','Вход Y '+room.tp[1]);
  if(selected){
    if(unit>=10){
      ctx.strokeStyle='#ffc372';
      ctx.strokeRect(px(selected[0]-.5),pz(selected[2]-.5),unit,unit);
    }
    pin(selected,'#ffc372','№'+$('point').value);
  }
}
function zoomAt(factor,x=canvas.clientWidth/2,z=canvas.clientHeight/2){
  if(!unit)return;
  const next=Math.max(1,Math.min(48,zoom*factor));
  cx+=(x-canvas.clientWidth/2)*(1-zoom/next)/unit;
  cz+=(z-canvas.clientHeight/2)*(1-zoom/next)/unit;
  zoom=next;
  if(zoom===1)fitFloor();
  paint();
}
$('view').onclick=e=>{if(e.target.value){preferPlan=e.target.value==='local';view(e.target.value)}};
$('level').onchange=()=>{
  const y=Number($('level').value),m=current.machine;
  const i=m?.points.findIndex(p=>p[1]===y);
  if(i>=0){$('point').value=i+1;controller(m)}
  else floorAt(y,null);
};
$('locate').onclick=()=>{
  if(!selected || !unit)return;
  cx=selected[0];cz=selected[2];zoomAt(22/unit);
};
$('fit').onclick=()=>{fitFloor();paint()};
$('closer').onclick=()=>{
  if(selected && zoom===1){cx=selected[0];cz=selected[2]}
  zoomAt(2);
};
$('farther').onclick=()=>zoomAt(.5);
canvas.onwheel=e=>{e.preventDefault();zoomAt(e.deltaY<0?1.3:1/1.3,e.offsetX,e.offsetY)};
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.offsetX,z:e.offsetY,cx,cz};
};
function nearest(e){
  const x=cx+(e.offsetX-canvas.clientWidth/2)/unit,z=cz+(e.offsetY-canvas.clientHeight/2)/unit;
  let found,dist=10/unit;
  for(const mark of marks){
    const d=Math.hypot(mark.p[0]-x,mark.p[2]-z);
    if(d<dist){dist=d;found=mark}
  }
  $('cursor').textContent=found?found.m.name+' №'+(found.i+1)+' · '+found.p.join(' '):
    'X '+Math.round(x)+'   Y '+$('level').value+'   Z '+Math.round(z);
  return found;
}
canvas.onpointermove=e=>{
  if(drag){cx=drag.cx-(e.offsetX-drag.x)/unit;cz=drag.cz-(e.offsetY-drag.z)/unit;paint()}
  nearest(e);
};
canvas.onpointercancel=()=>drag=null;
canvas.onpointerup=e=>{
  const click=drag&&Math.hypot(e.offsetX-drag.x,e.offsetY-drag.z)<5;
  drag=null;
  if(!click)return;
  const hit=nearest(e);
  if(!hit)return;
  const old=[cx,cz,zoom];
  if(hit.m!==current.machine)select(catalog.find(t=>t.machine===hit.m),true,hit.i+1);
  else {$('point').value=hit.i+1;controller(hit.m)}
  [cx,cz,zoom]=old;paint();
};
new ResizeObserver(paint).observe(canvas);

function controller(machine) {
  const value = $('point').valueAsNumber;
  const point = machine.points[value-1];
  if(point){
    floorAt(point[1],point);
    view(preferPlan?'local':'model');
    const hash='#'+current.room.id+'/'+machine.mid+(value===1?'':'/'+value);
    if(location.hash!==hash)history.replaceState(null,'',hash);
  }
  $('coordinate').innerHTML = point ? copyLine(point.join(' ')) : 'Выберите номер от 1 до '+machine.points.length;
}
function roomSlots(slots) {
  if (!slots.length) return '';
  return '<details><summary>Свободные объёмы · '+slots.length+'</summary>'+slots.map(slot=>{
    const b = slot.bounds;
    return '<p>'+escapeHTML(slot.name)+' · '+[0,1,2].map(i=>b[i+3]-b[i]+1).join(' × ')+
      '</p><small>Границы X Y Z · '+b.slice(0,3).join(' ')+' → '+b.slice(3).join(' ')+'</small>Центр'+copyLine(slot.center.join(' '));
  }).join('')+'</details>';
}
function bindRecipes(machine) {
  const input = $('recipe');
  const tokens = $('query').value.split(/\s+/).filter(word=>machine.recipes.some(r=>normalize(r.text).includes(normalize(word))));
  input.value = tokens.join(' ');
  let page = 0;
  const display = () => {
    const words = input.value.split(/\s+/).map(normalize);
    const rows = machine.recipes.filter(r=>words.every(word=>normalize(r.text).includes(word)));
    const size = 4, start = page * size;
    $('recipes').innerHTML = rows.length ?
      '<small>'+(start+1)+'–'+Math.min(start+size,rows.length)+' из '+rows.length+'</small>'+
      rows.slice(start,start+size).map(r=>'<p>'+escapeHTML(r.text)+'<small>Источник — '+escapeHTML(r.source)+'</small></p>').join('') :
      '<p>Нет совпадений</p>';
    $('recipes').scrollTop = 0;
    $('prev').hidden = page===0;
    $('next').hidden = start+size>=rows.length;
  };
  $('prev').onclick = () => {page--; display()};
  $('next').onclick = () => {page++; display()};
  input.oninput = () => {page=0; display()};
  display();
}
function info(machine) {
  return '<article><h3>'+escapeHTML(machine.name)+'</h3><small>mID '+machine.mid+' · В секции ×'+number(machine.count)+'</small><p>'+escapeHTML(machine.role || '')+'</p>'+
    (machine.points.length ? '<label>Контроллер № <input id="point" type="number" min="1" max="'+machine.points.length+
      '" value="1"> из '+number(machine.points.length)+'</label><div id="coordinate"></div><small>Координаты блока X Y Z. Для телепорта используйте вход.</small>' : '')+
    '<h3>Подсказки по рецептам</h3><div>'+(machine.recipes.length ?
      '<input type="search" id="recipe" aria-label="Поиск по рецептам" placeholder="Поиск по рецептам"><div id="recipes"></div><button id="prev">← Назад</button><button id="next">Далее →</button>' :
      '<p>Для этой машины подсказок пока нет.</p>')+
    '</div><small>Сверьте входы, режим и выход в NEI своей сборки. Работа машины на корабле требует проверки в игре.</small></article>';
}
function select(entry,focus=true,index=1) {
  current=entry;
  const {room,machine} = entry;
  if (focus) {
    const hash='#'+room.id+(machine?'/'+machine.mid:'');
    if(location.hash!==hash)history.pushState(null,'',hash);
  }
  const {bounds:b} = room;
  const shape=shapes.find(s=>s.room===room);
  if (deck!=='all' && shape.level!=='single' && shape.level!==deck) {
    deck='all';
    mark('decks',deck);
  }
  search();
  const size=[0,1,2].map(i=>number(b[i+3]-b[i]+1)).join(' × ');
  const level = {single:'Без пары',up:'Верхняя палуба',down:'Нижняя палуба'}[shape.level];
  $('detail').innerHTML =
    '<button class="back">↑ К каталогу</button><b class="tag">'+escapeHTML(room.id)+'</b> · '+level+
    '<h2>'+escapeHTML(room.name)+'</h2><p>'+escapeHTML(room.purpose)+'</p>'+
    '<strong>'+size+'</strong> <small>Габариты X × Y × Z · Мест под машины '+number(sum(room))+'</small>'+
    '<details><summary>Границы секции</summary>'+['X','Y','Z'].map((axis,i)=>axis+' '+b[i]+' … '+b[i+3]).join(' · ')+'</details>'+
    (room.reserve?'<p class="warning">'+escapeHTML(room.reserve)+'</p>':'')+
    roomSlots(room.slots) + (machine?info(machine):'')+
    '<h3>Вход в секцию</h3><small>'+escapeHTML(world)+' · DIM '+dimension+' · Янтарные стрелки ведут по носовой оси к SG, голубые по поперечным мостам к центру.</small>'+
    '<input id="nick" aria-label="Ник игрока" placeholder="Ник игрока · пусто для себя" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false">'+
    '<div id="tp"></div><small class="warning">Варпы записаны в Ark-Team-869. На другом сервере уточните их наличие.</small>'+
    room.warps.map(w=>copyLine('/warp '+w)).join('')+
    '<h3>Оборудование · '+room.machines.length+' поз.</h3><div id="equipment"></div>';
  $('equipment').replaceChildren(...catalog.filter(e=>e.machine && e.room===room).map(row));
  $('nick').value = nick;
  $('nick').oninput = event => {nick=event.target.value; teleport(room)};
  teleport(room);
  if (machine?.recipes.length) bindRecipes(machine);
  if (machine?.points.length) {
    $('point').value=machine.points[index-1]?index:1;
    $('point').oninput = () => controller(machine);
    controller(machine);
  } else {
    floorAt(room.tp[1],null);view(['model','local'].includes(mode)?mode:'ship');
  }
  $('detail').querySelector('.back').onclick=()=>$('query').focus();
  $('detail').scrollTop = 0;
  if (focus) {
    $('detail').focus({preventScroll:true});
    if (matchMedia('(max-width:1080px)').matches) ((machine||mode==='model')?document.querySelector('.chart'):$('detail')).scrollIntoView();
  }
}
function fromLink(){
  const [room,mid,index] = location.hash.slice(1).split('/');
  select(catalog.find(e=>e.room.id===room && (mid?String(e.machine?.mid)===mid:!e.machine)) || catalog[0],false,Number(index));
}
window.addEventListener('popstate',fromLink);
fromLink();

if(local) document.getElementById('team').search='?world=local';
