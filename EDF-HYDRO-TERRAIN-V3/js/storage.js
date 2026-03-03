const KEY = 'edf_hydro_v3';

function loadAll(){
  try{ return JSON.parse(localStorage.getItem(KEY) || '{}'); }catch(e){ return {}; }
}
function saveAll(obj){
  localStorage.setItem(KEY, JSON.stringify(obj));
}

export function getState(){
  const s = loadAll();
  return {
    favorites: new Set(s.favorites || []),
    notes: s.notes || {},        // siteId -> [{ts,text}]
  };
}

export function toggleFavorite(siteId){
  const s=loadAll();
  const fav=new Set(s.favorites||[]);
  fav.has(siteId)?fav.delete(siteId):fav.add(siteId);
  s.favorites=Array.from(fav);
  saveAll(s);
  return fav.has(siteId);
}

export function addNote(siteId, text){
  const s=loadAll();
  s.notes = s.notes || {};
  s.notes[siteId] = s.notes[siteId] || [];
  s.notes[siteId].unshift({ts: Date.now(), text: (text||'').trim()});
  saveAll(s);
  return s.notes[siteId];
}

export function getNotes(siteId){
  const s=loadAll();
  return (s.notes && s.notes[siteId]) ? s.notes[siteId] : [];
}

export function setProposedGPS(siteId, lat, lon){
  const s=loadAll();
  s.gps = s.gps || {};
  s.gps[siteId] = {lat, lon, ts: Date.now()};
  saveAll(s);
}

export function getProposedGPS(siteId){
  const s=loadAll();
  return s.gps ? s.gps[siteId] : null;
}