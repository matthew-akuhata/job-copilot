import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL, loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("uses defaults", () => {
    const c = loadConfig({});
    expect(c.model).toBe(DEFAULT_MODEL);
    expect(c.experiencePath).toBe("data/experience.md");
    expect(c.anthropicApiKey).toBeUndefined();
  });

  it("prefers APP_ANTHROPIC_API_KEY over ANTHROPIC_API_KEY", () => {
    expect(loadConfig({ APP_ANTHROPIC_API_KEY: "a", ANTHROPIC_API_KEY: "b" }).anthropicApiKey).toBe("a");
    expect(loadConfig({ ANTHROPIC_API_KEY: "b" }).anthropicApiKey).toBe("b");
  });
});
