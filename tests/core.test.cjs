const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');
const { seedCatalog } = require('../catalog.js');
function fixture() {
  const catalog=seedCatalog(), data=C.emptyData(catalog), program=C.exampleProgram(catalog);
  const t={id:'template-test',createdAt:new Date().toISOString(),program};data.templates.push(t);
  const run=C.makeRun(t,'2026-09-07');data.profiles.cory.runs.push(run);data.profiles.cory.activeRunId=run.id;
  return {catalog,data,program,run,t};
}
function storageMock() { const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)}; }
test('catalog retains distinct brands and circuit stations, and user clarifications',()=>{
  const c=seedCatalog();assert.deepEqual(C.validateCatalog(c),[]);
  const leg=c.setups.filter(s=>s.gymId==='la-shepherd'&&s.exerciseId==='leg-extension');assert.equal(leg.length,2);assert.notEqual(leg[0].loadEquipmentId,leg[1].loadEquipmentId);
  assert.equal(c.setups.filter(s=>s.gymId==='pf-shepherd'&&s.exerciseId==='leg-extension').length,2);
  assert.equal(c.equipment.filter(e=>e.gymId==='pf-shepherd'&&e.name==='Abdominal Crunch'&&e.brand==='Matrix').length,1);
  assert.equal(c.equipment.find(e=>e.gymId==='pf-shepherd'&&e.name==='EZ bars').loading,'fixed');
  assert.equal(c.setups.find(s=>s.exerciseId==='assisted-pull-up').convention,'assistance');
  assert.equal(c.equipment.find(e=>e.gymId==='la-shepherd'&&e.name==='Leg Curl').verified,false);
});
test('availability requires all components, capabilities, gym, and verification',()=>{
  const c=seedCatalog(),s=c.setups.find(s=>s.exerciseId==='incline-dumbbell-press');assert.equal(C.availability(c,s).status,'Available');
  const bench=c.equipment.find(e=>e.id===s.requirements[1].equipmentId);bench.verified=false;assert.equal(C.availability(c,s).status,'Needs verification');
  bench.verified=true;bench.capabilities=[];assert.equal(C.availability(c,s).status,'Unavailable');
  const cable=c.setups.find(s=>s.gymId==='pf-shepherd'&&s.exerciseId==='cable-fly');assert.equal(C.availability(c,cable).status,'Available');
  c.equipment.find(e=>e.id===cable.requirements[1].equipmentId).retired=true;assert.equal(C.availability(c,cable).status,'Unavailable');
});
test('valid JSON round trip, code fences, and explicit week prescriptions',()=>{
  const {catalog,program}=fixture();assert.deepEqual(C.validateProgram(program,catalog).errors,[]);
  assert.deepEqual(C.parseProgramJSON('```json\n'+JSON.stringify(program)+'\n```'),program);
  program.days[0].slots[0].prescriptions.pop();assert.match(C.validateProgram(program,catalog).errors.join(),/each week/);
});
test('reject unknown IDs, wrong gym, missing variants, bad numbers, and duplicate slots',()=>{
  const {catalog,program}=fixture();
  for(const mutate of [p=>p.days[0].slots[0].variants[0].setupId='fictional',p=>p.days[0].gymIds.push('pf-shepherd'),p=>p.days[0].slots[0].prescriptions[0].sets=-1,p=>p.days[0].slots[0].prescriptions[0].repMin=99,p=>p.days[0].slots.push(C.clone(p.days[0].slots[0])),p=>p.weeks[1].week=1,p=>p.startDate='2026-02-30',p=>p.days[0].slots[0].variants[0].gymId='pf-shepherd']) {
    const p=C.clone(program);mutate(p);assert.ok(C.validateProgram(p,catalog).errors.length);
  }
});
test('gym substitutions and repeated exercises work with distinct slot IDs',()=>{
  const {catalog,program}=fixture(),day=program.days[0],slot=day.slots[0];day.gymIds.push('pf-shepherd');
  const s=catalog.setups.find(s=>s.gymId==='pf-shepherd'&&s.exerciseId==='leg-press');slot.variants.push({gymId:s.gymId,exerciseId:s.exerciseId,setupId:s.id});
  const copy=C.clone(slot);copy.id='slot-2';day.slots.push(copy);assert.deepEqual(C.validateProgram(program,catalog).errors,[]);
});
test('program runs and workout prescriptions are independent snapshots',()=>{
  const {data,run,t}=fixture(),s=C.makeSession(run,'cory',1,'day-1','la-shepherd');data.profiles.cory.sessions.push(s);
  t.program.name='Changed template';run.program.days[0].slots[0].prescriptions[0].sets=9;
  assert.equal(s.day.slots[0].prescriptions[0].sets,3);assert.notEqual(run.program.name,t.program.name);
  assert.notEqual(C.makeRun(t,'2026-09-14').id,run.id);assert.deepEqual(C.validateData(data),[]);
});
test('machine history isolates equipment, profile, convention, and preserves labels',()=>{
  const {catalog,data,run}=fixture(),s=C.makeSession(run,'cory',1,'day-1','la-shepherd');
  const choices=catalog.setups.filter(s=>s.gymId==='la-shepherd'&&s.exerciseId==='leg-extension');
  const attr=C.attribution(catalog,choices[0]);s.sets.push({slotId:'slot-1',setNumber:1,weight:30,reps:12,rir:2,done:true,notes:'Seat 3',attribution:attr});data.profiles.cory.sessions.push(s);
  assert.equal(C.priorPerformance(data.profiles.cory,attr,'other').length,1);
  assert.equal(C.priorPerformance(data.profiles.cory,C.attribution(catalog,choices[1]),'other').length,0);
  assert.equal(C.priorPerformance(data.profiles.via,attr,'other').length,0);
  assert.equal(C.priorPerformance(data.profiles.cory,{...attr,convention:'total'},'other').length,0);
  const original=attr.equipmentName;catalog.equipment.find(e=>e.id===choices[0].loadEquipmentId).name='Renamed';assert.equal(attr.equipmentName,original);
  catalog.equipment.find(e=>e.id===choices[0].loadEquipmentId).retired=true;assert.equal(C.priorPerformance(data.profiles.cory,attr,'other').length,1);
});
test('fresh start resets old app data exactly once and preserves settings/new data',()=>{
  const storage=storageMock(),cat=seedCatalog();storage.setItem('family-workout-tracker-history:cory:v1','old');storage.setItem('family-workout-tracker-settings-v1','{"defaultProfile":"via"}');
  const data=C.loadData(storage,cat);assert.equal(storage.getItem('family-workout-tracker-history:cory:v1'),null);assert.match(storage.getItem('family-workout-tracker-settings-v1'),/via/);
  data.templates.push({id:'new',createdAt:new Date().toISOString(),program:C.exampleProgram(cat)});storage.setItem(C.DATA_KEY,JSON.stringify(data));
  storage.setItem('family-workout-tracker-history:cory:v1','later');assert.equal(C.loadData(storage,cat).templates.length,1);assert.equal(storage.getItem('family-workout-tracker-history:cory:v1'),'later');
  storage.setItem(C.DATA_KEY,'broken');assert.throws(()=>C.loadData(storage,cat));assert.equal(storage.getItem(C.DATA_KEY),'broken');
});
test('backup round trips preserve profile isolation and resolve conflicts explicitly',()=>{
  const {data}=fixture(),backup=C.exportBundle(data,'cory'),local=C.emptyData(seedCatalog());
  assert.equal(backup.profileId,'cory');assert.equal(backup.profiles,undefined);
  const merged=C.mergeBundle(local,backup).next;assert.deepEqual(merged.profiles.cory,data.profiles.cory);assert.deepEqual(merged.profiles.via,local.profiles.via);
  backup.templates[0].program.name='Incoming';const keep=C.mergeBundle(merged,backup,'keep');assert.ok(keep.conflicts.length);assert.notEqual(keep.next.templates[0].program.name,'Incoming');
  assert.equal(C.mergeBundle(merged,backup,'incoming').next.templates[0].program.name,'Incoming');
  assert.equal(C.mergeBundle(merged,C.exportBundle(data)).next.profiles.cory.runs.length,1);
  backup.profile.sessions=[{id:'bad'}];assert.throws(()=>C.mergeBundle(merged,backup));
});
test('planning packet contains exact schema, example, preferences and optional profile history',()=>{
  const {data}=fixture();const prefs={weeks:8,goals:'Build strength',days:[{weekday:2}]};const packet=C.planningPacket(data,'via',prefs,false);
  assert.match(packet,/Program JSON Schema/);assert.match(packet,/"weeks": 8/);assert.match(packet,/Not included/);assert.match(packet,/"additionalProperties": false/);
  assert.match(C.planningPacket(data,'cory',prefs,true),/Optional machine-specific recent performance\n\[\]/);
});
test('weekday scheduling honors start-date weeks across calendar boundaries',()=>{
  assert.equal(C.scheduledDate('2026-09-09',1,1),'2026-09-14');assert.equal(C.scheduledDate('2026-09-09',2,3),'2026-09-16');assert.equal(C.scheduledDate('2026-12-30',1,5),'2027-01-01');
});
test('unverified programs remain readable but cannot start, and repeated imports preserve history',()=>{
  const {catalog,program,data}=fixture();catalog.equipment.find(e=>e.id===catalog.setups.find(s=>s.id===program.days[0].slots[0].variants[0].setupId).loadEquipmentId).verified=false;
  assert.ok(C.validateProgram(program,catalog).errors.length);assert.deepEqual(C.validateProgram(program,catalog,true).errors,[]);
  const first=C.mergeBundle(C.emptyData(seedCatalog()),C.exportBundle(data,'cory')).next;
  const twice=C.mergeBundle(first,C.exportBundle(data,'cory')).next;assert.deepEqual(twice,first);
  assert.equal(seedCatalog().setups.find(s=>s.gymId==='pf-shepherd'&&s.loadEquipmentId.includes('mts-row')).convention,'stack-per-side');
});
test('history does not show later workouts when viewing an earlier session',()=>{
  const {catalog,data,run}=fixture(),attr=C.attribution(catalog,catalog.setups[0]);
  const earlier=C.makeSession(run,'cory',1,'day-1','la-shepherd'),later=C.makeSession(run,'cory',2,'day-1','la-shepherd');
  later.sets.push({slotId:'slot-1',setNumber:1,weight:30,reps:10,rir:2,done:true,notes:'',attribution:attr});data.profiles.cory.sessions.push(earlier,later);
  assert.equal(C.priorPerformance(data.profiles.cory,attr,earlier.id).length,0);
});
test('malformed conflicts are rejected even when the keep-local policy would hide them',()=>{
  const {data}=fixture(),bundle=C.exportBundle(data);bundle.templates[0].program.durationWeeks='bad';assert.throws(()=>C.mergeBundle(data,bundle,'keep'),/Invalid incoming template/);
});
test('confirmed audit adds distinct stations and compatible exercise setups',()=>{
  const c=seedCatalog(),setups=(g,e)=>c.setups.filter(s=>s.gymId===g&&s.exerciseId===e);
  for(const g of ['la-shepherd','pf-shepherd']) {
    for(const e of ['pull-up','unassisted-dip','captain-s-chair-knee-raise','captain-s-chair-leg-raise','smith-flat-bench-press','smith-incline-bench-press']) {
      const s=setups(g,e);assert.equal(s.length,1,e);assert.equal(C.availability(c,s[0]).status,'Available');
    }
    const smith=setups(g,'smith-flat-bench-press')[0];assert.equal(smith.requirements.length,2);
  }
  const benches=['flat','incline','decline'].map(a=>setups('la-shepherd',a+'-barbell-bench-press')[0]);assert.equal(new Set(benches.map(s=>s.loadEquipmentId)).size,3);
  assert.equal(setups('la-shepherd','assisted-pull-up')[0].convention,'assistance');
  assert.notEqual(setups('la-shepherd','assisted-pull-up')[0].loadEquipmentId,setups('pf-shepherd','assisted-pull-up')[0].loadEquipmentId);
  assert.equal(setups('la-shepherd','seated-cable-row')[0].requirements.length,2);
  assert.equal(c.equipment.filter(e=>e.gymId==='la-shepherd'&&e.name==='Lat Pulldown').length,1);
  assert.equal(setups('la-shepherd','machine-abdominal-crunch')[0].loadEquipmentId,setups('la-shepherd','oblique-crunch')[0].loadEquipmentId);
  assert.equal(c.equipment.some(e=>e.gymId==='pf-shepherd'&&e.capabilities.includes('preacher-bench')),false);
});
test('catalog upgrade adds only new entries and preserves edits, logs, and deliberate removals',()=>{
  const seed=seedCatalog(),data=fixture().data,patch=seed.seedUpdates[0],storage=storageMock();
  for(const kind of ['equipment','exercises','setups']) data.catalog[kind]=data.catalog[kind].filter(e=>!patch[kind].includes(e.id));
  delete data.catalog.seedRevision;delete data.catalog.seedUpdates;
  data.catalog.equipment[0].name='My custom machine name';
  const retired=data.catalog.equipment.find(e=>e.gymId==='la-shepherd'&&e.name==='Adjustable bench');retired.retired=true;
  const run=data.profiles.cory.runs[0],session=C.makeSession(run,'cory',1,'day-1','la-shepherd');
  session.sets.push({slotId:'slot-1',setNumber:1,weight:30,reps:10,rir:2,done:true,notes:'Keep this',attribution:C.attribution(data.catalog,data.catalog.setups[0])});data.profiles.cory.sessions.push(session);
  // An already-created local entry with the new ID must not be overwritten.
  const overlap=C.clone(seed.equipment.find(e=>e.id===patch.equipment[0]));overlap.name='My pull-up station';data.catalog.equipment.push(overlap);
  storage.setItem(C.DATA_KEY,JSON.stringify(data));storage.setItem(C.RESET_KEY,'complete');
  const updated=C.loadData(storage,seed);assert.deepEqual(updated.profiles,data.profiles);assert.deepEqual(updated.templates,data.templates);
  assert.equal(updated.catalog.equipment[0].name,'My custom machine name');assert.equal(updated.catalog.equipment.find(e=>e.id===overlap.id).name,'My pull-up station');
  assert.equal(C.availability(updated.catalog,updated.catalog.setups.find(s=>s.gymId==='la-shepherd'&&s.exerciseId==='smith-flat-bench-press')).status,'Unavailable');
  assert.equal(updated.catalog.seedRevision,2);assert.deepEqual(C.loadData(storage,seed),updated);
  const removed=updated.catalog.setups.find(s=>s.exerciseId==='captain-s-chair-knee-raise').id;updated.catalog.setups=updated.catalog.setups.filter(s=>s.id!==removed);storage.setItem(C.DATA_KEY,JSON.stringify(updated));assert.equal(C.loadData(storage,seed).catalog.setups.some(s=>s.id===removed),false);
});
test('bodyweight-only logs accept zero added weight and remain distinct from assistance',()=>{
  const {data,run}=fixture(),s=C.makeSession(run,'cory',1,'day-1','la-shepherd'),setup=data.catalog.setups.find(s=>s.gymId==='la-shepherd'&&s.exerciseId==='pull-up');
  const attr=C.attribution(data.catalog,setup);s.sets.push({slotId:'slot-1',setNumber:1,weight:0,reps:8,rir:2,done:true,notes:'Bodyweight only',attribution:attr});data.profiles.cory.sessions.push(s);
  assert.deepEqual(C.validateData(data),[]);assert.equal(attr.convention,'bodyweight');assert.match(C.CONVENTIONS.bodyweight,/0 for bodyweight/);
  assert.notEqual(C.signature(attr),C.signature({...attr,convention:'assistance'}));
});

