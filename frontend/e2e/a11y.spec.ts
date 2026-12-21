import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

// WCAG 2.0, 2.1 and 2.2 at levels A and AA. Best-practice rules are left out on purpose
// so that a failure here always maps to a WCAG criterion.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

// Same lookup chain as src/lib/i18n.tsx: regional -> base -> en.
function dictFor(project: string): Record<string, string> {
  const load = (l: string) => {
    const f = path.join(__dirname, "..", "public", "locales", l, "common.json");
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
  };
  const chain = project === "es-ES" ? ["en", "es", "es-ES"] : project === "es" ? ["en", "es"] : ["en"];
  return Object.assign({}, ...chain.map(load));
}

const EXPECTED_LANG: Record<string, string> = { en: "en-US", es: "es-AR", "es-ES": "es-ES" };

// Fake API so pages render their normal states without a backend.
async function mockApi(page: Page) {
  let n = 0;
  await page.route(/localhost:8080\//, async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/dashboard")
      return json({ tasks: { open: [], done: [] }, moods: [], gratitudes: [], stats: { streakDays: 0 } });
    if (url.pathname === "/media") return json({ media: [] });
    if (url.pathname === "/me") return json({});
    if (url.pathname === "/admin/whoami") return json({ error: "forbidden" }, 403);
    if (url.pathname === "/companion/saved") return json({ saved: [] });
    if (url.pathname === "/companion") return json({ error: "unavailable" }, 503);
    if (method === "POST") return json({ id: `id-${++n}`, createdAt: new Date(Date.now() + n).toISOString() });
    if (method === "DELETE") return route.fulfill({ status: 204 });
    return json({});
  });
}

// A non-expired oidc-client-ts user in localStorage, so the signed-in UI renders.
async function fakeSignIn(page: Page) {
  const authority = process.env.NEXT_PUBLIC_OIDC_AUTHORITY || "http://localhost:8081/default";
  const clientId = process.env.NEXT_PUBLIC_OIDC_CLIENT_ID || "gentle";
  await page.addInitScript(
    ([key]) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          access_token: "test",
          token_type: "Bearer",
          scope: "openid profile",
          profile: { sub: "test-user", preferred_username: "tester" },
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        })
      );
    },
    [`oidc.user:${authority}:${clientId}`]
  );
}

// Fake cataas.com: a fixed kitten id and a 1x1 PNG, so the cat tests don't depend on the internet.
const CAT_ID = "AbCdEfGh1234";
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
  "base64"
);
async function mockCataas(page: Page) {
  await page.route(/cataas\.com\//, (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("json") === "true")
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: CAT_ID, mimetype: "image/jpeg" }) });
    return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
  });
}

type Summary = { state: string; count: number; ids: string[] };

async function scan(page: Page, state: string, project: string, results: Summary[]) {
  // Let CSS transitions settle so colours are measured at rest.
  await page.waitForTimeout(400);
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const ids = r.violations.map((v) => `${v.id}(${v.impact}, ${v.nodes.length})`);
  console.log(`AXE ${project} | ${state} | ${r.violations.length} | ${ids.join(" ")}`);
  results.push({ state, count: r.violations.length, ids });
  expect.soft(r.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((x) => x.target.join(" ")) })), state).toEqual([]);
}

