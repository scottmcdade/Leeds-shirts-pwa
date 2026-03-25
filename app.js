import { listShirts, saveShirt, deleteShirt, getLookups, learnPicklist, updatePicklists } from './db.js';

// State
let currentTab = 'owned';
let allShirts = [];
let editingId = null;
let lookups = null;

function $(s, root=document) { return root.querySelector(s); }
function $all(s, root=document) { return Array.from(root.querySelectorAll(s)); }

// Utils
function uuid() { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
  const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8); return v.toString(16);
}); }
function fmtMoney(v){ if(v===undefined||v===null||v==='') return ''; return '£'+Number(v).toFixed(2); }

function mergeOptions(user, defaults) {
  const other = 'Other…';
  const base = [...(user||[]), ...defaults.filter(x=>x!==other)];
  const unique = [];
  base.forEach(v=>{ if(!unique.some(x=>x.toLowerCase()===v.toLowerCase())) unique.push(v); });
  unique.sort((a,b)=>a.localeCompare(b, undefined, {sensitivity:'base'}));
  unique.push(other);
  return unique;
}

// Render list
function render() {
  const q = $('#search-input').value.trim().toLowerCase();
  const owned = allShirts.filter(s => !!s.isOwned);
  const outstanding = allShirts.filter(s => !s.isOwned);

  function match(s) {
    if (!q) return true;
    const hay = [s.season,s.kitType,s.manufacturer,s.sponsor,s.playerName||'',s.squadNumber||'',s.size||'',s.location||'',s.notes||''].join(' ').toLowerCase();
    return hay.includes(q);
  }

  renderList($('#list-owned'), owned.filter(match));
  renderList($('#list-outstanding'), outstanding.filter(match));
}

function renderList(ul, items) {
  ul.innerHTML = '';
  if (!items.length) {
    const li = document.createElement('li');
    li.textContent = 'No shirts yet.';
    li.style.color = '#6b7280';
    ul.appendChild(li);
    return;
  }
  items.sort((a,b)=> (b.season||'').localeCompare(a.season||''));
  items.forEach(s => {
    const li = document.createElement('li');
    li.className = 'card';

    const thumb = document.createElement('div');
    thumb.className = 'thumb';
    if (s.images && s.images.length) {
      const img = document.createElement('img');
      img.src = s.images[0];
      thumb.appendChild(img);
    } else {
      thumb.textContent = '👕';
    }

    const body = document.createElement('div');
    const h4 = document.createElement('h4');
    h4.textContent = `${s.season || '—'} • ${title(s.kitType)}`;
    const sub = document.createElement('div');
    sub.className = 'sub';
    sub.textContent = `${s.manufacturer || '—'} • ${s.sponsor || '—'}`;

    const chips = document.createElement('div');
    chips.className = 'chips';
    if (s.isMatchWorn) chips.appendChild(chip('Match worn')); 
    if (s.isSigned) chips.appendChild(chip('Signed'));
    if (s.size) chips.appendChild(chip(s.size));

    body.appendChild(h4); body.appendChild(sub); body.appendChild(chips);

    const badge = document.createElement('div');
    badge.className = 'badge ' + (s.isOwned ? 'in' : 'out');
    badge.textContent = s.isOwned ? 'Owned' : 'Outstanding';

    const actions = document.createElement('div');
    actions.className = 'actions';
    const editBtn = document.createElement('button'); editBtn.className='icon-btn'; editBtn.textContent='Edit';
    editBtn.onclick = () => openForm(s);
    const moveBtn = document.createElement('button'); moveBtn.className='icon-btn'; moveBtn.textContent = s.isOwned ? 'Move to Outstanding' : 'Mark Owned';
    moveBtn.onclick = async () => { s.isOwned = !s.isOwned; await saveShirt(s); await load(); };
    actions.appendChild(editBtn); actions.appendChild(moveBtn);

    li.appendChild(thumb); li.appendChild(body); li.appendChild(badge); li.appendChild(actions);
    ul.appendChild(li);
  });
}
function chip(text){ const span=document.createElement('span'); span.className='chip'; span.textContent=text; return span; }
function title(s){ return (s||'').charAt(0).toUpperCase()+ (s||'').slice(1); }

async function load() {
  lookups = await getLookups();
  allShirts = await listShirts();
  populatePickers();
  render();
}

function populatePickers() {
  const seasons = lookups.seasons;
  fillSelect($('#season'), [...seasons, 'Other…']);
  buildOther($('#season'), $('#season-custom'));

  const manOpts = mergeOptions(lookups.user.manufacturers, lookups.defaults.manufacturers);
  fillSelect($('#manufacturer'), manOpts);
  buildOther($('#manufacturer'), $('#manufacturer-custom'));

  const spOpts = mergeOptions(lookups.user.sponsors, lookups.defaults.sponsors);
  fillSelect($('#sponsor'), spOpts);
  buildOther($('#sponsor'), $('#sponsor-custom'));

  const sizeOpts = mergeOptions(lookups.user.sizes, lookups.defaults.sizes);
  fillSelect($('#size'), sizeOpts);
  buildOther($('#size'), $('#size-custom'));

  const locOpts = mergeOptions(lookups.user.locations, lookups.defaults.locations);
  fillSelect($('#location'), locOpts);
  buildOther($('#location'), $('#location-custom'));
}

