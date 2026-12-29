#!/usr/bin/env node
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const pinnedMode = null;
const mode = pinnedMode ?? process.env.DESTINA3D_MODE ?? "staging";
const origins = {
  local: "http://localhost:3000",
  staging: "https://staging.destina3d.com",
  production: "https://destina3d.com",
};
if (!Object.hasOwn(origins, mode)) throw Error("Invalid DESTINA3D_MODE");
const studio = origins[mode];
const dir = join(homedir(), ".destina3d-connect");
const session = join(
  dir,
  mode === "local" ? "session.json" : mode + "-session.json",
);

async function login() {
  if (mode === "production")
    throw Error("Configure production OAuth in your MCP client.");
  const nonce = randomBytes(24).toString("hex");
  const server = createServer(async (req, res) => {
    const port = server.address()?.port;
    if (
      req.headers.origin !== studio ||
      req.headers.host !== "127.0.0.1:" + port ||
      req.url !== "/approve"
    ) {
      res.writeHead(403).end();
      return;
    }
    res.setHeader("Access-Control-Allow-Origin", studio);
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "POST");
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/plain" }).end(nonce);
      return;
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204).end();
      return;
    }
    if (
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.writeHead(400).end();
      return;
    }
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 512) throw Error();
      }
      const data = JSON.parse(body);
      if (
        data.nonce !== nonce ||
        typeof data.token !== "string" ||
        !/^[a-f0-9]{64}$/.test(data.token) ||
        !server.listening
      )
        throw Error();
      server.close();
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const temp = session + "." + randomBytes(10).toString("hex");
      await writeFile(
        temp,
        JSON.stringify({ token: data.token, expires: Date.now() + 600000 }),
        { mode: 0o600, flag: "wx" },
      );
      await rename(temp, session);
      res.writeHead(204, { Connection: "close" }).end();
      console.log("Connected. Run tools to see approved actions.");
    } catch {
      res.writeHead(400).end();
      if (!server.listening) process.exitCode = 1;
    }
  });
  server.listen(0, "127.0.0.1", () => {
    console.log(
      "Open this link on this computer within 3 minutes. Sign in and enable submissions for a new game:",
    );
    console.log(
      studio +
        "/studio?tab=connections#pair=" +
        server.address().port +
        "." +
        nonce,
    );
  });
  setTimeout(() => {
    if (server.listening) {
      server.close();
      server.closeAllConnections();
      console.error("Approval timed out. Run login again.");
      process.exitCode = 1;
    }
  }, 180000).unref();
}

async function forward(message) {
  const local = mode !== "production";
  if (
    process.env.DESTINA3D_MCP_URL &&
    process.env.DESTINA3D_MCP_URL !== studio + "/mcp"
  )
    throw Error();
  const url = new URL(studio + "/mcp");
  let token = local ? undefined : process.env.DESTINA3D_TOKEN;
  if (local && !token) {
    const saved = JSON.parse(await readFile(session, "utf8"));
    if (saved.expires > Date.now()) token = saved.token;
  }
  if (!token) throw Error();
  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(message),
  });
  if (!response.ok) throw Error();
  if (response.status !== 202 && message.id !== undefined)
    return await response.json();
}

async function serve() {
  for await (const line of createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  })) {
    let request;
    try {
      request = JSON.parse(line);
      if (
        !request ||
        request.jsonrpc !== "2.0" ||
        typeof request.method !== "string"
      )
        throw Error();
      const result = await forward(request);
      if (result) console.log(JSON.stringify(result));
    } catch {
      if (request?.id !== undefined)
        console.log(
          JSON.stringify({
            jsonrpc: "2.0",
            id: request.id,
            error: {
              code: -32000,
              message:
                "Check the Destina 3D connection and run login again if access expired.",
            },
          }),
        );
    }
  }
}
switch (process.argv[2]) {
  case "tools":
  case "call": {
    try {
      const request = { jsonrpc: "2.0", id: 1, method: "tools/list" };
      if (process.argv[2] === "call") {
        if (!process.argv[3] || process.stdin.isTTY) throw Error();
        let input = "";
        process.stdin.setEncoding("utf8");
        for await (const chunk of process.stdin) {
          input += chunk;
          if (input.length > 65536) throw Error();
        }
        request.method = "tools/call";
        request.params = {
          name: process.argv[3],
          arguments: JSON.parse(input),
        };
      }
      const reply = await forward(request);
      console.log(JSON.stringify(reply));
      if (!reply?.result || reply.result.isError) process.exitCode = 1;
    } catch {
      console.error(
        "Check JSON input and access. Run login if expired. Check status before retrying a submission.",
      );
      process.exitCode = 1;
    }
    break;
  }
  case "login":
    await login();
    break;
  case "logout":
    await rm(session, { force: true });
    console.log(
      "Local session removed. Revoke access in Studio → Connections.",
    );
    break;
  case undefined:
  case "stdio":
    await serve();
    break;
  default:
    console.error("destina3d-connect [login|tools|call NAME|stdio|logout]");
    process.exitCode = 1;
}
