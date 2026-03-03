import {fmtCoord} from './data.js';

export function el(tag, attrs={}, children=[]){
  const n=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs||{})){
    if(k==='class') n.className=v;
    else if(k==='html') n.innerHTML=v;
    else if(k.startsWith('on') && typeof v==='function') n.addEventListener(k.slice(2), v);
    else if(v!=null) n.setAttribute(k, v);
  }
  for(const c of (Array.isArray(children)?children:[children])){
    if(c==null) continue;
    n.appendChild(typeof c==='string'?document.createTextNode(c):c);
  }
  return n;
}

export function openModal(title, bodyNode){
  const back=document.querySelector('#modalBackdrop');
  back.dataset.open='true';
  back.querySelector('#modalTitle').textContent=title;
  const body=back.querySelector('#modalBody');
  body.innerHTML='';
  body.appendChild(bodyNode);
}
export function closeModal(){
  const back=document.querySelector('#modalBackdrop');
  back.dataset.open='false';
}

export function drawMiniMap(svgEl, points, start){
  // points: [{lat,lon,label}]
  const pts = points.filter(p=>p.lat!=null && p.lon!=null);
  svgEl.innerHTML='';
  const W=1000, H=620, pad=60;
  svgEl.setAttribute('viewBox', `0 0 ${W} ${H}`);

  if(!pts.length){
    svgEl.appendChild(el('text',{x:W/2,y:H/2,'text-anchor':'middle',fill:'rgba(17,24,39,.45)','font-size':'28'},'Aucun point'));
    return;
  }

  let minLat=Infinity,maxLat=-Infinity,minLon=Infinity,maxLon=-Infinity;
  for(const p of pts){
    minLat=Math.min(minLat,p.lat); maxLat=Math.max(maxLat,p.lat);
    minLon=Math.min(minLon,p.lon); maxLon=Math.max(maxLon,p.lon);
  }
  // expand bounds a bit
  const latSpan=(maxLat-minLat)||0.01;
  const lonSpan=(maxLon-minLon)||0.01;
  minLat-=latSpan*0.10; maxLat+=latSpan*0.10;
  minLon-=lonSpan*0.10; maxLon+=lonSpan*0.10;

  const proj = (lat,lon)=>{
    const x = pad + ( (lon-minLon)/(maxLon-minLon) )*(W-2*pad);
    const y = pad + (1- ( (lat-minLat)/(maxLat-minLat) ))*(H-2*pad);
    return {x,y};
  };

  // background grid
  for(let i=0;i<7;i++){
    const x=pad + i*(W-2*pad)/6;
    const line=document.createElementNS('http://www.w3.org/2000/svg','line');
    line.setAttribute('x1',x);line.setAttribute('x2',x);
    line.setAttribute('y1',pad);line.setAttribute('y2',H-pad);
    line.setAttribute('stroke','rgba(17,24,39,.06)');
    svgEl.appendChild(line);
  }
  for(let i=0;i<5;i++){
    const y=pad + i*(H-2*pad)/4;
    const line=document.createElementNS('http://www.w3.org/2000/svg','line');
    line.setAttribute('x1',pad);line.setAttribute('x2',W-pad);
    line.setAttribute('y1',y);line.setAttribute('y2',y);
    line.setAttribute('stroke','rgba(17,24,39,.06)');
    svgEl.appendChild(line);
  }

  // polyline
  const path=document.createElementNS('http://www.w3.org/2000/svg','polyline');
  const coords=pts.map(p=>{const q=proj(p.lat,p.lon); return `${q.x},${q.y}`}).join(' ');
  path.setAttribute('points',coords);
  path.setAttribute('fill','none');
  path.setAttribute('stroke','rgba(10,132,255,.75)');
  path.setAttribute('stroke-width','6');
  path.setAttribute('stroke-linecap','round');
  path.setAttribute('stroke-linejoin','round');
  svgEl.appendChild(path);

  // markers
  pts.forEach((p,idx)=>{
    const q=proj(p.lat,p.lon);
    const g=document.createElementNS('http://www.w3.org/2000/svg','g');

    const c=document.createElementNS('http://www.w3.org/2000/svg','circle');
    c.setAttribute('cx',q.x); c.setAttribute('cy',q.y);
    c.setAttribute('r','18');
    c.setAttribute('fill','#fff');
    c.setAttribute('stroke','rgba(17,24,39,.12)');
    c.setAttribute('stroke-width','3');
    g.appendChild(c);

    const t=document.createElementNS('http://www.w3.org/2000/svg','text');
    t.setAttribute('x',q.x); t.setAttribute('y',q.y+6);
    t.setAttribute('text-anchor','middle');
    t.setAttribute('font-size','18');
    t.setAttribute('font-weight','700');
    t.setAttribute('fill','rgba(17,24,39,.85)');
    t.textContent = p.label || String(idx+1);
    g.appendChild(t);

    svgEl.appendChild(g);
  });
}