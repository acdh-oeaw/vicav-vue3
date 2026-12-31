import { expect, test } from "@playwright/test";

test.describe("home page", () => {
	test("should have document title", async ({ page }) => {
		await page.goto("/");
		await expect(page).toHaveTitle("Home | SHAWI");
	});

	// https://github.com/acdh-oeaw/vicav-vue3/issues/135
	test("should fall back to the default preview image without a logo image", async ({ page }) => {
		await page.goto("/");
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			"content",
			"/opengraph-image.png",
		);
	});

	// We have not decided what initial windows should be visible
	// eslint-disable-next-line playwright/no-skipped-test
	test.skip("should show initial windows", async ({ page }) => {
		await page.goto("/");
		await expect(
			page
				.locator("div")
				.filter({ hasText: /^Mission$/ })
				.nth(1),
		).toBeVisible();
		await expect(
			page
				.locator("div")
				.filter({ hasText: /^News$/ })
				.nth(1),
		).toBeVisible();
	});

	// We have not decided what initial windows should be visible
	// eslint-disable-next-line playwright/no-skipped-test
	test.skip("should open window menu with appropriate entries", async ({ page }) => {
		await page.goto("/");
		await expect(page.getByRole("menuitem", { name: "Windows" })).toBeVisible();
		await page.getByRole("menuitem", { name: "Windows" }).click();
		await expect(page.getByRole("menuitem", { name: "Mission" })).toBeVisible();
		await expect(page.getByRole("menuitem", { name: "News" })).toBeVisible();
	});

	test("should show footer bar with imprint link", async ({ page }) => {
		await page.goto("/");
		await expect(page.getByRole("link", { name: "Imprint" })).toBeVisible();
	});

	test("should open extended footer", async ({ page }) => {
		await page.goto("/");
		const footer = page.getByRole("contentinfo");
		await footer.getByRole("button", { name: "Expand footer" }).first().hover();

		await expect(page.getByText("CONTACT")).toBeVisible();
		await expect(footer).toHaveCSS("transform", "none");

		await page.mouse.move(0, 0);
		await expect(page.getByText("CONTACT")).not.toBeInViewport();
	});

	// https://github.com/acdh-oeaw/vicav-vue3/issues/439
	test("should keep header in place when following in-page links", async ({ page }) => {
		await page.goto("/");
		const header = page.getByRole("banner");
		const menuItem = page.getByText("Dictionary Documentation").first();
		// clicks before hydration are lost
		await expect(async () => {
			if (!(await menuItem.isVisible()))
				await header.getByText("Dictionary", { exact: true }).click({ timeout: 2000 });
			await expect(menuItem).toBeVisible({ timeout: 1000 });
		}).toPass({ timeout: 15_000 });
		await menuItem.click();

		const target = page.locator('[id="index.xml-body.1_div.3"]');
		await expect(target).toBeAttached({ timeout: 15_000 });
		await expect(target).not.toBeInViewport();
		await page.locator('a.toc[href="#index.xml-body.1_div.3"]').click();

		await expect(target).toBeInViewport();
		expect((await header.boundingBox())?.y).toBe(0);
	});
});
