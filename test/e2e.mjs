// Proves the File menu in a real browser, against the built editor in build/.
//   node test/e2e.mjs [chromium|firefox|path to a Chromium browser]
// SHOTS=folder keeps pictures; KEEP=folder keeps the saved projects; PROJECTS=a.sb3,b.sb3 also opens those files.
// ONLINE=1 also asks the Text to Speech and Translate services for a word.
import {createServer} from 'node:http';
import {mkdtempSync, readFileSync, writeFileSync, mkdirSync, copyFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname, join, normalize} from 'node:path';
import {deflateSync, crc32} from 'node:zlib';
import {chromium, firefox} from 'playwright';

const ROOT = new URL('../', import.meta.url).pathname;
const which = process.argv[2] || 'chromium';
const SHOTS = process.env.SHOTS;
const work = mkdtempSync(join(tmpdir(), 'editor-e2e-'));
let failed = 0;
const check = (name, ok, detail = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === '' ? '' : ` -- ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
};

// The same headers as the real server.
const template = readFileSync(`${ROOT}deploy/nginx.conf.template`, 'utf8').replaceAll('${ACADEMY_HOST}', "'self'");
const headers = Object.fromEntries([...template.matchAll(/add_header (\S+) "?([^"\n]*?)"? always;/g)].map(m => [m[1], m[2]]));
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.wav': 'audio/wav'};
const server = createServer(async (req, res) => {
    const path = normalize(new URL(req.url, 'http://x').pathname);
    try {
        const body = await readFile(join(ROOT, 'build', path === '/' ? 'index.html' : path));
        res.writeHead(200, {...headers, 'Content-Type': TYPES[extname(path)] || (path === '/' ? 'text/html' : 'application/octet-stream')}).end(body);
    } catch {
        res.writeHead(404).end();
    }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const URL_ = `http://127.0.0.1:${server.address().port}/`;

// A 40 x 40 orange PNG and a half-second tone, made here so nothing has to be shipped.
const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
};
const head = Buffer.from([0, 0, 0, 40, 0, 0, 0, 40, 8, 2, 0, 0, 0]);
const pixels = Buffer.concat(Array.from({length: 40}, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(120, Buffer.from([242, 107, 58]))])));
writeFileSync(join(work, 'my-costume.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]));
const wav = Buffer.alloc(44 + 22050);
wav.write('RIFF'); wav.writeUInt32LE(36 + 22050, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(22050, 24); wav.writeUInt32LE(44100, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(22050, 40);
for (let i = 0; i < 11025; i++) wav.writeInt16LE(Math.round(8000 * Math.sin(i / 8)), 44 + (i * 2));
writeFileSync(join(work, 'my-sound.wav'), wav);
writeFileSync(join(work, 'holiday.sb3'), 'This is not a project.');
writeFileSync(join(work, 'picture.sb3'), readFileSync(join(work, 'my-costume.png')));

const FAKES = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
const browser = which === 'firefox' ?
    await firefox.launch({firefoxUserPrefs: {'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true}}) :
    await chromium.launch({
        executablePath: which === 'chromium' ? process.env.CHROME_PATH : which,
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', ...FAKES]
    });
console.log(`${which} ${browser.version()}`);
const context = await browser.newContext({viewport: {width: 1280, height: 800}, acceptDownloads: true});
const outside = [];
const errors = [];
context.on('request', r => {
    if (!r.url().startsWith(URL_) && !/^(data|blob|edge|chrome):/.test(r.url())) outside.push(r.url());
});
const open = async (url = URL_) => {
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(url);
    await page.waitForFunction(() => window.ReduxStore && window.vm && window.vm.runtime.targets.length > 1 &&
        /SHOWING/.test(window.ReduxStore.getState().scratchGui.projectState.loadingState));
    await page.waitForTimeout(600);
    return page;
};
const changed = page => page.evaluate(() => window.ReduxStore.getState().scratchGui.projectChanged);
const title = page => page.evaluate(() => window.ReduxStore.getState().scratchGui.projectTitle);
const shot = async (page, name) => {
    if (!SHOTS) return;
    mkdirSync(SHOTS, {recursive: true});
    await page.screenshot({path: join(SHOTS, `${name}.png`)});
};
const menu = async (page, item) => {
    await page.getByRole('button', {name: 'File', exact: true}).click();
    await page.getByRole('menuitem', {name: item}).click();
};
const save = async (page, how) => {
    const [download] = await Promise.all([page.waitForEvent('download'), how()]);
    const path = join(work, `saved-${Date.now()}.sb3`);
    await download.saveAs(path);
    return {name: download.suggestedFilename(), path};
};
const pick = async (page, path) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), menu(page, 'Load from your computer')]);
    await chooser.setFiles(path);
};
const load = async (page, path) => {
    await pick(page, path);
    // So a file with the same name as before is noticed too.
    await page.evaluate(() => window.ReduxStore.dispatch({type: 'projectTitle/SET_PROJECT_TITLE', title: ''}));
    await page.getByRole('button', {name: 'Load project'}).click();
    // It ends with the new title or with an error.
    const stem = path.split('/').pop().replace(/\.sb[23]?$/, '');
    await page.waitForFunction(t => document.querySelector('dialog') || window.ReduxStore.getState().scratchGui.projectTitle === t, stem);
    await page.waitForTimeout(100);
};
/** Everything that has to survive. */
const summary = page => page.evaluate(() => window.vm.runtime.targets.filter(t => t.isOriginal).map(t => ({
    name: t.getName(),
    costumes: t.sprite.costumes.map(c => [c.name, c.assetId, c.size]),
    sounds: t.sprite.sounds.map(s => [s.name, s.assetId, s.sampleCount]),
    variables: Object.values(t.variables).map(v => [v.name, v.type]),
    blocks: Object.values(t.blocks._blocks).map(b => b.opcode).sort()
})));
const result = page => page.evaluate(() => {
    const [stage] = window.vm.runtime.targets;
    const get = name => Object.values(stage.variables).find(v => v.name === name);
    return {score: Number(get('score').value), list: get('things').value.map(String)};
});

try {
    const page = await open();
    check('File menu shows', await page.getByRole('button', {name: 'File', exact: true}).isVisible());
    check('a fresh project has no unsaved changes', !await changed(page));
    const none = await save(page, () => menu(page, 'Save to your computer'));
    check('no title gives project.sb3', none.name === 'project.sb3', none.name);

    // Build the project: a second sprite, uploads through the real file inputs, a variable, a list and scripts.
    await page.evaluate(async () => {
        await window.vm.duplicateSprite(window.vm.editingTarget.id);
    });
    await page.getByRole('tab', {name: 'Costumes'}).click();
    await page.locator('input[type=file][accept*=".png"]').first().setInputFiles(join(work, 'my-costume.png'));
    await page.waitForFunction(() => window.vm.editingTarget.sprite.costumes.some(c => c.name === 'my-costume'));
    await page.getByRole('tab', {name: 'Sounds'}).click();
    await page.locator('input[type=file][accept*=".wav"]').first().setInputFiles(join(work, 'my-sound.wav'));
    await page.waitForFunction(() => window.vm.editingTarget.sprite.sounds.some(s => s.name === 'my-sound'));
    await page.getByRole('tab', {name: 'Code'}).click();
    await page.waitForTimeout(500);
    await page.evaluate(() => {
        const B = window.ScratchBlocks;
        const ws = B.getMainWorkspace();
        const score = ws.createVariable('score', '', null, false, false).getId();
        const things = ws.createVariable('things', 'list', null, false, false).getId();
        const number = n => `<shadow type="math_number"><field name="NUM">${n}</field></shadow>`;
        B.Xml.domToWorkspace(B.Xml.textToDom(`<xml><block type="event_whenflagclicked" x="60" y="40"><next>
            <block type="data_setvariableto"><field name="VARIABLE" id="${score}" variabletype="">score</field><value name="VALUE"><shadow type="text"><field name="TEXT">0</field></shadow></value><next>
            <block type="data_deletealloflist"><field name="LIST" id="${things}" variabletype="list">things</field><next>
            <block type="control_repeat"><value name="TIMES"><shadow type="math_whole_number"><field name="NUM">5</field></shadow></value><statement name="SUBSTACK">
                <block type="data_changevariableby"><field name="VARIABLE" id="${score}" variabletype="">score</field><value name="VALUE">${number(2)}</value><next>
                <block type="data_addtolist"><field name="LIST" id="${things}" variabletype="list">things</field><value name="ITEM"><shadow type="text"><field name="TEXT">star</field></shadow></value></block></next></block>
            </statement></block></next></block></next></block></next></block>
            <block type="event_whenkeypressed" x="60" y="420"><field name="KEY_OPTION">s</field><next><block type="motion_movesteps"><value name="STEPS">${number(10)}</value></block></next></block></xml>`), ws);
    });
    await page.waitForTimeout(500);
    check('edits count as unsaved changes', await changed(page));
    await page.evaluate(() => window.vm.greenFlag());
    await page.waitForTimeout(1500);
    const ran = await result(page);
    check('the project runs before saving', ran.score === 10 && ran.list.length === 5, ran);
    const before = await summary(page);
    check('the project has everything in it', before.length === 3 && JSON.stringify(before).includes('my-costume') && JSON.stringify(before).includes('my-sound'));

    // The shortcut, while the title is still being typed.
    await page.locator('input.academy-title').fill('Space: Dodge');
    await page.getByRole('button', {name: 'File', exact: true}).click();
    await shot(page, 'menu');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    check('Escape closes the menu', await page.locator('.academy-file-menu').count() === 0);
    await page.locator('input.academy-title').fill('Space Dodge');
    const x = await page.evaluate(() => window.vm.editingTarget.x);
    const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
    const saved = await save(page, () => page.keyboard.press(mac ? 'Meta+s' : 'Control+s'));
    check('the shortcut saves under the title', saved.name === 'Space Dodge.sb3', saved.name);
    check('scripts do not see the shortcut', await page.evaluate(() => window.vm.editingTarget.x) === x);
    check('saving clears the unsaved changes', !await changed(page));
    if (process.env.KEEP) copyFileSync(saved.path, join(process.env.KEEP, 'Space Dodge.sb3'));

    // Leaving the page.
    let asked = 0;
    page.on('dialog', d => {
        asked++;
        d.accept().catch(() => {});
    });
    await page.reload();
    check('no warning when everything is saved', asked === 0);
    await page.waitForFunction(() => window.vm && window.vm.runtime.targets.length > 1);
    await page.waitForTimeout(1500);

    const named = join(work, 'Space Dodge.sb3');
    copyFileSync(saved.path, named);
    await pick(page, named);
    check('loading asks first', /unsaved changes will be lost/.test(await page.locator('dialog').innerText()));
    await shot(page, 'confirm');
    await page.getByRole('button', {name: 'Cancel'}).click();
    check('Cancel keeps the project', (await summary(page)).length === 2);
    await load(page, named);
    const after = await summary(page);
    check('everything is there after loading', JSON.stringify(after) === JSON.stringify(before), after);
    check('the file name becomes the title', await title(page) === 'Space Dodge', await title(page));
    check('a loaded project has no unsaved changes', !await changed(page));
    await page.evaluate(() => window.vm.greenFlag());
    await page.waitForTimeout(1500);
    const again = await result(page);
    check('the loaded project runs', again.score === 10 && again.list.length === 5, again);
    await shot(page, 'loaded');

    // Files that aren't projects, and projects this editor can't open.
    for (const file of ['holiday.sb3', 'picture.sb3']) {
        await load(page, join(work, file));
        const text = await page.locator('dialog').innerText();
        check(`${file} shows an error`, /could not be loaded/.test(text) && /isn’t a Scratch project/.test(text), text);
        if (file === 'holiday.sb3') await shot(page, 'error');
        await page.getByRole('button', {name: 'OK'}).click();
        check('the project is still there', JSON.stringify(await summary(page)) === JSON.stringify(before));
    }
    const odd = await page.evaluate(async () => {
        const json = JSON.parse(window.vm.toJSON());
        json.extensions = ['notathing'];
        json.targets[1].blocks = {a: {opcode: 'notathing_go', next: null, parent: null, inputs: {}, fields: {}, shadow: false, topLevel: true, x: 0, y: 0}};
        return JSON.stringify(json);
    });
    writeFileSync(join(work, 'odd.sb3'), odd);
    await load(page, join(work, 'odd.sb3'));
    check('an unknown extension is named', /doesn’t have: notathing/.test(await page.locator('dialog').innerText()), await page.locator('dialog').innerText());
    await page.getByRole('button', {name: 'OK'}).click();
    check('the project is put back after a half-finished load', JSON.stringify(await summary(page)) === JSON.stringify(before));
    await page.evaluate(() => window.vm.greenFlag());
    await page.waitForTimeout(1200);
    check('and it still runs', (await result(page)).score === 10);

    // Extensions.
    await page.getByRole('button', {name: 'Add Extension'}).click();
    await page.waitForTimeout(800);
    await shot(page, 'extensions');
    const names = await page.locator('[class*="library-item_library-item-name"]').allInnerTexts();
    check('all of Scratch’s extensions are offered', names.length === 12, names);
    await page.keyboard.press('Escape');
    const ids = ['videoSensing', 'faceSensing', 'text2speech', 'translate', 'makeymakey', 'microbit', 'ev3', 'boost', 'wedo2', 'gdxfor', 'pen', 'music'];
    const loaded = await page.evaluate(async list => {
        const out = [];
        for (const id of list) {
            try {
                await window.vm.extensionManager.loadExtensionURL(id === 'faceSensing' ? 'https://extensions.turbowarp.org/lab/face-sensing.js' : id);
                if (window.vm.extensionManager.isExtensionLoaded(id)) out.push(id);
            } catch (e) {
                out.push(`${id}: ${e}`);
            }
        }
        return out;
    }, ids);
    check('every extension loads', loaded.join() === ids.join(), loaded);
    await page.waitForTimeout(1500);
    await shot(page, 'blocks');
    check('other extension addresses are refused', await page.evaluate(() => window.vm.extensionManager.loadExtensionURL('https://example.com/x.js').then(() => false, () => true)));

    // Blocks from extensions survive a file as well.
    await page.evaluate(() => {
        const B = window.ScratchBlocks;
        const text = '<shadow type="text"><field name="TEXT">hello</field></shadow>';
        B.Xml.domToWorkspace(B.Xml.textToDom(`<xml><block type="text2speech_speakAndWait" x="400" y="40"><value name="WORDS">${text}</value><next><block type="pen_clear"></block></next></block>
            <block type="faceSensing_whenFaceDetected" x="400" y="240"></block></xml>`), B.getMainWorkspace());
    });
    await page.waitForTimeout(400);
    const opcodes = async () => (await summary(page)).flatMap(t => t.blocks).join();
    const mixed = await opcodes();
    check('extension blocks are placed', /faceSensing_whenFaceDetected/.test(mixed) && /pen_clear/.test(mixed), mixed);
    const extended = await save(page, () => menu(page, 'Save to your computer'));
    if (process.env.KEEP) copyFileSync(extended.path, join(process.env.KEEP, 'Extensions.sb3'));
    const third = await open();
    await load(third, extended.path);
    check('a project with extensions loads', (await summary(third)).flatMap(t => t.blocks).join() === mixed, await third.locator('dialog').allInnerTexts());
    if (process.env.ONLINE) {
        const online = await third.evaluate(async () => {
            const [tts, translate] = await Promise.all([
                fetch('https://trampoline.turbowarp.org/tts/synth?locale=en-US&gender=female&text=hello'),
                fetch('https://trampoline.turbowarp.org/translate/translate?language=es&text=hello')
            ]);
            return [tts.status, translate.status, (await translate.json()).result];
        }).catch(String);
        check('the online services answer', online[0] === 200 && online[2] === 'hola', online);
    }
    for (const file of (process.env.PROJECTS || '').split(',').filter(Boolean)) {
        const other = await open();
        await load(other, file);
        const found = await summary(other);
        check(`${file.split('/').pop()} loads`, found.length > 1 && await other.locator('dialog').count() === 0, await other.locator('dialog').allInnerTexts());
        await other.evaluate(() => window.vm.greenFlag());
        await other.waitForTimeout(2500);
        check('the blocks keep their room', await other.evaluate(() => document.querySelector('[class*="gui_stage-and-target-wrapper"]').offsetWidth < innerWidth * 0.45));
        await shot(other, `project-${file.split('/').pop()}`);
        await other.close();
    }

    // The warning, then the backup. The clock is moved on instead of waiting a minute.
    const second = await open();
    let warned = 0;
    second.on('dialog', d => {
        warned++;
        d.accept().catch(() => {});
    });
    await second.mouse.click(400, 300);
    await second.clock.install();
    await second.reload();
    check('no warning on a fresh project', warned === 0);
    await second.clock.resume();
    await second.waitForFunction(() => window.vm && window.vm.runtime.targets.length > 1);
    await second.waitForTimeout(1500);
    await second.locator('input.academy-title').fill('Lost Work');
    await second.locator('input.academy-title').press('Enter');
    await second.mouse.click(400, 300);
    await second.evaluate(() => window.vm.renameSprite(window.vm.editingTarget.id, 'Rescued'));
    await second.clock.fastForward(61000);
    await second.waitForFunction(() => localStorage.getItem('tinycodecamp:unsaved-backup') === '1', null, {timeout: 10000});
    await second.waitForTimeout(500);
    await second.reload();
    check('leaving with unsaved changes warns', warned === 1, warned);
    await second.getByRole('button', {name: 'Restore last session'}).waitFor({timeout: 10000});
    check('Enter would restore, not throw away', await second.evaluate(() => document.activeElement.innerText) === 'Restore last session');
    await shot(second, 'restore');
    await second.getByRole('button', {name: 'Restore last session'}).click();
    await second.waitForFunction(() => window.vm.runtime.targets.some(t => t.getName() === 'Rescued'));
    await second.waitForTimeout(1000);
    check('the last session comes back', await title(second) === 'Lost Work' && await changed(second), [await title(second), await changed(second)]);
    await save(second, () => menu(second, 'Save to your computer'));
    await second.reload();
    await second.waitForFunction(() => window.vm && window.vm.runtime.targets.length > 1);
    await second.waitForTimeout(1500);
    check('no offer once it is saved', await second.locator('dialog').count() === 0);

    // Saving works without any browser storage at all.
    const bare = await context.newPage();
    await bare.addInitScript(() => {
        Object.defineProperty(window, 'indexedDB', {get: () => undefined});
        Object.defineProperty(window, 'localStorage', {get: () => {
            throw new Error('blocked');
        }});
    });
    await bare.goto(URL_);
    await bare.waitForFunction(() => window.vm && window.vm.runtime.targets.length > 1);
    await bare.waitForTimeout(1000);
    check('saving works when browser storage is blocked', (await save(bare, () => menu(bare, 'Save to your computer'))).name === 'project.sb3');

    const phone = await browser.newContext({viewport: {width: 390, height: 780}});
    const small = await phone.newPage();
    await small.goto(URL_);
    await small.waitForFunction(() => window.vm && window.vm.runtime.targets.length > 1);
    await small.waitForTimeout(1200);
    await small.getByRole('button', {name: 'File', exact: true}).click();
    check('the menu fits a phone', await small.evaluate(() => document.querySelector('.academy-file-menu').getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth));
    await shot(small, 'phone');

    const uninvited = outside.filter(u => !process.env.ONLINE || !u.startsWith('https://trampoline.turbowarp.org/'));
    check('nothing was requested from outside', uninvited.length === 0, uninvited.slice(0, 5));
    check('no script errors', errors.length === 0, errors.slice(0, 5));
} catch (e) {
    check('the test ran to the end', false, String(e.stack).slice(0, 900));
    const [last] = context.pages().slice(-1);
    if (last) await shot(last, 'failed').catch(() => {});
}
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exitCode = failed ? 1 : 0;
