/**
 * Loaded before Remotion (node --import). Remotion opens its preview and render pages on the whole network and has no
 * setting for it, so every server in that process is kept on this computer and answers only its own page.
 */
import { Server, type IncomingMessage, type ServerResponse } from "node:http";
import { Server as NetServer, type ListenOptions } from "node:net";

const LOOPBACK = "127.0.0.1";
const LOCAL_NAMES: readonly string[] = ["localhost", LOOPBACK];
const OWN_SITES: readonly string[] = ["same-origin", "none"];
const FORBIDDEN = 403;

const nameOf = (host: string) => host.replace(/:\d+$/, "");

/** Another website open in the browser can send requests here too, also under a name of its own that points here. */
const isOwn = ({ headers }: IncomingMessage) => {
  const { host = "", origin } = headers;
  if (!LOCAL_NAMES.includes(nameOf(host))) return false;
  if (origin !== undefined && origin !== `http://${host}`) return false;
  const site = headers["sec-fetch-site"];
  return site === undefined || OWN_SITES.includes(String(site)) || headers["sec-fetch-mode"] === "navigate";
};

const listen = NetServer.prototype.listen;
NetServer.prototype.listen = function (this: NetServer, ...args: unknown[]) {
  const [first, ...rest] = args;
  const isOptions = typeof first === "object" && first !== null;
  const options: ListenOptions = isOptions ? { ...first, host: LOOPBACK } : { port: typeof first === "function" ? 0 : Number(first ?? 0), host: LOOPBACK };
  const isPipe = isOptions ? "path" in first : typeof first === "string" && Number.isNaN(Number(first));
  if (isPipe) return Reflect.apply(listen, this, args);
  const done = typeof first === "function" ? first : rest.find((arg) => typeof arg === "function");
  return Reflect.apply(listen, this, done === undefined ? [options] : [options, done]);
} as typeof listen;

const emit = Server.prototype.emit;
Server.prototype.emit = function (this: Server, event: string, ...args: unknown[]) {
  if (event !== "request") return Reflect.apply(emit, this, [event, ...args]);
  const [request, response] = args as [IncomingMessage, ServerResponse];
  if (isOwn(request)) {
    response.setHeader("Content-Security-Policy", "frame-ancestors 'self'");
    return Reflect.apply(emit, this, [event, ...args]);
  }
  response.writeHead(FORBIDDEN, { "Content-Type": "text/plain" }).end("This page only answers this computer");
  return true;
} as typeof emit;
