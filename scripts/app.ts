import { execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

// npm run app [folder]   the finished MAPVIS goes into a folder of its own, C:/Users/you/MAPVIS-app when nobody says where. a double click on start.cmd in there starts it.
// everybody's islands lie in MAPVIS-data, so nothing of them moves when a newer one gets put there. npm run build comes first

const root = path.resolve(import.meta.dirname, '..'), to = path.resolve(process.argv[2] ?? path.join(homedir(), 'MAPVIS-app')), at = (...p: string[]) => path.join(root, ...p)
if (!existsSync(at('dist', 'index.html'))) throw new Error('The pages aren\'t built yet. Type  npm run build  first.')
mkdirSync(to, { recursive: true })

// what somebody has open in his browser still asks for the files of the build before this one
cpSync(at('dist'), path.join(to, 'dist'), { recursive: true })
const now = new Set(readdirSync(at('dist', 'assets'))), old = Date.now() - 7 * 86_400_000
for (const f of readdirSync(path.join(to, 'dist', 'assets'))) if (!now.has(f) && statSync(path.join(to, 'dist', 'assets', f)).mtimeMs < old) rmSync(path.join(to, 'dist', 'assets', f))

/** every file the server needs, and nothing of the pages */
const need = new Set<string>(), follow = (file: string) => {
  if (need.has(file)) return
  need.add(file)
  for (const [, way] of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) { const f = path.resolve(path.dirname(file), way); if (existsSync(f)) follow(f) }
}
for (const f of ['run.ts', 'tool.ts']) follow(at('server', f))
for (const f of ['server', 'src']) rmSync(path.join(to, f), { recursive: true, force: true })
for (const f of [...need, ...readdirSync(at('server')).filter((f) => f.endsWith('.sql')).map((f) => at('server', f)), at('LICENSE')]) cpSync(f, path.join(to, path.relative(root, f)))
cpSync(at('public', 'ours'), path.join(to, 'public', 'ours'), { recursive: true })
cpSync(at('scripts', 'start.cmd'), path.join(to, 'start.cmd'))

// the database that runs in a folder is the only thing it needs from npm. the others are for when it's on the internet
const all = JSON.parse(readFileSync(at('package.json'), 'utf8')), lite = '@electric-sql/pglite', mine = JSON.stringify({ name: all.name, private: true, version: all.version, type: 'module', scripts: { start: all.scripts.start, server: all.scripts.server }, dependencies: { [lite]: JSON.parse(readFileSync(at('node_modules', lite, 'package.json'), 'utf8')).version } }, null, 2) + '\n'
const had = path.join(to, 'package.json')
if (!existsSync(had) || readFileSync(had, 'utf8') !== mine || !existsSync(path.join(to, 'node_modules', lite))) {
  writeFileSync(had, mine)
  execSync('npm install --no-audit --no-fund --loglevel=error', { cwd: to, stdio: 'inherit' })
}
console.log(`MAPVIS is in ${to}, with ${need.size} files for the server. start.cmd starts it, and one that runs already has to be closed first.`)
