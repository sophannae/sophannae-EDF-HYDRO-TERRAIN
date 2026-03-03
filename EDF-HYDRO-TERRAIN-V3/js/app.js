import {loadJSON, uniq, normalize, wazeLink, gmapsLink, appleMapsLink, fmtCoord} from './data.js';
import {optimizeOrder, computeLegs} from './route.js';
import {getState, toggleFavorite, addNote, getNotes, setProposedGPS, getProposedGPS} from './storage.js';
import {el, openModal, closeModal, drawMiniMap} from './ui.js';

let SITES=[], CONTACTS=[];
let state=getState();

const ui = {
  tabSites: document.querySelector('#tabSites'),
  tabTour: document.querySelector('#tabTour'),
  tabDir: document.querySelector('#tabDir'),
  tabPdf: document.querySelector('#tabPdf'),
  viewSites: document.querySelector('#viewSites'),
  viewTour: document.querySelector('#viewTour'),
  viewDir: document.querySelector('#viewDir'),
  viewPdf: document.querySelector('#viewPdf'),

  q: document.querySelector('#q'),
  selVallee: document.querySelector('#selVallee'),
  selGU: document.querySelector('#selGU'),
  selAntenne: document.querySelector('#selAntenne'),
  onlyFav: document.querySelector('#onlyFav'),
  list: document.querySelector('#siteList'),

  tourStart: document.querySelector('#tourStart'),
  tourList: document.querySelector('#tourList'),
  tourKpi: document.querySelector('#tourKpi'),
  tourMap: document.querySelector('#tourMap'),

  dirQ: document.querySelector('#dirQ'),
  dirGU: document.querySelector('#dirGU'),
  dirList: document.querySelector('#dirList'),

  pdfGU: document.querySelector('#pdfGU'),
  pdfTour: document.querySelector('#pdfTour'),
  pdfHint: document.querySelector('#pdfHint'),
};

function setTab(name){
  const tabs = {sites:ui.tabSites, tour:ui.tabTour, dir:ui.tabDir, pdf:ui.tabPdf};
  const views = {sites:ui.viewSites, tour:ui.viewTour, dir:ui.viewDir, pdf:ui.viewPdf};
  for(const k of Object.keys(tabs)){
    tabs[k].dataset.on = (k===name) ? 'true':'false';
    views[k].style.display = (k===name) ? 'block':'none';
  }
  if(name==='tour') renderTour();
  if(name==='dir') renderDirectory();
  if(name==='pdf') renderPdf();
}

function optionize(selectEl, values, allLabel='Tous'){
  selectEl.innerHTML='';
  selectEl.appendChild(el('option',{value:''}, allLabel));
  values.forEach(v=> selectEl.appendChild(el('option',{value:v}, v)));
}

function selectedSites(){
  const q=normalize(ui.q.value);
  const v=ui.selVallee.value;
  const g=ui.selGU.value;
  const a=ui.selAntenne.value;
  const favOnly = ui.onlyFav.checked;
  return SITES.filter(s=>{
    if(v && s.vallee!==v) return false;
    if(g && s.gu!==g) return false;
    if(a && s.antenne!==a) return false;
    if(favOnly && !state.favorites.has(s.id)) return false;
    if(q){
      const hay = normalize([s.name,s.site_ref,s.gu,s.vallee,s.antenne,s.type,s.city,s.address].join(' '));
      if(!hay.includes(q)) return false;
    }
    return true;
  });
}

function siteRow(s){
  const fav = state.favorites.has(s.id);
  const checked = window.__tourSet?.has(s.id) || false;
  const gpsOverride = getProposedGPS(s.id);

  const left = el('div',{class:'meta'},[
    el('h3',{}, s.name),
    el('div',{class:'small'}, `${s.vallee} • ${s.gu} • ${s.antenne} • ${s.type}`),
    el('div',{class:'small'}, s.address ? s.address.replace(/\n/g,' • ') : ''),
    el('div',{class:'tags'},[
      el('span',{class:'tag'}, `GPS: ${gpsOverride? fmtCoord(gpsOverride.lat,gpsOverride.lon) : fmtCoord(s.lat,s.lon)}`)
    ])
  ]);

  const btns = el('div',{class:'actions'},[
    el('button',{class:'btn secondary', onClick:()=>onCopyAddress(s)},'Copier'),
    el('button',{class:'btn', onClick:()=>onNavigate(s,'waze')},'Waze'),
    el('button',{class:'btn', onClick:()=>onNavigate(s,'gmaps')},'Google'),
    el('button',{class:'btn green', onClick:()=>onCallGU(s)},'Appeler'),
    el('button',{class:'btn orange', onClick:()=>openSite(s)},'Détails'),
  ]);

  const box = el('div',{class:'checkbox', 'data-on': checked?'true':'false', onClick:()=>toggleTour(s.id)},[
    el('span',{},'✓')
  ]);

  return el('div',{class:'card site'},[box,left,btns]);
}

