import { describe, expect, test } from "vitest";

import { decidePush, tagFor } from "@/lib/push-decision";

describe("decidePush", () => {
  test("a clear retracts the slot regardless of client visibility", () => {
    const expected = { kind: "clear", tag: "ginger:herd" };
    expect(decidePush({ type: "clear", tag: "ginger:herd" }, false)).toEqual(expected);
    expect(decidePush({ type: "clear", tag: "ginger:herd" }, true)).toEqual(expected);
  });

  test("suppresses a show when a Ginger tab is visible", () => {
    expect(decidePush({ title: "claude needs you", tag: "ginger:herd" }, true)).toEqual({
      kind: "suppress",
    });
  });

  test("shows with the bridge-provided tag, renotify, and deep-link paneId", () => {
    expect(
      decidePush(
        {
          title: "2 agents need you",
          body: "claude, codex",
          tag: "ginger:herd",
          renotify: true,
          data: { paneId: "p1" },
        },
        false,
      ),
    ).toEqual({
      kind: "show",
      title: "2 agents need you",
      body: "claude, codex",
      tag: "ginger:herd",
      paneId: "p1",
      renotify: true,
    });
  });

  test("falls back to a per-pane tag, default title, empty body, and renotify off", () => {
    expect(decidePush({ data: { paneId: "test" } }, false)).toEqual({
      kind: "show",
      title: "Ginger",
      body: "",
      tag: "ginger:test",
      paneId: "test",
      renotify: false,
    });
  });

  test("a push with no paneId and no tag shares the generic 'ginger' slot", () => {
    expect(decidePush({ title: "hi" }, false)).toMatchObject({
      kind: "show",
      tag: "ginger",
      paneId: undefined,
    });
  });

  test("carries a settings target through so the tap can route there", () => {
    expect(
      decidePush(
        {
          title: "Ginger 0.12.0 available",
          body: "ginger-ctl.sh update",
          data: { target: "settings" },
        },
        false,
      ),
    ).toMatchObject({
      kind: "show",
      title: "Ginger 0.12.0 available",
      target: "settings",
      paneId: undefined,
    });
  });

  test("an agent push carries no target (defaults to the pane deep-link path)", () => {
    const decision = decidePush({ title: "claude needs you", data: { paneId: "p1" } }, false);
    expect(decision).toMatchObject({ kind: "show", paneId: "p1" });
    expect((decision as { target?: string }).target).toBeUndefined();
  });
});

describe("tagFor", () => {
  test("per-pane vs generic slot", () => {
    expect(tagFor("p1")).toBe("ginger:p1");
    expect(tagFor(undefined)).toBe("ginger");
  });
});
