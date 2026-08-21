// Platform dial shim. On POSIX the herdr API socket is a real AF_UNIX socket; on Windows (herdr
// Windows beta) the ".sock" path is a pointer file — the actual transport is a named pipe whose
// name is the full socket path (\\.\pipe\C:\...\herdr.sock). node:net opens both natively:
// net.connect(path) dials AF_UNIX on POSIX and a named pipe on win32.
//
// There is NO application-level handshake on either transport — herdr's `interprocess` local
// sockets carry the raw bytes ("Interprocess never inserts its own message framing or any other
// type of metadata into the stream"), so the same newline-delimited JSON-RPC speaks to both. A
// raw node:net client dialing the Unix socket was verified against a live herd on 2026-07-26.
//
// History note: this file once drove Bun.connect({unix}) on POSIX with manual short-write
// bookkeeping (write-drain.ts) because Bun's socket.write() accepted only what the kernel had
// room for. node:net's write() queues whatever the kernel won't take and returns a boolean, so
// that entire hazard class is gone with the Bun runtime; the drain branch was deleted in the
// Node port and `DialMode` survives only so GINGER_HERDR_DIAL stays a valid no-op knob.
import net from "node:net";

/**
 * Which dialer to use. Historically selected between Bun's native socket and node:net by
 * platform; since the Node port every value dials through node:net. Kept (and still read from
 * `GINGER_HERDR_DIAL`) so existing configs keep parsing; `auto` remains the default.
 */
export type DialMode = "auto" | "net" | "bun";

/**
 * herdr's Windows beta names its pipe after the full socket path. Pass through a value that is
 * already a pipe name (either slash direction) so an explicit HERDR_SOCKET_PATH=\\.\pipe\… works.
 */
export function toPipeName(socketPath: string): string {
  if (socketPath.startsWith("\\\\.\\pipe\\") || socketPath.startsWith("//./pipe/")) {
    return socketPath;
  }
  return "\\\\.\\pipe\\" + socketPath;
}

export type SockHandle = {
  /**
   * Hand a whole payload to the socket. Backpressure is the DIALER's problem, not the caller's:
   * node:net queues whatever the kernel won't take, so every byte is either delivered or the
   * connection fails loudly through `error`/`close`. Never returns a byte count — there is
   * nothing for a caller to retry.
   */
  write(data: string): void;
  flush(): void;
  /**
   * Closes the connection IMMEDIATELY — on win32 this is destroy(), not a graceful half-close,
   * so queued-but-unflushed data may be dropped. That is correct for both current consumers
   * (one-shot RPCs close only after the reply line arrives; the event stream uses it to cancel),
   * but do not reuse this handle anywhere that needs written data drained on close.
   */
  end(): void;
};

export type DialHandlers = {
  open?(s: SockHandle): void;
  data?(s: SockHandle, chunk: Uint8Array): void;
  error?(s: SockHandle, err: Error): void;
  close?(s: SockHandle): void;
  /**
   * Invoked synchronously during dialHerdr() with a canceller that aborts the dial even while it
   * is still connecting. The returned promise alone cannot do that — there is no handle to close
   * until `open` — so a caller-side timeout that fires mid-connect would otherwise leak the
   * pending OS handle until the connect itself resolves or fails.
   */
  onDial?(cancel: () => void): void;
};

export function dialHerdr(
  socketPath: string,
  handlers: DialHandlers,
  // eslint-disable-line @typescript-eslint/no-unused-vars -- kept for signature compat; see DialMode
  _mode: DialMode = "auto",
): Promise<SockHandle> {
  // node:net addresses a named pipe by name on win32 and an AF_UNIX path on POSIX — only the
  // former needs the `\\.\pipe\` mapping.
  const address = process.platform === "win32" ? toPipeName(socketPath) : socketPath;
  return new Promise<SockHandle>((resolve, reject) => {
    const sock = net.connect(address);
    const handle: SockHandle = {
      write: (data) => {
        sock.write(data);
      },
      flush: () => {},
      end: () => sock.destroy(),
    };
    let opened = false;
    handlers.onDial?.(() => sock.destroy());
    sock.on("connect", () => {
      opened = true;
      handlers.open?.(handle);
      resolve(handle);
    });
    sock.on("data", (chunk: Buffer) => handlers.data?.(handle, chunk));
    sock.on("error", (err) => {
      if (!opened) reject(err);
      handlers.error?.(handle, err as Error);
    });
    sock.on("close", () => {
      // A dial destroyed while still connecting emits close without error; settle the promise so
      // no caller is left awaiting forever. Guarded rejects/finishes upstream make this a no-op
      // when the caller already timed out.
      if (!opened) reject(new Error("dial closed before connect"));
      handlers.close?.(handle);
    });
  });
}