function renderSites(){
  const list = selectedSites();
  ui.list.innerHTML='';
  list.slice(0, 400).forEach(s=> ui.list.appendChild(siteRow(s)));
}

function toggleTour(siteId){
  window.__tourSet = window.__tourSet || new Set();
  const set=window.__tourSet;
  set.has(siteId)?set.delete(siteId):set.add(siteId);
  renderSites();
  renderTour(true);
}

function onCopyAddress(s){
  const txt = `${s.name} — ${s.address || ''} — ${fmtCoord(s.lat,s.lon)}`;
  navigator.clipboard?.writeText(txt);
}

function onNavigate(s, which){
  const gps = getProposedGPS(s.id);
  const lat = gps?gps.lat:s.lat;
  const lon = gps?gps.lon:s.lon;
  const url = (which==='waze')? wazeLink(lat,lon) : gmapsLink(lat,lon);
  if(url) window.open(url,'_blank');
}

function contactCandidatesForSite(s){
  // Prefer matching by GU, then by site name
  const g = normalize(s.gu);
  const n = normalize(s.site_ref || s.name);
  const cands = CONTACTS.filter(c=>{
    if(g && normalize(c.gu)===g) return true;
    if(n && normalize(c.site) && normalize(c.site).includes(n)) return true;
    return false;
  });
  // fallback: any with same site text
  if(cands.length) return cands;
  return CONTACTS.filter(c=> normalize(c.site)===normalize(s.site_ref) || normalize(c.site)===normalize(s.name));
}

function phoneToTel(value){
  const digits = (value||'').toString().replace(/[^0-9+]/g,'');
  if(!digits) return null;
  return digits.startsWith('+')?digits:`+33${digits.replace(/^0/,'')}`; // crude FR default
}

function onCallGU(s){
  const cands = contactCandidatesForSite(s);
  const body = el('div',{},[]);
  if(!cands.length){
    body.appendChild(el('div',{class:'muted'},'Aucun contact trouvé pour ce site / GU (annuaire).'));
    openModal('Appeler', body);
    return;
  }
  cands.slice(0,10).forEach(c=>{
    const row = el('div',{class:'card panel', style:'box-shadow:none; border-radius:16px; margin-bottom:10px;'},[
      el('div',{},[
        el('div',{}, `${c.full_name || ''} ${c.sda?('• SDA '+c.sda):''}`),
        el('div',{class:'muted', style:'margin-top:4px;'}, `${c.site || ''} ${c.gu?('• '+c.gu):''}`)
      ]),
    ]);
    const actions = el('div',{class:'actions', style:'margin-top:10px; justify-content:flex-start;'},[]);
    const phones = (c.phones||[]).filter(p=>p.value);
    phones.slice(0,4).forEach(p=>{
      const tel=phoneToTel(p.value);
      if(!tel) return;
      actions.appendChild(el('button',{class:'btn green', onClick:()=>window.location.href=`tel:${tel}`}, p.label.replace(/\.+/,'') ));
    });
    if(!actions.childNodes.length){
      actions.appendChild(el('div',{class:'muted'},'Pas de numéro exploitable.'));
    }
    row.appendChild(actions);
    body.appendChild(row);
  });
  openModal('Appeler (GU / Site)', body);
}

