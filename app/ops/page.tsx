import Desk from '../desk';
import InboxPage from './inbox';
export default async function Ops({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return id ? <Desk initial="" ops id={id} /> : <InboxPage />;
}
