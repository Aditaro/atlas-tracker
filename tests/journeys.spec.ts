import { readFileSync, readdirSync } from "node:fs";
import { expect, test as base, type Page } from "@playwright/test";

/** Every test also fails on a page error, a failed request to Atlas, or a page wider than the phone. */
const test = base.extend<{ watch: void }>({
  watch: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => { problems.push(`page error near ${new URL(page.url()).pathname}: ${e.message}`); });
    page.on("response", (r) => { if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`); });
    page.on("dialog", (d) => { problems.push(`browser pop-up: ${d.message()}`); void d.dismiss(); }); // Atlas asks in its own box
    await use();
    if (!page.isClosed()) {
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth).catch(() => 0);
      if (extra > 1) problems.push(`${page.url()} is ${extra}px too wide`);
    }
    expect(problems).toEqual([]);
  }, { auto: true }],
});
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const card = (page: Page, title: string) => page.locator("section, div").filter({ has: page.getByRole("heading", { name: title, exact: true }) }).last();
const tab = (page: Page, name: string) => page.getByRole("navigation").last().getByRole("link", { name, exact: true }).click();
const photo = readFileSync("public/icon-512.png");
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");

test("first launch: says hello, then opens Home", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to Atlas" })).toBeVisible();
  await page.getByLabel("What should Atlas call you?").fill("Asha");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("heading", { name: "Setup guide" })).toBeVisible();
  await expect(page.getByText("0 of 8 done")).toBeVisible();
  await page.getByRole("link", { name: "Go to Home" }).click();
  await expect(page.getByRole("heading", { name: /Asha$/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Next: Add your first habit/ })).toBeVisible();
  await expect(page.getByText("Log anything to start a run")).toBeVisible();
});

test("habits: add one, tick it, see the streak, untick it", async ({ page }) => {
  await page.goto("/habits/new");
  await page.getByLabel("Name").fill("Stretch");
  await page.locator("main").getByRole("button", { name: /save|create|add|start/i }).last().click();
  await page.waitForURL((u) => !u.pathname.endsWith("/new"));
  await page.goto("/");
  const row = page.getByRole("button", { name: /^(?!More).*Stretch/ }), health = page.getByRole("progressbar", { name: /'s health$/ });
  await expect(health).toHaveAttribute("aria-valuenow", "100");
  await row.click();
  await expect(health).toHaveAttribute("aria-valuenow", "0");
  await expect(page.getByText("Checkmate")).toBeVisible();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("All done today")).toBeVisible();
  await page.reload();
  await expect(page.getByText("day in a row")).toBeVisible();
  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(row).toHaveAttribute("aria-pressed", "false");
  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "true");
});

test("the setup guide ticks itself and can be sent away", async ({ page }) => {
  await page.goto("/guide");
  await expect(page.getByRole("link", { name: /Done Add your first habit/ })).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Hide the setup guide" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: /Asha$/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Setup guide" })).toBeHidden();
});

test("money: the very first expense needs no set-up", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("What did you spend on?").fill("chai 250");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Spent ₹250.00 · Chai" })).toBeVisible();
  await expect(card(page, "Money").getByText("-₹250.00").first()).toBeVisible();
});

test("money: banks and cash are one tally, the card is apart, and paying it moves money", async ({ page }) => {
  for (const [name, kind, amount] of [["HDFC", "Current account", "10000"], ["ICICI", "Savings", "2000"], ["Regalia", "Credit card", "300"]]) {
    await page.goto("/finance/accounts/new");
    await page.getByLabel("Name").fill(name);
    await page.getByRole("button", { name: kind, exact: true }).click();
    await page.getByLabel(/What's in it today|What you owe/).fill(amount);
    if (name === "HDFC") await page.getByLabel(/Minimum to keep/).fill("5000");
    await page.locator("main").getByRole("button", { name: /save|add/i }).last().click();
    await page.waitForURL("**/finance/accounts");
  }
  await page.goto("/");
  const money = card(page, "Money");
  await expect(money.getByText("₹11,750.00")).toBeVisible();
  await expect(money.getByText("across 3 accounts")).toBeVisible();
  await expect(money.getByText("You owe ₹300.00")).toBeVisible();

  await money.getByRole("radio", { name: "Card" }).click();
  await money.getByLabel("What did you spend on?").fill("200");
  await money.getByRole("button", { name: "Save", exact: true }).click();
  await expect(money.getByText("You owe ₹500.00")).toBeVisible();
  await expect(money.getByText("₹11,750.00")).toBeVisible();

  await money.getByRole("link", { name: "Pay card" }).click();
  await expect(page.getByRole("heading", { name: "Pay card" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /^Amount/ })).toHaveValue("500.00");
  await page.locator("main").getByRole("button", { name: /save|record/i }).last().click();
  await page.waitForURL(/\/finance(\?|$)/);
  await page.goto("/");
  await expect(money.getByText("Nothing owed")).toBeVisible();
  await expect(money.getByText("₹11,250.00")).toBeVisible();
});

test("money: did I keep 5,000 in HDFC", async ({ page }) => {
  await page.goto("/");
  const tick = page.getByLabel(/Kept ₹5,000\.00 in HDFC this/);
  await tick.click();
  await expect(tick).toBeChecked();
  await page.reload();
  await expect(tick).toBeChecked();
});

test("money: salary arrives with one tap, can't be counted twice, and can be undone", async ({ page }) => {
  await page.goto("/finance/bills");
  await page.getByRole("radio", { name: "Salary" }).click();
  await page.getByLabel("Name").fill("Payday");
  await page.getByLabel("Amount", { exact: true }).fill("50000");
  await page.getByLabel("On day").fill(String(Number(today().slice(8))));
  await page.getByRole("button", { name: "Add salary" }).click();
  await expect(page.getByText("Payday")).toBeVisible();
  await page.goto("/");
  const money = card(page, "Money");
  await money.getByRole("button", { name: "Got it" }).dblclick();
  await expect(money.getByText("₹61,250.00")).toBeVisible();
  await expect(money.getByRole("button", { name: "Got it" })).toHaveCount(0);
  await money.getByRole("button", { name: "Undo" }).click();
  await expect(money.getByText("₹11,250.00")).toBeVisible();
  await money.getByRole("button", { name: "Got it" }).click();
  await expect(money.getByText("₹61,250.00")).toBeVisible();
});

test("money: tag what you spend, then see it in the pie chart", async ({ page }) => {
  await page.goto("/finance/new");
  await page.getByRole("textbox", { name: /^Amount/ }).fill("400");
  await page.getByLabel("Paid to").fill("Blinkit");
  await page.getByLabel(/^Tags/).fill("home, food");
  await page.getByRole("button", { name: "Record it" }).click();
  await page.waitForURL(/\/finance\?/);
  await expect(page.getByText("#home #food")).toBeVisible();
  await page.getByRole("link", { name: "Spending charts" }).click();
  await page.getByRole("navigation", { name: "Group by" }).getByRole("link", { name: "Shop" }).click();
  await page.getByRole("link", { name: /Blinkit/ }).first().click();
  await page.getByLabel(/Add a tag to this one/).fill("quick");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("#home #food #quick")).toBeVisible();
  await page.getByRole("navigation", { name: "Group by" }).getByRole("link", { name: "Tag" }).click();
  await expect(page).toHaveURL(/by=tag/);
  await expect(page.getByRole("link", { name: /^home/ })).toBeVisible();
  const pie = page.locator("svg", { has: page.locator("a circle") }), box = (await pie.boundingBox())!;
  await pie.click({ position: { x: box.width / 2 + 12, y: box.height * 0.12 } }); // on the ring; the middle is empty
  await expect(page).toHaveURL(/pick=/);
  await page.goto("/finance/new");
  await page.getByRole("group", { name: "Tags you use" }).getByRole("button", { name: "home" }).click();
  await expect(page.getByRole("textbox", { name: /^Tags/ })).toHaveValue("home");
});

test("money: one screen for investing, what's left, and what's set aside", async ({ page }) => {
  await page.goto("/finance");
  await page.getByRole("radio", { name: "Invested" }).click();
  await page.getByLabel("Amount", { exact: true }).fill("5000");
  await page.getByLabel("Investment name").fill("Index fund");
  await page.getByRole("button", { name: "Save", exact: true }).dblclick();
  await expect(page.getByRole("status").filter({ hasText: "Invested ₹5,000.00 · Index fund" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Invested/ })).toContainText("₹5,000.00");
  await page.getByLabel("Budget for").fill("Protein");
  await page.getByLabel("Each month", { exact: true }).fill("3000");
  await page.getByRole("button", { name: "Set aside" }).click();
  await expect(page.getByRole("progressbar", { name: "Protein, left to spend" })).toHaveAttribute("aria-valuenow", "100");
  await page.getByRole("radio", { name: "Spent" }).click();
  await page.getByLabel("What did you spend on?").fill("whey 750");
  await page.getByRole("radio", { name: "Protein" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("progressbar", { name: "Protein, left to spend" })).toHaveAttribute("aria-valuenow", "75");
  await page.getByRole("link", { name: "Open", exact: true }).click();
  await page.waitForURL("**/finance/investments");
  await page.getByLabel("Worth now, Index fund").fill("5500");
  await card(page, "Index fund").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Up ₹500\.00 \(10%\)/).first()).toBeVisible();
});

test("money: the wish list says when you can buy it, and buying it is one entry", async ({ page }) => {
  await page.goto("/finance/wishes");
  await page.getByLabel("What is it?").fill("Headphones");
  await page.getByLabel("Price").fill("3000");
  await page.getByRole("button", { name: "Add to the list" }).click();
  const wish = page.getByRole("region", { name: "Headphones" });
  await expect(wish.getByText("Set a monthly amount above")).toBeVisible();
  await page.getByLabel("Put aside each month").fill("1000");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(wish.getByText(/You can buy it by the end of/)).toBeVisible();
  await wish.getByLabel("Amount to keep for Headphones").fill("3000");
  await wish.getByRole("button", { name: "Put aside" }).click();
  await expect(wish.getByText("You have enough for this")).toBeVisible();
  await wish.getByText("Bought it").click();
  await wish.getByLabel("What you paid").fill("2800");
  await wish.getByRole("button", { name: "Record it" }).click();
  await expect(page.getByText("₹2,800.00")).toBeVisible();
  await page.getByRole("button", { name: "Undo buying Headphones" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Undo" }).click();
  await expect(wish).toBeVisible();
});

test("money: the monthly plan, and logging in one line", async ({ page }) => {
  await page.goto("/finance");
  await expect(page.getByText("That leaves ₹46,000.00 a month to spend freely.")).toBeVisible(); // 50,000 less Protein and the wish list
  await page.locator("summary", { hasText: "Investing" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Investing" });
  await row.getByLabel("Name").fill("Nifty");
  await row.getByLabel("How much").fill("5000");
  await row.getByRole("button", { name: "Add", exact: true }).dblclick();
  await expect(page.getByText("That leaves ₹41,000.00 a month to spend freely.")).toBeVisible();
  await row.getByLabel("Nifty amount").fill("6000");
  await row.getByRole("button", { name: "Save Nifty" }).click();
  await expect(page.getByText("That leaves ₹40,000.00 a month to spend freely.")).toBeVisible();
  await page.getByLabel("What did you spend on?").fill("today groceries 975 rupees from credit card #weekly");
  await expect(page.getByText("₹975.00 · Groceries · from Card · #weekly")).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Spent ₹975.00 · Groceries" })).toBeVisible();
  await expect(page.getByText(/Regalia.*#weekly/)).toBeVisible();
});

test("money: hiding amounts hides every amount", async ({ page }) => {
  await page.goto("/");
  const money = card(page, "Money");
  await money.getByRole("button", { name: "Hide amounts" }).click();
  expect(await money.innerText()).not.toMatch(/₹\s?\d/);
});

test("journal: closing mid-sentence loses nothing, and there is one entry a day", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Journal" }).first().click();
  await page.getByLabel(/What.s on your mind/).fill("Half a thou");
  await page.close();
  const again = await context.newPage();
  await again.goto(`/notes/new?kind=journal&date=${today()}`);
  await expect(again.getByText("Brought back what you hadn't saved.")).toBeVisible();
  const box = again.getByLabel(/What.s on your mind/);
  await expect(box).toHaveValue("Half a thou");
  await box.fill("Half a thought, finished.");
  await again.getByRole("button", { name: "Mood 4 of 5" }).click();
  await again.getByRole("button", { name: "Save entry" }).click();
  await expect(again.getByText("Half a thought, finished.")).toBeVisible();
  await again.goto(`/notes/new?kind=journal&date=${today()}`);
  await expect(again).toHaveURL(/\/edit$/);
  await expect(again.getByRole("button", { name: "Mood 4 of 5" })).toHaveAttribute("aria-pressed", "true");
});

test("workout: write it, keep it as a routine, bring it back with a tap", async ({ page }) => {
  await page.goto("/fitness/new");
  await page.getByLabel("What did you do?").fill("Bench press 3x8 60kg\nFelt strong");
  await page.getByRole("button", { name: "Solid" }).click();
  await page.getByLabel("Tags").fill("push, chest");
  await page.getByLabel("Name").fill("Push day");
  await page.getByLabel("Keep this as a routine I can reuse").check();
  await page.getByRole("button", { name: "Save workout" }).click();
  await page.waitForURL("**/fitness");
  await page.getByRole("link", { name: "#push", exact: true }).click();
  await page.getByRole("link", { name: /^Push day/ }).click();
  await expect(page.getByText("Felt strong")).toBeVisible();
  await page.goto("/fitness/new");
  await page.getByRole("button", { name: "Push day" }).click();
  await expect(page.getByLabel("What did you do?")).toHaveValue(/Bench press 3x8/);
});

test("routines: exercises are suggested as you type, and what they work is shown", async ({ page }) => {
  await page.goto("/fitness");
  await page.getByRole("link", { name: "Add a routine" }).first().click();
  await page.getByLabel("Routine name").fill("Suggested day");
  const name = page.getByRole("combobox", { name: "Exercise 1" });
  await name.pressSequentially("bench pr");
  await page.getByRole("option", { name: /Barbell Bench Press/ }).first().click();
  await expect(name).toHaveValue("Barbell Bench Press");
  await expect(page.getByRole("option")).toHaveCount(0);
  await expect(page.getByText(/^Works Chest/)).toBeVisible();
  await page.getByRole("button", { name: "Add an exercise" }).click();
  await page.getByRole("combobox", { name: "Exercise 2" }).fill("My own odd move"); // not on the list, and still fine
  await page.getByRole("button", { name: "Save routine" }).click();
  await expect(page.getByText(/Barbell Bench Press 3x8 · My own odd move 3x8/)).toBeVisible();
  await page.getByRole("link", { name: "Do Suggested day" }).click();
  await expect(page.getByText(/^Works Chest/)).toBeVisible();
});

test("routines: change the sets and reps, do it, remove it", async ({ page }) => {
  await page.goto("/fitness");
  await page.getByRole("link", { name: "Edit Push day" }).click();
  const sets = page.getByRole("group", { name: "Sets for Bench press" }), reps = page.getByRole("group", { name: "Reps for Bench press" });
  await expect(sets.getByLabel("Sets", { exact: true })).toHaveValue("3");
  await sets.getByRole("button", { name: "More sets" }).click();
  await reps.getByRole("button", { name: "Fewer reps" }).click();
  await reps.getByRole("button", { name: "Fewer reps" }).click();
  await page.getByRole("button", { name: "Add an exercise" }).click();
  await page.getByLabel("Exercise 3", { exact: true }).fill("Dips");
  await page.getByRole("button", { name: "Save routine" }).click();
  await page.waitForURL("**/fitness");
  await expect(page.getByText("Bench press 4x6 60kg · Felt strong · Dips 3x8")).toBeVisible();
  await page.getByRole("link", { name: "Do Push day" }).click();
  await expect(page.getByLabel("What did you do?")).toHaveValue("Bench press 4x6 60kg\nFelt strong\nDips 3x8");
  await page.goto("/fitness/routines/new");
  await page.getByLabel("Routine name").fill("Spare");
  await page.getByLabel("Exercise 1", { exact: true }).fill("Squat");
  await page.getByRole("button", { name: "Save routine" }).dblclick();
  await page.getByRole("link", { name: "Edit Spare" }).click();
  await page.getByRole("button", { name: "Remove routine" }).click();
  await page.getByRole("alertdialog", { name: /Remove this routine/ }).getByRole("button", { name: "Remove routine" }).click();
  await page.waitForURL("**/fitness");
  await expect(page.getByRole("link", { name: "Edit Spare" })).toHaveCount(0);
});

test("workout: Hevy history comes in", async ({ page }) => {
  await page.goto("/fitness/import");
  const csv = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"\n"Leg day","12 Nov 2026, 18:00","12 Nov 2026, 19:00","","Squat (Barbell)","","","0","normal","80","5","","",""\n"Leg day","12 Nov 2026, 18:00","12 Nov 2026, 19:00","","Squat (Barbell)","","","1","normal","80","5","","",""\n`;
  await page.locator('input[type="file"]').setInputFiles({ name: "hevy.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.locator("main").getByRole("button", { name: /import/i }).last().click();
  await expect(page.getByText(/imported|added/i).first()).toBeVisible();
  await page.goto("/fitness");
  await expect(page.getByText("Leg day")).toBeVisible();
});

test("tasks: add one for today and finish it", async ({ page }) => {
  await page.goto("/tasks/new");
  await page.getByLabel("Task", { exact: true }).fill("Renew passport");
  await page.getByRole("button", { name: "Today", exact: true }).click().catch(() => {});
  await page.locator("main").getByRole("button", { name: /add it|save|create/i }).last().click();
  await page.waitForURL("**/tasks*");
  await expect(page.getByText("Renew passport")).toBeVisible();
  await page.getByRole("button", { name: /Renew passport/ }).first().click();
  await expect(page.getByRole("link", { name: "Renew passport" })).toHaveCount(0);
});

test("a project: start it, put tasks and goals in it, log it, finish it, and delete only the project", async ({ page }) => {
  test.setTimeout(30_000);
  await page.goto("/tasks/new");
  await page.getByLabel("Task", { exact: true }).fill("Measure the wall");
  await page.getByRole("button", { name: "Add it" }).click();
  await page.waitForURL("**/tasks");
  await page.goto("/track");
  await page.getByRole("link", { name: "Add to Projects" }).click();
  await page.getByLabel("Project", { exact: true }).fill("Build a bookshelf");
  await page.getByLabel("Deadline (optional)").fill(today());
  await page.getByRole("button", { name: "Start project" }).click();
  await expect(page.getByRole("heading", { name: "Build a bookshelf" })).toBeVisible();
  await expect(page.getByText("Nothing in it yet")).toBeVisible();
  await expect(page.getByText(/^By .*, today$/)).toBeVisible();

  await page.getByLabel("Add a task you already have").selectOption({ label: "Measure the wall" });
  await expect(page.getByRole("button", { name: 'Mark "Measure the wall" done' })).toBeVisible();
  await page.getByLabel("New task").fill("Buy the wood");
  await page.getByRole("button", { name: "Add", exact: true }).dblclick();
  await expect(page.getByRole("button", { name: 'Mark "Buy the wood" done' })).toHaveCount(1);
  await page.getByRole("link", { name: "New goal" }).click();
  await page.getByRole("button", { name: "With notes" }).click();
  await page.getByLabel("Goal", { exact: true }).fill("Get good at joinery");
  await expect(page.getByLabel("Project (optional)")).toHaveValue(/.{36}/);
  await page.getByRole("button", { name: "Create goal" }).click();
  await expect(page.getByRole("heading", { name: "Build a bookshelf" })).toBeVisible();
  await expect(page.getByText("0 of 3 done")).toBeVisible();

  await page.getByRole("button", { name: 'Mark "Measure the wall" done' }).click();
  await expect(page.getByText("1 of 3 done")).toBeVisible();
  await page.getByLabel("Today's note for Build a bookshelf").fill("Two metres by one");
  await page.getByRole("button", { name: "Add note" }).dblclick();
  await expect(page.getByText("Two metres by one")).toHaveCount(1);

  await page.goto("/");
  await expect(card(page, "Projects").getByText("1 of 3 done")).toBeVisible();
  await expect(card(page, "Projects").getByText("Next: Buy the wood")).toBeVisible();
  await card(page, "Projects").getByRole("link", { name: /Build a bookshelf/ }).click();
  await page.waitForURL("**/projects/*");

  // A task opened from its project goes back to it.
  await page.getByRole("link", { name: "Buy the wood" }).click();
  await page.getByLabel("Task", { exact: true }).fill("Buy the oak");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.waitForURL("**/projects/*");
  await page.getByRole("button", { name: 'Mark "Buy the oak" done' }).click();
  await expect(page.getByText("2 of 3 done")).toBeVisible();
  await page.getByRole("button", { name: "Take Get good at joinery out of this project" }).click();
  await expect(page.getByText("Everything here is done.")).toBeVisible();
  await page.getByRole("button", { name: "Finish project" }).click();
  await expect(page.getByText(/^Finished /)).toBeVisible();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByLabel("Project", { exact: true }).fill("Oak bookshelf");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Oak bookshelf" })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toHaveCount(0);

  await page.goto("/projects");
  await page.getByText("1 finished").click();
  await page.getByRole("link", { name: /Oak bookshelf/ }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await page.waitForURL("**/projects");
  await expect(page.getByText("Oak bookshelf")).toHaveCount(0);
  await page.goto("/goals");
  await expect(page.getByRole("heading", { name: "Get good at joinery" })).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Get good at joinery")).toHaveCount(0);
  await page.goto("/tasks");
  await expect(page.getByText("Buy the oak")).toBeVisible();
});

test("hobby time fills a goal, and the goal shows on Home", async ({ page }) => {
  await page.goto("/hobbies");
  await page.getByLabel("New hobby").fill("Guitar");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Guitar" })).toBeVisible();
  await page.getByLabel("Minutes (optional)").fill("90");
  await page.getByRole("button", { name: "Did it today" }).dblclick();
  await expect(page.getByText("1 this week")).toBeVisible();
  await page.goto("/goals/new");
  await expect(page.getByRole("button", { name: "With a number" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Goal", { exact: true }).fill("Ten hours of guitar");
  await page.getByLabel("Target", { exact: true }).fill("10");
  await page.getByLabel("Source").selectOption({ label: await page.locator("#source option", { hasText: "Guitar" }).first().innerText() });
  await page.getByRole("button", { name: "Create goal" }).click();
  await page.waitForURL("**/goals");
  await page.goto("/");
  await expect(card(page, "Goals").getByText("1.5 / 10 hours")).toBeVisible();
});

test("a goal kept in notes: write on it, be reminded, fill it in from the plus, reach it", async ({ page }) => {
  await page.goto("/goals/new");
  await page.getByRole("button", { name: "With notes" }).click();
  await page.getByLabel("Goal", { exact: true }).fill("Learn to dunk");
  await page.getByRole("button", { name: "Create goal" }).click();
  await page.waitForURL("**/goals");
  await page.getByLabel("Today's note for Learn to dunk").fill("Touched the net");
  await page.getByRole("button", { name: "Add note" }).dblclick();
  await expect(page.getByText("1 note", { exact: true })).toBeVisible();
  const remind = page.locator("details", { has: page.getByLabel("Remind me about Learn to dunk") });
  await page.getByLabel("Remind me about Learn to dunk").click();
  for (const d of ["Tue", "Thu", "Sat", "Sun"]) await remind.getByRole("button", { name: d }).click();
  await remind.getByLabel("At").fill("17:30");
  await remind.getByRole("button", { name: "Remind me" }).click();
  await expect(remind.getByText("Reminds you at 17:30")).toBeVisible();
  await expect(remind.getByText("Mon, Wed, Fri. Quiet once you've written a note")).toBeVisible();
  await page.goto("/");
  await expect(card(page, "Goals").getByText("Last note today")).toBeVisible();
  await page.getByRole("button", { name: "Fill in today" }).click();
  const sheet = page.getByRole("dialog", { name: "Fill in today" });
  await sheet.getByLabel("Today's note for Learn to dunk").fill("Two hands on the rim");
  await sheet.getByRole("button", { name: "Add note" }).click();
  await expect(sheet.getByText("Today: Two hands on the rim")).toBeVisible();
  await page.goto("/goals");
  await expect(page.getByText("2 notes", { exact: true })).toBeVisible();
  await page.getByLabel("Status of Learn to dunk").selectOption("achieved");
  await expect(page.getByText("Marked achieved")).toBeVisible();
});

test("a challenge kept in notes is done once you write", async ({ page }) => {
  await page.goto("/challenges/new?example=dunk");
  await page.getByRole("button", { name: /Start challenge/ }).click();
  await page.waitForURL("**/challenges");
  await page.getByLabel("What I worked on").fill("Box jumps, felt springy");
  await page.getByRole("button", { name: "Save today" }).click();
  await expect(page.getByText("Today is done")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("What I worked on")).toHaveValue("Box jumps, felt springy");
});

test("a challenge started today can be ticked on Home", async ({ page }) => {
  await page.goto("/challenges/new");
  await page.getByLabel("Challenge name").fill("No sugar");
  await page.getByPlaceholder("Read 20 pages").first().fill("Skip dessert");
  await page.getByRole("button", { name: /Start challenge/ }).click();
  await page.waitForURL("**/challenges");
  await page.goto("/");
  await page.getByLabel("Skip dessert").check();
  await expect(page.getByText("Today is done")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Skip dessert")).toBeChecked();
});

test("media: search, add, and tap +1 fast without losing count", async ({ page }) => {
  await page.goto("/media/new");
  await page.getByLabel("Title").fill("star");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("listitem").filter({ hasText: "Star Voyage II" }).getByRole("button", { name: "Watching" }).click();
  await expect(page.getByText("In your list")).toBeVisible();
  await page.goto("/media");
  const plus = page.getByRole("button", { name: "One more of Star Voyage II" });
  for (let i = 0; i < 7; i++) await plus.click();
  await expect(page.getByText("7/12")).toBeVisible();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByText("7/12")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Anime/ })).toBeVisible();
});

test("media: import only the AniList titles you choose", async ({ page }) => {
  await page.goto("/media/import");
  await page.getByLabel("AniList username").fill("asha");
  await page.getByRole("button", { name: "Read lists" }).click();
  await page.getByLabel(/anime: completed/i).uncheck();
  await page.getByRole("button", { name: "Choose" }).last().click();
  await page.getByLabel("Paper Moon").uncheck();
  await page.getByRole("button", { name: "Import 1" }).click();
  await expect(page.getByText("Added 1")).toBeVisible();
  await page.goto("/media");
  await expect(page.getByText("Quiet Harbour").first()).toBeVisible();
  await expect(page.getByText("Paper Moon")).toHaveCount(0);
});

test("daily photo on a computer: Take photo opens the camera itself", async ({ browser }) => {
  const computer = await browser.newContext({ baseURL: "http://127.0.0.1:43217", storageState: "test-results/phone.json", viewport: { width: 1280, height: 850 }, isMobile: false, hasTouch: false, permissions: ["camera"] });
  const page = await computer.newPage();
  await page.goto("/photos");
  await page.getByText("Take photo").click();
  await expect.poll(() => page.getByLabel("Camera").evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Take it" }).click();
  await expect(page.getByAltText("The photo you just took")).toBeVisible();
  await page.getByRole("button", { name: "Retake" }).click();
  await expect(page.getByText("Choose photo")).toBeVisible();
  await computer.close();
});

test("daily photo: choose, look, retake, save, replace", async ({ page }) => {
  await page.goto("/photos");
  const choose = page.getByLabel("Choose photo");
  await choose.setInputFiles({ name: "a.png", mimeType: "image/png", buffer: photo });
  await expect(page.getByAltText("The photo you just took")).toBeVisible();
  await page.getByRole("button", { name: "Retake" }).click();
  await expect(page.getByText("No photo yet today.")).toBeVisible();
  await expect(page.getByLabel("Take photo")).toHaveAttribute("capture", "environment");
  await page.getByLabel("Take photo").setInputFiles({ name: "b.png", mimeType: "image/png", buffer: photo });
  await page.getByLabel("Caption").fill("Desk");
  await page.getByRole("button", { name: "Save photo" }).click();
  await expect(page.getByText("Today's photo is in.")).toBeVisible();
  await page.getByAltText("Desk").click();
  const viewer = page.getByRole("dialog", { name: "Photos" });
  await expect(viewer.getByText("Desk")).toBeVisible();
  await viewer.getByRole("button", { name: "Close" }).click();
  await expect(viewer).toHaveCount(0);

  // With a second one, moving along shows its caption.
  await page.getByLabel("Choose photo").setInputFiles({ name: "c.png", mimeType: "image/png", buffer: photo });
  await page.getByLabel("Caption").fill("Older");
  await page.getByLabel("Day", { exact: true }).fill("2026-01-02");
  await page.getByRole("button", { name: "Save photo" }).click();
  await page.getByAltText("Older").click();
  await expect(viewer.getByText("Older")).toBeInViewport();
  await page.keyboard.press("ArrowLeft");
  await expect(viewer.getByText("Desk")).toBeInViewport();
  await expect(viewer.getByText("Older")).not.toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
});

test("voice: record, save once, turn into an idea", async ({ page }) => {
  await page.goto("/voice");
  await page.getByRole("button", { name: "Record" }).click();
  await page.waitForTimeout(1_200);
  await page.getByRole("button", { name: "Stop" }).click();
  await page.getByLabel("Title").first().fill("Song idea");
  await page.getByRole("button", { name: "Save", exact: true }).dblclick();
  await expect(page.getByText("Song idea")).toHaveCount(1);
  await page.getByRole("button", { name: "Make it an idea" }).click();
  await expect(page.getByText("Now an idea")).toBeVisible();
  await page.goto("/ideas");
  await expect(page.getByText("Song idea")).toBeVisible();
});

test("notes: write, link, tag, search", async ({ page }) => {
  await page.goto("/notes/new");
  await page.getByLabel("Title").fill("Trip plan");
  await page.getByLabel("Note", { exact: true }).fill("Pack light. See [[Packing list]].");
  await page.getByLabel(/Tags/).fill("travel/goa");
  await page.getByRole("button", { name: "Create note" }).click();
  await expect(page.getByText("Pack light.")).toBeVisible();
  await page.goto("/notes?tag=travel");
  await expect(page.getByText("Trip plan")).toBeVisible();
  await page.goto("/notes");
  await page.getByLabel("Search notes").fill("packing");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("Trip plan")).toBeVisible();
});

test("the small ones: idea, meditation, practice, measure, birthday", async ({ page }) => {
  await page.goto("/ideas");
  await page.getByLabel("Idea", { exact: true }).fill("Build a kite");
  await page.getByRole("button", { name: "Capture" }).dblclick();
  await expect(page.getByText("Build a kite")).toHaveCount(1);
  await page.goto("/practice");
  await page.getByLabel("Problem", { exact: true }).fill("Two Sum");
  await page.getByRole("button", { name: "Log it" }).click();
  await expect(page.getByText("Two Sum")).toBeVisible();
  await page.goto("/metrics");
  await page.getByRole("button", { name: "Sleep hours" }).click();
  await expect(page.getByLabel("Sleep today (hours)")).toBeVisible();
  await page.getByLabel("Sleep today (hours)").fill("7.5");
  await page.getByRole("button", { name: "Save Sleep" }).click();
  await expect(page.getByText("7.5").first()).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Body weight");
  await page.getByRole("button", { name: "Add measure" }).click();
  await page.getByRole("link", { name: "Body weight" }).click();
  await expect(page.getByRole("heading", { name: "Body weight" })).toBeVisible();
  await page.getByLabel("Value", { exact: true }).fill("70.5");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("70.5").first()).toBeVisible();
  await page.getByRole("button", { name: `Delete ${today()}` }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await expect(page.getByRole("button", { name: `Delete ${today()}` })).toBeFocused();
  await expect(page.getByText("70.5").first()).toBeVisible();
  await page.getByRole("button", { name: "Delete Body weight" }).click();
  await page.getByRole("button", { name: "Delete this measure" }).click();
  await page.waitForURL("**/metrics");
  await expect(page.getByRole("link", { name: "Sleep" })).toBeVisible();
  await expect(page.getByText("Body weight")).toBeHidden();
  await page.goto("/calendar/special");
  await page.getByLabel("Name").fill("Ravi");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Ravi")).toBeVisible();
});

test("calendar: a day has its events, and everything planned for it", async ({ page }) => {
  await page.goto("/calendar/new");
  await page.locator("main").getByRole("textbox").first().fill("Dinner with Meera");
  await page.locator("main").getByRole("button", { name: /save|create|add/i }).last().click();
  await page.waitForURL((u) => !u.pathname.endsWith("/new"));
  await page.goto("/calendar");
  const events = page.getByRole("region", { name: "Events", exact: true }), planned = page.getByRole("region", { name: "Planned", exact: true });
  await expect(events.getByText("Dinner with Meera")).toBeVisible();
  await expect(planned.getByRole("link", { name: /Stretch.*Done/ })).toBeVisible();
  await expect(planned.getByRole("link", { name: /No sugar.*day 1 of/ })).toBeVisible();
  await expect(planned.getByRole("link", { name: /Renew passport.*Done/ })).toBeVisible();
  await expect(planned.getByText(/\d+ of \d+ done/)).toBeVisible();
  await expect(page.getByText("Dinner with Meera")).toHaveCount(2); // here and in Coming up, never a third time
});

test("reminders: switch one on, change its time, add your own, pause it", async ({ page }) => {
  await page.goto("/settings/reminders");
  const money = page.getByRole("switch", { name: /Money due today/ });
  await money.click();
  await expect(money).toBeChecked();
  const at = page.getByLabel("Time for Money due today");
  await at.fill("07:15"); await at.blur();
  await page.waitForTimeout(500); await page.reload();
  await expect(at).toHaveValue("07:15");
  await page.getByLabel("Which one?").selectOption({ label: "Stretch" });
  await page.getByRole("button", { name: "Add reminder" }).click();
  await expect(page.getByText("Quiet once you've done it")).toBeVisible();
  await page.getByRole("button", { name: "Pause the reminder for Stretch" }).click();
  await expect(page.getByText("Quiet once you've done it, paused")).toBeVisible();
});

test("10,000 steps: 8,000 shows as part done, and a rest day keeps the streak", async ({ page }) => {
  await page.goto("/guide");
  await page.locator("summary").filter({ hasText: "Habits" }).click();
  await page.getByRole("link", { name: "Walk 10,000 steps a day" }).click();
  await expect(page.getByLabel("Name")).toHaveValue("Walk 10,000 steps");
  await page.locator("main").getByRole("button", { name: /save|create|add|start/i }).last().click();
  await page.waitForURL((u) => !u.pathname.endsWith("/new"));
  await page.goto("/");
  const row = page.getByRole("button", { name: /^(?!More).*Walk 10,000/ });
  await row.click();
  await page.getByLabel("How much today (steps)").fill("8000");
  await page.getByRole("button", { name: "Save", exact: true }).first().click(); // the other one is Money's, further down
  await expect(row).toContainText("8,000 / 10,000 steps · 80%");
  await page.reload();
  await expect(row).toContainText("8,000 / 10,000 steps · 80%");
  await page.getByRole("button", { name: "More for Walk 10,000 steps" }).click();
  await page.getByRole("button", { name: "Rest today" }).click();
  await expect(row).toContainText("Resting today");
  await expect(page.getByText("All done today")).toBeVisible(); // the rest of the list was done
  await page.getByRole("button", { name: "More for Walk 10,000 steps" }).click();
  await page.getByRole("button", { name: "Not resting after all" }).click();
  await expect(row).toContainText("80%");
});

test("the plus: fill in today on the spot, and choose what shows", async ({ page }) => {
  await page.goto("/calendar");
  const plus = page.getByRole("button", { name: "Fill in today" }), sheet = page.getByRole("dialog", { name: "Fill in today" });
  await plus.click();
  await expect(sheet.getByRole("button", { name: /^(?!More).*Walk 10,000/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await plus.click();
  await sheet.getByRole("button", { name: /^(?!More).*Walk 10,000/ }).click();
  await sheet.getByRole("button", { name: "Did it all" }).click();
  await expect(sheet.getByText("All done today")).toBeVisible();
  await sheet.getByLabel("Sleep today (hours)").fill("6");
  await sheet.getByLabel("Sleep today (hours)").press("Enter");
  await sheet.getByLabel("On your mind").fill("Buy a lamp");
  await sheet.getByRole("button", { name: "Task", exact: true }).click();
  await expect(sheet.getByText("Saved as a task")).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Buy a lamp" })).toBeVisible();
  await sheet.getByRole("button", { name: "Done: Buy a lamp" }).click();
  await expect(sheet.getByRole("link", { name: "Buy a lamp" })).toBeHidden();
  await sheet.getByLabel(/^Calories/).fill("1900");
  await sheet.getByLabel(/^Calories/).press("Tab");
  await sheet.getByRole("button", { name: "Choose" }).click();
  await sheet.getByLabel("Stretch").uncheck();
  await sheet.getByRole("checkbox", { name: "Money" }).uncheck();
  await page.route("**/api/quick", (r) => (r.request().method() === "PUT" ? r.abort() : r.continue()));
  await sheet.getByRole("button", { name: "Fitness" }).click();
  await expect(sheet.getByText("That change didn't save")).toBeVisible();
  await page.unroute("**/api/quick");
  await sheet.getByRole("button", { name: "Try again" }).click();
  await expect(sheet.getByText("That change didn't save")).toBeHidden();
  await expect(sheet.getByRole("button", { name: "Move Habits up" })).toBeDisabled();
  for (let i = 0; i < 8 && await sheet.getByRole("button", { name: "Move On your mind up" }).isEnabled(); i++) await sheet.getByRole("button", { name: "Move On your mind up" }).click();
  await sheet.getByRole("button", { name: "Done", exact: true }).click();
  await expect(sheet.getByText("Stretch")).toBeHidden();
  await expect(sheet.getByLabel("Amount")).toBeHidden();
  await page.reload();
  await plus.click();
  await expect(sheet.getByRole("button", { name: /^(?!More).*Walk 10,000/ })).toBeVisible();
  await expect(sheet.getByText("Stretch")).toBeHidden();
  await expect(sheet.locator("section, h2, h3").filter({ hasText: /^(On your mind|Habits|Food)/ }).first()).toContainText("On your mind"); // moved to the top
  await sheet.getByRole("link", { name: "Fitness" }).click();
  await expect(page).toHaveURL(/fitness\/new/);
  await expect(sheet).toBeHidden();
  await plus.click();
  await sheet.getByRole("link", { name: "Everything you can track" }).click();
  await expect(page).toHaveURL(/track/);
  await expect(sheet).toBeHidden();
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^(?!More).*Stretch/ })).toBeVisible(); // hidden there, not here
});

test("levels: a treat is priced, taken and given back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /^Level \d/ }).click();
  await expect(page.getByRole("heading", { name: "Levels" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: /^Craft/ })).toBeVisible();
  await page.getByLabel("Treat").fill("One episode");
  await page.getByLabel("Coins").fill("5");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Take One episode" }).dblclick();
  await page.getByText("Taken lately").click();
  await expect(page.getByRole("button", { name: "Undo One episode" })).toHaveCount(1);
  await page.getByRole("button", { name: "Undo One episode" }).click();
  await expect(page.getByText("Taken lately")).toBeHidden();
});

test("food: goals from copied totals, and a recipe kept, cooked from and deleted", async ({ page }) => {
  await page.goto("/food/targets");
  await page.getByLabel(/calories|kcal/i).first().fill("2000");
  await page.locator("main").getByRole("button", { name: /save/i }).click();
  await page.waitForURL("**/food/log");
  await page.getByLabel(/^Calories/).fill("1950");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Hit", { exact: true })).toBeVisible();
  await expect(page.getByText(/All goals hit/)).toHaveCount(1);
  await page.getByRole("link", { name: "Food", exact: true }).first().click();
  await page.waitForURL("**/food");
  await page.getByRole("link", { name: "Add a recipe" }).first().click();
  await page.getByLabel("Name").fill("Dal");
  await page.getByLabel("Ingredients, one per line").fill("1 cup dal\nSalt");
  await page.getByLabel("Method, one step per line").fill("Boil\nTemper");
  await page.getByRole("button", { name: "Save recipe" }).dblclick();
  await expect(page.getByRole("heading", { name: "Dal", exact: true })).toBeVisible();
  await page.getByLabel("Salt").check();
  await expect(page.getByRole("listitem").filter({ hasText: "Temper" })).toBeVisible();
  await page.getByRole("button", { name: "Delete Dal" }).click();
  await page.getByRole("alertdialog", { name: "Delete this recipe?" }).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Dal", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Delete Dal" }).click();
  await page.goBack(); // the question goes with the page it was about
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await page.goForward();
  await page.getByRole("button", { name: "Delete Dal" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No recipes yet")).toBeVisible();
});

test("Track has challenges, and a strict 75 days is ready to start", async ({ page }) => {
  await page.goto("/track");
  await expect(page.getByRole("link", { name: /^Challenges.*2 running/ })).toBeVisible();
  await page.getByRole("link", { name: "Add to Challenges" }).click();
  await page.getByRole("button", { name: "75 days, strict" }).click();
  await expect(page.getByLabel("Challenge name")).toHaveValue("75 days, strict");
  await expect(page.getByText(/progress photo/).or(page.locator('input[value*="progress photo"]')).first()).toBeVisible();
});

test("every page opens, fits the phone, and lights the right tab", async ({ page }) => {
  test.setTimeout(90_000);
  const pages = (readdirSync("src/app/(app)", { recursive: true }) as string[]).filter((f) => f.endsWith("page.tsx") && !f.includes("[")).map((f) => `/${f.replace(/\/?page\.tsx$/, "")}`);
  const wrong: string[] = [];
  for (const path of pages) {
    const r = await page.goto(path);
    if (r?.status() !== 200) wrong.push(`${path} answered ${r?.status()}`);
    const seen = await page.evaluate(() => ({
      extra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      lit: document.querySelectorAll('nav [aria-current="page"]').length,
      broken: /couldn.t load|Something went wrong/i.test(document.body.innerText),
      nameless: [...document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea")].filter((el) => {
        const e = el as HTMLInputElement;
        return e.checkVisibility() && !(e.innerText?.trim() || e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.labels?.length || e.title);
      }).map((el) => el.outerHTML.slice(0, 90)),
    }));
    if (seen.extra > 1) wrong.push(`${path} is ${seen.extra}px too wide`);
    if (!seen.lit) wrong.push(`${path} lights no tab`);
    if (seen.broken) wrong.push(`${path} has a section that failed`);
    for (const el of seen.nameless) wrong.push(`${path} has a control with no name: ${el}`);
  }
  expect(wrong).toEqual([]);
});

test("every page is readable and usable with a screen reader, light and dark", async ({ context }) => {
  test.setTimeout(120_000);
  const left = (readdirSync("src/app/(app)", { recursive: true }) as string[]).filter((f) => f.endsWith("page.tsx") && !f.includes("["))
    .flatMap((f) => (["dark", "light"] as const).map((scheme) => ({ path: `/${f.replace(/\/?page\.tsx$/, "")}`, scheme })));
  const wrong: string[] = [];
  // Reading only, so three tabs can share the list.
  await Promise.all([1, 2, 3].map(async () => {
    const page = await context.newPage();
    for (let next = left.shift(); next; next = left.shift()) {
      const { path, scheme } = next;
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme: scheme });
      await page.goto(path);
      await page.evaluate(axe);
      wrong.push(...await page.evaluate(async (at) => {
        const { axe } = window as unknown as { axe: { run: (o: object) => Promise<{ violations: { id: string; nodes: { target: string[]; failureSummary: string }[] }[] }> } };
        const { violations } = await axe.run({ runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] });
        return violations.flatMap((v) => v.nodes.map((n) => `${at} ${v.id}: ${n.target.join(" ")} ${n.failureSummary.split("\n")[1]?.trim()}`));
      }, `${path} (${scheme})`));
    }
    await page.close();
  }));
  expect(wrong).toEqual([]);
});