function fillSelect(sel, arr) {
  sel.innerHTML = '';
  arr.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v; opt.textContent = v; sel.appendChild(opt);
  });
}

function buildOther(sel, input) {
  const showOrHide = () => {
    if (sel.value === 'Other…') {
      input.classList.remove('hidden'); input.focus(); input.value='';
    } else {
      input.classList.add('hidden');
    }
  };
  sel.addEventListener('change', showOrHide);
}

// Form logic
function openForm(s=null) {
  editingId = s ? s.id : null;
  $('#form-title').textContent = s ? 'Edit Shirt' : 'Add Shirt';
  $('#btn-delete').classList.toggle('hidden', !s);
  $('#btn-duplicate').classList.toggle('hidden', !s);
  $('#shirt-id').value = s ? s.id : '';

  // reset previews
  $('#image-preview').innerHTML = '';
  $('#images').value = '';

  // set fields
  $('#season').value = s?.season || (lookups.seasons[0] || '');
  $('#kitType').value = s?.kitType || 'home';
  $('#manufacturer').value = s?.manufacturer || 'Adidas';
  $('#sponsor').value = s?.sponsor || 'SBOTOP';
  $('#playerName').value = s?.playerName || '';
  $('#squadNumber').value = s?.squadNumber || '';
  $('#size').value = s?.size || '';
  $('#condition').value = s?.condition || 'Excellent';
  $('#isOwned').value = s?.isOwned ? 'true' : 'false';
  $('#hasTags').checked = !!s?.hasTags;
  $('#isSigned').checked = !!s?.isSigned;
  $('#isMatchWorn').checked = !!s?.isMatchWorn;
  $('#purchaseDate').value = s?.purchaseDate || '';
  $('#purchasePriceGBP').value = s?.purchasePriceGBP ?? '';
  $('#currentValueGBP').value = s?.currentValueGBP ?? '';
  $('#location').value = s?.location || '';
  $('#notes').value = s?.notes || '';

  // preview images
  if (s?.images?.length) {
    s.images.forEach(src => addPreview(src));
  }

  $('#sheet-form').showModal();
}

function closeForm(){ $('#sheet-form').close(); }

$('#close-form').addEventListener('click', closeForm);
$('#btn-add').addEventListener('click', ()=>openForm());

$('#shirt-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const season = ($('#season').value === 'Other…') ? $('#season-custom').value.trim() : $('#season').value;
  const manufacturer = ($('#manufacturer').value === 'Other…') ? $('#manufacturer-custom').value.trim() : $('#manufacturer').value;
  const sponsor = ($('#sponsor').value === 'Other…') ? $('#sponsor-custom').value.trim() : $('#sponsor').value;
  const size = ($('#size').value === 'Other…') ? $('#size-custom').value.trim() : $('#size').value;
  const location = ($('#location').value === 'Other…') ? $('#location-custom').value.trim() : $('#location').value;

  if (!season || !manufacturer || !sponsor) { alert('Season, Manufacturer and Sponsor are required.'); return; }

  const data = {
    id: editingId || uuid(),
    season,
    kitType: $('#kitType').value,
    manufacturer,
    sponsor,
    playerName: $('#playerName').value.trim() || null,
    squadNumber: $('#squadNumber').value.trim() || null,
    size: size || null,
    condition: $('#condition').value,
    hasTags: $('#hasTags').checked,
    isSigned: $('#isSigned').checked,
    isMatchWorn: $('#isMatchWorn').checked,
    purchaseDate: $('#purchaseDate').value || null,
    purchasePriceGBP: $('#purchasePriceGBP').value ? Number($('#purchasePriceGBP').value) : null,
    currentValueGBP: $('#currentValueGBP').value ? Number($('#currentValueGBP').value) : null,
    location: location || null,
    notes: $('#notes').value.trim() || null,
    isOwned: $('#isOwned').value === 'true',
    images: collectImages()
  };

  await saveShirt(data);
  await learnPicklist({ manufacturer, sponsor, size, location });
  closeForm();
  await load();
});

$('#btn-delete').addEventListener('click', async () => {
  if (!editingId) return;
  if (confirm('Delete this shirt?')) {
    await deleteShirt(editingId);
    closeForm(); await load();
  }
});

$('#btn-duplicate').addEventListener('click', async () => {
  if (!editingId) return;
  const s = allShirts.find(x=>x.id===editingId);
  if (!s) return; 
  const dup = { ...s, id: uuid() };
  await saveShirt(dup);
  closeForm(); await load();
});

