'use strict';
const byId=id=>document.getElementById(id);
const palette=['#edc180','#abcbb4','#ebb6a1','#a8c6d2','#ccbdde','#e8d893','#b9c79c'];
const demoRows='Side panel, 510, 280, 2, fixed\nShelf, 474, 275, 3, rotate\nBase, 520, 270, 1, rotate\nBack rail, 474, 85, 2, fixed\nToe kick, 480, 95, 1, fixed\nDividers, 267, 235, 2, rotate';
let current=null, sheetIndex=0, picked=0, dirty=false;
function escapeText(s){return String(s).replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[a]));}
const safeId=(k,i)=>k+String(i);
const value=k=>byId(k).value;
const compactMap=matchMedia('(max-width: 660px)');
const button=(id,cls,text)=>{
  const v=document.createElement('button');v.type='button';v.id=id;v.className=cls;v.textContent=text;return v;
};
function say(s,bad=false){
  byId('form-status').textContent=s;
  byId('form-status').classList.toggle('bad',bad);
}
function measurement(p){return mm(p.w)+' × '+mm(p.h)+' mm';}
function direction(c){return c.axis==='x'?'Vertical':'Horizontal';}
function mmxy(stock){return mm(stock.width)+' × '+mm(stock.height)+' mm';}
function makeSvg(plan,sheet,step=null,compact=false,prefix=''){
  const st=plan.stock;
  const largest=Math.max(st.width,st.height);
  const m=Math.max(2,Math.round(largest*.04));
  const f=Math.max(2,Math.round(largest*(compact ? .031 : .018)));
  const rulerFont=Math.max(2,Math.round(largest*.018));
  const mX=m*2,mY=m*2;
  const xW=st.width+mX*2, yH=st.height+mY*2;
  const sector=(r,attrs)=>'<rect x="'+r.x+'" y="'+r.y+'" width="'+r.w+'" height="'+r.h+'" '+attrs+'/>';
  const line=(x1,y1,x2,y2,attrs)=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" '+attrs+'/>';
  const text=(x,y,s,attrs='')=>'<text x="'+x+'" y="'+y+'" '+attrs+'>'+escapeText(s)+'</text>';
  const dark='#21372c', thin=Math.max(1,m*.04), thick=Math.max(1,m*.10);
  const size=mmxy(st), titleId=prefix+'map-title', gridId=prefix+'ref-grid', wasteId=prefix+'waste-grid';
  let a='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="'+titleId+'" width="'+mm(xW)+'mm" height="'+mm(yH)+'mm" viewBox="'+[-mX,-mY,xW,yH].join(' ')+'"><title id="'+titleId+'">Sheet '+sheet.number+', '+size+', '+sheet.parts.length+' parts</title>';
  a+='<defs><pattern id="'+gridId+'" width="'+m+'" height="'+m+'" patternUnits="userSpaceOnUse">'+line(0,0,m,0,'stroke="#cfd4c8" stroke-width="'+thin+'"')+line(0,0,0,m,'stroke="#cfd4c8" stroke-width="'+thin+'"')+'</pattern><pattern id="'+wasteId+'" width="'+Math.max(2,Math.round(m/3))+'" height="'+Math.max(2,Math.round(m/3))+'" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'+line(0,0,0,m,'stroke="#a6afa1" stroke-width="'+thin+'"')+'</pattern></defs>';
  a+=sector(rect(-mX,-mY,xW,yH),'fill="#edeede" rx="'+m/4+'"')+sector(rect(-mX,-mY,xW,yH),'fill="url(#'+gridId+')" rx="'+m/4+'"');
  a+=sector(rect(0,0,st.width,st.height),'fill="#59665c" stroke="'+dark+'" stroke-width="'+thin+'"');
  const frame=rect(st.margin,st.margin,st.uw,st.uh);
  a+=sector(frame,'fill="#f7f5e9"');
  for(const s of sheet.scrap) a+=sector(s,'fill="url(#'+wasteId+')"');
  for(const p of sheet.parts){
    const px=Math.min(f*.65,p.w*.07), py=Math.min(f*.65,p.h*.13);
    const pf=Math.min(f,(p.w-2*px)/Math.max(1,(prefix?p.uid:p.label).length)*1.62,(p.h-2*py)*.47);
    const content=(p.rotated?'↻ ':'')+(prefix?p.uid:p.label);
    a+='<g>'+sector(p,'fill="'+palette[p.color]+'" stroke="'+dark+'" stroke-width="'+thin+'"')+'<title>'+escapeText(p.uid+', '+measurement(p)+(p.rotated?', rotated':'')+', section '+p.section)+'</title>';
    if(pf>=f*.55){
      a+=text(p.x+px,p.y+py+pf,content,'fill="'+dark+'" font-family="system-ui, sans-serif" font-weight="720" font-size="'+pf+'"');
      if(p.h>=py+pf*2.4 && p.w>=f*5) a+=text(p.x+px,p.y+py+pf*2.10,mm(p.w)+' × '+mm(p.h),'fill="'+dark+'" font-family="ui-monospace, monospace" font-size="'+(pf*.79)+'"');
    }
    a+='</g>';
  }
  if(step){
    const c=step,r=c.rect, border='#6b2810';
    a+=sector(r,'fill="none" stroke="'+border+'" stroke-width="'+thick+'" stroke-dasharray="'+f/2+' '+f/3+'"');
    if(c.axis==='x') a+=sector(rect(r.x+c.offset,r.y,Math.max(thick,st.kerf),r.h),'fill="'+border+'"');
    else a+=sector(rect(r.x,r.y+c.offset,r.w,Math.max(thick,st.kerf)),'fill="'+border+'"');
  }
  const ruler='stroke="'+dark+'" stroke-width="'+thin+'"';
  a+=line(0,-m/2,st.width,-m/2,ruler);
  a+=line(0,-m*.68,0,-m*.32,ruler)+line(st.width,-m*.68,st.width,-m*.32,ruler);
  a+=text(st.width/2,-m*.76,mm(st.width)+' mm','text-anchor="middle" fill="'+dark+'" font-size="'+rulerFont+'" font-family="ui-monospace, monospace"');
  if(st.height>=f*5){
    a+=line(-m/2,0,-m/2,st.height,ruler)+line(-m*.67,0,-m*.33,0,ruler)+line(-m*.67,st.height,-m*.33,st.height,ruler);
    a+=text(-m*.75,st.height/2,mm(st.height)+' mm','text-anchor="middle" fill="'+dark+'" font-size="'+rulerFont+'" font-family="ui-monospace, monospace" transform="rotate(-90 '+(-m*.75)+' '+(st.height/2)+')"');
  }
  a+='</svg>';
  return a;
}
function packetTable(caption,headings,rows){
  const element=(tag,s,attrs='')=>'<'+tag+attrs+'>'+escapeText(s)+'</'+tag+'>';
  return '<table>'+element('caption',caption)+'<thead><tr>'+headings.map(h=>element('th',h,' scope="col"')).join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr>'+row.map(cell=>element('td',cell)).join('')+'</tr>').join('')+'</tbody></table>';
}
function preparePrintPacket(){
  const plan=current, packet=byId('print-packet');
  if(dirty||!plan){
    packet.innerHTML='<h1 id="packet-title">Cutgrove · No current plan</h1><p>Choose Plan cuts with valid inputs before printing.</p>';
    return;
  }
  const {stock,sheets,unplaced}=plan;
  const count=sheets.reduce((n,s)=>n+s.cuts.length,0);
  packet.innerHTML='<header class="packet-overview"><p class="packet-kicker">WORKSHOP REFERENCE</p><h1 id="packet-title">Cutgrove · Cut packet</h1>'+
    '<p class="packet-totals">'+sheets.length+' '+(sheets.length===1?'sheet':'sheets')+' / '+plan.placed+' of '+plan.total+' parts placed / '+count+' straight '+(count===1?'cut':'cuts')+
    (unplaced.length?' / '+unplaced.length+' unplaced':'')+'</p>'+
    '<p>Stock '+mmxy(stock)+' · Usable frame '+measurement({w:stock.uw,h:stock.uh})+' · Kerf '+mm(stock.kerf)+' mm · Margin '+mm(stock.margin)+' mm per edge.</p>'+
    '<p>Measure each offset from the named parent section, not the raw sheet. Start at the usable frame; edge trim is not included. Where two sections remain, the first is on the left for a vertical cut or on top for a horizontal cut. Diagrams are not to scale; verify measurements against your stock.</p></header>'+
    sheets.map((sheet,i)=>{
      const steps=sheet.cuts.map(c=>[
        String(c.step).padStart(2,'0'),c.section+' · '+measurement(c.rect),
        direction(c)+' · '+mm(c.offset)+' mm from '+(c.axis==='x'?'left':'top'),
        c.second?c.first+' / '+c.second:c.first
      ]);
      return '<section class="packet-sheet'+(i?' packet-break':'')+'"><header class="packet-sheet-head"><h2>Sheet '+sheet.number+' of '+sheets.length+'</h2>'+
        '<p>Stock '+mmxy(stock)+' · Kerf '+mm(stock.kerf)+' mm · Margin '+mm(stock.margin)+' mm per edge · '+sheet.parts.length+' '+(sheet.parts.length===1?'part':'parts')+' · '+steps.length+' '+(steps.length===1?'cut':'cuts')+'</p></header>'+
        '<div class="packet-map">'+makeSvg(plan,sheet,null,false,'packet-'+sheet.number+'-')+'</div>'+
        (steps.length?packetTable('Cut sequence',['Step','Parent section','Offset from parent edge','Sections after cut'],steps):'<p>No cuts within the usable frame are needed.</p>')+
        packetTable('Parts on this sheet',['Part','Finished size','Orientation','Section'],sheet.parts.map(p=>[p.uid,measurement(p),p.rotated?'Rotated 90°':'As entered',p.section]))+'</section>';
    }).join('')+
    (unplaced.length?'<section class="packet-unplaced'+(sheets.length?' packet-break':'')+'"><header class="packet-sheet-head"><h2>Unplaced parts</h2>'+
      '<p>These parts have no cut instructions. Check the stock size, kerf and allowed orientation.</p></header>'+
      packetTable('Unplaced checklist',['Part','Requested size','Rotation allowed'],unplaced.map(p=>[p.uid,measurement({w:p.width,h:p.height}),p.rotate?'Yes':'No']))+'</section>':'');
}
function showSheet(keepFocus=''){
  const plan=current,sheet=plan.sheets[sheetIndex];
  const nav=byId('sheet-nav'), map=byId('diagram'), cuts=byId('cuts'), legend=byId('part-legend');
  nav.replaceChildren();cuts.replaceChildren();legend.replaceChildren();
  byId('part-detail').hidden=!sheet;
  byId('save-svg').disabled=!sheet || dirty;byId('save-cuts').disabled=!plan.sheets.length || dirty;byId('save-parts').disabled=dirty;byId('print-plan').disabled=dirty;
  byId('reset-cut').hidden=!picked;
  if(!sheet){
    map.innerHTML='<p class="empty">No parts fit the usable sheet.</p>';
    byId('map-meta').textContent='';
    byId('sequence-note').textContent='Adjust the sheet dimensions or part list to start.';
    return;
  }
  for(const [i,partSheet] of plan.sheets.entries()){
    const b=button(safeId('sheet-',i),'sheet-button','Sheet '+partSheet.number);
    b.setAttribute('aria-current',String(i===sheetIndex));
    b.addEventListener('click',()=>{sheetIndex=i;picked=0;showSheet(b.id);});
    nav.append(b);
  }
  const active=sheet.cuts.find(c=>c.step===picked);
  map.innerHTML=makeSvg(plan,sheet,active,compactMap.matches);
  const st=plan.stock;
  byId('map-meta').innerHTML='<span>Usable frame: <b>'+mm(st.uw)+' × '+mm(st.uh)+' mm</b> · Kerf '+mm(st.kerf)+' mm</span><span><i class="key"></i> Margin <i class="key scrap"></i> Offcut</span>';
  byId('sequence-note').textContent=active
    ? 'Step '+active.step+': start with section '+active.section+' ('+measurement(active.rect)+'). '+direction(active)+' at '+mm(active.offset)+' mm from its '+(active.axis==='x'?'left':'top')+' edge. '+(active.second?'Sections '+active.first+' and '+active.second+' remain.':'Only section '+active.first+' remains.')
    : sheet.cuts.length
      ? sheet.cuts.length+' straight cuts. Section '+sheet.cuts[0].section+' starts at the usable frame; edge trim is not included. Select a cut to see its position.'
      : 'This part fills the usable frame. No cuts within it are needed.';
  const ul=document.createElement('ol');ul.className=sheet.cuts.length<=12?'cutlist short':'cutlist';
  for(const c of sheet.cuts){
    const li=document.createElement('li'), b=button(safeId('cut-',c.step),'cutbutton','');
    b.setAttribute('aria-pressed',String(picked===c.step));
    b.innerHTML='<b>'+String(c.step).padStart(2,'0')+'</b><span>'+direction(c)+' · '+mm(c.offset)+' mm<small>'+escapeText(c.section)+'</small></span>';
    b.addEventListener('click',()=>{picked=picked===c.step?0:c.step;showSheet(b.id);});
    li.append(b);ul.append(li);
  }
  if(sheet.cuts.length) cuts.append(ul);
  for(const p of sheet.parts){
    const li=document.createElement('li');li.textContent=p.uid+' · '+measurement(p)+(p.rotated?' · rotated':'')+' · '+p.section;legend.append(li);
  }
  if(keepFocus) byId(keepFocus)?.focus({preventScroll:true});
}
function updatePlan(isDemo){
  try{
    const stock=settings(value('width'),value('height'),value('kerf'),value('margin'));
    const data=parseParts(value('parts'));
    const next=solve(stock,data);
    current=next;dirty=false;sheetIndex=0;picked=0;
    const stats=[['Sheets',next.sheets.length],['Parts placed',next.placed+' / '+next.total],['Usable area used',(next.fill*100).toFixed(1)+'%']];
    byId('summary').innerHTML=stats.map(([n,v])=>'<div class="stat"><div class="stat-label">'+n+'</div><strong>'+v+'</strong></div>').join('');
    const notice=byId('notice');const bad=next.unplaced;
    notice.hidden=!bad.length;
    if(bad.length){
      const sums=new Map();
      for(const p of bad) sums.set(p.label,(sums.get(p.label)||0)+1);
      notice.textContent=bad.length+' '+(bad.length===1?'piece does':'pieces do')+' not fit at the allowed orientation and kerf: '+[...sums].map(([n,v])=>n+' ×'+v).join(', ')+'.';
    }else notice.textContent='';
    byId('plan-chip').textContent=isDemo?'WORKSHOP DEMO':'CURRENT PLAN';
    byId('jump').hidden=isDemo;
    showSheet();
    if(!isDemo) say('Planned '+next.placed+' of '+next.total+' pieces on '+next.sheets.length+' '+(next.sheets.length===1?'sheet.':'sheets.'));
  }catch(e){say(e.message,true);}
}
function demo(){
  byId('width').value='1200';byId('height').value='600';
  byId('kerf').value='3.2';byId('margin').value='8';
  byId('parts').value=demoRows;
  say('');updatePlan(true);
}
function download(name,data,type){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const el=document.createElement('a');el.href=url;el.download=name;el.click();
  setTimeout(()=>URL.revokeObjectURL(url),2500);
}
compactMap.addEventListener('change',()=>{
  const sheet=current?.sheets[sheetIndex];
  if(sheet)byId('diagram').innerHTML=makeSvg(current,sheet,sheet.cuts.find(c=>c.step===picked),compactMap.matches);
});
byId('demo').addEventListener('click',demo);
byId('setup').addEventListener('submit',e=>{e.preventDefault();updatePlan(false);});
byId('setup').addEventListener('input',()=>{
  dirty=true;byId('plan-chip').textContent='PREVIOUS PLAN';byId('jump').hidden=true;
  for(const x of ['save-svg','save-cuts','save-parts','print-plan']) byId(x).disabled=true;
  say('Inputs changed. Choose Plan cuts to refresh the map.');
});
byId('reset-cut').addEventListener('click',()=>{const was=picked;picked=0;showSheet(safeId('cut-',was));});
byId('save-svg').addEventListener('click',()=>{
  const sheet=current?.sheets[sheetIndex];if(dirty||!sheet)return;
  download('cutgrove-sheet-'+sheet.number+'.svg',makeSvg(current,sheet),'image/svg+xml');
});
byId('save-cuts').addEventListener('click',()=>{if(!dirty&&current)download('cutgrove-sequence.csv',cutsCsv(current),'text/csv;charset=utf-8');});
byId('save-parts').addEventListener('click',()=>{if(!dirty&&current)download('cutgrove-parts.csv',partsCsv(current),'text/csv;charset=utf-8');});
window.addEventListener('beforeprint',preparePrintPacket);
window.addEventListener('afterprint',()=>byId('print-packet').replaceChildren());
byId('print-plan').addEventListener('click',()=>{
  if(dirty||!current)return;
  preparePrintPacket();
  window.print();
});
demo();
