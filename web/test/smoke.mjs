import { chromium } from "playwright";
import assert from "node:assert/strict";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(30000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e));
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    // Let any stale 750ms AI pick fire before the season screen loads.
    await p.route("**/assets/Season-*.js", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await p.goto(process.env.URL || "http://localhost:5173");
    await click("How to play");
    await click("Close");
    await p.locator(".league.soccer").click();
    await click("Close");
    await click("Players");
    assert.equal(await p.locator("article").count(), 124);
    for (const [name, views] of [
      ["Marcus Cole", ["Pass"]],
      ["Theo Knox", ["Run"]],
      ["Omar Kane", ["In action"]],
      ["Malik Hayes", ["Layup", "Three-pointer"]],
    ]) {
      await p.getByLabel("Search players").fill(name);
      await p.locator(".portrait").click();
      await p.waitForFunction(
        () => document.querySelector(".studio")?.naturalWidth > 0,
      );
      for (const view of views) {
        await click(view);
        if (view === "In action") {
          await p.waitForFunction(
            () => document.querySelector(".player-stage img")?.naturalWidth > 0,
          );
        } else {
          await p.waitForFunction(
            () =>
              document.querySelector(".player-stage video")?.currentTime > 0,
          );
          assert.equal(
            await p
              .locator(".player-stage video")
              .evaluate((v) => v.videoWidth),
            1024,
          );
        }
      }
      await click("Close");
    }
    await p.getByLabel("Search players").clear();
    await p.getByLabel("Sport", { exact: true }).selectOption("football");
    assert.equal(await p.locator("article").count(), 32);
    await p.getByLabel("Search players").fill("Voss");
    await p.locator(".portrait").click();
    await click("Add to watchlist");
    await click("Close");
    await p.reload();
    await click("Watchlist");
    assert.equal(await p.locator("article").count(), 1);
    await click("League hub");
    for (const sport of ["soccer", "football", "gridiron", "basketball"]) {
      await p.locator(".league." + sport).click();
      await p.locator("#new-team").fill(sport + " club");
      await click("Start the draft");
      await click("Watchlist");
      await p.getByText("Finish the draft for me").scrollIntoViewIfNeeded();
      await click("Finish the draft for me");
      if (sport === "basketball") {
        await click("Watch week 1");
        const replay = p.getByRole("dialog", { name: "Basketball replay" });
        await replay.locator("canvas[data-ready=true]").waitFor();
        await click("Pause");
        await click("Next");
        await click("Play");
        await replay.getByText("Final", { exact: true }).click();
        assert.equal(await replay.locator("table").count(), 2);
        await click("Close");
      } else await click("Just show the scores");
      await click("Skip to the result");
      await click("Home");
      await p.reload();
      await p.locator(".league." + sport).waitFor();
      assert.match(await p.locator(".league." + sport).innerText(), /Week 2/);
      console.log(sport, "passed");
    }
    assert.match(await p.locator(".league.soccer").innerText(), /Week 2/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
