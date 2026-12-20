import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [addon, destination, version] = process.argv.slice(2)
const source = dirname(fileURLToPath(import.meta.url))
const upstream = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'))
if (!addon || !destination || !version || !/^\d+\.\d+\.\d+-ait\.\d+$/.test(version) ||
    !version.startsWith(`${upstream.version}-ait.`) || process.platform !== 'darwin' || process.arch !== 'arm64') {
  throw Error(`Usage on Apple Silicon: node pack-ait-darwin-arm64.mjs <addon> <output-dir> ${upstream.version}-ait.N`)
}

// Reuse the generated export table. This package has exactly one native addon.
const loader = readFileSync(join(source, 'index.js'), 'utf8')
const exportsStart = loader.indexOf('\nmodule.exports = nativeBinding\n')
if (exportsStart < 0) throw Error('upstream native export table not found')
const scratch = mkdtempSync(join(tmpdir(), 'ait-iroh-pack-'))
try {
  for (const name of ['index.d.ts', 'README.md']) copyFileSync(join(source, name), join(scratch, name))
  for (const name of ['LICENSE-MIT', 'LICENSE-APACHE']) copyFileSync(join(source, '..', name), join(scratch, name))
  copyFileSync(resolve(addon), join(scratch, 'iroh.darwin-arm64.node'))
  writeFileSync(join(scratch, 'index.js'), `const nativeBinding = require('./iroh.darwin-arm64.node')\n${loader.slice(exportsStart)}`)
  const { author, description, type, main, types, engines, license } = upstream
  const manifest = { author, description, type, main, types, engines, license,
    name: '@natewalton/iroh', version, os: ['darwin'], cpu: ['arm64'],
    repository: { type: 'git', url: 'https://github.com/natewalton/iroh-ffi.git' } }
  writeFileSync(join(scratch, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  execFileSync('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', resolve(destination), scratch], { stdio: 'inherit' })
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
