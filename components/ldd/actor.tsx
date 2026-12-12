/**
 * Who did something, as the audit trail shows it: the name recorded at the time, then the
 * account's username, and a note when the account has since been deleted.
 */
export function ActorLabel({
  actor,
  actorUsername,
  actorDeleted,
}: {
  actor: string;
  actorUsername?: string | null;
  actorDeleted?: boolean;
}) {
  return (
    <>
      {actor}
      {actorUsername && <span className="font-mono font-normal"> ({actorUsername})</span>}
      {actorDeleted && <span className="italic"> · account deleted</span>}
    </>
  );
}
