const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const native = require('./fixtures/native-lampa.cjs');
const {clean,describe} = require('../src/playback-diagnostic.cjs');

test('only diagnostic fields are shown and remote credentials stay private', () => {
  const cleanMessage = clean('401 https://user:pass@example.invalid/?ticket=HIDDEN token=HIDDEN password="HIDDEN value" Cookie: HIDDEN\nBearer HIDDEN');
  assert.match(cleanMessage, /^401 /);
  assert.doesNotMatch(cleanMessage, /HIDDEN|user:pass/);
  const describeEvent = event => describe(event, null, {}, value => value);
  assert.equal(describeEvent({error:{message:'decode failed',code:3}, url:'HIDDEN'}), 'decode failed [3]');
  assert.equal(describeEvent({error:'Не удалось извлечь ссылку'}), 'Не удалось извлечь ссылку');
  assert.equal(describeEvent({}), 'Не удалось открыть видео');
});

test('native diagnostics and player failures preserve the cause without launching an executable', async () => {
  const path = 'C:/Users/Example/' + 'Новая папка & файлы/'.repeat(10) + 'mpv.exe';
  let child, failure, count = 0;
  const f = await native({built:true,prepare(w,L) {
    L.Platform.desktop=()=>true;
    L.Platform.is=()=>false;
    L.Storage.set('player','other');
    L.Storage.set('player_nw_path',path);
    w.require=name=>name==='fs'?{existsSync:()=>false}:{spawn(){
      count++;
      if (failure) throw failure;
      return child=new EventEmitter();
    }};
  }});
  try {
    const {w,L}=f;
    const alert=()=>w.document.querySelector('.lv-playback-status[role=alert]')?.textContent;
    async function play(){
      L.Player.play({url:'https://fixture.invalid/video' + count + '.mkv'});
      await new Promise(resolve=>setImmediate(resolve));
    }
    await play();
    child.emit('error',{code:'ENOENT'});
    child.emit('exit',1);
    assert.equal(alert(),'Плеер не найден: '+path);
    await play();
    child.emit('error',{code:'EACCES'});
    assert.equal(alert(),'Нет доступа к плееру: '+path+' (EACCES)');
    await play();
    child.emit('exit',27);
    assert.equal(alert(),'Код выхода: 27 '+path);
    failure={code:'EPERM'};
    await play();
    assert.equal(alert(),'Нет доступа к плееру: '+path+' (EPERM)');
    assert.equal(count,4);
    const noty=L.Noty.render()[0];
    w.document.body.appendChild(noty);
    L.Noty.show('Не удалось извлечь ссылку <img src=x> token=HIDDEN',{style:'error'});
    assert.equal(alert(),undefined);
    assert.equal(noty.querySelector('img'),null);
    assert.equal(noty.textContent,'Не удалось извлечь ссылку <img src=x> token=***');
    L.PlayerVideo.listener.send('error',{});
    assert.equal(alert(),undefined);
    L.PlayerVideo.listener.send('error',{error:'Unsupported codec'});
    assert.equal(alert(),'Unsupported codec');
    assert.equal(noty.classList.contains('noty--visible'),false);
    const fatal={fatal:true,error:'Decode <img src=x> token=HIDDEN'};
    let delivered;
    L.PlayerVideo.listener.follow('error', event=>{delivered=event;});
    L.PlayerVideo.listener.send('error',fatal);
    assert.equal(alert(),'Decode <img src=x> token=***');
    assert.equal(delivered.error,'Decode &lt;img src=x&gt; token=***');
    assert.equal(delivered.fatal,true);
    assert.equal(fatal.error,'Decode <img src=x> token=HIDDEN');
    L.PlayerVideo.listener.send('error',{});
    assert.equal(alert(),'Decode <img src=x> token=***');
    const other=path.replace('mpv.exe','other.exe');
    L.Storage.set('player_nw_path',other);
    await play();
    assert.equal(count,4);
    assert.equal(noty.textContent,'Плеер не найден: '+other);
  } finally {f.close();}
});
