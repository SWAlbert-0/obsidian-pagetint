import fs from 'node:fs';

const targetVersion = process.env.npm_package_version;
if (!targetVersion) {
  throw new Error('npm_package_version is not set');
}

const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
const { minAppVersion } = manifest;
manifest.version = targetVersion;
fs.writeFileSync('manifest.json', JSON.stringify(manifest, null, 2) + '\n', 'utf8');

const versions = JSON.parse(fs.readFileSync('versions.json', 'utf8'));
versions[targetVersion] = minAppVersion;
fs.writeFileSync('versions.json', JSON.stringify(versions, null, 2) + '\n', 'utf8');
