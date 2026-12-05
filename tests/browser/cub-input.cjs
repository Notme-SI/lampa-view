const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium, webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {setup} = require('../fixtures/native-browser.cjs');

const runtime = path.join(__dirname, '../fixtures/lampa-runtime');
const tvAgent = 'Mozilla/5.0 (Linux; Android 12; Google TV) AppleWebKit/537.36 Chrome/157.0.0.0 Safari/537.36';
const windowsAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/153.0.0.0 Safari/537.36';
const origin = 'https://lampa.example.invalid';
const plugin = 'https://fixture.invalid/test.js';
const saved = 'https://saved.fixture.invalid:8090';
const servers = [
  ['torrserver_url', 'Основная ссылка', 'https://primary.fixture.invalid:8090'],
  ['torrserver_url_two', 'Дополнительная ссылка', 'http://secondary.fixture.invalid:8090']
];
const nativeSections = [
  ['server', ['torrserver_login', 'torrserver_password']],
  ['parser', ['jackett_url', 'jackett_key', 'jackett_url_two', 'jackett_key_two'], 'jackett'],
  ['parser', ['prowlarr_url', 'prowlarr_key', 'prowlarr_url_two', 'prowlarr_key_two'], 'prowlarr'],
  ['more', ['device_name']],
  ['player', ['player_nw_path']],
  ['tmdb', ['tmdb_proxy_api', 'tmdb_proxy_image']],
  ['minimal_settings_languages', ['alc_auto_langs']],
  ['minimal_settings_server', ['alc_auto_server']]
];

async function open(browser, tv, theme = 'glass') {
  const test = await setup(browser, tv ? {
    mode: 'tv', viewport: {width: 960, height: 540}, deviceScaleFactor: 2, userAgent: tvAgent
  } : {mode: 'desktop', viewport: {width: 1440, height: 900}, userAgent: windowsAgent}, {
    url: origin,
    app: path.join(runtime, 'current-menu/app.js.gz'),
    css: path.join(runtime, 'current-menu/app.css.gz'),
    plugin: process.env.LAMPA_QA_PLUGIN
  });
  const {page} = test;
  if (tv) await page.addScriptTag({path: path.join(runtime, 'vender/keypad/keypad.js')});
  await page.evaluate(({tv, theme}) => {
    const L = Lampa;
    L.Storage.set('navigation_type', tv ? 'controll' : 'mouse');
    for (const name of ['Platform', 'Params', 'Layer', 'DeviceInput']) L[name].init();
    L.Controller.observe();
    L.Keypad.init();
    L.Keypad.enable();
    Navigator.follow('focus', e => L.Controller.focus(e.elem));
    L.Storage.set('lampa_view_theme', theme);
    L.Storage.set('keyboard_type', tv ? 'lampa' : 'system');
    if (tv) L.Storage.set('keyboard_default_lang', 'en');
    L.Storage.set('agree_installation', true);
    window.lampa_settings.plugins_store = false;
    L.Account.Api.plugins = done => done([]);
    L.Plugins.get = () => [];
    L.Plugins.add = item => { window.qaPlugins.push(item.url); };
    window.qaPlugins = [];
    L.Controller.toggle('settings');
    L.Settings.create('server');
  }, {tv, theme});
  return test;
}

const controller = page => page.evaluate(() => Lampa.Controller.enabled().name);
const get = (page, name) => page.evaluate(name => Lampa.Storage.get(name), name);
const row = (page, name) => page.locator('.settings__content [data-name="' + name + '"]');
const dialog = page => page.locator('.pt-unified-input[role="dialog"]');
const enter = page => page.keyboard.press('Enter');
const focus = locator => locator.evaluate(node => Lampa.Controller.collectionFocus(node, node.parentElement));
const accentPreview = locator => locator.locator('.settings-param__value').evaluate(node => [
  node.textContent, getComputedStyle(node, '::after').backgroundColor
]);
const customColor = page => page.locator('.selectbox--open .selectbox-item').filter({hasText:'Свой цвет'});
const hit = locator => locator.evaluate(node => {
  const {x, y, width, height} = node.getBoundingClientRect();
  return node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
});

