import { describe, expect, it } from "vitest";

import { readSse, SseParser } from "./sse";

const STREAM =
  'event: step\ndata: {"name":"classifying"}\n\n' +
  'event: trace\ndata: {"node":"classify","data":{"intent":"knowledge"}}\n\n' +
  'event: token\ndata: {"text":"Hé"}\n\n' +
  'event: done\ndata: {"message_id":"m1"}\n\n';

describe("AC-WEBORCH-02 SSE parser", () => {
  it("gives the same frames however the bytes are split", () => {
    const whole = new SseParser().feed(STREAM);
    expect(whole.map((f) => f.event)).toEqual(["step", "trace", "token", "done"]);
    for (const size of [1, 3, 7, 19]) {
      const p = new SseParser();
      const got = [];
      for (let i = 0; i < STREAM.length; i += size) got.push(...p.feed(STREAM.slice(i, i + size)));
      expect(got).toEqual(whole);
    }
  });

  it("skips malformed frames and handles CRLF", () => {
    const frames = new SseParser().feed(
      'event: x\ndata: {bad\n\nevent: token\r\ndata: {"text":"a"}\r\n\r\n',
    );
    expect(frames).toEqual([{ event: "token", data: { text: "a" } }]);
  });

  it("reads a byte stream with split multibyte characters", async () => {
    const bytes = new TextEncoder().encode(STREAM);
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < bytes.length; i += 5) c.enqueue(bytes.slice(i, i + 5));
        c.close();
      },
    });
    const frames = [];
    for await (const f of readSse(body)) frames.push(f);
    expect(frames[2]).toEqual({ event: "token", data: { text: "Hé" } });
    expect(frames).toHaveLength(4);
  });
});