test("getting around: Home, Track, Calendar, Review", async ({ page }) => {
  await page.goto("/");
  await tab(page, "Track");
  await expect(page.getByRole("heading", { name: "Track" })).toBeVisible();
  await page.getByRole("link", { name: /^Hobbies/ }).click();
  await expect(page.getByRole("heading", { name: "Hobbies" })).toBeVisible();
  await tab(page, "Review");
  await page.getByRole("link", { name: "Summary", exact: true }).click();
  await page.getByRole("link", { name: "All time" }).click();
  await expect(page.getByRole("link", { name: /^Workouts/ })).toBeVisible();
  await page.getByRole("link", { name: "Day", exact: true }).click();
  await expect(page.getByText("Today", { exact: true }).last()).toBeVisible();
  await tab(page, "Review");
  await page.getByRole("link", { name: "Goals", exact: true }).click();
  await expect(page.getByText("Ten hours of guitar")).toBeVisible();
  await tab(page, "Calendar");
  await tab(page, "Home");
  await expect(page.getByRole("heading", { name: /Asha$/ })).toBeVisible();
});

test("backup: save a file, refuse a bad one, restore the good one", async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto("/settings");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Save a backup file" }).click()]);
  const file = readFileSync(await download.path());
  expect(download.suggestedFilename()).toMatch(/^atlas-.*\.atlas$/);
  const restore = page.getByLabel("Restore from a backup");
  await restore.setInputFiles({ name: "x.atlas", mimeType: "application/octet-stream", buffer: Buffer.from("nonsense") });
  await page.getByRole("alertdialog", { name: /Replace everything/ }).getByRole("button", { name: "Replace" }).click();
  await expect(page.getByText(/Nothing was changed/)).toBeVisible({ timeout: 15_000 });
  await restore.setInputFiles({ name: "good.atlas", mimeType: "application/octet-stream", buffer: file });
  await page.getByRole("alertdialog", { name: /Replace everything/ }).getByRole("button", { name: "Replace" }).click();
  await expect(page.getByText(/records checked/)).toBeVisible({ timeout: 25_000 });
});

test("reset: asks properly, and does nothing until you type it", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Reset everything" }).click();
  const go = page.getByRole("button", { name: "Clear everything" });
  await expect(go).toBeDisabled();
  await page.getByLabel("Type RESET to confirm").fill("rese");
  await expect(go).toBeDisabled();
  await page.getByLabel("Type RESET to confirm").fill("reset");
  await go.click();
  await expect(page.getByText("Cleared. Starting Atlas again")).toBeVisible({ timeout: 10_000 });
});
