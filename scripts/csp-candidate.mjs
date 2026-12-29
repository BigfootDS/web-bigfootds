import { resolve } from 'node:path';
import { contentSecurityPolicy, inlineScriptHashes, serviceOrigins } from './csp-policy.mjs';
const { hashes, pages } = await inlineScriptHashes(resolve('dist'));
const origins = serviceOrigins(process.env);
const policy = contentSecurityPolicy(origins, hashes);
process.stderr.write(`Scanned ${pages} pages, ${hashes.length} unique executable inline scripts; ${Buffer.byteLength(policy)} header bytes. Review and test this exact build before use.\n`);
process.stdout.write(policy + '\n');