test.describe("@page route scans", () => {
  for (const route of ["/", "/crisis/", "/perfil/", "/about/"]) {
    test(`route ${route}`, async ({ page }, info) => {
      await mockApi(page);
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      await scan(page, `route ${route}`, info.project.name, []);
    });
  }

  test("route / signed in", async ({ page }, info) => {
    await mockApi(page);
    await fakeSignIn(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await scan(page, "route / signed in", info.project.name, []);
  });
});

test.describe("@state dialogs and states", () => {
  test("html lang and title follow the browser language", async ({ page }, info) => {
    await mockApi(page);
    await page.goto("/crisis/");
    await expect(page.locator("html")).toHaveAttribute("lang", EXPECTED_LANG[info.project.name]);
    const d = dictFor(info.project.name);
    await expect(page).toHaveTitle(`${d.crisisSupport} · Gentle Task Companion`);
  });

  test("safe message plays the recording in the page language, without page errors", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && /hydrat/i.test(m.text())) errors.push(m.text());
    });
    const d = dictFor(info.project.name);
    await mockApi(page);
    await page.route(/\/audio\/.*\.mp3$/, (route) => route.fulfill({ status: 200, contentType: "audio/mpeg", body: "" }));
    await page.goto("/crisis/");
    await page.waitForLoadState("networkidle");
    const req = page.waitForRequest(/\/audio\/safe-message/);
    await page.getByRole("button", { name: d.playSafeMeditation, exact: true }).click();
    const expected = info.project.name === "en" ? "/audio/safe-message.mp3" : "/audio/safe-message-es.mp3";
    expect(new URL((await req).url()).pathname).toBe(expected);
    expect(errors).toEqual([]);
  });

  test("home signed out: cards and companion dialogs", async ({ page }, info) => {
    const d = dictFor(info.project.name);
    const results: Summary[] = [];
    await mockApi(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const opener = page.getByRole("button", { name: d.nonVerbalCueCards, exact: true });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: d.cardsTitle });
    await expect(dialog).toBeVisible();
    await scan(page, "cards dialog", info.project.name, results);

    await dialog.getByRole("button", { name: d.needBreak, exact: true }).click();
    await expect(page.getByRole("button", { name: d.cardDone, exact: true })).toBeVisible();
    await scan(page, "card shown big", info.project.name, results);
    await page.getByRole("button", { name: d.cardDone, exact: true }).click();
    await expect(dialog.getByRole("button", { name: d.needBreak, exact: true })).toBeFocused();

    // Escape on the big card goes back to the grid, without closing the dialog.
    await dialog.getByRole("button", { name: d.talkLater, exact: true }).click();
    await expect(page.getByRole("region", { name: d.chosenCard })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: d.talkLater, exact: true })).toBeFocused();

    // Escape closes and focus goes back to the button that opened the dialog.
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();

    await page.getByRole("button", { name: d.animalDog, exact: true }).click();
    await expect(page.getByRole("dialog", { name: d.calmMoment })).toBeVisible();
    await scan(page, "companion dialog", info.project.name, results);
  });

  test("crisis: sounds, breathing, contact, transcript", async ({ page }, info) => {
    const d = dictFor(info.project.name);
    const results: Summary[] = [];
    await mockApi(page);
    await page.goto("/crisis/");
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: d.soothingSounds, exact: true }).click();
    await expect(page.getByRole("dialog", { name: d.soothingSoundsTitle })).toBeVisible();
    await scan(page, "sounds dialog", info.project.name, results);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: d.breathingTimer, exact: true }).click();
    const breathing = page.getByRole("dialog");
    await expect(breathing).toBeVisible();
    await scan(page, "breathing dialog (before start)", info.project.name, results);
    await breathing.getByRole("button", { name: d.breathingStart, exact: true }).click();
    await expect(breathing.getByRole("button", { name: d.breathingPause, exact: true })).toBeVisible();
    await scan(page, "breathing running", info.project.name, results);
    await breathing.getByRole("button", { name: d.breathingPause, exact: true }).click();
    await expect(breathing.getByRole("button", { name: d.breathingResume, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: d.contactSafePerson, exact: true }).click();
    await expect(page.getByRole("dialog", { name: d.addSafeContact })).toBeVisible();
    await scan(page, "contact dialog", info.project.name, results);
    await page.keyboard.press("Escape");

    // The transcript block only renders when "safeMessageTranscript" has text.
    const transcriptButton = page.getByRole("button", { name: d.readTranscript, exact: true });
    if (await transcriptButton.count()) {
      await transcriptButton.click();
      await scan(page, "transcript open", info.project.name, results);
    }
  });

  test("home signed in: tasks, mood, undo, completed dialog", async ({ page }, info) => {
    const d = dictFor(info.project.name);
    const results: Summary[] = [];
    await mockApi(page);
    await fakeSignIn(page);
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Enter adds the task (form submit).
    await page.getByLabel(d.newTaskLabel, { exact: true }).fill("Comprar pan");
    await page.keyboard.press("Enter");
    const statusBtn = page.getByRole("button", { name: new RegExp(`^${d.status_not_started}`) });
    await expect(statusBtn).toBeVisible();
    await statusBtn.click();
    await expect(page.getByRole("button", { name: new RegExp(`^${d.status_in_progress}`) })).toBeVisible();

    // The radio input is visually hidden; the person clicks its visible label.
    await page.getByText(d.moodTired, { exact: true }).click();
    await expect(page.getByRole("radio", { name: d.moodTired, exact: true })).toBeChecked();
    await scan(page, "task in progress, mood chosen", info.project.name, results);

    await page.getByRole("button", { name: `${d.deleteTask}: Comprar pan` }).click();
    await expect(page.getByRole("button", { name: d.undo, exact: true })).toBeVisible();
    await scan(page, "undo toast", info.project.name, results);
    await page.getByRole("button", { name: d.undo, exact: true }).click();
    await expect(page.getByRole("button", { name: new RegExp(`^${d.status_in_progress}`) })).toBeVisible();

    await page.getByRole("button", { name: d.completed, exact: true }).click();
    await expect(page.getByRole("dialog", { name: d.completedTasks })).toBeVisible();
    await scan(page, "completed dialog", info.project.name, results);
  });
});

