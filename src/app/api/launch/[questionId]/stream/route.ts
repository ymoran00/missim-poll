import { NextResponse } from "next/server";
import { isQuestionId } from "@/config/questions";
import { getTotalVotes } from "@/lib/ballot";
import { requireEditor } from "@/lib/editor-guard";
import { getRound } from "@/lib/round";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const POLL_MS = 1000;
const PING_EVERY = 15;
const LIFETIME_MS = 280_000;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ questionId: string }> },
) {
  if (!(await requireEditor())) {
    return NextResponse.json({ ok: false, error: "נדרשת כניסה" }, { status: 401 });
  }

  const { questionId } = await params;
  if (!isQuestionId(questionId)) {
    return NextResponse.json({ ok: false, error: "שאלה לא מוכרת" }, { status: 404 });
  }

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (chunk: string) => {
        if (closed) return;
        controller.enqueue(encoder.encode(chunk));
      };

      const finish = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // The client already dropped the connection.
        }
      };

      request.signal.addEventListener("abort", finish, { once: true });

      let previousCount: number | null = null;
      let previousEnds: number | null = null;
      let pollsSincePing = 0;
      const started = Date.now();

      while (!request.signal.aborted && !closed) {
        if (Date.now() - started >= LIFETIME_MS) {
          finish();
          return;
        }

        try {
          const total = await getTotalVotes(questionId);
          if (total !== previousCount) {
            previousCount = total;
            send(`event: count\ndata: ${total}\n\n`);
            pollsSincePing = 0;
          } else {
            pollsSincePing += 1;
          }
        } catch {
          pollsSincePing += 1;
        }

        try {
          const round = await getRound();
          const endsAt = round?.questionId === questionId ? round.endsAt : 0;
          if (endsAt !== previousEnds) {
            previousEnds = endsAt;
            send(`event: round\ndata: ${endsAt}|${Date.now()}\n\n`);
            pollsSincePing = 0;
          }
        } catch {
          pollsSincePing += 1;
        }

        if (pollsSincePing >= PING_EVERY) {
          send(`: ping\n\n`);
          pollsSincePing = 0;
        }

        await wait(POLL_MS, request.signal);
      }

      finish();
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }

    const timer = setTimeout(done, ms);
    const onAbort = () => {
      clearTimeout(timer);
      done();
    };
    signal.addEventListener("abort", onAbort, { once: true });

    function done() {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }
  });
}
