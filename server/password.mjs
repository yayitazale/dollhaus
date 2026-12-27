// New password for someone who has forgotten theirs: docker exec <container> node server/password.mjs <user>
import { randomBytes } from 'node:crypto';
import { openAccess } from './access.mjs';

const id = process.argv[2];
if (!id) {
  console.error('The username is missing: node server/password.mjs <username>');
  process.exit(1);
}
const password = randomBytes(6).toString('hex');
try {
  await (await openAccess(process.env.DATA ?? 'data', { notify: () => {} })).setPassword(id, password);
  console.log(`New password for ${id}: ${password}\nChange it after logging in, on the home page, in the button with your initial.`);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
