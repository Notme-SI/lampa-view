const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),esbuild=require('esbuild');
const code=esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/detail-gallery.js')],bundle:true,write:false,platform:'node',format:'cjs'}).outputFiles[0].text;
const compiled={exports:{}};
new Function('module','exports',code)(compiled,compiled.exports);
const {detailSeriesStatus,nextDetailEpisode}=compiled.exports;

const episode=(n,air_date,season=1)=>({season_number:season,episode_number:n,air_date});
test('the local date wins over later summaries and calendar-only dates include today',()=>{
 const today=new Date(2026,10,25,0,15),tomorrow=episode(5,'2026-11-26'),later=episode(6,'2026-12-02');
 const card={next_episode_to_air:later};
 let next=nextDetailEpisode(card,{episodes:[tomorrow,later]},today,[episode(4,'2026-11-25')]);
 assert.deepEqual([next.iso,next.dateLabel,next.relativeLabel,next.season,next.episode],['2026-11-25','25 ноября','Сегодня',1,4]);
 next=nextDetailEpisode(card,{episodes:[tomorrow,later]},today);
 assert.deepEqual([next.iso,next.relativeLabel,next.episode],['2026-11-26','Завтра',5]);
 const afterMidnight=new Date(2026,10,26,0,1);
 assert.equal(nextDetailEpisode(card,{episodes:[tomorrow]},afterMidnight).relativeLabel,'Сегодня');
});
test('invalid dates, specials and passed calendar days do not displace a scheduled episode',()=>{
 const now=new Date(2026,11,31,23,50);
 const next=nextDetailEpisode(null,{episodes:[episode(1,'2026-11-31'),episode(2,'2026-12-30'),episode(3,'2026-12-31',0)],
  episodes_original:[episode(4,'2027-01-01'),episode(5,'2027-01-01')]},now);
 assert.deepEqual([next.iso,next.relativeLabel,next.episode],['2027-01-01','Завтра',4]);
 assert.equal(nextDetailEpisode(null,{episodes:[]},now),null);
});
test('a known next episode can lack a date and a finished series gets no inferred event',()=>{
 const now=new Date(2026,11,2,12),known=episode(23,null),later=episode(24,'2026-12-11');
 const card={next_episode_to_air:known};
 assert.deepEqual(nextDetailEpisode(card,{episodes:[later]},now),{season:1,episode:23});
 const scheduled=nextDetailEpisode(card,{episodes:[episode(23,'2026-12-04'),later]},now);
 assert.deepEqual([scheduled.episode,scheduled.iso,scheduled.dateLabel,scheduled.remainingDays,scheduled.relativeLabel],
  [23,'2026-12-04','4 декабря',2,'через 2 дня']);
 assert.equal(nextDetailEpisode({status:'Ended'},{episodes:[later]},now),null);
 assert.equal(nextDetailEpisode({status:'Returning Series'},{episodes:[known]},now),null);
});
test('a later announced season can renew a series without scheduling a specific episode',()=>{
 const now=new Date(2026,11,4),last={...episode(10,'2026-11-20',2),episode_type:'finale'};
 const card={status:'Returning Series',in_production:true,last_episode_to_air:last,seasons:[{season_number:2,episode_count:10},{season_number:3,episode_count:0}]};
 assert.equal(detailSeriesStatus(card,now),'Продлён');
 assert.equal(nextDetailEpisode(card,null,now),null);
 assert.equal(detailSeriesStatus({...card,in_production:false},now),'');
 assert.equal(detailSeriesStatus({...card,seasons:[{season_number:2}]},now),'');
 assert.equal(detailSeriesStatus({...card,last_episode_to_air:{...last,episode_type:'mid_season_finale'}},now),'');
 assert.equal(detailSeriesStatus({...card,last_episode_to_air:{...last,air_date:'2026-12-07'}},now),'');
 const scheduled={...card,next_episode_to_air:episode(1,'2027-01-05',3)};
 assert.equal(detailSeriesStatus(scheduled,now),'Продлён');
 assert.equal(nextDetailEpisode(scheduled,null,now).iso,'2027-01-05');
});
test('a confirmed aired episode cannot reappear as an undated or stale next-episode announcement',()=>{
 const now=new Date(2026,11,4),last=episode(6,'2026-12-03',2);
 const card={status:'Returning Series',last_episode_to_air:last,next_episode_to_air:episode(6,null,2)};
 const book={episodes:[episode(7,'2026-12-02',2),episode(6,'2026-12-05',2)]};
 assert.equal(nextDetailEpisode(card,book,now,[episode(9,'2026-12-04')]),null);
 assert.deepEqual(nextDetailEpisode({...card,next_episode_to_air:episode(7,null,2)},book,now),{season:2,episode:7});
 assert.equal(nextDetailEpisode(card,book,now,[episode(7,'2026-12-06',2)]).iso,'2026-12-06');
});
