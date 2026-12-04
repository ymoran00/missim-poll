import { toString as renderQr } from "qrcode";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { DesktopShell } from "@/components/DesktopShell";
import { LaunchLogin } from "@/components/LaunchLogin";
import { LiveCounter } from "@/components/LiveCounter";
import { isQuestionId, questions } from "@/config/questions";
import { getTotalVotes } from "@/lib/ballot";
import { requireEditor } from "@/lib/editor-guard";

export const dynamic = "force-dynamic";

export default async function LaunchPage({
  params,
}: {
  params: Promise<{ questionId: string }>;
}) {
  const { questionId } = await params;
  if (!isQuestionId(questionId)) notFound();
  if (!(await requireEditor())) return <LaunchLogin />;

  const question = questions[questionId];
  const voteUrl = await absoluteVoteUrl(question.voteSlug);
  const [total, qr] = await Promise.all([
    getTotalVotes(questionId),
    renderQr(voteUrl, { type: "svg", margin: 1 }),
  ]);

  return (
    <DesktopShell backHref="/launchme">
      <div className="flex flex-1 flex-col items-center">
        <h1 className="text-center text-5xl font-semibold leading-snug">{question.title}</h1>
        <LiveCounter initial={total} questionId={questionId} />
        <div
          className="aspect-square h-[30vh] shrink-0 bg-white p-3 [&_svg]:h-full [&_svg]:w-full"
          role="img"
          aria-label="קוד לסריקה לדף ההצבעה"
          dangerouslySetInnerHTML={{ __html: qr.replace(/<\?xml[^>]*\?>/, "").trim() }}
        />
        <p className="mt-3 text-sm text-muted" dir="ltr">
          {voteUrl}
        </p>
      </div>
    </DesktopShell>
  );
}

async function absoluteVoteUrl(slug: string) {
  const headerList = await headers();
  const forwardedHost = headerList.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || headerList.get("host") || "localhost:3000";
  const proto =
    headerList.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}/${slug}`;
}
