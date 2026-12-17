const test=require('node:test'),assert=require('node:assert/strict'),native=require('./fixtures/native-lampa.cjs');
test('settings separate daily controls from API services and hide automatic MPV integration',async()=>{
 const n=await native({built:true,initialStorage:{lampa_view_metadata:false}});try{const {L}=n;
  const groups=L.SettingsApi.getParam('lampa_view').filter(row=>row.param.type==='button');
  assert.deepEqual(Array.from(groups,row=>row.param.name),['look','library','watch','connections','cache'].map(id=>'minimal_settings_open_'+id));
  const rows=groups.flatMap(row=>L.SettingsApi.getParam(row.param.name.replace('_open_','_')));
  assert.ok(!rows.some(row=>row.param.name==='lampa_view_metadata'));assert.equal(new Set(rows.map(row=>row.param.name)).size,rows.length);
  assert.ok(rows.every(row=>!/[›»]$/.test(row.field.name)));assert.ok(rows.filter(row=>row.param.type!=='title').every(row=>String(row.field.description || '').trim().length>0));
  const legacy=['appearance','catalogue','playback','languages','parser','services','server','cache','scale'].flatMap(id=>L.SettingsApi.getParam('minimal_settings_'+id)).filter(row=>row.param.name!=='minimal_settings_open_scale');
  assert.deepEqual(Array.from(rows.filter(row=>row.param.type!=='title'),row=>row.param.name).sort(),legacy.map(row=>row.param.name).sort());
  const services=L.SettingsApi.getParam('minimal_settings_services');assert.ok(services.some(row=>row.param.name==='minimal_kinoapi'));assert.ok(services.some(row=>row.param.name==='minimal_trakt_client_id'));assert.ok(!L.SettingsApi.getParam('minimal_settings_catalogue').some(row=>row.param.name==='minimal_kinoapi'));
  const appearance=L.SettingsApi.getParam('minimal_settings_appearance');
  for(const [suffix,initial] of [['dark','0'],['glass','50']]){
   const tint=appearance.find(row=>row.param.name==='lampa_view_artwork_tint_'+suffix);
   assert.equal(tint.param.default,initial);
   assert.deepEqual(Object.keys(tint.param.values),['0','25','50','75','100']);
   assert.ok(appearance.indexOf(tint)<appearance.findIndex(row=>row.param.name==='lampa_view_hero'));
  }
  assert.ok(L.SettingsApi.getParam('minimal_settings_languages').some(row=>row.param.name==='alc_auto_fav_btn'));assert.deepEqual(n.errors,[]);
 }finally{n.close();}
});

test('only an explicit legacy banner tint migrates to the active theme once',async t=>{
 const legacy='lampa_view_artwork_tint',dark=legacy+'_dark',glass=legacy+'_glass',marker=legacy+'_migrated';
 const cases=[
  ['clean',{},['','','']],
  ['legacy dark off',{[legacy]:0},['0','','1']],
  ['legacy Apple theme',{lampa_view_theme:'apple',[legacy]:'75'},['','75','1']],
  ['existing theme value',{lampa_view_theme:'glass',[legacy]:'100',[glass]:'25',[dark]:'50'},['50','25','1']],
  ['invalid legacy',{[legacy]:'87'},['','','']],
  ['after a per-theme reset',{[legacy]:'75',[marker]:'1'},['','','1']],
 ];
 for(const [name,initialStorage,expected] of cases)await t.test(name,async()=>{
  const n=await native({built:true,initialStorage});
  try{
   const {L}=n;
   assert.deepEqual([dark,glass,marker].map(key=>L.Storage.value(key)),expected);
   assert.deepEqual(n.errors,[]);
  }finally{n.close();}
 });
});
