import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App.tsx";

describe("web app placeholder", () => {
  it("renders the app heading", () => {
    expect(renderToStaticMarkup(<App />)).toContain("practice-harness");
  });
});
