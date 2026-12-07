import { PageShell } from "@/components/PageShell";
import { PersonalVote } from "@/components/PersonalVote";

export const dynamic = "force-dynamic";

export default async function PersonalPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  const { id } = await searchParams;
  const personalId = typeof id === "string" ? id : "";

  return (
    <PageShell>
      <PersonalVote id={personalId} />
    </PageShell>
  );
}
