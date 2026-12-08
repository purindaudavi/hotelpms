const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../app/lib/notification-arrivals.ts');
const loaded = new Module(filename, module);
loaded._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const { NotificationArrivalTracker, queueNotificationArrivals } = loaded.exports;
const item = (id, read=false, timestamp='2026-12-08T06:00:00Z') => ({id,read,timestamp,type:'booking',title:'New booking',message:'A guest has booked',reference:'RES-1',href:'/properties/hotel/reservation/bookings/RES-1'});

test('existing unread alerts form the baseline without replaying on first load',()=>{
  const tracker=new NotificationArrivalTracker(), original=[item('old')];
  assert.deepEqual(tracker.collect(original),[]);
  assert.deepEqual(tracker.collect(original),[]);
  assert.deepEqual(tracker.collect([item('old',true)]),[]);
  assert.deepEqual(tracker.collect([item('old')]),[]);
});
test('new unread arrivals announce once, oldest first, including identical timestamp IDs',()=>{
  const tracker=new NotificationArrivalTracker();tracker.collect([]);
  const incoming=[item('newer',false,'2026-12-08T06:02:00Z'),item('older'),item('older'),item('read',true)];
  assert.deepEqual(tracker.collect(incoming).map(record=>record.id),['older','newer']);
  assert.deepEqual(tracker.collect(incoming),[]);
  assert.deepEqual(tracker.collect([item('read')]),[]);
});
test('property or role scopes use independent baselines',()=>{
  const first=new NotificationArrivalTracker(),second=new NotificationArrivalTracker();
  first.collect([]);assert.equal(first.collect([item('new')]).length,1);
  assert.deepEqual(second.collect([item('new')]),[]);
  assert.deepEqual(first.collect([item('new')]),[]);
});
test('bursts retain the active banner, bound the queue, and never mutate notification read state',()=>{
  const active=item('active'),burst=Array.from({length:30},(_,index)=>item(String(index)));
  const queued=queueNotificationArrivals([active],burst);
  assert.equal(queued.length,20);assert.equal(queued[0],active);
  assert.equal(queued.at(-1).id,'29');assert.ok(queued.every(record=>!record.read));
  assert.equal(burst.length,30);
  assert.deepEqual(queueNotificationArrivals([active],[active,item('next'),item('next')]).map(record=>record.id),['active','next']);
});
