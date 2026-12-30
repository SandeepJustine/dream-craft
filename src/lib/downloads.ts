import { promises as fs } from 'fs'
import path from 'path'

/**
 * Shared download-scanning library.
 *
 * The Downloads panel (/downloads) and its API routes use this to enumerate
 * EVERY .zip archive in the project workspace — including the two key
 * delivery packages dreamcraft-lms-today-updates.zip and
 * dreamcraft-lms-full-code.zip — and to resolve them for streaming with
 * forced `Content-Disposition: attachment` so the browser always performs a
 * real download instead of trying to render the file inline.
 */

export type ZipEntry = {
  /** File name, e.g. dreamcraft-lms-today-updates.zip */
  name: string
  /** Relative path from the project root, e.g. public/dreamcraft-lms.zip */
  relPath: string
  /** Friendly source label shown in the panel. */
  source: string
  /** Working URL that always triggers a real browser download. */
  url: string
  /** Fallback URL (API streaming route) used when the primary URL fails. */
  fallbackUrl: string
  sizeBytes: number
  modifiedAt: string
  /** True when the file lives under /public and is served as a static asset. */
  isStatic: boolean
}

const EXCLUDED_DIRS = new Set(['node_modules', '.next', '.git', 'db'])

function projectRoot(): string {
  return process.cwd()
}

