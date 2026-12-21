import { test, expect } from "@playwright/test";
import { safeReturnTo } from "../src/lib/returnTo";

// After sign-in the app returns to the page the person was on. Only paths inside the app
// are allowed: anything else (other sites, "//host", backslashes) goes to "/".
test("safeReturnTo keeps internal paths and rejects everything else", () => {
  expect(safeReturnTo("/crisis-gatos/")).toBe("/crisis-gatos/");
  expect(safeReturnTo("/perfil/?x=1")).toBe("/perfil/?x=1");
  for (const bad of [undefined, null, 42, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)"]) {
    expect(safeReturnTo(bad)).toBe("/");
  }
});
