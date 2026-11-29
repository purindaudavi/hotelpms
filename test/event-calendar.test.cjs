const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript");
function compile(relative,mocks={}){
  const filename=path.resolve(__dirname,relative),loaded=new Module(filename,module);
  loaded.require=name=>Object.hasOwn(mocks,name)?mocks[name]:module.require(name);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
  return loaded.exports;
}
const calendar=compile("../app/lib/event-calendar.ts");
const sample={id:"night",date:"2026-11-29",endDate:"2026-11-30",start:"22:00",end:"02:00",title:"Dinner",venue:"Garden",owner:"Organiser",status:"Confirmed",version:3};
test("calendar date arithmetic never shifts in Colombo, UTC or New York",()=>{
 const old=process.env.TZ;
 try{for(const timezone of ["Asia/Colombo","UTC","America/New_York"]){
   process.env.TZ=timezone;
   assert.equal(calendar.eventWeekStart("2026-11-29"),"2026-11-29");
   assert.equal(calendar.addEventDays("2026-11-29",6),"2026-12-05");
   assert.equal(calendar.addEventDays("2028-02-28",1),"2028-02-29");
   assert.equal(calendar.addEventDays("2026-12-31",1),"2027-01-01");
 }}finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});
test("today follows the selected property timezone",()=>{
 const now=new Date("2026-11-28T20:00:00Z");
 assert.equal(calendar.eventToday("Asia/Colombo",now),"2026-11-29");
 assert.equal(calendar.eventToday("America/New_York",now),"2026-11-28");
});
test("overnight events render both days while preserving the original editable record",()=>{
 const segments=calendar.eventSegments([sample],["2026-11-29","2026-11-30"]);
 assert.equal(segments.length,2);assert.equal(segments[0].start,1320);assert.equal(segments[0].end,1440);
 assert.equal(segments[1].start,0);assert.equal(segments[1].end,120);
 assert.equal(segments[1].event,sample);assert.notEqual(segments[0].key,segments[1].key);
 assert.equal(calendar.eventSegments([{...sample,end:"00:00"}],["2026-11-30"]).length,0);
});
test("different-venue overlaps use separate lanes and non-overlapping events regain full width",()=>{
 const segments=calendar.eventSegments([sample,{...sample,id:"other",start:"23:00"},{...sample,id:"early",start:"18:00",endDate:sample.date,end:"19:00"}],[sample.date]);
 const lanes=calendar.createEventLayouts(segments);
 assert.equal(lanes.get("night:"+sample.date).laneCount,2);
 assert.notEqual(lanes.get("night:"+sample.date).laneIndex,lanes.get("other:"+sample.date).laneIndex);
 assert.equal(lanes.get("early:"+sample.date).laneCount,1);
});
test("event API reads every page and keeps version, end date and notes",async()=>{
 const calls=[];
 const api={async get(url,config){calls.push(config.params);return {data:{page:config.params.page,pages:2,total:2,events:[{_id:String(config.params.page),title:"Dinner",venue:"Garden",event_date:"2026-11-29T00:00:00Z",end_date:"2026-11-30T00:00:00Z",start_time:"22:00",end_time:"02:00",owner:"Contact",status:"confirmed",description:"Bring chairs",version:3}]}};}};
 const eventApi=compile("../app/lib/event-api.ts",{"./api":{api}});
 const result=await eventApi.listEvents("hotel-test",{dateFrom:sample.date,dateTo:sample.endDate,venue:"Garden"});
 assert.equal(result.events.length,2);assert.deepEqual(calls.map(call=>call.page),[1,2]);
 assert.equal(result.events[0].endDate,sample.endDate);assert.equal(result.events[0].version,3);assert.equal(result.events[0].description,"Bring chairs");
 assert.ok(calls.every(call=>call.property_id==="hotel-test"));
});
test("event API sends version and notes on update, including delete version",async()=>{
 let saved,deleted;
 const api={async patch(url,data){saved=data;return {data:{event:{...data,_id:"night"}}};},async delete(url,config){deleted=config.params;}};
 const eventApi=compile("../app/lib/event-api.ts",{"./api":{api}});
 await eventApi.updateEvent("hotel-test",{...sample,description:"Notes"});
 assert.equal(saved.version,3);assert.equal(saved.end_date,sample.endDate);assert.equal(saved.description,"Notes");
 await eventApi.deleteEvent("hotel-test","night",3);assert.deepEqual(deleted,{property_id:"hotel-test",version:3});
});
test("Front Desk sees Create event while restricted departments do not",()=>{
 const {canOpenPropertyPage}=compile("../app/lib/property-permissions.ts");
 assert.equal(canOpenPropertyPage("front_desk",[],"reservation/create-event"),true);
 for(const role of ["finance","housekeeping"])assert.equal(canOpenPropertyPage(role,[],"reservation/create-event"),false);
});
