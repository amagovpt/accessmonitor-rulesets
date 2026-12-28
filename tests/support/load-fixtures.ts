import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { gunzipSync } from 'zlib';

const FIXTURES = join(__dirname, '..', 'fixtures');

export const fixtureFiles = readdirSync(FIXTURES).filter((file) => file.endsWith('.json.gz'));

export const loadFixture = (file: string) =>
  JSON.parse(gunzipSync(readFileSync(join(FIXTURES, file))).toString('utf-8'));
