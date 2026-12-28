import { expect, test } from "vitest";
import { updateView, type Update } from "@/components/settings/use-updates";

const phone: Update = { auto: "off", version: "0.9.0", phase: "idle", note: "", percent: 0, allowed: true };
const newer: Update = { ...phone, found: "0.9.1", size: 139_224_236 };

test("nothing newer known: the button looks, and says so if there is none", () => {
  expect(updateView(phone)).toEqual({ label: "Check for an update", tap: "check", busy: false, about: "You have Atlas 0.9.0.", news: "" });
  expect(updateView({ ...phone, note: "You have the newest version." }).news).toBe("You have the newest version.");
});

test("a newer one: the button names it, with your version and the size", () => {
  expect(updateView(newer)).toEqual({ label: "Update to 0.9.1", tap: "install", busy: false, about: "You have 0.9.0. The download is 139 MB.", news: "" });
  expect(updateView({ ...newer, allowed: false }).news).toMatch(/may install apps/);
  expect(updateView({ ...newer, allowed: false, note: "Atlas couldn't reach GitHub." }).news).toBe("Atlas couldn't reach GitHub.");
});

test("busy means the button can't be tapped, and the download says how far it is", () => {
  expect(updateView({ ...phone, phase: "looking" })).toMatchObject({ label: "Looking…", busy: true });
  expect(updateView({ ...newer, phase: "downloading", percent: 43 })).toMatchObject({ label: "Downloading 43%", busy: true });
  expect(updateView({ ...newer, phase: "installing" })).toMatchObject({ label: "Installing…", busy: true });
});

test("when it waits for you there is always a button to go on", () => {
  expect(updateView({ ...newer, phase: "waiting" })).toMatchObject({ label: "Update now", tap: "install", busy: false });
  expect(updateView({ ...newer, phase: "asking" })).toMatchObject({ label: "Update to 0.9.1", tap: "install", busy: false });
});