const showExtensions = page => page.evaluate(() => {
  Lampa.Controller.toggle('settings');
  Lampa.Controller.toggle('content');
  Lampa.Extensions.show();
});

async function capture(page, name) {
  if (!process.env.LAMPA_QA_OUTPUT) return;
  fs.mkdirSync(process.env.LAMPA_QA_OUTPUT, {recursive: true});
  await page.screenshot({path: path.join(process.env.LAMPA_QA_OUTPUT, name + '.png')});
}

async function desktop(browser, engine, theme) {
  const {page, context, errors} = await open(browser, false, theme);
  try {
    const nativePaste = engine === chromium;
    if (nativePaste) await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin});
    const panel = dialog(page);
    const input = panel.locator('input');
    const cancel = panel.getByRole('button', {name: 'Отменить'});
    const favorites = panel.getByRole('button', {name: 'Избранное'});
    const heights = [];
    let styles;
    await page.mouse.move(1, 1);
    async function click(target) {
      // The host debounces clicks and briefly suppresses them after a keypad event.
      await page.waitForTimeout(230);
      await page.waitForFunction(() => Lampa.DeviceInput.canClick());
      await target.click();
    }
    async function edit(heading, value, links, screenshot) {
      await input.waitFor();
      assert.equal(await panel.getAttribute('aria-label'), heading);
      assert.ok(await hit(input));
      assert.equal(await favorites.count(), links ? 1 : 0);
      await input.focus();
      await input.fill('');
      await input.pressSequentially(value.slice(0, 4));
      if (nativePaste) {
        await input.evaluate(node => {
          window.qaTrustedPaste = null;
          node.addEventListener('paste', e => {window.qaTrustedPaste = e.isTrusted;}, {once: true});
        });
        await page.evaluate(text => navigator.clipboard.writeText(text), value.slice(4));
        await input.press('Control+v');
        assert.equal(await page.evaluate(() => qaTrustedPaste), true);
      } else await page.keyboard.insertText(value.slice(4));
      assert.equal(await input.inputValue(), value);
      if (!screenshot) return;
      await page.mouse.move(1, 1);
      const layout = await panel.evaluate(overlay => {
        const properties = {
          overlay: [overlay, 'backgroundColor', 'backdropFilter'],
          panel: [overlay.querySelector('.settings-input__content'), 'backgroundColor', 'backdropFilter', 'borderColor', 'borderRadius', 'color', 'boxShadow'],
          title: [overlay.querySelector('.settings-input__title'), 'fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight'],
          input: [overlay.querySelector('input'), 'backgroundColor', 'borderColor', 'borderRadius', 'borderTopWidth', 'color', 'fontFamily', 'fontSize', 'boxShadow', 'paddingLeft', 'paddingTop', 'outlineWidth'],
          confirm: [overlay.querySelector('.simple-keyboard-buttons__enter'), 'backgroundColor', 'borderRadius', 'color', 'fontSize'],
          cancel: [overlay.querySelector('.simple-keyboard-buttons__cancel'), 'backgroundColor', 'borderRadius', 'color', 'fontSize']
        };
        const styles = Object.fromEntries(Object.entries(properties).map(([name, [element, ...keys]]) => {
          const style = getComputedStyle(element);
          return [name, Object.fromEntries(keys.map(key => [key, style[key]]))];
        }));
        const {x, y, width, height} = properties.panel[0].getBoundingClientRect();
        const token = (property, name) => {
          const probe = document.createElement('span');
          probe.style.setProperty(property, 'var(' + name + ')');
          overlay.appendChild(probe);
          const result = getComputedStyle(probe).getPropertyValue(property);
          probe.remove();
          return result;
        };
        const theme = document.body.dataset.lampaTheme;
        return {theme, x, y, width, height, styles, viewport: [innerWidth, innerHeight],
          confirmOffset: properties.confirm[0].getBoundingClientRect().x - properties.input[0].getBoundingClientRect().x,
          tokens: {panel: token('background-color', theme==='glass'?'--pt-dialog-panel':'--pt-overlay-panel'), control: token('background-color', '--pt-overlay-control'),
            ink: token('color', '--pt-overlay-ink'), accent: token('background-color', '--pt-accent'), accentInk: token('color', '--pt-accent-ink')}};
      });
      assert.equal(layout.theme, theme);
      if (nativePaste) assert.deepEqual(layout.viewport, [1440, 900]);
      assert.ok(layout.height < 250 && layout.width < 720);
      assert.ok(Math.abs(layout.x + layout.width / 2 - layout.viewport[0] / 2) < 1);
      assert.ok(Math.abs(layout.y + layout.height / 2 - layout.viewport[1] / 2) < 1);
      assert.equal(layout.styles.panel.backgroundColor, layout.tokens.panel);
      assert.equal(layout.styles.input.backgroundColor, layout.tokens.control);
      assert.equal(layout.styles.input.borderTopWidth, '1px');
      assert.ok(parseFloat(layout.styles.input.paddingLeft)>=16 && parseFloat(layout.styles.input.paddingTop)>=8);
      assert.ok(parseFloat(layout.styles.input.borderRadius)>=16);
      assert.equal(layout.styles.input.outlineWidth,'2px');
      assert.equal(layout.styles.input.boxShadow,'none');
      assert.equal(layout.styles.confirm.backgroundColor, layout.tokens.accent);
      assert.equal(layout.styles.confirm.color, layout.tokens.accentInk);
      assert.equal(layout.styles.cancel.color, layout.tokens.ink);
      assert.equal(layout.styles.cancel.backgroundColor, layout.tokens.control);
      assert.ok(Math.abs(layout.confirmOffset) < 1, 'The action buttons start on the left as in the native free input');
      assert.equal(layout.styles.overlay.backgroundColor, 'rgba(0, 0, 0, 0.6)');
      assert.equal(layout.styles.overlay.backdropFilter, 'none');
      if (theme === 'glass') assert.match(layout.styles.panel.backdropFilter, /^blur\(/);
      else assert.equal(layout.styles.panel.backdropFilter, 'none');
      const signature = {viewport: layout.viewport, width: layout.width, ...layout.styles};
      if (!styles) styles = signature;
      else assert.deepEqual(signature, styles, 'Every entry uses the same themed material and controls');
      heights.push(layout.height);
      if (nativePaste && theme === 'glass') await capture(page, screenshot);
    }

    for (const [name, title, value] of servers) {
      const target = row(page, name);
      await click(target);
      await edit(title, value, true, name === 'torrserver_url' ? '02-torrserver-primary' : '03-torrserver-secondary');
      await enter(page);
      await panel.waitFor({state: 'detached'});
      assert.equal(await get(page, name), value);
      assert.equal(await controller(page), 'settings_component');
      await click(target);
      await input.fill('discard-this-url');
      await cancel.click();
      await panel.waitFor({state: 'detached'});
      assert.equal(await get(page, name), value);
    }

    await page.evaluate(() => Lampa.Settings.create('minimal_settings_services'));
    await click(row(page, 'minimal_kinoapi'));
    await edit('KinoAPI · Ключ API', 'test-desktop-key', false, '04-kinoapi');
    await panel.getByRole('button', {name: 'Готово'}).click();
    await panel.waitFor({state: 'detached'});
    assert.equal(await get(page, 'lampa_view_kinoapi_key'), 'test-desktop-key');
    await click(row(page, 'minimal_trakt_client_id'));
    await edit('Trakt · Client ID', 'test-public-client-id', false, '05-trakt');
    await enter(page);
    await panel.waitFor({state: 'detached'});
    assert.equal(await get(page, 'minimal_trakt_client_id'), 'test-public-client-id');

    await showExtensions(page);
    const add = page.locator('.extensions__block-add');
    await add.waitFor();
    assert.equal((await add.textContent()).trim(), 'Добавить плагин');
    const extensionController = await controller(page);
    await click(add);
    await edit('Введите адрес плагина', plugin, false, '01-plugin');
    await page.keyboard.press('Escape');
    await panel.waitFor({state: 'detached'});
    assert.deepEqual(await page.evaluate(() => qaPlugins), []);
    assert.equal(await controller(page), extensionController);
    await click(add);
    await edit('Введите адрес плагина', plugin, false);
    await enter(page);
    await panel.waitFor({state: 'detached'});
    assert.deepEqual(await page.evaluate(() => qaPlugins), [plugin]);
    assert.equal(await controller(page), extensionController);
    assert.equal(heights[0], heights[1]);
    assert.equal(heights[2], heights[3]);
    assert.equal(heights[3], heights[4]);
    assert.ok(heights[0] > heights[2], 'Only Favorites adds a row');
    assert.deepEqual(errors, []);
    console.log(engine.name(), theme, 'Windows desktop: native rows, legacy styling, compact geometry, five confirmations, typing, ' + (nativePaste ? 'trusted Ctrl+V' : 'text insertion') + ', cancel and return passed', JSON.stringify({width: styles.width, heights}));
  } finally {
    await context.close();
  }
}

