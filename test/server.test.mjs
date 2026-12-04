import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const cli = join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "cli.js");

test("internal /__framenv/ assets are served", async () => {
  const base = mkdtempSync(join(tmpdir(), "framenv-server-"));
  mkdirSync(join(base, "framenv"));
  const port = 47431;
  const child = spawn(process.execPath, [cli, "--agent", "none", "-p", String(port), join(base, "framenv")], {
    cwd: base,
    env: { ...process.env, FRAMENV_HOME: join(base, "registry") },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    await new Promise((ok, fail) => {
      child.once("error", fail);
      child.stdout.on("data", (d) => String(d).includes("serving") && ok());
      child.once("exit", () => fail(new Error("server exited early")));
    });
    for (const file of ["base.css", "gallery.css", "gallery.js", "export.js", "client.js", "tailwind.js"]) {
      const res = await fetch(`http://127.0.0.1:${port}/__framenv/${file}`);
      assert.equal(res.status, 200, file);
      await res.arrayBuffer();
    }
  } finally {
    child.kill();
  }
});

test("summarizeEdits maps changed files to screens, components and the theme", async () => {
  const { summarizeEdits } = await import("../dist/server.js");
  const screens = [{ path: "home/", title: "Home" }, { path: "settings/", title: "Settings" }, { path: "settings/profile/", title: "Profile" }];
  const files = ["settings/profile/index.html", "home/logo.png", "components/header.html", "components/gone.html", "theme.css", "old/index.html"];
  assert.deepEqual(summarizeEdits(files, screens, ["header", "tabbar"]), {
    screens: ["home/", "settings/profile/"],
    components: ["header"],
    theme: true,
  });
  assert.deepEqual(summarizeEdits([], screens, []), { screens: [], components: [], theme: false });
});
