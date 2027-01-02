// Playwright + Chromium. No real master, network, storage or artwork required.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function run() {
  const root = path.resolve(__dirname,'..');
  const browser = await chromium.launch();
  const errors = [];
  try {
    async function open(fallback = false) {
      const page = await browser.newPage({viewport:{width:1280,height:720}});
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => {
        const name = new URL(route.request().url()).pathname.slice(1);
        if (!/^(players\.html|players\.css|players-view\.js|players-flames\.js|tv-link\.js)$/.test(name)) {
          return route.abort();
        }
        return route.fulfill({path:path.join(root,name)});
      });
      await page.addInitScript(disable => {
        if (disable) {
          HTMLCanvasElement.prototype.getContext = () => null;
          return;
        }
        // Read a strip of actual pixels before WebGL discards the frame.
        const proto = WebGLRenderingContext.prototype, draw = proto.drawArrays;
        window.framesDrawn = 0;
        window.probes = [];
        proto.drawArrays = function(...args) {
          draw.apply(this,args);
          framesDrawn++;
          if (probes.length >= 5 || this.canvas.width < 400) return;
          const rgba = new Uint8Array(4*220);
          this.readPixels(0, Math.floor(this.canvas.height/2),220,1,this.RGBA,this.UNSIGNED_BYTE,rgba);
          probes.push(Array.from(rgba));
        };
      },fallback);
      await page.goto('http://localhost:47391/players.html');
      await page.evaluate(() => {
        const channel = new BroadcastChannel('dnd_player_display_v1');
        let revision = 0;
        window.sendTurn = currentId => channel.postMessage({
          currentId, sourceId:'test', revision:++revision, version:1, round:1, sentAt:Date.now(),
          participants:[{id:'a',initiative:18,name:'Астра'},{id:'b',initiative:7,name:'Борей'}]
        });
        sendTurn('a');
      });
      await page.waitForSelector('.turn-flames');
      return page;
    }

    const tv = await open();
    await tv.waitForFunction(() => probes.length === 5);
    const samples = await tv.evaluate(() => {
      window.firstCanvas = document.querySelector('.turn-flames canvas');
      return probes;
    });
    assert(samples.some(p => p[4*76+3]>16),'Fire does not extend beyond the old rim');
    assert(samples.every(p => p[4*160+3]===0),'Portrait centre covered');
    assert.notDeepEqual(samples[0],samples.at(-1),'No animated pixels');
    await tv.locator('#following').click();
    await tv.waitForSelector('.turn-flames',{state:'detached'});
    await tv.locator('#follow').click();
    await tv.waitForSelector('.turn-flames canvas');
    await tv.evaluate(() => sendTurn('b'));
    await tv.waitForFunction(() => document.querySelector('.public-card.active:not(.deck-exit) h2')?.textContent==='Борей');
    assert.equal(await tv.locator('.turn-flames canvas').count(),1);
    assert(await tv.evaluate(() => firstCanvas===document.querySelector('.turn-flames canvas')));
    assert.equal(await tv.locator('.deck-exit .turn-flames').count(),0);
    const drawCount = () => tv.evaluate(() => framesDrawn);
    await tv.evaluate(() => {
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const hidden = await drawCount();
    await tv.waitForTimeout(200);
    assert.equal(await drawCount(),hidden,'Hidden TV still drawing');
    await tv.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await tv.waitForFunction(n => framesDrawn>n,hidden);

    const canRestore = await tv.evaluate(() => {
      window.loss = firstCanvas.getContext('webgl').getExtension('WEBGL_lose_context');
      loss?.loseContext();
      return !!loss;
    });
    if (canRestore) {
      await tv.waitForSelector('.turn-flames:empty');
      await tv.evaluate(() => loss.restoreContext());
      await tv.waitForSelector('.turn-flames canvas');
      await tv.waitForFunction(n => framesDrawn>n,await drawCount());
    }
    await tv.emulateMedia({reducedMotion:'reduce'});
    for (const [width,height] of [[390,844],[1366,768],[1920,1080],[3840,2160]]) {
      await tv.setViewportSize({width,height});
      await tv.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert(await tv.evaluate(() => {
        const canvas = firstCanvas, frame = canvas.getBoundingClientRect();
        return canvas.width*canvas.height < 863000 && frame.top >= 0 &&
          frame.right <= innerWidth+1 && document.documentElement.scrollWidth <= innerWidth;
      }),String(width));
    }
    const stopped = await drawCount();
    await tv.waitForTimeout(300);
    assert.equal(await drawCount(),stopped,'Reduced motion still drawing');
    await tv.emulateMedia({reducedMotion:'no-preference'});
    await tv.waitForFunction(n => framesDrawn>n+1,stopped);
    await tv.evaluate(() => sendTurn(null));
    await tv.waitForSelector('.turn-flames',{state:'detached'});
    await tv.close();

    const lowPower = await open(true);
    assert.equal(await lowPower.locator('canvas').count(),0);
    assert.notEqual(await lowPower.locator('.turn-flames').evaluate(el => getComputedStyle(el,'::before').boxShadow),'none');
    assert.deepEqual(errors,[]);
    console.log('PASS animated TV pixels, unobscured portrait, browse, follow, turn switch, visibility, WebGL recovery, 390–3840px, reduced motion and CSS fallback');
  } finally { await browser.close(); }
}

run().catch(e=>{ console.error(e); process.exitCode = 1; });
