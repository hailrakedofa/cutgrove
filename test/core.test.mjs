import test from 'node:test';
import assert from 'node:assert/strict';
import {mm,ticks,parseParts,settings,solve,cutsCsv,partsCsv} from '../src/core.mjs';
const box=(label,w,h,count=1,rotate=false)=>({label,width:w,height:h,count,rotate});
const plan=(w,h,k,m,p)=>solve(settings(w,h,k,m),p);
const area=r=>r.w*r.h;
function verify(p){
  const {stock}=p;
  const marker=new Set();
  let count=0, totalArea=0;
  for(const s of p.sheets){
    const sections=new Map([['S'+s.number,{x:stock.margin,y:stock.margin,w:stock.uw,h:stock.uh}]]);
    let removed=0;
    for(const [i,c] of s.cuts.entries()){
      assert.equal(c.step,i+1);
      const parent=sections.get(c.section);
      assert.deepEqual(c.rect,parent,'A cut can only use a section created by an earlier cut');
      sections.delete(c.section);
      const h=c.axis==='x', spare=(h?parent.w:parent.h)-c.offset-stock.kerf;
      assert.ok(c.offset>0&&spare>=0,'Cut respects kerf and stays inside parent');
      sections.set(c.first,{...parent,[h?'w':'h']:c.offset});
      if(spare){
        assert.ok(c.second);
        sections.set(c.second,{...parent,[h?'w':'h']:spare,[h?'x':'y']:parent[h?'x':'y']+c.offset+stock.kerf});
      }else assert.equal(c.second,null);
      removed+=stock.kerf*(h?parent.h:parent.w);
    }
    for(const z of s.parts){
      assert.ok(!marker.has(z.uid));marker.add(z.uid);count++;
      assert.deepEqual(sections.get(z.section),{x:z.x,y:z.y,w:z.w,h:z.h});
      sections.delete(z.section);
      assert.equal(z.w,z.rotated?z.height:z.width); assert.equal(z.h,z.rotated?z.width:z.height);
      if(z.rotated) assert.ok(z.rotate);
    }
    for(const z of s.scrap){
      assert.deepEqual(sections.get(z.id),{x:z.x,y:z.y,w:z.w,h:z.h});sections.delete(z.id);
    }
    assert.equal(sections.size,0);
    assert.equal(removed+s.parts.reduce((v,z)=>v+area(z),0)+s.scrap.reduce((v,z)=>v+area(z),0),stock.uw*stock.uh);
    for(const a of s.parts)for(const b of s.parts)if(a!==b)assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
    totalArea+=s.parts.reduce((v,z)=>v+area(z),0);
  }
  for(const m of p.unplaced){assert.ok(!marker.has(m.uid));marker.add(m.uid);}
  assert.equal(count,p.placed);
  assert.equal(p.total,marker.size);
  assert.equal(totalArea,p.sheets.reduce((v,s)=>v+s.area,0));
  assert.equal(p.fill,p.sheets.length?totalArea/(p.sheets.length*stock.uw*stock.uh):0);
}
test('dimensions are exact hundredths and format without noise',()=>{
  assert.equal(ticks('480.01'),48001);
  assert.equal(ticks('3.2'),320);
  assert.equal(ticks(' 0.00 '),0);
  assert.equal(mm(320),'3.2');
  assert.equal(mm(120103),'1201.03');
  for(const d of ['1e2','.2','-1','2.123','Infinity','','10 mm']) assert.throws(()=>ticks(d));
});
test('validation defines the usable frame and a safe range',()=>{
  assert.deepEqual(settings('100','50','0.2','1'),{width:10000,height:5000,kerf:20,margin:100,uw:9800,uh:4800});
  assert.throws(()=>settings('100','50','0','25'),/usable frame/);
  assert.throws(()=>settings('0','50','0','0'),/Sheet sides/);
  assert.throws(()=>settings('30000','50','0','0'),/20,000/);
  assert.throws(()=>settings('50','50','50.01','0'),/kerf/);
});
test('tab/comma import, headers, CRLF and exact rotation semantics',()=>{
  const p=parseParts('\ufeffPart,Width,Height,Quantity,Rotation\r\nSide, 30.13, 41, 2, FIXED\r\nShelf\t43\t19\t1\trotate');
  assert.equal(p[0].width,3013);assert.equal(p[0].rotate,false);assert.equal(p[1].count,1);assert.equal(p[1].rotate,true);
});
test('reject malformed inputs with a physical line number',()=>{
  assert.throws(()=>parseParts('\nSlide, 10, 10, 1, maybe'),/Line 2.*rotate or fixed/);
  assert.throws(()=>parseParts('A,1,1,150,fixed\nB,1,1,1,rotate'),/150/);
  assert.throws(()=>parseParts('A,1,1,2,fixed\na,1,1,1,rotate'),/unique/);
  assert.throws(()=>parseParts('A,0.5,1,1,fixed'),/at least 1 mm/);
  assert.throws(()=>parseParts('A,1,1,1.5,fixed'),/whole number/);
  assert.throws(()=>parseParts('A,1,1,fixed'),/quantity/);
  assert.throws(()=>parseParts(' \n'),/at least one/);
});
test('exact full-frame fit needs no kerf or cuts',()=>{
  const p=plan(104,54,2.4,2,[box('Exact',10000,5000)]);
  assert.equal(p.placed,1);assert.equal(p.sheets[0].cuts.length,0);assert.equal(p.fill,1);verify(p);
});
test('sub-kerf leftover is not silently treated as a clean cut',()=>{
  const p=plan(100,100,'3.2',0,[box('Too tight',9800,10000)]);
  assert.equal(p.placed,0);assert.equal(p.unplaced.length,1);verify(p);
});
test('two half widths fit precisely when the saw removes three millimetres',()=>{
  const p=plan(100,40,3,0,[box('Pair',4850,4000,2)]);
  assert.equal(p.sheets.length,1); assert.equal(p.sheets[0].cuts.length,1);assert.equal(p.sheets[0].parts[1].x,5150);verify(p);
});
test('an exact kerf discarded at the edge creates no phantom section',()=>{
  const p=plan(100,40,3,0,[box('Edge',9700,4000)]);
  assert.equal(p.placed,1);assert.equal(p.sheets[0].cuts.length,1);assert.equal(p.sheets[0].cuts[0].second,null);verify(p);
});
test('allowed rotation places a piece that fixed grain rejects',()=>{
  const a=plan(70,100,3,0,[box('Rotates',10000,7000,1,true),box('Fixed',10000,7000)]);
  assert.equal(a.placed,1);assert.equal(a.unplaced[0].label,'Fixed');assert.equal(a.sheets[0].parts[0].rotated,true);verify(a);
});
test('padded margins offset each planned coordinate, not the cut offsets',()=>{
  const a=plan(100,40,3,2,[box('Inset',9300,3600)]);
  assert.deepEqual([a.sheets[0].parts[0].x,a.sheets[0].parts[0].y,a.sheets[0].cuts[0].offset],[200,200,9300]);verify(a);
});
test('spreadsheet exports keep exact coordinates, identities and safe text',()=>{
  const a=plan(100,40,3,0,[box('=HYPERLINK("a")',4850,4000,2),box('Large',90000,90000)]);
  assert.match(cutsCsv(a),/1,1,S1,vertical \(from left edge\),48\.5,100,40,S1A,S1B,3\r\n/);
  assert.match(partsCsv(a),/"'=HYPERLINK\(""a""\)"/);
  assert.match(partsCsv(a),/,Large,1,,,,900,900,,does not fit\r\n/);
});
test('demo plan is deterministic',()=>{
  const a=plan(1200,600,'3.2',8,parseParts('Side panel, 510, 280, 2, fixed\nShelf, 474, 275, 3, rotate\nBase, 520, 270, 1, rotate\nBack rail, 474, 85, 2, fixed\nToe kick, 480, 95, 1, fixed\nDividers, 267, 235, 2, rotate'));
  assert.deepEqual([a.placed,a.sheets.length,a.sheets[0].cuts.length,a.sheets[1].cuts.length],[11,2,9,12]);
  assert.equal((100*a.fill).toFixed(1),'77.3');verify(a);
});
test('400 independent section reconstructions preserve kerf, partition, uniqueness and rotations',()=>{
  let seed=20261219;
  const rnd=(n)=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%n;};
  for(let trial=0;trial<400;trial++){
    const w=25+rnd(176),h=25+rnd(176),k=rnd(401)/100,m=rnd(7);
    const groups=Array.from({length:rnd(8)+1},(_,i)=>box('Part '+i,100+rnd(14000),100+rnd(14000),1+rnd(4),Boolean(rnd(3))));
    verify(plan(w,h,k,m,groups));
  }
});
test('150-piece bound is computationally practical and finishes',()=>{
  const a=plan(70,100,2,0,[box('Group',6100,3100,150,true)]);
  assert.equal(a.total,150);assert.equal(a.placed,150);verify(a);
});
