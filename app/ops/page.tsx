import Desk from '../desk';
import InboxPage from './inbox';
export default async function Ops({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; reason?: string; status?: string }>;
}) {
  const { id, reason, status } = await searchParams;
  return id ? (
    <Desk initial="" ops id={id} />
  ) : (
    <InboxPage initialReason={reason} unopened={status === 'new'} />
  );
}
