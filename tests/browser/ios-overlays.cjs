const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium, webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup} = require('../fixtures/native-browser.cjs');

const runtime = path.join(__dirname, '../fixtures/lampa-runtime/current-menu');
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/18.6 Mobile/15E148 Safari/604.1';
const url = 'https://qa.example.invalid/content.js';

async function check(browser, engine, standalone) {
  const {page, context, errors} = await setup(browser, {
    mode: 'auto', viewport: {width: 393, height: 852}, hasTouch: true,
    isMobile: true, deviceScaleFactor: 3, userAgent: iphone
  }, {
    app: path.join(runtime, 'app.js.gz'),
    css: path.join(runtime, 'app.css.gz'),
    plugin: process.env.LAMPA_QA_PLUGIN,
    beforePlugin: page => page.evaluate(standalone => {
      Object.defineProperty(navigator, 'standalone', {value: standalone});
      let height = 852;
      let top = 0;
      const viewport = new EventTarget();
      Object.defineProperties(viewport, {
        height: {get: () => height},
        offsetTop: {get: () => top},
        scale: {value: 1}
      });
      Object.defineProperty(window, 'visualViewport', {value: viewport});
      window.qaKeyboard = opened => {
        height = opened ? 422 : 852;
        top = opened ? 75 : 0;
        viewport.dispatchEvent(new Event('resize'));
      };
      const L = Lampa;
      L.Platform.init();
      L.Params.init();
      L.Menu.ready();
      L.Search.init();
      L.Layer.init();
      L.NavigationBar.init();
      L.Storage.set('keyboard_type', 'system');
      L.Storage.set('agree_installation', true);
      window.lampa_settings.plugins_store = false;
      L.Account.Api.plugins = done => done([]);
      L.Plugins.get = () => [];
      L.Plugins.add = plugin => { window.qaPlugin = plugin; };
    }, standalone)
  });
  try {
    await page.evaluate(() => {
      const L = Lampa;
      L.Storage.set('lampa_view_theme', 'glass');
      document.body.style.setProperty('--pt-safe-top', '60px');
      L.DeviceInput.init();
      L.Controller.observe();
      L.Keypad.init();
      L.Keypad.enable();
      Navigator.follow('focus', event => L.Controller.focus(event.elem));
    });
    await page.touchscreen.tap(1, 1);
    const activate = locator => engine === chromium ? locator.tap() : locator.dispatchEvent('click');
    const input = page.locator('.settings-input .simple-keyboard-input');
    const save = page.locator('.settings-input .simple-keyboard-buttons__enter');
    const cancel = page.locator('.settings-input .simple-keyboard-buttons__cancel');
    const hit = node => node.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    });
    const keyboard = async open => {
      await page.evaluate(open => qaKeyboard(open), open);
      await page.waitForFunction(({open, standalone}) => {
        const height = parseFloat(document.body.style.getPropertyValue('--pt-mobile-viewport'));
        const offset = document.body.style.getPropertyValue('--pt-mobile-overlay-top');
        return open ? height === 497 && offset.includes('75.000px') : !offset && (standalone ? height > 497 : Number.isNaN(height));
      }, {open, standalone}, {timeout: 3500}).catch(async error => {
        const state = await page.evaluate(() => ({
          html: document.documentElement.className,
          height: document.body.style.getPropertyValue('--pt-mobile-viewport'),
          offset: document.body.style.getPropertyValue('--pt-mobile-overlay-top'),
          innerHeight, focused: document.activeElement?.tagName, viewport: visualViewport.height
        }));
        throw new Error(error.message + JSON.stringify({engine: engine.name(), open, standalone, state}));
      });
    };
    const enterValue = async value => {
      assert.equal(await page.locator('.settings-input.pt-unified-input[role=dialog]').count(), 1);
      assert.ok(await hit(input), 'The dialog must receive pointer input above the settings or extension list');
      await input.focus();
      assert.equal(await input.evaluate(node => node === document.activeElement), true);
      await keyboard(true);
      await input.fill('');
      await input.pressSequentially(value.slice(0, 4));
      await page.keyboard.insertText(value.slice(4));
      assert.equal(await input.inputValue(), value);
      assert.ok(await hit(input) && await hit(save) && await hit(cancel), 'The visible viewport fits the field and both actions');
    };

    await activate(page.locator('.navigation-bar [data-action=settings]'));
    await page.waitForSelector('body.settings--open');
    await page.evaluate(() => Lampa.Settings.create('server'));
    for (const [name, blur] of [['torrserver_url', false], ['torrserver_url_two', true]]) {
      const row = page.locator('.settings__content [data-name=' + name + ']');
      await row.evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
      await input.waitFor();
      assert.ok((await page.locator('.settings-input__title').textContent()).trim().length>0);
      await enterValue(url);
      if (blur) {
        await input.blur();
        await keyboard(false);
      }
      await activate(save);
      await input.waitFor({state: 'detached'});
      assert.equal(await page.evaluate(name => Lampa.Storage.get(name), name), url);
      assert.equal(await page.locator('body.settings--open').count(), 1);
      await keyboard(false);
    }
    const urlRow=page.locator('.settings__content [data-name=torrserver_url]');
    await urlRow.evaluate(node=>Lampa.Utils.trigger(node,'hover:enter'));
    await input.fill('discarded');
    await activate(cancel);
    await input.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>Lampa.Storage.get('torrserver_url')),url);
    const saved='https://saved.example.invalid/';
    await page.evaluate(saved=>Lampa.Storage.set('setting_member',[saved]),saved);
    for (const name of ['torrserver_url', 'torrserver_url_two']) {
      await page.locator('.settings__content [data-name=' + name + ']').evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
      await activate(page.locator('.settings-input button.settings-input__links'));
      const selected=page.locator('.selectbox-item').filter({hasText:saved});
      await selected.waitFor();
      const layering=await selected.evaluate(node=>{
        const rect=node.getBoundingClientRect(),target=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
        const layer=selector=>[...document.querySelectorAll(selector)].map(n=>({z:getComputedStyle(n).zIndex,classes:n.className}));
        return {hit:node.contains(target),target:target?.className,rect:rect.toJSON(),select:layer('.selectbox'),input:layer('.settings-input')};
      });
      assert.ok(layering.hit,'Saved URL choices stay above the common dialog '+JSON.stringify(layering));
      await selected.evaluate(node=>Lampa.Utils.trigger(node,'hover:enter'));
      await input.waitFor({state:'visible'});
      assert.equal(await input.inputValue(),saved);
      assert.equal(await page.evaluate(name => Lampa.Storage.get(name), name), url);
      await activate(save);await input.waitFor({state:'detached'});
      assert.equal(await page.evaluate(name => Lampa.Storage.get(name), name), saved);
    }
    await page.evaluate(() => Lampa.Settings.create('minimal_settings_services'));
    await page.locator('.settings__content [data-name=minimal_kinoapi]').evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
    await input.waitFor();
    assert.equal(await page.locator('.settings-input button.settings-input__links').count(),0,'API key never appears in saved URL controls');
    await enterValue('test-key');
    await activate(save);
    await input.waitFor({state: 'detached'});
    assert.equal(await page.evaluate(() => Lampa.Storage.get('lampa_view_kinoapi_key')), 'test-key');
    await keyboard(false);
    await page.locator('.settings__content [data-name=minimal_trakt_client_id]').evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
    await enterValue('test-trakt-client');
    await activate(save);
    await input.waitFor({state: 'detached'});
    assert.equal(await page.evaluate(() => Lampa.Storage.get('minimal_trakt_client_id')), 'test-trakt-client');
    await keyboard(false);
    await page.evaluate(() => Lampa.Controller.toggle('content', true));

    // The production entry is gated by a CUB session. Exercise the same native textarea parameters offline.
    await page.evaluate(() => {
      Lampa.Input.edit({title: 'Тестовый комментарий', value: '', nosave: true, textarea: true, align: 'top', keyboard: 'integrate'}, value => {
        window.qaComment = value;
        Lampa.Controller.toggle('content');
      });
    });
    const textarea = page.locator('.pt-unified-input textarea.simple-keyboard-input');
    await textarea.focus();
    await keyboard(true);
    await textarea.fill('Первая строка');
    await textarea.press('Enter');
    await page.keyboard.insertText('Вторая строка');
    assert.equal(await textarea.inputValue(), 'Первая строка\nВторая строка');
    assert.ok(await hit(textarea) && await hit(save));
    await activate(save);
    await textarea.waitFor({state:'detached'});
    assert.equal(await page.evaluate(() => qaComment), 'Первая строка\nВторая строка');
    await keyboard(false);
    await page.evaluate(() => {
      Lampa.Input.edit({title:'Тестовый PIN', value:'', free:true, nosave:true, layout:'nums', keyboard:'lampa', password:true}, value => {
        window.qaPin = value;
        Lampa.Controller.toggle('content');
      });
    });
    await input.waitFor();
    assert.equal(await input.getAttribute('type'), 'password');
    assert.equal(await input.getAttribute('inputmode'), 'numeric');
    assert.equal(await page.locator('.pt-unified-input .settings-input__input').isVisible(), false);
    await input.fill('718625');
    await activate(cancel);
    await input.waitFor({state:'detached'});
    assert.equal(await page.evaluate(() => qaPin), '');

    await page.evaluate(() => {
      document.body.appendChild(Lampa.Search.render(true));
      Lampa.Search.open({sources: [{title: 'QA', params: {}, search(request, done) { done([]); }}]});
    });
    const searchInput = page.locator('.main-search .simple-keyboard-input');
    const searchBack = page.locator('.main-search .head-backward__button');
    await searchInput.focus();
    await keyboard(true);
    await searchInput.fill('Проверка');
    assert.ok((await searchBack.boundingBox()).y >= 75);
    assert.ok(await hit(searchBack));
    await activate(searchBack);
    await page.waitForFunction(() => !document.body.classList.contains('search--open'));
    await keyboard(false);

    await page.evaluate(() => Lampa.Extensions.show());
    const extensionsBack = page.locator('.extensions .head-backward__button');
    assert.ok((await extensionsBack.boundingBox()).y >= 60);
    assert.ok(await hit(extensionsBack));
    const add = page.locator('.extensions__block-add');
    await add.waitFor();
    const extensionsController = await page.evaluate(() => Lampa.Controller.enabled().name);
    await add.evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
    await input.waitFor();
    assert.equal(await page.locator('.settings-input button.settings-input__links').count(), 0);
    await enterValue(url);
    await activate(cancel);
    await input.waitFor({state: 'detached'});
    await keyboard(false);
    assert.equal(await page.evaluate(() => window.qaPlugin), undefined);
    assert.equal(await page.evaluate(() => Lampa.Controller.enabled().name), extensionsController);
    await add.evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
    await enterValue(url);
    const card = await page.locator('.pt-unified-input .settings-input__content').boundingBox();
    assert.ok(card.height < 300, 'Plugin URL uses a compact card with the keyboard open');
    if (process.env.LAMPA_QA_OUTPUT && engine === webkit && !standalone) {
      fs.mkdirSync(process.env.LAMPA_QA_OUTPUT, {recursive: true});
      await page.screenshot({path: path.join(process.env.LAMPA_QA_OUTPUT, 'iphone-webkit-plugin.png')});
    }
    await activate(save);
    await input.waitFor({state: 'detached'});
    assert.equal(await page.evaluate(() => qaPlugin?.url), url);
    assert.equal(await page.evaluate(() => Lampa.Controller.enabled().name), extensionsController);
    await keyboard(false);
    await activate(extensionsBack);
    await extensionsBack.waitFor({state: 'detached'});
    assert.deepEqual(errors, []);
    console.log(engine.name(), standalone ? 'Home Screen' : 'Safari', 'compact editors, multiline entry, keyboard viewport, saved links, confirmation and Back passed');
  } finally {
    await context.close();
  }
}

(async () => {
  for (const engine of [chromium, webkit].filter(engine => !process.env.QA_ENGINE || engine.name() === process.env.QA_ENGINE)) {
    const browser = await engine.launch();
    try {
      for (const standalone of [true, false]) await check(browser, engine, standalone);
    } finally {
      await browser.close();
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
