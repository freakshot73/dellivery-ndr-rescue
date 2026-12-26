import { session } from '../../../../lib/ops';
import { demo, handle, id } from '../../../../lib/http';
import { load } from '../../../../lib/db';
import { authorize } from '../../../../lib/engine';

export async function GET(req: Request) {
  if (!(await session())) return new Response(null, { status: 403 });
  const response = await handle(async () => {
    const { chat, op } = await load(id.parse(new URL(req.url).searchParams.get('id')));
    authorize(chat, demo());
    // Build a new document from server timestamps and enums. Never serialize the source row.
    return {
      decision: chat.stopped
        ? 'stopped'
        : op
          ? 'confirmed'
          : chat.proposal || chat.change
            ? 'awaiting confirmation'
            : 'no confirmed change',
      timeline: chat.messages.map(({ at, who }) => ({ at, who })),
      reminder: chat.reminderAt,
      deskRequested: chat.handoffAt,
      writes: [op, chat.optOut].flatMap((item) =>
        item
          ? [
              {
                action: item.kind || 'reattempt',
                started: item.started,
                evidence:
                  item.state === 'verified' && item.verifiedAt ? 'TMS timeline matched' : 'pending',
                verifiedAt: item.verifiedAt,
              },
            ]
          : [],
      ),
    };
  });
  if (response.ok)
    response.headers.set('Content-Disposition', 'attachment; filename="rescue-audit.json"');
  return response;
}