test.describe("@state saving a kitten", () => {
  test("signed out: save asks to sign in first, and remembers the kitten", async ({ page }, info) => {
    const d = dictFor(info.project.name);
    await mockApi(page);
    await mockCataas(page);
    await page.goto("/crisis-gatos/");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: d.catOpen }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: d.catSaveProfile }).click();
    const signIn = dialog.getByRole("button", { name: d.catSignInAndSave, exact: true });
    await expect(signIn).toBeFocused();
    await scan(page, "cat: sign-in panel", info.project.name, []);

    await dialog.getByRole("button", { name: d.catNotNow, exact: true }).click();
    await expect(signIn).toBeHidden();

    await dialog.getByRole("button", { name: d.catSaveProfile }).click();
    const oidc = page.waitForRequest(/localhost:8081\//);
    await signIn.click();
    await oidc;
    const pending = await page.evaluate(() => sessionStorage.getItem("gentle-pending-cat"));
    expect(JSON.parse(pending ?? "null")).toEqual({ catId: CAT_ID, phrase: "" });
  });

  test("back from sign-in: the remembered kitten is saved once", async ({ page }, info) => {
    const d = dictFor(info.project.name);
    const posts: unknown[] = [];
    await mockApi(page);
    await page.route(/localhost:8080\/cats\/favorites$/, (route) => {
      posts.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: "fav-1" }) });
    });
    await mockCataas(page);
    await fakeSignIn(page);
    await page.addInitScript((id) => {
      if (!sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        sessionStorage.setItem("gentle-pending-cat", JSON.stringify({ catId: id, phrase: "Respirá" }));
      }
    }, CAT_ID);
    await page.goto("/crisis-gatos/");
    await expect(page.getByText(d.catSaved)).toBeVisible();
    await expect(page.getByRole("link", { name: d.catSeeInProfile })).toHaveAttribute("href", /\/perfil/);
    await scan(page, "cat: saved after sign-in", info.project.name, []);
    expect(posts).toEqual([{ catId: CAT_ID, phrase: "Respirá" }]);

    await page.reload();
    await page.waitForLoadState("networkidle");
    expect(posts).toHaveLength(1);
  });

  test("profile: my kittens, remove with undo", async ({ page }, info) => {
    const d = dictFor(info.project.name);
    await mockApi(page);
    await page.route(/localhost:8080\/cats\/favorites$/, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ favorites: [{ id: "fav-1", catId: CAT_ID, phrase: "Hola", savedAt: "2026-12-19T10:00:00Z" }] }),
      })
    );
    await mockCataas(page);
    await fakeSignIn(page);
    await page.goto("/perfil/");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: d.myCats })).toBeVisible();
    const alt = d.catAltPhrase.replace("{phrase}", "Hola");
    await expect(page.getByRole("img", { name: alt })).toBeVisible();
    await scan(page, "profile: my kittens", info.project.name, []);

    await page.getByRole("button", { name: `${d.catRemove}: ${alt}` }).click();
    await expect(page.getByRole("img", { name: alt })).toBeHidden();
    await page.getByRole("button", { name: d.undo, exact: true }).click();
    await expect(page.getByRole("img", { name: alt })).toBeVisible();
  });
});

test.describe("@state reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("breathing circle does not scale, colour marks the phase", async ({ page }, info) => {
    const d = dictFor(info.project.name);
    await mockApi(page);
    await page.goto("/crisis/");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: d.breathingTimer, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: d.breathingStart, exact: true }).click();
    const circle = dialog.locator("[role=timer]").locator("..");
    await expect(circle).toHaveClass(/bg-sky-100/);
    expect(await circle.evaluate((el) => (el as HTMLElement).style.transform)).toBe("");
    await scan(page, "breathing running, reduced motion", info.project.name, []);
  });
});
