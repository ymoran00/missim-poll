import { NextResponse } from "next/server";
import { isQuestionId } from "@/config/questions";
import { getTotalVotes } from "@/lib/ballot";
import { requireEditor } from "@/lib/editor-guard";
import { claimVotingViewer, isViewerId, touchVotingViewer } from "@/lib/voting-gate";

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

      const viewerId = new URL(request.url).searchParams.get("viewer");
      let generation: number | null = null;
      let released = false;

      let previous: number | null = null;
      let pollsSincePing = 0;
      const started = Date.now();

      while (!request.signal.aborted && !closed) {
        if (Date.now() - started >= LIFETIME_MS) {
          finish();
          return;
        }

        if (!released && isViewerId(viewerId)) {
          try {
            if (generation === null) generation = await claimVotingViewer(questionId, viewerId);
            if (generation !== null) {
              const kept = await touchVotingViewer(questionId, viewerId, generation);
              // A release bumps the generation; claiming again would reopen voting.
              if (!kept) released = true;
            }
          } catch {
            // The next poll retries. Voting stays open until the viewer TTL expires.
          }
        }

        try {
          const total = await getTotalVotes(questionId);
          if (total !== previous) {
            previous = total;
            send(`event: count\ndata: ${total}\n\n`);
            pollsSincePing = 0;
          } else {
            pollsSincePing += 1;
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
