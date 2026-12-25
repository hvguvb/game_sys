import { zipSync } from 'fflate'
import { build } from 'vite'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'

// Bundle every asset so the lounge can open the same file with no local server.
const output = 'release/JUE-GO'
const { output: files } = await build({
  base: './',
  build: {
    target: ['firefox115', 'chrome109'],
    write: false,
    assetsInlineLimit: () => true,
    modulePreload: false,
    cssCodeSplit: false,
  },
})
const scripts = files.filter(f => f.type === 'chunk')
const styles = files.filter(f => f.fileName.endsWith('.css'))
if (scripts.length !== 1 || styles.length !== 1) throw Error('Expected one script and one stylesheet')
const icon = await readFile('public/favicon.svg', 'base64')
const html = files.find(f => f.fileName === 'index.html').source
  .replace(/href="[^"]*favicon.svg"/, 'href="data:image/svg+xml;base64,' + icon + '"')
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + styles[0].source + '</style>')
  .replace(/<script type="module"[^>]+><\/script>/, () =>
    '<script type="module">' + scripts[0].code.replace(/<\/script/gi, '<\\/script') + '</script>')

await mkdir(output, { recursive: true })
await writeFile(output + '/JUE-GO.html', html)
const extras = ['Install.vbs', 'README.txt', 'Check.html', 'Owner-Guide-ar.txt']
for (const name of extras) await copyFile('scripts/' + name, output + '/' + name)

const packages = ['react', 'react-dom', 'scheduler', 'lucide-react', 'zod', 'fflate',
  '@fontsource-variable/inter', '@fontsource/ibm-plex-sans-arabic']
const licenses = await Promise.all(packages.map(async name =>
  name + '\n' + await readFile('node_modules/' + name + '/LICENSE', 'utf8')))
await writeFile(output + '/LICENSES.txt', licenses.join('\n\n'))

// Only ship known files, even if a previous install left unrelated files here.
const archive = {}
for (const name of ['JUE-GO.html', 'LICENSES.txt', ...extras]) {
  archive['JUE-GO/' + name] = await readFile(output + '/' + name)
}
await writeFile(output + '-Offline.zip', zipSync(archive))
console.log('Offline package ready in ' + output + '-Offline.zip')