function openSite(s){
  const gpsOverride=getProposedGPS(s.id);
  const lat=gpsOverride?gpsOverride.lat:s.lat;
  const lon=gpsOverride?gpsOverride.lon:s.lon;

  const notes = getNotes(s.id);

  const body = el('div',{},[
    el('div',{class:'pills'},[
      el('span',{class:'pill'}, s.vallee),
      el('span',{class:'pill'}, s.gu),
      el('span',{class:'pill'}, s.antenne),
      el('span',{class:'pill'}, s.type),
    ]),
    el('div',{class:'hr'}),
    el('div',{},[
      el('div',{class:'muted'},'Adresse'),
      el('div',{}, s.address || '—')
    ]),
    el('div',{class:'hr'}),
    el('div',{},[
      el('div',{class:'muted'},'GPS'),
      el('div',{}, fmtCoord(lat,lon))
    ]),
    el('div',{class:'actions', style:'margin-top:12px; justify-content:flex-start;'},[
      el('button',{class:'btn secondary', onClick:()=>onCopyAddress(s)},'Copier'),
      el('button',{class:'btn', onClick:()=>onNavigate(s,'waze')},'Waze'),
      el('button',{class:'btn', onClick:()=>onNavigate(s,'gmaps')},'Google'),
      el('button',{class:'btn green', onClick:()=>onCallGU(s)},'Appeler GU'),
      el('button',{class:'btn orange', onClick:()=>onProposeGPS(s)},'Corriger GPS'),
    ]),
    el('div',{class:'hr'}),
    el('div',{},[
      el('div',{class:'muted'},'Notes'),
      el('div',{style:'margin-top:8px;'}, noteComposer(s.id, notes)),
      el('div',{style:'margin-top:10px;'}, notesList(notes))
    ])
  ]);

  openModal(s.name, body);
}

function noteComposer(siteId, notes){
  const ta=el('textarea',{rows:'3', style:'width:100%; border:1px solid var(--stroke); border-radius:14px; padding:10px 12px; resize:vertical;', placeholder:'Note rapide (accès, clé, cheminement, repères...)'},'');
  const btn=el('button',{class:'btn', onClick:()=>{
    const t=ta.value.trim();
    if(!t) return;
    addNote(siteId, t);
    openSite(SITES.find(x=>x.id===siteId));
  }},'Ajouter');
  return el('div',{},[ta, el('div',{style:'margin-top:8px;'},[btn])]);
}

function notesList(notes){
  if(!notes.length) return el('div',{class:'muted'},'Aucune note.');
  const items = notes.slice(0,15).map(n=>{
    const d=new Date(n.ts);
    return el('div',{class:'card panel', style:'box-shadow:none; border-radius:16px; margin-bottom:8px;'},[
      el('div',{class:'muted', style:'font-size:12px;'}, d.toLocaleString('fr-FR')),
      el('div',{style:'margin-top:6px; white-space:pre-wrap;'}, n.text)
    ]);
  });
  return el('div',{}, items);
}

function onProposeGPS(s){
  const gpsOverride=getProposedGPS(s.id);
  const lat0=gpsOverride?gpsOverride.lat:s.lat;
  const lon0=gpsOverride?gpsOverride.lon:s.lon;

  const latIn=el('input',{value: lat0??'', placeholder:'Latitude', style:'width:100%'});
  const lonIn=el('input',{value: lon0??'', placeholder:'Longitude', style:'width:100%'});

  const useMe=el('button',{class:'btn secondary', onClick:()=>{
    navigator.geolocation.getCurrentPosition(pos=>{
      latIn.value=pos.coords.latitude.toFixed(6);
      lonIn.value=pos.coords.longitude.toFixed(6);
    }, ()=>alert('Géolocalisation refusée.'));
  }},'Prendre ma position');

  const save=el('button',{class:'btn green', onClick:()=>{
    const lat=parseFloat(latIn.value); const lon=parseFloat(lonIn.value);
    if(Number.isFinite(lat) && Number.isFinite(lon)){
      setProposedGPS(s.id, lat, lon);
      openSite(s);
    }else{
      alert('Coordonnées invalides.');
    }
  }},'Enregistrer');

  const body=el('div',{},[
    el('div',{class:'muted'},'Correction GPS (stockée localement pour l’instant)'),
    el('div',{class:'row', style:'margin-top:10px;'},[
      el('div',{class:'control', style:'flex:1; min-width:220px;'},[el('label',{},'Latitude'), latIn]),
      el('div',{class:'control', style:'flex:1; min-width:220px;'},[el('label',{},'Longitude'), lonIn]),
    ]),
    el('div',{class:'actions', style:'margin-top:12px; justify-content:flex-start;'},[useMe, save]),
    el('div',{class:'muted', style:'margin-top:10px; font-size:12px;'},'Version partagée (cloud) : on pourra l’activer ensuite (Firebase/Supabase).')
  ]);
  openModal('Corriger GPS', body);
}

