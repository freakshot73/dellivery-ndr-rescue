import Desk from './desk';
export const dynamic = 'force-dynamic';
export default function Page() {
  return <Desk initial={process.env.DEMO_AWB || ''} />;
}