test('archive follows the profile backup and protects all sessions and shared references',()=>{
  const {data,run,t,catalog}=fixture();
  const r={kind:'runs',id:run.id}, template={kind:'templates',id:t.id};
  const clean=(items,action)=>C.managePrograms(data,'cory',items,action);
  assert.throws(()=>clean([r],'delete'),/active/);
  data.profiles.cory.sessions.push(C.makeSession(run,'cory',1,'day-1','la-shepherd'));
  clean([r],'archive');
  assert.equal(data.profiles.cory.activeRunId,null);
  clean([template],'archive');
  assert.equal(data.profiles.via.archive,undefined);
  assert.throws(()=>clean([r],'delete'),/workouts/);
  assert.throws(()=>C.managePrograms(data,'via',[template],'delete'),/shared/);
  const backup=C.exportBundle(data,'cory');
  const active=C.clone(data);
  delete active.profiles.cory.archive;
  active.profiles.cory.activeRunId=run.id;
  const kept=C.mergeBundle(active,backup);
  assert.equal(kept.next.profiles.cory.activeRunId,run.id);
  assert.equal(kept.conflicts.length,1);
  assert.equal(C.mergeBundle(active,backup,'incoming').next.profiles.cory.activeRunId,null);
  const restored=C.mergeBundle(C.emptyData(catalog),backup).next;
  assert.deepEqual(restored.profiles.cory,data.profiles.cory);
  clean([r,template],'restore');
  assert.deepEqual(C.mergeBundle(data,backup).next.profiles.cory.archive.runs,[]);
  assert.deepEqual(C.mergeBundle(data,backup,'incoming').next.profiles.cory.archive,backup.profile.archive);
  assert.deepEqual(C.validateData(data),[]);
});

