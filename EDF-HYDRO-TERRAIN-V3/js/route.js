import {haversineKm} from './data.js';

export function optimizeOrder(points, start){
  // points: array of {id, lat, lon}
  const pts = points.filter(p=>p.lat!=null && p.lon!=null);
  if(pts.length<=2) return pts;

  const remaining = pts.slice();
  let current = start && start.lat!=null ? {lat:start.lat, lon:start.lon} : remaining.shift();
  const ordered = [];
  if(!start) ordered.push(current);

  while(remaining.length){
    let bestIdx=0, bestD=Infinity;
    for(let i=0;i<remaining.length;i++){
      const d=haversineKm(current, remaining[i]);
      if(d<bestD){bestD=d; bestIdx=i;}
    }
    const nxt=remaining.splice(bestIdx,1)[0];
    ordered.push(nxt);
    current=nxt;
  }

  // 2-opt improvement
  function dist(i,j){ return haversineKm(ordered[i], ordered[j]); }
  let improved=true;
  while(improved){
    improved=false;
    for(let i=0;i<ordered.length-2;i++){
      for(let k=i+1;k<ordered.length-1;k++){
        const a=ordered[i], b=ordered[i+1], c=ordered[k], d=ordered[k+1];
        const delta = (haversineKm(a,c)+haversineKm(b,d)) - (haversineKm(a,b)+haversineKm(c,d));
        if(delta < -1e-6){
          ordered.splice(i+1, k-i, ...ordered.slice(i+1,k+1).reverse());
          improved=true;
        }
      }
    }
  }
  return ordered;
}

export function computeLegs(ordered, start){
  const legs=[];
  let prev = (start && start.lat!=null) ? start : null;
  let total=0;
  for(let i=0;i<ordered.length;i++){
    const cur=ordered[i];
    const from = prev || (i===0? null : ordered[i-1]);
    const km = from ? haversineKm(from, cur) : 0;
    total += km;
    legs.push({to:cur, km});
    prev = cur;
  }
  return {legs, totalKm: total};
}