async function nativeRows(browser, engine) {
  const {page, context, errors} = await open(browser, false);
  try {
    const panel = dialog(page);
    const input = panel.locator('input');
    const cancel = panel.getByRole('button', {name: 'Отменить'});
    const tested = [];
    await page.evaluate(() => {
      Lampa.Storage.set('torrserver_auth', true);
      Lampa.Storage.set('parser_use', true);
      Lampa.Storage.set('proxy_tmdb', true);
    });
    for (const [section, names, parser] of nativeSections) {
      await page.evaluate(({section, parser}) => {
        if (parser) Lampa.Storage.set('parser_torrent_type', parser);
        Lampa.Storage.set('platform', section === 'player' ? 'nw' : 'browser');
        Lampa.Settings.create(section);
      }, {section, parser});
      for (const name of names) {
        const target = row(page, name);
        await target.waitFor({state:'attached'});
        const title = (await target.locator('.settings-param__name').textContent()).trim();
        const openEditor = () => target.evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
        const visible = await target.isVisible();
        await openEditor();
        await input.waitFor();
        const password = name === 'torrserver_password';
        const value = /(?:url|proxy|alc_auto_server)/.test(name) ? 'https://' + name.replaceAll('_', '-') + '.fixture.invalid' : 'test-' + name;
        assert.equal(await panel.getAttribute('aria-label'), title);
        assert.equal(await input.getAttribute('type'), password ? 'password' : 'text');
        assert.equal(await panel.getByRole('button', {name:'Избранное'}).count(), password ? 0 : 1);
        await input.fill(value);
        if (password) {
          assert.ok(!(await panel.locator('.settings-input__input').textContent()).includes(value));
          if (engine === chromium) await capture(page, '06-torrserver-password');
        }
        await enter(page);
        await panel.waitFor({state:'detached'});
        assert.equal(await get(page, name), value);
        assert.equal(await controller(page), 'settings_component');
        await openEditor();
        await input.fill('discarded-draft');
        await cancel.click();
        await panel.waitFor({state:'detached'});
        assert.equal(await get(page, name), value);
        tested.push({name, visible});
      }
    }
    await page.evaluate(() => {
      Lampa.Storage.set('lampa_view_theme', 'minimal');
      Lampa.Settings.create('minimal_settings_appearance');
    });
    const accent = row(page, 'lampa_view_dark_accent');
    assert.deepEqual(await accentPreview(accent), ['Бежевый · #D8C39A', 'rgb(216, 195, 154)']);
    await accent.evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
    await customColor(page).evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
    assert.equal(await input.inputValue(), '#D8C39A');
    await input.fill('#AbcDeF');
    assert.deepEqual(await accentPreview(accent), ['Бежевый · #D8C39A', 'rgb(216, 195, 154)']);
    await enter(page);
    await panel.waitFor({state:'detached'});
    assert.equal(await get(page, 'lampa_view_dark_accent'), '#abcdef');
    assert.deepEqual(await accentPreview(accent), ['#ABCDEF', 'rgb(171, 205, 239)']);
    await accent.evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
    await customColor(page).evaluate(node => Lampa.Utils.trigger(node, 'hover:enter'));
    assert.equal(await input.inputValue(), '#ABCDEF');
    await input.fill('#fedcba');
    await cancel.click();
    await panel.waitFor({state:'detached'});
    assert.equal(await get(page, 'lampa_view_dark_accent'), '#abcdef');
    await page.evaluate(() => Lampa.Settings.create('minimal_settings_appearance'));
    assert.deepEqual(await accentPreview(accent), ['#ABCDEF', 'rgb(171, 205, 239)']);
    await page.evaluate(() => Lampa.Storage.set('lampa_view_dark_accent', '#AbCdEf'));
    assert.deepEqual(await accentPreview(accent), ['#ABCDEF', 'rgb(171, 205, 239)']);
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'native text settings, masks, confirm and cancel passed', JSON.stringify(tested));
  } finally {
    await context.close();
  }
}