test('bulk cleanup checks every item before deletion and removes stale archive references',()=>{
  const {data,run,t}=fixture();
  const other={...t,id:'other'};
  data.templates.push(other);
  const items=[other,t].map(item=>({kind:'templates',id:item.id}));
  C.managePrograms(data,'via',items,'archive');
  const snapshot=C.clone(data);
  assert.throws(()=>C.managePrograms(data,'cory',items,'delete'),/shared/);
  assert.deepEqual(data,snapshot);
  const runs=[{kind:'runs',id:run.id}];
  C.managePrograms(data,'cory',runs,'archive');
  C.managePrograms(data,'cory',runs,'delete');
  C.managePrograms(data,'cory',items,'delete');
  assert.deepEqual(data.profiles.via.archive.templates,[]);
  assert.deepEqual(data.templates,[]);
  assert.deepEqual(C.validateData(data),[]);
});

test('run deletion confirms history, removes only selected sessions and keeps templates',()=>{
  const {data,t,run}=fixture(), p=data.profiles.cory;
  const item={kind:'runs',id:run.id};
  p.sessions.push(C.makeSession(run,'cory',1,'day-1','la-shepherd'));
  assert.throws(()=>C.managePrograms(data,'cory',[item],'delete',true),/active/);
  C.managePrograms(data,'cory',[item],'archive');
  const via=data.profiles.via;
  via.runs.push(C.clone(run));
  via.sessions.push(C.makeSession(run,'via',1,'day-1','la-shepherd'));
  const before=C.clone(via);
  const keep=C.makeRun(t,'2026-10-05');
  p.runs.push(keep);
  p.sessions.push(C.makeSession(keep,'cory',1,'day-1','la-shepherd'));
  C.managePrograms(data,'cory',[item],'delete',true);
  assert.deepEqual(p.sessions.map(s=>s.runId),[keep.id]);
  assert.deepEqual(p.archive.runs,[]);
  assert.deepEqual(via,before);
  assert.deepEqual(data.templates,[t]);
  assert.deepEqual(C.validateData(data),[]);
});

