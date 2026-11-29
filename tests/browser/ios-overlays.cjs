const assert = require('node:assert/strict');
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

    await activate(page.locator('.navigation-bar [data-action=settings]'));
    await page.waitForSelector('body.settings--open');
    await page.evaluate(() => Lampa.Settings.create('server'));
    for (const [name, blur] of [['torrserver_url', false], ['torrserver_url_two', true]]) {
      const row = page.locator('.settings__content [data-name=' + name + ']');
      await row.evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
      await input.waitFor();
      assert.equal(await page.locator('.settings-input.pt-unified-input[role=dialog]').count(),1);
      assert.ok((await page.locator('.settings-input__title').textContent()).trim().length>0);
      assert.ok(await hit(input), 'Settings must not intercept the URL field');
      await input.focus();
      assert.equal(await input.evaluate(node => node === document.activeElement), true);
      await keyboard(true);
      await input.fill(url.slice(0, -3));
      await page.keyboard.insertText('.js');
      assert.equal(await input.inputValue(), url);
      assert.ok(await hit(save), 'Save stays reachable while the keyboard is visible');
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
    await activate(page.locator('.settings-input .simple-keyboard-buttons__cancel'));
    await input.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>Lampa.Storage.get('torrserver_url')),url);
    const saved='https://saved.example.invalid/';
    await page.evaluate(saved=>Lampa.Storage.set('setting_member',[saved]),saved);
    await urlRow.evaluate(node=>Lampa.Utils.trigger(node,'hover:enter'));
    await activate(page.locator('.settings-input button.settings-input__links'));
    const selected=page.locator('.selectbox-item').filter({hasText:saved});
    await selected.waitFor();assert.ok(await hit(selected),'Saved URL choices stay above the common dialog');
    await selected.evaluate(node=>Lampa.Utils.trigger(node,'hover:enter'));
    await input.waitFor({state:'visible'});
    assert.equal(await input.inputValue(),saved);
    await activate(save);await input.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>Lampa.Storage.get('torrserver_url')),saved);
    await page.evaluate(() => Lampa.Settings.create('minimal_settings_services'));
    await page.locator('.settings__content [data-name=minimal_kinoapi]').evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
    await input.waitFor();
    assert.equal(await page.locator('.settings-input.pt-unified-input').count(),1);
    assert.equal(await page.locator('.settings-input button.settings-input__links').count(),0,'API key never appears in saved URL controls');
    assert.ok(await hit(input), 'Settings must not intercept the plugin API field');
    await input.fill('test-key');
    await activate(save);
    await input.waitFor({state: 'detached'});
    assert.equal(await page.evaluate(() => Lampa.Storage.get('lampa_view_kinoapi_key')), 'test-key');
    await page.evaluate(() => Lampa.Controller.toggle('content', true));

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
    await add.evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
    await input.waitFor();
    assert.ok(await hit(input));
    await input.fill(url);
    await activate(save);
    await input.waitFor({state: 'detached'});
    assert.equal(await page.evaluate(() => qaPlugin?.url), url);
    await activate(extensionsBack);
    await extensionsBack.waitFor({state: 'detached'});
    assert.deepEqual(errors, []);
    console.log(engine.name(), standalone ? 'Home Screen' : 'Safari', 'URL save, search Back, extension installation and Back passed');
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
