'use strict';
const {rooms, revision, version, serverDimension, dimension} = window.ARK_TEAM;
const $ = id => document.getElementById(id);
$('revision').textContent = revision;
$('version').textContent = revision + ' · ' + version;
const world = $('world');
world.add(new Option('Сервер · DIM '+serverDimension, 'server'));
world.add(new Option('Локально · DIM '+dimension, 'local'));
world.value = new URLSearchParams(location.search).get('world') === 'local' ? 'local' : 'server';
function atlas(id) {
  return 'atlas/index.html' + (world.value === 'local' ? '?world=local' : '') + (id ? '#'+id : '');
}
function changeWorld() {
  document.querySelectorAll('[data-room]').forEach(a => a.href = atlas(a.dataset.room));
  $('hint').textContent = (world.value === 'local'
    ? 'В Ark-Team-869 варпы уже настроены. '
    : 'Если на сервере варпы ещё не созданы, откройте отсек в атласе и скопируйте команду /cofh tpx. ')
    + 'Нажмите на команду, чтобы скопировать её.';
}
world.onchange = () => {
  const url = new URL(location.href);
  if (world.value === 'local') url.searchParams.set('world','local');
  else url.searchParams.delete('world');
  history.replaceState(null, '', url);
  changeWorld();
};
let timer;
async function copy(button) {
  const text = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    $('notice').textContent = 'Скопировано  ' + text;
  } catch {
    const range = document.createRange();
    range.selectNodeContents(button);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    $('notice').textContent = 'Скопируйте выделенную команду вручную';
  }
  clearTimeout(timer);
  timer = setTimeout(() => $('notice').textContent = '', 2600);
}
const create = (tag, text) => {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
};
const rows = rooms.map(room => {
  const row = create('div','');
  const link = create('a','');
  link.dataset.room = room.id;
  link.append(create('b',room.id), create('span',room.name+' ↗'));
  row.append(link,create('code',room.tp.join('  ')));
  for (const warp of room.warps) {
    const button = create('button','/warp '+warp);
    button.title = 'Скопировать '+button.textContent;
    button.onclick = () => copy(button);
    row.append(button);
  }
  const terms = [room.id,room.name,room.terms,...room.warps].join(' ').toLowerCase();
  return {row,terms};
});
function search() {
  const query = $('search').value.trim().toLowerCase().replace(/^\/?warp\s+/, '');
  const found = rows.filter(item => item.terms.includes(query));
  $('count').textContent = found.length + ' / ' + rows.length;
  $('list').replaceChildren(...found.map(item => item.row));
  if (!found.length) $('list').append(create('p','Нет совпадений. Попробуйте BEC, SG или Fusion.'));
  $('list').scrollTop = 0;
  changeWorld();
}
$('search').oninput = search;
search();
