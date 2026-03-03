export async function loadJSON(path){
  const r = await fetch(path, {cache:'no-cache'});
  if(!r.ok) throw new Error(`Failed to load ${path}: ${r.status}`);
  return await r.json();
}

export function uniq(arr){
  return Array.from(new Set(arr.filter(Boolean))).sort((a,b)=>a.localeCompare(b,'fr'));
}

export function normalize(s){
  return (s||'').toString().trim().toLowerCase()
    .normalize('NFD').replace(/\p{Diacritic}/gu,'')
    .replace(/\s+/g,' ');
}

export function fmtCoord(lat, lon){
  if(lat==null || lon==null) return '—';
  return `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
}

export function wazeLink(lat, lon){
  if(lat==null || lon==null) return null;
  return `https://waze.com/ul?ll=${encodeURIComponent(lat+','+lon)}&navigate=yes`;
}
export function gmapsLink(lat, lon){
  if(lat==null || lon==null) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lat+','+lon)}`;
}
export function appleMapsLink(lat, lon){
  if(lat==null || lon==null) return null;
  return `https://maps.apple.com/?q=${encodeURIComponent(lat+','+lon)}&ll=${encodeURIComponent(lat+','+lon)}`;
}

export function haversineKm(a,b){
  const R=6371;
  const toRad=d=>d*Math.PI/180;
  const dLat=toRad(b.lat-a.lat);
  const dLon=toRad(b.lon-a.lon);
  const lat1=toRad(a.lat), lat2=toRad(b.lat);
  const x=Math.sin(dLat/2)**2 + Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(x));
}