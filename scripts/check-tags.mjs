import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { emptyWorkspace, makeOrganization } from "../src/organizations.js";
import { ensureCaptureInbox } from "../src/organize-later.js";

mkdirSync(".tmp/organizer", { recursive: true });
const extension = resolve("dist-extension");
const context = await chromium.launchPersistentContext(
  mkdtempSync(resolve(".tmp/organizer/profile-")),
  {
    ...(process.env.EXTENSION_CHROMIUM
      ? { executablePath: process.env.EXTENSION_CHROMIUM }
      : { channel: "chromium" }),
    headless: true,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  },
);
const report = { layouts: [] };
try {
  const worker =
      context.serviceWorkers()[0] ||
      (await context.waitForEvent("serviceworker")),
    root = `chrome-extension://${new URL(worker.url()).host}`;
  await context.route("https://**/*", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: readFileSync("public/icons/icon-16.png"),
    }),
  );
  const page = await context.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${root}/index.html`);
  await page.locator("h1").waitFor();
  const make = (count) => {
    const workspace = emptyWorkspace(),
      org = workspace.organizations[0],
      inbox = ensureCaptureInbox(org).collection;
    org.tags = [{ id: "reading", name: "Lectura", color: "azul" }];
    inbox.links = Array.from({ length: count }, (_, i) => ({
      id: `pending-${i}`,
      title:
        i === 2
          ? "Una referencia con un título deliberadamente largo para comprobar que todos los controles siguen accesibles"
          : "Referencia " + i,
      url: `https://example.org/${i}`,
      createdAt: "2026-12-10T12:00:00Z",
      tagIds: ["reading"],
      meta: { description: "Conservar" },
    }));
    org.pinnedLinkIds = count ? ["pending-0"] : [];
    org.spaces[0].collections.push({
      id: "paper",
      name: "Papelería",
      links: [],
    });
    workspace.organizations.push(makeOrganization("Otra organización", "work"));
    return workspace;
  };
  async function store(workspace) {
    await page.evaluate(async (workspace) => {
      localStorage.setItem("enlaces:sidebar-collapsed", "true");
      localStorage.setItem(
        "enlaces:organization",
        workspace.organizations[0].id,
      );
      await new Promise((resolve, reject) => {
        const r = indexedDB.open("enlaces-local");
        r.onsuccess = () => {
          const db = r.result,
            t = db.transaction("library", "readwrite");
          t.objectStore("library").put(workspace, "main");
          t.oncomplete = () => {
            db.close();
            resolve();
          };
          t.onabort = () => reject(t.error);
        };
        r.onerror = () => reject(r.error);
      });
    }, workspace);
  }
  const read = () =>
    page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const r = indexedDB.open("enlaces-local");
          r.onsuccess = () => {
            const db = r.result,
              t = db.transaction("library"),
              q = t.objectStore("library").get("main");
            q.onsuccess = () => resolve(q.result);
            t.oncomplete = () => db.close();
          };
          r.onerror = () => reject(r.error);
        }),
    );


 const w=make(9),org=w.organizations[0],links=ensureCaptureInbox(org).collection.links
 org.tags=[];links.forEach(x=>x.tagIds=[])
 await store(w);await page.goto(root+'/index.html#org/biblioteca-personal/tags');await page.reload()
 page.setDefaultTimeout(2600)
 const q=s=>page.locator(s), act=a=>q('[data-action='+a+']').first().click()
 const shot=async(name)=>page.screenshot({path:'.tmp/tags-'+name+'.png',clip:{x:350,y:50,width:1080,height:585}})
 await q('.tag-start').waitFor()
 assert.equal(await q('.tag-entry').count(),9)
 async function create(name,indices){
 await act('create-tag');await page.fill('[name=itemName]',name)
 for(const i of indices)await q('.tag-picks input').nth(i).check()
 if(indices.length){await page.fill('.tag-assign input[type=search]','zzz');await page.fill('.tag-assign input[type=search]','');assert.equal(await q('.tag-picks :checked').count(),indices.length)}
 await page.screenshot({path:'.tmp/tags-dialog.png',clip:{x:445,y:30,width:550,height:840}})
 await page.click('dialog[open] [type=submit]');await q('dialog[open]').waitFor({state:'hidden'})
 await q('.active-tags button').first().waitFor()
 assert.equal(await q('.tag-entry').count(),indices.length)
 }
 await create('Diseño',[0,1,2]);await create('Recursos',[0,1,3]);await create('Libros',[4])
 await act('tag-reset');await q('.tag-option input').first().check()
 await shot('desktop')
 await q('.tag-option input').nth(1).check()
 assert.equal(await q('.tag-entry').count(),2)
 await q('.tag-option input').nth(2).check()
 assert.equal(await q('.tag-entry').count(),0)
 await page.click('.tag-none button');await page.fill('#library-filter','zzz')
 await act('tag-clear-search');await act('tag-bare')
 assert.equal(await q('.tag-entry').count(),4)
 await act('tag-menu');await act('rename-tag');await page.fill('[name=itemName]','Diseño visual');await page.click('dialog[open] [type=submit]')
 await page.waitForSelector('dialog[open]',{state:'hidden'})
 await act('tag-reset')
 for(const width of [1024,390,320]){
 await page.setViewportSize({width,height:780})
 if(width===390)await act('fold-tags')
 await page.waitForTimeout(180)
 await page.screenshot({path:'.tmp/tags-'+width+'.png'})
 assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth && document.querySelector('.tag-results').scrollWidth<=document.querySelector('.tag-results').clientWidth))
 console.log(width,await page.evaluate(()=>[document.body.scrollWidth,document.querySelector('.tag-results').scrollWidth,document.querySelector('.tag-results').clientWidth]))
 }
 await page.setViewportSize({width:1440,height:900})
 await create("Pendientes",[])
 await page.click(".tag-none button")
 assert.equal(await q(".tag-entry").count(),4)
 const after=(await read()).organizations[0]
 assert.ok(after.tags.some(t=>t.name==='Diseño visual'))
 assert.equal(ensureCaptureInbox(after).collection.links[0].tagIds.length,2)
 assert.deepEqual(errors,[])
 console.log('OK')
}finally{await context.close()}
