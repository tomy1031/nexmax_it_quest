import { expect, type Page } from "@playwright/test";

export async function searchCommute(page: Page, query = "あわざ", referenceOnly = false) {
  await expect(page.getByTestId("nav-result")).toHaveCount(0);
  await page.getByTestId("nav-destination").fill(query);
  await page.getByTestId("nav-place").click();
  await page.getByTestId("nav-directions").click();
  await expect(page.getByTestId("nav-result")).toHaveCount(0);
  await page.getByTestId("nav-train").click();
  await expect(page.getByTestId(referenceOnly ? "nav-details" : "nav-result")).toBeVisible();
}

/** 経路だけが展開され、乗る・乗りかえる・降りるが一つの順で読める。 */
export async function expectItinerary(page: Page) {
  const list = page.getByTestId("nav-details").locator(".nav-itinerary");
  const steps = list.locator(":scope > li");
  await expect(steps).toHaveCount(7);
  expect(
    await steps.evaluateAll((items) =>
      items.map((item) => item.getAttribute("data-step") ?? item.getAttribute("data-line")),
    ),
  ).toEqual(["departure", "M", "transfer", "C", "arrival", "walk", "destination"]);
  for (const [index, labels] of [
    [0, ["天王寺"]],
    [1, ["御堂筋線", "5駅"]],
    [2, ["本町", "乗りかえ"]],
    [3, ["中央線", "1駅"]],
    [4, ["阿波座"]],
    [5, ["歩きます"]],
    [6, ["会社"]],
  ] as const) {
    const labelText = await steps.nth(index).evaluate((item) => {
      const copy = item.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("rt").forEach((reading) => reading.remove());
      return copy.textContent ?? "";
    });
    for (const label of labels) expect(labelText).toContain(label);
  }
  return list;
}
