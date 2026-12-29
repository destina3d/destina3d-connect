import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { createInterface } from "node:readline";
const script = "destina3d-connect.mjs";
for (const mode of ["local", "staging"])
  test(
    "pair only with the selected Studio in " + mode,
    { timeout: 10000 },
    async (t) => {
      const home = await mkdtemp(join(tmpdir(), "destina-test-"));
      const env = { DESTINA3D_MODE: mode, HOME: home, USERPROFILE: home };
      const cli = spawn(process.execPath, [script, "login"], { env });
      t.after(async () => {
        cli.kill();
        await rm(home, { recursive: true, force: true });
      });
      const exit = once(cli, "exit");
      const lines = createInterface({ input: cli.stdout })[
        Symbol.asyncIterator
      ]();
      await lines.next();
      const link = new URL((await lines.next()).value);
      assert.equal(
        link.origin,
        mode === "local"
          ? "http://localhost:3000"
          : "https://staging.destina3d.com",
      );
      const [port, nonce] = link.hash.slice(6).split(".");
      const ready = await fetch("http://127.0.0.1:" + port + "/approve", {
        headers: { origin: link.origin },
      });
      assert.equal(await ready.text(), nonce);
      const send = (origin, code) =>
        fetch("http://127.0.0.1:" + port + "/approve", {
          method: "POST",
          headers: { origin, "Content-Type": "application/json" },
          body: JSON.stringify({ nonce: code, token: "f".repeat(64) }),
        });
      assert.equal((await send("https://example.org", nonce)).status, 403);
      assert.equal((await send(link.origin, "wrong")).status, 400);
      assert.equal((await send(link.origin, nonce)).status, 204);
      assert.equal((await exit)[0], 0);
      const path = join(
        home,
        ".destina3d-connect",
        mode === "local" ? "session.json" : "staging-session.json",
      );
      if (process.platform !== "win32")
        assert.equal((await stat(path)).mode & 0o777, 0o600);
      assert.equal(
        spawnSync(process.execPath, [script, "logout"], { env }).status,
        0,
      );
      await assert.rejects(stat(path), { code: "ENOENT" });
    },
  );
test("reject insecure remote targets and keep secrets out of errors", () => {
  const input =
    JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) + "\n";
  const result = spawnSync(process.execPath, [script], {
    input,
    encoding: "utf8",
    env: {
      DESTINA3D_MCP_URL: "http://example.org/mcp",
      DESTINA3D_TOKEN: "test-secret",
    },
  });
  assert.equal(JSON.parse(result.stdout).error.code, -32000);
  assert.doesNotMatch(result.stdout + result.stderr, /test-secret/);
});

test("repo login defaults to staging", async (t) => {
  const cli = spawn(process.execPath, [script, "login"], { env: {} });
  t.after(() => cli.kill());
  const lines = createInterface({ input: cli.stdout })[Symbol.asyncIterator]();
  await lines.next();
  assert.match(
    (await lines.next()).value,
    /^https:\/\/staging\.destina3d\.com\/studio\?tab=connections#pair=/,
  );
});

test("direct commands send scoped JSON-RPC without printing credentials", () => {
  for (const command of [["tools"], ["call", "resolve_game"]]) {
    const mock = `globalThis.fetch = async (url, opts) => {
      const req = JSON.parse(opts.body);
      if (url.href !== "https://destina3d.com/mcp" || opts.headers.Authorization !== "Bearer private-token") throw Error();
      return Response.json({result:req});
    }`;
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        "data:text/javascript," + encodeURIComponent(mock),
        script,
        ...command,
      ],
      {
        env: { DESTINA3D_MODE: "production", DESTINA3D_TOKEN: "private-token" },
        input: '{"slug":"example"}',
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 0);
    assert.doesNotMatch(result.stdout + result.stderr, /private-token/);
    const rpc = JSON.parse(result.stdout).result;
    assert.equal(
      rpc.method,
      command.length === 1 ? "tools/list" : "tools/call",
    );
    if (command.length > 1)
      assert.deepEqual(rpc.params, {
        name: command[1],
        arguments: { slug: "example" },
      });
  }
});