async function collectDir(
  absDir: string,
  relBase: string,
  seen: Set<string>
): Promise<{ name: string; abs: string; rel: string; stat: import('fs').Stats }[]> {
  const out: { name: string; abs: string; rel: string; stat: import('fs').Stats }[] = []
  let dirents
  try {
    dirents = await fs.readdir(absDir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const dirent of dirents) {
    if (!dirent.isFile()) continue
    if (!dirent.name.toLowerCase().endsWith('.zip')) continue
    const abs = path.join(absDir, dirent.name)
    const rel = relBase ? `${relBase}/${dirent.name}` : dirent.name
    if (seen.has(rel)) continue
    seen.add(rel)
    try {
      const stat = await fs.stat(abs)
      out.push({ name: dirent.name, abs, rel, stat })
    } catch {
      // raced away — skip
    }
  }
  return out
}

/**
 * Recursively walk a directory collecting every *.zip file.
 * node_modules / .next / .git / db are never entered.
 */
async function collectRecursive(
  absDir: string,
  relBase: string,
  depth: number,
  seen: Set<string>
): Promise<{ name: string; abs: string; rel: string; stat: import('fs').Stats }[]> {
  const out: { name: string; abs: string; rel: string; stat: import('fs').Stats }[] = []
  if (depth > 3) return out
  let dirents
  try {
    dirents = await fs.readdir(absDir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const dirent of dirents) {
    const abs = path.join(absDir, dirent.name)
    const rel = relBase ? `${relBase}/${dirent.name}` : dirent.name
    if (dirent.isDirectory()) {
      if (EXCLUDED_DIRS.has(dirent.name)) continue
      out.push(...(await collectRecursive(abs, rel, depth + 1, seen)))
      continue
    }
    if (!dirent.isFile()) continue
    if (!dirent.name.toLowerCase().endsWith('.zip')) continue
    if (seen.has(rel)) continue
    seen.add(rel)
    try {
      const stat = await fs.stat(abs)
      out.push({ name: dirent.name, abs, rel, stat })
    } catch {
      // ignore races
    }
  }
  return out
}

function staticUrl(rel: string): string | null {
  if (rel.startsWith('public/')) return `/${rel.slice('public/'.length)}`
  return null
}

/** Friendly copy for the panel. */
function describe(name: string): string {
  const known: Record<string, string> = {
    'dreamcraft-lms-today-updates.zip':
      'The latest incremental source patch — everything changed in the most recent updates, with a step-by-step install README.',
    'dreamcraft-lms-full-code.zip':
      'The complete, current source code of the whole DreamCraft LMS project — ready to unzip and run.',
    'dreamcraft-lms.zip': 'Full site package snapshot.',
    'dreamcraft-lms-today-features.zip': 'Feature bundle from the July update.',
    'dreamcraft-lms-update-patch.zip': 'Older maintenance patch.',
    'dreamcraft-lms-curriculum-access-patch.zip': 'Curriculum access-control patch.',
    'dreamcraft-lms-instructor-admin-access-patch.zip': 'Instructor & admin access patch.',
    'dreamcraft-lms-profile-library-patch.zip': 'Profile & library patch.',
    'dreamcraft-lms-dashboard-quiz-grading-fix.zip': 'Dashboard quiz-grading fix patch.',
    'dreamcraft-lms-featured-image-fix.zip': 'Featured image fix patch.',
    'dreamcraft-lms-image-dashboard-clean-urls.zip': 'Clean URLs & image handling patch.',
    'dreamcraft-lms-FINAL.zip': 'Legacy project archive (June).',
    'dreamcraft-lms-backup.zip': 'Legacy project backup (May).',
    'dreamcraft-lms-backup-latest.zip': 'Legacy full backup archive (May).',
    'dreamcraft-lms-source.zip': 'Legacy source snapshot (May).',
    'dreamcraft-lms-source-latest.zip': 'Legacy source snapshot (May).',
    'dreamcraft-lms-deploy.zip': 'Legacy deployment bundle (May).',
  }
  return known[name] ?? 'Project archive.'
}

/**
 * Enumerate every downloadable zip in the workspace.
 * Exact duplicates are collapsed (the /public copy wins because it is served
 * as a fast static asset); same-name files with different sizes are kept —
 * the panel shows the source path so nothing is hidden.
 */
export async function listProjectZips(): Promise<ZipEntry[]> {
  const root = projectRoot()
  const seen = new Set<string>()

  const [publicZips, nestedZips, rootZips, downloadDirZips, workspaceZips] = await Promise.all([
    collectDir(path.join(root, 'public'), 'public', seen),
    collectDir(path.join(root, 'public', 'downloads'), 'public/downloads', seen),
    collectDir(root, '', seen),
    collectDir(path.join(root, 'download'), 'download', seen),
    collectRecursive(root, '', 0, seen),
  ])

  const byRel = new Map<string, { name: string; abs: string; rel: string; stat: import('fs').Stats }>()
  for (const f of [...publicZips, ...nestedZips, ...rootZips, ...downloadDirZips, ...workspaceZips]) {
    if (!byRel.has(f.rel)) byRel.set(f.rel, f)
  }

  const entries: ZipEntry[] = []
  for (const f of byRel.values()) {
    const staticUrl_ = staticUrl(f.rel)
    const source = f.rel.startsWith('public/downloads/')
      ? 'Archive patches'
      : f.rel.startsWith('public/')
        ? 'Current packages'
        : 'Project archives'
    entries.push({
      name: f.name,
      relPath: f.rel,
      source,
      url: staticUrl_ ?? `/api/downloads/file?file=${encodeURIComponent(f.rel)}`,
      fallbackUrl: `/api/downloads/file?file=${encodeURIComponent(f.rel)}`,
      sizeBytes: f.stat.size,
      modifiedAt: f.stat.mtime.toISOString(),
      isStatic: Boolean(staticUrl_),
    })
  }

  return entries.sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime())
}

export function describeZip(name: string): string {
  return describe(name)
}

/**
 * Resolve a requested zip (by its project-relative path) to an absolute file
 * path. Only files previously enumerated by listProjectZips() can be served —
 * this makes path traversal impossible. Returns null for anything unknown.
 */
export async function resolveZipFile(relParam: string): Promise<{ abs: string; name: string; size: number } | null> {
  if (!relParam || relParam.includes('..') || relParam.includes('\\') || relParam.startsWith('/')) return null
  if (!relParam.toLowerCase().endsWith('.zip')) return null

  const all = await listProjectZips()
  const hit = all.find((f) => f.relPath === relParam)
  if (!hit) return null

  const abs = path.join(projectRoot(), hit.relPath)
  try {
    const stat = await fs.stat(abs)
    if (!stat.isFile()) return null
    return { abs, name: path.basename(abs), size: stat.size }
  } catch {
    return null
  }
}
