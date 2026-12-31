import { expect, test } from "@playwright/test";

test.describe("home page", () => {
	test("should have document title", async ({ page }) => {
		await page.goto("/");
		await expect(page).toHaveTitle("Home | VICAV3.0 - Vienna Corpus of Arabic Varieties");
	});

	// https://github.com/acdh-oeaw/vicav-vue3/issues/135
	test("should use the instance logo as preview image", async ({ page }) => {
		await page.goto("/");
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			"content",
			/\/vicav\/images\/vicav_logo\.svg$/,
		);
	});

	test("should show initial windows", async ({ page }) => {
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
		await expect(
			page
				.locator("div")
				.filter({ hasText: /^All Bibl\. Locations on Map$/ })
				.nth(1),
		).toBeVisible();
	});

	test("should open window menu with appropriate entries", async ({ page }) => {
		await page.goto("/");
		await expect(page.getByRole("menuitem", { name: "Windows" })).toBeVisible();
		await page.getByRole("menuitem", { name: "Windows" }).click();
		await expect(page.getByRole("menuitem", { name: "Mission" })).toBeVisible();
		await expect(page.getByRole("menuitem", { name: "News" })).toBeVisible();
		await expect(page.getByRole("menuitem", { name: "All Bibl. Locations on Map" })).toBeVisible();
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
});
