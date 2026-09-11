import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// IDs reales existentes en la base de datos de dev (ver docker-compose.dev.yml).
const ORDER_ID = "cmtwewvs50001vqywwsst6iv6";
const PUBLIC_TOKEN = "cCVwcxq6HmxcXVLHvxZtCdFjNW4TxTw1XZvokfNBo-I";

const pages = [
  { name: "dashboard", path: "/dashboard" },
  { name: "customers", path: "/customers" },
  { name: "items", path: "/items" },
  { name: "filament", path: "/filament" },
  { name: "orders", path: "/orders" },
  { name: "order-detail", path: `/orders/${ORDER_ID}` },
  { name: "queue", path: "/queue" },
  { name: "costing", path: "/costing" },
  { name: "labels", path: "/labels" },
  { name: "reports-accuracy", path: "/reports/accuracy" },
  { name: "public-order", path: `/p/${PUBLIC_TOKEN}` },
];

const themes = ["light", "dark"] as const;

for (const page of pages) {
  for (const theme of themes) {
    test(`a11y: ${page.name} (${theme})`, async ({ page: pw }) => {
      // Fuerza el tema de next-themes (localStorage "theme") antes de cargar la página.
      await pw.addInitScript((t) => {
        window.localStorage.setItem("theme", t);
      }, theme);

      await pw.goto(page.path);
      await pw.waitForLoadState("networkidle");

      const results = await new AxeBuilder({ page: pw })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();

       
      console.log(
        `[a11y] ${page.name} (${theme}): ${results.violations.length} violaciones`,
      );
      for (const v of results.violations) {
         
        console.log(
          `  - ${v.id} [${v.impact}] (${v.nodes.length} nodos): ${v.nodes
            .map((n) => n.target.join(" "))
            .join(" | ")}`,
        );
      }

      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
    });
  }
}
