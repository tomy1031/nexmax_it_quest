import { expect, type Page } from "@playwright/test";

/** 前の 日の 夜の 地図で、会社までの 行き方を 調べる。打ち直す ときは 先に 消す。 */
export async function searchCommute(page: Page, query = "ネクストメイク") {
  await expect(page.getByTestId("nav-destination")).toBeVisible();
  const clear = page.getByTestId("nav-edit");
  if (await clear.isVisible()) await clear.click();
  await page.getByTestId("nav-destination").fill(query);
  await page.getByTestId("nav-place").click();
  await expect(page.getByTestId("nav-details")).toBeVisible();
}

/** 経路だけが展開され、乗る・乗りかえる・降りるが一つの順で読める。 */
export async function expectItinerary(page: Page, fromHome = false) {
  const list = page.getByTestId("nav-details").locator(".nav-itinerary");
  const steps = list.locator(":scope > li");
  // 前の 日の 夜は 自宅から 天王寺駅まで 歩く 分が 2つ 増える
  const home = fromHome ? ["home", "walk-home"] : [];
  await expect(steps).toHaveCount(7 + home.length);
  expect(
    await steps.evaluateAll((items) =>
      items.map((item) => item.getAttribute("data-step") ?? item.getAttribute("data-line")),
    ),
  ).toEqual([...home, "departure", "M", "transfer", "C", "arrival", "walk", "destination"]);
  for (const [index, labels] of [
    [0, ["天王寺"]],
    [1, ["御堂筋線", "5駅"]],
    [2, ["本町", "乗りかえ"]],
    [3, ["中央線", "1駅"]],
    [4, ["阿波座"]],
    [5, ["歩きます"]],
    [6, ["ネクストメイク"]],
  ] as const) {
    const labelText = await steps.nth(index + home.length).evaluate((item) => {
      const copy = item.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("rt").forEach((reading) => reading.remove());
      return copy.textContent ?? "";
    });
    for (const label of labels) expect(labelText).toContain(label);
  }
  return list;
}