// Image handling
function addPreview(src){ const img=document.createElement('img'); img.src=src; $('#image-preview').appendChild(img); }
function collectImages(){ return $all('#image-preview img').map(img=>img.src); }
$('#images').addEventListener('change', async (e)=>{
  const files = Array.from(e.target.files||[]).slice(0,8);
  for (const f of files) {
    const url = await fileToDataURL(f);
    addPreview(url);
  }
});
function fileToDataURL(file){ return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(file); }); }

// Search & Menu
$('#btn-search').addEventListener('click', ()=>{ $('#search-panel').classList.toggle('hidden'); $('#search-input').focus(); });
$('#search-clear').addEventListener('click', ()=>{ $('#search-input').value=''; render(); });
$('#search-input').addEventListener('input', render);

$('#btn-menu').addEventListener('click', ()=> $('#menu-dialog').showModal());
$('#close-menu').addEventListener('click', ()=> $('#menu-dialog').close());

$('#action-export').addEventListener('click', async ()=>{
  const payload = JSON.stringify(allShirts, null, 2);
  const blob = new Blob([payload], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'leeds-shirts-export.json'; a.click();
  URL.revokeObjectURL(url);
});

$('#action-import').addEventListener('click', ()=> $('#import-dialog').showModal());
$('#close-import').addEventListener('click', ()=> $('#import-dialog').close());
$('#btn-do-import').addEventListener('click', async ()=>{
  try {
    const txt = $('#import-text').value;
    const arr = JSON.parse(txt);
    if (!Array.isArray(arr)) throw new Error('Invalid JSON');
    for (const s of arr) { await saveShirt(s); }
    $('#import-dialog').close(); await load();
  } catch (e) { alert('Import failed: '+e.message); }
});

$('#action-stats').addEventListener('click', ()=>{
  const owned = allShirts.filter(s=>s.isOwned).length;
  const outstanding = allShirts.length - owned;
  const totalValue = allShirts.reduce((sum,s)=> sum + (s.currentValueGBP||0), 0);
  $('#stats-content').innerHTML = `
    <div class="row"><strong>Owned</strong><span>${owned}</span></div>
    <div class="row"><strong>Outstanding</strong><span>${outstanding}</span></div>
    <div class="row"><strong>Total</strong><span>${allShirts.length}</span></div>
    <div class="row"><strong>Est. Collection Value</strong><span>${fmtMoney(totalValue)}</span></div>
  `;
  $('#stats-dialog').showModal();
});
$('#close-stats').addEventListener('click', ()=> $('#stats-dialog').close());

// Manage Picklists
$('#action-manage-picklists').addEventListener('click', async ()=>{
  await populatePicklistManager();
  $('#picklists-dialog').showModal();
});
$('#close-picklists').addEventListener('click', ()=> $('#picklists-dialog').close());

async function populatePicklistManager(){
  const data = await getLookups();
  const map = {
    manufacturers: mergeOptions(data.user.manufacturers, data.defaults.manufacturers).filter(x=>x!=='Other…'),
    sponsors: mergeOptions(data.user.sponsors, data.defaults.sponsors).filter(x=>x!=='Other…'),
    sizes: mergeOptions(data.user.sizes, data.defaults.sizes).filter(x=>x!=='Other…'),
    locations: mergeOptions(data.user.locations, data.defaults.locations).filter(x=>x!=='Other…'),
  };
  $all('.plist').forEach(div=>{
    const key = div.dataset.key;
    const ul = div.querySelector('ul');
    ul.innerHTML='';
    map[key].forEach(v=>{
      const li=document.createElement('li');
      const span=document.createElement('span'); span.textContent=v; li.appendChild(span);
      const del=document.createElement('button'); del.textContent='Remove';
      del.onclick = async ()=>{
        const arr = map[key].filter(x=>x!==v);
        map[key]=arr; await updatePicklists(key, arr.filter(x=>!DEFAULTS[key].some(d=>d.toLowerCase()===x.toLowerCase())));
        await populatePicklistManager();
      };
      li.appendChild(del); ul.appendChild(li);
    });
    div.querySelector('.add-item').onclick = async ()=>{
      const v = prompt('Add new value:'); if (!v) return;
      map[key].push(v);
      await updatePicklists(key, map[key].filter(x=>!DEFAULTS[key].some(d=>d.toLowerCase()===x.toLowerCase())));
      await populatePicklistManager();
    };
  });
}

// Tabs
$all('.tab').forEach(btn=> btn.addEventListener('click', ()=>{
  $all('.tab').forEach(b=>b.classList.remove('active'));
  $all('.tab-panel').forEach(p=>p.classList.remove('active'));
  btn.classList.add('active');
  $('#'+btn.dataset.tab).classList.add('active');
  currentTab = btn.dataset.tab;
}));

// About
$('#action-about').addEventListener('click', ()=>{
  alert('Leeds Shirts PWA — offline-first collection tracker. Your data stays on-device (IndexedDB).');
});

// Detect iOS PWA install hint
window.addEventListener('load', ()=>{
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (!isStandalone) {
    document.getElementById('install-hint').style.display='block';
  }
});

// init
load();
