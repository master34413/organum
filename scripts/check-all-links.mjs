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

  const w = make(80);
  const org = w.organizations[0],
    col = ensureCaptureInbox(org).collection;
  col.links.forEach((l, i) => {
    l.url = "https://ejemplo.com/" + i;
    l.title =
      i === 0 ? "Galería de interfaces" : i === 2 ? l.title : "Referencia " + i;
  });
  col.links[0].references = [
    { url: "https://x.com/test/status/123", kind: "post" },
  ];
  await store(w);
  await page.goto(root + "/index.html#org/biblioteca-personal/all");
  await page.reload();

  const el = (q) => page.locator(".al " + q),
    act = (a) => el("[data-al=" + a + "]").click();
  await page.waitForTimeout(450);
  console.log(errors, await page.locator("h1").allTextContents());
  page.setDefaultTimeout(2500);
  assert.equal(await el("tbody tr").count(), 60);
  for (const width of [390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    await page.waitForTimeout(160);
    await page.screenshot({
      path: ".tmp/rc11-" + width + ".png",
      clip: { x: 0, y: 0, width, height: 375 },
    });
    assert.ok(
      await el(".results").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
  }
  await el("[data-action=origins]").first().click();
  await page.waitForSelector("dialog[open]");
  await page.keyboard.press("Escape");
  await page.waitForSelector("dialog[open]", { state: "hidden" });
  await act("next");
  assert.equal(await el("tbody tr").count(), 20);
  await act("prev");
  await el("input").fill("sin coincidencias");
  await act("reset");
  await act("filters");
  await page.locator(".al-dialog select[name=tag]").selectOption("reading");
  await page.click(".al-dialog .strong");
  await act("mode");
  const b = el("tbody input");
  await b.first().press("Space");
  await b.first().press("Shift+ArrowDown");
  assert.equal(await el("tbody input:checked").count(), 2);
  await act("tag");
  await page.fill(".al-dialog input", "Prueba");
  await page.click(".al-dialog .strong");
  await page.waitForSelector(".al-dialog", { state: "detached" });
  assert.equal((await read()).organizations[0].tags.length, 2);
  await act("mode");
  await b.first().dragTo(b.nth(2));
  await page.waitForTimeout(150);
  assert.equal(await el("tbody input:checked").count(), 3);
  await act("move");
  await page.selectOption(".al-dialog select", "paper");
  await page.click(".al-dialog .strong");
  await page.waitForSelector(".al-dialog", { state: "detached" });
  assert.equal(
    (await read()).organizations[0].spaces[0].collections.find(
      (c) => c.id === "paper",
    ).links.length,
    3,
  );
  await act("mode");
  await b.first().press("Space");
  await act("archive");
  await page.click(".al-dialog .strong");
  await page.waitForSelector(".al-dialog", { state: "detached" });
  assert.deepEqual(errors, []);
  console.log("OK");
} finally {
  await context.close();
}