async function tv(browser, engine) {
  const {page, context, errors} = await open(browser, true);
  try {
    const panel = dialog(page);
    const done = panel.getByRole('button', {name: 'Готово'});
    const cancel = panel.getByRole('button', {name: 'Отменить'});
    const favorites = panel.getByRole('button', {name: 'Избранное'});
    const key = name => panel.locator('[data-skbtn="' + name + '"]');
    const display = panel.locator('.settings-input__input');
    const press = key => page.keyboard.press(key);
    const ok = () => enter(page);
    async function pressKeyboardKey(name) {
      await focus(key(name));
      // The on-screen keyboard applies its own 100 ms repeat guard.
      await page.waitForTimeout(120);
      await ok();
    }

    async function openRow(target) {
      await focus(target);
      await ok();
      await key('1').waitFor();
      assert.ok(await hit(done) && await hit(cancel));
    }

    await page.evaluate(saved => Lampa.Storage.set('setting_member', [saved]), saved);
    for (const [name, title] of servers) {
      await openRow(row(page, name));
      assert.equal(await panel.getAttribute('aria-label'), title);
      await focus(done);
      await press('ArrowDown');
      assert.ok(await favorites.evaluate(node => node.classList.contains('focus')));
      await ok();
      const option = page.locator('.selectbox-item').filter({hasText: saved});
      await option.waitFor();
      assert.ok(await hit(option));
      await press('ArrowDown');
      assert.ok(await option.evaluate(node => node.classList.contains('focus')));
      await ok();
      await page.waitForFunction(() => !Lampa.Select.opened());
      assert.equal(await display.textContent(), saved);
      assert.notEqual(await get(page, name), saved);
      if (engine === chromium && name === 'torrserver_url') await capture(page, 'tv-torrserver');
      await focus(cancel);
      await press('ArrowLeft');
      assert.ok(await done.evaluate(node => node.classList.contains('focus')));
      await ok();
      await panel.waitFor({state: 'detached'});
      assert.equal(await get(page, name), saved);
      assert.equal(await controller(page), 'settings_component');
    }

    await page.evaluate(() => Lampa.Settings.create('minimal_settings_services'));
    await openRow(row(page, 'minimal_kinoapi'));
    assert.equal(await favorites.count(), 0);
    await pressKeyboardKey('{SIM}');
    await key('{ABC}').waitFor();
    await press('ArrowRight');
    assert.ok(await key('1').evaluate(node => node.classList.contains('focus')));
    await page.waitForTimeout(120);
    await ok();
    assert.equal(await display.textContent(), '1');
    await pressKeyboardKey('{ABC}');
    await pressKeyboardKey('t');
    assert.equal(await display.textContent(), '1t');
    await focus(cancel);
    await press('ArrowLeft');
    assert.ok(await done.evaluate(node => node.classList.contains('focus')));
    await ok();
    await panel.waitFor({state: 'detached'});
    assert.equal(await get(page, 'lampa_view_kinoapi_key'), '1t');

    await page.evaluate(() => {
      Lampa.Storage.set('lampa_view_theme', 'minimal');
      Lampa.Settings.create('minimal_settings_appearance');
    });
    const accent = row(page, 'lampa_view_dark_accent');
    assert.deepEqual(await accentPreview(accent), ['Бежевый · #D8C39A', 'rgb(216, 195, 154)']);
    async function openAccent(){
      await focus(accent);
      await ok();
      await customColor(page).waitFor();
      await focus(customColor(page));
      await ok();
      await panel.waitFor();
    }
    await openAccent();
    assert.equal(await display.textContent(), '#D8C39A');
    for (const char of (await display.textContent()).trim()) await pressKeyboardKey('{BKSP}');
    for (const char of '#ACE') await pressKeyboardKey(char);
    assert.deepEqual(await accentPreview(accent), ['Бежевый · #D8C39A', 'rgb(216, 195, 154)']);
    await focus(done);
    await ok();
    await panel.waitFor({state:'detached'});
    assert.equal(await get(page, 'lampa_view_dark_accent'), '#aaccee');
    assert.deepEqual(await accentPreview(accent), ['#AACCEE', 'rgb(170, 204, 238)']);
    await openAccent();
    assert.equal(await display.textContent(), '#AACCEE');
    await pressKeyboardKey('{BKSP}');
    await focus(cancel);
    await ok();
    await panel.waitFor({state:'detached'});
    await page.evaluate(() => Lampa.Settings.create('minimal_settings_appearance'));
    assert.deepEqual(await accentPreview(accent), ['#AACCEE', 'rgb(170, 204, 238)']);
    await page.evaluate(() => Lampa.Storage.set('lampa_view_dark_accent', '#AaCcEe'));
    assert.deepEqual(await accentPreview(accent), ['#AACCEE', 'rgb(170, 204, 238)']);

    await showExtensions(page);
    const add = page.locator('.extensions__block-add');
    await add.waitFor();
    const extensionController = await controller(page);
    await openRow(add);
    assert.equal(await panel.getAttribute('aria-label'), 'Введите адрес плагина');
    await pressKeyboardKey('1');
    assert.equal(await display.textContent(), '1');
    await press('Escape');
    await panel.waitFor({state: 'detached'});
    assert.deepEqual(await page.evaluate(() => qaPlugins), []);
    assert.equal(await controller(page), extensionController);
    await openRow(add);
    for (const name of ['https://', ...'tv.invalid']) await pressKeyboardKey(name);
    assert.equal(await display.textContent(), 'https://tv.invalid');
    await focus(done);
    await ok();
    await panel.waitFor({state: 'detached'});
    assert.deepEqual(await page.evaluate(() => qaPlugins), ['https://tv.invalid']);
    assert.equal(await controller(page), extensionController);
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'Google TV emulation: native keyboard, layout switch, arrows, OK, Back and both Favorites passed');
  } finally {
    await context.close();
  }
}

(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      for (const theme of ['glass', 'minimal']) await desktop(browser, engine, theme);
      await nativeRows(browser, engine);
      await tv(browser, engine);
    } finally {
      await browser.close();
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
