export function ticks(value) {
  const m = /^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(String(value).trim());
  if (!m) throw Error('Use a decimal in millimetres with up to two decimal places.');
  return Number(m[1]) * 100 + Number((m[2] || '').padEnd(2,'0'));
}
export function mm(v) {
  if (!Number.isInteger(v)) throw Error('Nonintegral plan coordinate');
  return (v / 100).toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1');
}
// This deliberate input format is predictable when pasted from a text file.
export function parseParts(raw) {
  if (typeof raw !== 'string' || raw.length > 16000) throw Error('The part list is too large.');
  const out = [];
  const names = new Set();
  let total = 0;
  for (const [line, row] of raw.replace(/^\uFEFF/,'').split(/\r?\n/).entries()){
    if (!row.trim()) continue;
    const cols = row.split(/[\t,]/).map(s => s.trim());
    if (/^part$/i.test(cols[0]) && cols.length === 5 && /^(width|width mm)$/i.test(cols[1]) && /^height/i.test(cols[2])) continue;
    const [label,w,h,qty,grain] = cols;
    try {
      if (cols.length !== 5 || !label || label.length > 48 || /[\x00-\x1f\x7f]/u.test(label)) throw Error('Use part, width, height, quantity, rotate or fixed.');
      if (!/^[1-9]\d{0,2}$/.test(qty)) throw Error('Quantity must be a positive whole number.');
      if (!/^(rotate|fixed)$/i.test(grain)) throw Error('Last column must be rotate or fixed.');
      const width = ticks(w), height = ticks(h);
      if (width < 100 || height < 100) throw Error('Part sides must be at least 1 mm.');
      if (names.has(label.toLowerCase())) throw Error('Use a unique part name, then set its quantity.');
      total += Number(qty);
      if (total > 150) throw Error('Plan at most 150 pieces at a time.');
      names.add(label.toLowerCase());
      out.push({label,width,height,count:Number(qty),rotate:grain.toLowerCase()==='rotate', color:(out.length%7)});
    } catch (e) { throw Error('Line ' + (line + 1) + ': ' + e.message); }
  }
  if (!out.length) throw Error('Add at least one part.');
  return out;
}
export function settings(w,h,k,m) {
  const width=ticks(w), height=ticks(h), kerf=ticks(k), margin=ticks(m);
  if(width<100 || width>2000000 || height<100 || height>2000000) throw Error('Sheet sides must be between 1 and 20,000 mm.');
  if (kerf>5000) throw Error('Use a kerf of 0 to 50 mm.');
  if (width-2*margin<100 || height-2*margin<100) throw Error('The edge margins leave less than 1 mm in the usable frame.');
  return {width,height,kerf,margin,uw:width-2*margin,uh:height-2*margin};
}
const rect=(x,y,w,h)=>({x,y,w,h});
const area=r=>r.w*r.h;
const fitsSide=(part,board,kerf)=>part===board || part+kerf<=board;
const orientations=p => [[p.width,p.height,false],...(p.rotate&&p.width!==p.height?[[p.height,p.width,true]]:[])];
function blanks(section,k,w,h,axis){
  const {x,y}=section;
  let right=section.w-w, bottom=section.h-h;
  if (axis==='x') return [rect(x+w+k,y,right-k,section.h),rect(x,y+h+k,w,bottom-k)].filter(z=>z.w>0&&z.h>0);
  return [rect(x,y+h+k,section.w,bottom-k),rect(x+w+k,y,right-k,h)].filter(z=>z.w>0&&z.h>0);
}
function choose(boards,p,k,metric){
  let best=null;
  for(const [si,board] of boards.entries()) for(const node of board.open) {
    const r=node.r;
    for(const [w,h,rotated] of orientations(p)){
      if(!fitsSide(w,r.w,k)||!fitsSide(h,r.h,k)) continue;
      for(const axis of ['x','y']){
        const dr=blanks(r,k,w,h,axis);
        const largest=Math.max(0,...dr.map(area));
        const short=Math.max(0,...dr.map(v=>Math.min(v.w,v.h)));
        const waste=area(r)-w*h;
        const score=metric===0?[waste,-largest,-short,si]:metric===1?[Math.min(r.w-w,r.h-h),waste,-largest,si]:[-short,waste,-largest,si];
        if(!best || cmp(score,best.score)<0) best={node,board,w,h,rotated,axis,score};
      }
    }
  }
  return best;
}
function cmp(a,b){
  for(let i=0;i<a.length;i++) if(a[i]!==b[i]) return a[i]-b[i];
  return 0;
}
function split(node,axis,at,k,board){
  const {r}=node, length=axis==='x'?r.w:r.h;
  if(at===length) return node;
  const rest=length-at-k;
  if(rest<0) throw Error('Cut would overrun section.');
  const a={r:axis==='x'?rect(r.x,r.y,at,r.h):rect(r.x,r.y,r.w,at)};
  const b=rest ? {r:axis==='x'?rect(r.x+at+k,r.y,rest,r.h):rect(r.x,r.y+at+k,r.w,rest)}:null;
  Object.assign(node,{axis,at,a,b});
  if(b) board.open.push(b);
  return a;
}
function pack(stock,parts,sort,metric){
  const ordered=[...parts].sort((a,b)=>cmp(sort(a),sort(b)));
  const boards=[], unplaced=[];
  for(const p of ordered){
    let c=choose(boards,p,stock.kerf,metric);
    if(!c){
      const root={r:rect(stock.margin,stock.margin,stock.uw,stock.uh)};
      const board={root,open:[root],placed:[]};
      c=choose([board],p,stock.kerf,metric);
      if(!c){unplaced.push(p);continue;}
      boards.push(board);
    }
    c.board.open.splice(c.board.open.indexOf(c.node),1);
    const first=split(c.node,c.axis,c.axis==='x'?c.w:c.h,stock.kerf,c.board);
    const last=split(first,c.axis==='x'?'y':'x',c.axis==='x'?c.h:c.w,stock.kerf,c.board);
    const placement={...last.r,...p,rotated:c.rotated};
    last.part=placement;
    c.board.placed.push(placement);
  }
  return {boards,unplaced};
}
function flatten(node,id,sheet){
  if (!node) return;
  if(!node.axis){
    if(node.part) node.part.section=id;
    else sheet.scrap.push({...node.r,id});
    return;
  }
  sheet.cuts.push({step:sheet.cuts.length+1,section:id,axis:node.axis,offset:node.at,rect:node.r,first:id+'A',second:node.b?id+'B':null});
  flatten(node.a,id+'A',sheet);flatten(node.b,id+'B',sheet);
}
export function solve(stock,groups){
  const parts = groups.flatMap(p=>Array.from({length:p.count},(_,i)=>({...p,i:i+1,uid:p.label+' #'+(i+1)})));
  if(parts.length>150) throw Error('At most 150 pieces can be planned.');
  const sorts=[
    p=>[-p.width*p.height,-Math.max(p.width,p.height)],
    p=>[-Math.max(p.width,p.height),-Math.min(p.width,p.height)],
    p=>[-p.height,-p.width],
    p=>[-p.width,-p.height]
  ];
  let best;
  for(const sort of sorts) for(const metric of [0,1,2]){
    const trial=pack(stock,parts,sort,metric);
    const balance=trial.boards.reduce((sum,b)=>sum + (b.placed.reduce((s,p)=>s+area(p),0)/(stock.uw*stock.uh))**2,0);
    const largest=trial.boards.reduce((max,b)=>b.open.reduce((l,n)=>Math.max(l,area(n.r)),max),0);
    const score=[trial.unplaced.length,trial.boards.length,-balance,-largest];
    if(!best || cmp(score,best.score)<0) best={...trial, score};
  }
  const sheets=best.boards.map((b,i)=>{
    const sheet={number:i+1,parts:b.placed,cuts:[],scrap:[]};
    flatten(b.root,'S'+(i+1),sheet);
    sheet.area=b.placed.reduce((sum,p)=>sum+area(p),0);
    return sheet;
  });
  const partArea=sheets.reduce((a,s)=>a+s.area,0);
  return {stock,sheets,unplaced:best.unplaced,total:parts.length,placed:parts.length-best.unplaced.length,fill:sheets.length?partArea/(sheets.length*stock.uw*stock.uh):0};
}
function csvField(value){
  let s=String(value??'');
  if (/^[ \t]*[=+\-@]/.test(s)) s="'"+s;
  return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
}
const csv=rows=>rows.map(r=>r.map(csvField).join(',')).join('\r\n')+'\r\n';
export function cutsCsv(plan){
  return csv([['sheet','step','section','cut_axis','offset_mm','section_width_mm','section_height_mm','keep_left_or_top','right_or_bottom','kerf_mm'], ...plan.sheets.flatMap(s=>s.cuts.map(c=>[s.number,c.step,c.section,c.axis==='x'?'vertical (from left edge)':'horizontal (from top edge)',mm(c.offset),mm(c.rect.w),mm(c.rect.h),c.first,c.second,mm(plan.stock.kerf)]))]);
}
export function partsCsv(plan){
  return csv([['sheet','part','piece','section','x_mm','y_mm','width_mm','height_mm','rotated','status'],...plan.sheets.flatMap(s=>s.parts.map(p=>[s.number,p.label,p.i,p.section,mm(p.x),mm(p.y),mm(p.w),mm(p.h),p.rotated?'yes':'no','placed'])),...plan.unplaced.map(p=>['',p.label,p.i,'','','',mm(p.width),mm(p.height),'','does not fit'])]);
}