function renderTour(soft=false){
  const set = window.__tourSet || new Set();
  const selected = SITES.filter(s=>set.has(s.id));
  ui.tourList.innerHTML='';
  if(!selected.length){
    ui.tourList.appendChild(el('div',{class:'muted'},'Sélectionne des sites (cases) depuis “Sites”.'));
    ui.tourKpi.innerHTML='';
    drawMiniMap(ui.tourMap, [], null);
    return;
  }

  const startName = ui.tourStart.value;
  const starts = {
    'Aurillac': {lat:44.9268, lon:2.4442},
    'Lyon': {lat:45.7640, lon:4.8357},
    'Le Puy-en-Velay': {lat:45.0430, lon:3.8850},
  };
  const start = starts[startName] || null;

  const pts = selected.map(s=>{
    const gps=getProposedGPS(s.id);
    return {...s, lat: gps?gps.lat:s.lat, lon: gps?gps.lon:s.lon};
  }).filter(p=>p.lat!=null && p.lon!=null);

  const ordered = optimizeOrder(pts, start);
  const {legs, totalKm} = computeLegs(ordered, start);

  ui.tourKpi.innerHTML='';
  ui.tourKpi.appendChild(el('span',{class:'pill'}, `Étapes: ${ordered.length}`));
  ui.tourKpi.appendChild(el('span',{class:'pill'}, `Distance (≈): ${totalKm.toFixed(1)} km`));
  if(startName) ui.tourKpi.appendChild(el('span',{class:'pill'}, `Départ: ${startName}`));

  drawMiniMap(ui.tourMap, ordered.map((p,i)=>({lat:p.lat,lon:p.lon,label:String(i+1)})), start);

  ordered.forEach((s, idx)=>{
    const km = legs[idx].km;
    ui.tourList.appendChild(el('div',{class:'card panel', style:'box-shadow:none; border-radius:16px;'},[
      el('div',{},[
        el('div',{style:'font-weight:800;'}, `${idx+1}. ${s.name}`),
        el('div',{class:'muted', style:'margin-top:4px;'}, `${s.vallee} • ${s.gu} • ${s.antenne} • ${s.type}`),
        el('div',{class:'muted', style:'margin-top:2px;'}, `+${km.toFixed(1)} km`)
      ]),
      el('div',{class:'actions', style:'margin-top:10px; justify-content:flex-start;'},[
        el('button',{class:'btn', onClick:()=>onNavigate(s,'waze')},'Waze'),
        el('button',{class:'btn', onClick:()=>onNavigate(s,'gmaps')},'Google'),
        el('button',{class:'btn green', onClick:()=>onCallGU(s)},'Appeler'),
      ])
    ]));
  });

  // enable PDF tour
  ui.pdfHint.textContent = `Tournée sélectionnée: ${selected.length} site(s).`;
}

