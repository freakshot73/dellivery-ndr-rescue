import { pathToFileURL } from 'node:url';
// Illustration only. Count verified non-return interventions, never inferred deliveries or savings.
export function costPerRescue(
  fixed: number,
  contacts: number,
  perContact: number,
  rescues: number,
) {
  if (
    ![fixed, contacts, perContact, rescues].every((n) => Number.isFinite(n) && n >= 0) ||
    !Number.isSafeInteger(contacts) ||
    !Number.isSafeInteger(rescues) ||
    rescues > contacts
  )
    throw Error('Invalid inputs');
  const spend = fixed + contacts * perContact;
  if (!Number.isFinite(spend)) throw Error('Invalid spend');
  return { spend, unit: rescues ? spend / rescues : null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 4 || args.some((n) => !/^\d+(\.\d+)?$/.test(n))))
      throw Error();
    const [fixed, contacts, perContact, rescues] = args.length
      ? args.map(Number)
      : [500, 1000, 1.5, 250];
    const { spend, unit } = costPerRescue(fixed, contacts, perContact, rescues);
    console.log('Illustrative only · editable inputs · no observed costs or savings');
    console.log(
      'Fixed ₹' +
        fixed +
        ' + ' +
        contacts +
        ' contacts × ₹' +
        perContact +
        ' = ₹' +
        spend.toFixed(2),
    );
    console.log(
      rescues +
        ' verified rescues assumed · ' +
        (unit === null ? 'cost per rescue undefined' : '₹' + unit.toFixed(2) + ' per rescue'),
    );
  } catch {
    console.error('Usage: npm run eval:cost -- fixedINR contacts unitINR verifiedRescues');
    process.exitCode = 1;
  }
}