test('five workouts require exact typed confirmation for a single run or combined selection',()=>{
  for (const split of [false,true]) {
    const {data,t,run,catalog}=fixture(),p=data.profiles.cory;
    p.activeRunId=null;
    if(split)p.runs.push(C.makeRun(t,'2026-10-05'));
    const items=p.runs.map(r=>({kind:'runs',id:r.id}));
    const attr=C.attribution(catalog,catalog.setups.find(s=>s.gymId==='la-shepherd'));
    for(let i=0;i<5;i++){
      const session=C.makeSession(p.runs[i%items.length],'cory',1,'day-1','la-shepherd');
      session.sets.push({slotId:'slot-1',setNumber:1,weight:20,reps:8,rir:null,done:true,notes:'',attribution:attr});
      p.sessions.push(session);
      if(i===3)assert.equal(C.deletionImpact(p,items).requiresTyping,false);
    }
    assert.deepEqual(C.deletionImpact(p,items),{workouts:5,sets:5,exercises:1,requiresTyping:true});
    const before=C.clone(data);
    for(const input of [true,undefined,'delete','DELETE ']){
      assert.throws(()=>C.managePrograms(data,'cory',items,'delete',input),/DELETE/);
      assert.deepEqual(data,before);
    }
    C.managePrograms(data,'cory',items,'delete','DELETE');
    assert.deepEqual(p.sessions,[]);
    assert.deepEqual(p.runs,[]);
    assert.deepEqual(C.validateData(data),[]);
  }
});