function renderDirectory(){
  const q=normalize(ui.dirQ.value);
  const g=ui.dirGU.value;
  const list = CONTACTS.filter(c=>{
    if(g && c.gu!==g) return false;
    if(q){
      const hay=normalize([c.full_name,c.site,c.gu,(c.phones||[]).map(p=>p.value).join(' ')].join(' '));
      if(!hay.includes(q)) return false;
    }
    return true;
  });
  ui.dirList.innerHTML='';
  if(!list.length){
    ui.dirList.appendChild(el('div',{class:'muted'},'Aucun contact.'));
    return;
  }
  const table = el('table',{class:'table'},[
    el('thead',{}, el('tr',{},[
      el('th',{},'Nom'),
      el('th',{},'Site'),
      el('th',{},'GU'),
      el('th',{},'Téléphone'),
      el('th',{},'Actions'),
    ])),
    el('tbody',{}, list.slice(0,200).map(c=>{
      const firstPhone = (c.phones||[]).find(p=>p.value && /\d/.test(p.value));
      const tel = firstPhone ? phoneToTel(firstPhone.value) : null;
      const phoneDisp = firstPhone ? firstPhone.value : '—';
      return el('tr',{},[
        el('td',{}, c.full_name || '—'),
        el('td',{}, c.site || '—'),
        el('td',{}, c.gu || '—'),
        el('td',{}, phoneDisp),
        el('td',{}, el('div',{class:'actions', style:'justify-content:flex-start;'},[
          tel ? el('button',{class:'btn green', onClick:()=>window.location.href=`tel:${tel}`},'Appeler') : el('span',{class:'muted'},'—'),
          el('button',{class:'btn secondary', onClick:()=>navigator.clipboard?.writeText(JSON.stringify(c,null,2))},'Copier')
        ]))
      ]);
    }))
  ]);
  ui.dirList.appendChild(el('div',{class:'card panel', style:'box-shadow:none; border-radius:16px;'},[table]));
}

function renderPdf(){
  // GU export uses current GU filter if set, else disabled
  const gu = ui.selGU.value;
  ui.pdfGU.disabled = !gu;
  ui.pdfGU.textContent = gu ? `Exporter PDF GU (${gu})` : 'Exporter PDF GU (choisir un GU)';
}

function openPdf(type){
  if(type==='gu'){
    const gu=ui.selGU.value;
    if(!gu) return;
    window.open(`./pdf.html?type=gu&gu=${encodeURIComponent(gu)}`,'_blank');
  }
  if(type==='tour'){
    const set=window.__tourSet || new Set();
    const ids=Array.from(set);
    if(!ids.length){ alert('Sélectionne des sites pour la tournée.'); return; }
    window.open(`./pdf.html?type=tour&ids=${encodeURIComponent(ids.join(','))}&start=${encodeURIComponent(ui.tourStart.value)}`,'_blank');
  }
}

async function init(){
  try{
    const [sj,cj] = await Promise.all([loadJSON('./data/sites.json'), loadJSON('./data/contacts.json')]);
    SITES = sj.sites || [];
    CONTACTS = (cj.contacts || []).map(c=>({ ...c, gu: c.gu || '' }));
  }catch(e){
    document.querySelector('#bootError').style.display='block';
    document.querySelector('#bootError').textContent = 'Erreur chargement données: ' + e.message;
    throw e;
  }

  // Fill filters
  optionize(ui.selVallee, uniq(SITES.map(s=>s.vallee)), 'Toutes vallées');
  optionize(ui.selGU, uniq(SITES.map(s=>s.gu)), 'Tous GU');
  optionize(ui.selAntenne, uniq(SITES.map(s=>s.antenne)), 'Toutes antennes');

  optionize(ui.dirGU, uniq(CONTACTS.map(c=>c.gu)), 'Tous GU');

  // events
  [ui.q, ui.selVallee, ui.selGU, ui.selAntenne, ui.onlyFav].forEach(x=>x.addEventListener('input', ()=>{ renderSites(); renderPdf(); }));
  ui.tourStart.addEventListener('input', ()=>renderTour());
  ui.dirQ.addEventListener('input', ()=>renderDirectory());
  ui.dirGU.addEventListener('input', ()=>renderDirectory());
  ui.pdfGU.addEventListener('click', ()=>openPdf('gu'));
  ui.pdfTour.addEventListener('click', ()=>openPdf('tour'));

  ui.tabSites.addEventListener('click', ()=>setTab('sites'));
  ui.tabTour.addEventListener('click', ()=>setTab('tour'));
  ui.tabDir.addEventListener('click', ()=>setTab('dir'));
  ui.tabPdf.addEventListener('click', ()=>setTab('pdf'));

  document.querySelector('#modalClose').addEventListener('click', closeModal);
  document.querySelector('#modalBackdrop').addEventListener('click', (e)=>{ if(e.target.id==='modalBackdrop') closeModal(); });

  // init tour set
  window.__tourSet = new Set();

  renderSites();
  renderTour();
  renderDirectory();
  renderPdf();
  setTab('sites');

  // register SW
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('./service-worker.js').catch(()=>{});
  }
}

init();