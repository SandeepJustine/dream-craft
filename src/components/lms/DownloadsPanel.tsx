'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Archive,
  Download,
  FileArchive,
  PackageOpen,
  RefreshCw,
  ShieldCheck,
  Clock,
  HardDrive,
  Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'

type ZipEntry = {
  name: string
  relPath: string
  source: string
  url: string
  fallbackUrl: string
  sizeBytes: number
  modifiedAt: string
  isStatic: boolean
}

type DownloadsResponse = {
  ok: boolean
  count: number
  totalBytes: number
  files: ZipEntry[]
  error?: string
}

/** The two key delivery packages, always featured at the top. */
const FEATURED = ['dreamcraft-lms-today-updates.zip', 'dreamcraft-lms-full-code.zip']

const FEATURED_COPY: Record<string, { title: string; blurb: string }> = {
  'dreamcraft-lms-today-updates.zip': {
    title: 'Today Updates Patch',
    blurb: 'The latest incremental source patch — everything changed in the most recent updates, with a step-by-step install README.',
  },
  'dreamcraft-lms-full-code.zip': {
    title: 'Full Source Code',
    blurb: 'The complete, current source code of the whole DreamCraft LMS project — ready to unzip and run.',
  },
}

const GROUP_ORDER = ['Current packages', 'Archive patches', 'Project archives']

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  } catch {
    return iso.slice(0, 10)
  }
}

function humanizeName(name: string): string {
  return FEATURED_COPY[name]?.title ?? name.replace(/^dreamcraft-lms-/, '').replace(/\.zip$/i, '').replace(/-/g, ' ')
}

export function DownloadsPanel() {
  const [data, setData] = useState<DownloadsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/downloads', { cache: 'no-store' })
      const json = (await res.json()) as DownloadsResponse
      if (!res.ok || !json.ok) throw new Error(json.error || 'Failed to load downloads')
      setData(json)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load downloads')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const files = data?.files ?? []

  const featured = useMemo(
    () => FEATURED.map((name) => files.find((f) => f.name === name)).filter((f): f is ZipEntry => Boolean(f)),
    [files]
  )

  const groups = useMemo(() => {
    const map = new Map<string, ZipEntry[]>()
    for (const f of files) {
      if (FEATURED.includes(f.name)) continue
      const list = map.get(f.source) ?? []
      list.push(f)
      map.set(f.source, list)
    }
    // Within a group: newest first
    for (const list of map.values()) {
      list.sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime())
    }
    return GROUP_ORDER.filter((g) => map.has(g)).map((g) => ({ title: g, items: map.get(g)! }))
  }, [files])

  const missingFeatured = loading ? [] : FEATURED.filter((name) => !files.some((f) => f.name === name))

  return (
    <section aria-label="Downloads" className="flex-1 bg-background">
      <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <FileArchive className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Downloads</h1>
                <p className="text-sm text-muted-foreground">
                  Every DreamCraft LMS package, patch and archive — one click downloads the file.
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!loading && data && (
              <>
                <Badge variant="secondary" className="gap-1.5 px-3 py-1.5">
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  {data.count} {data.count === 1 ? 'file' : 'files'}
                </Badge>
                <Badge variant="secondary" className="gap-1.5 px-3 py-1.5">
                  <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatBytes(data.totalBytes)}
                </Badge>
              </>
            )}
            <Button variant="outline" size="sm" onClick={load} disabled={loading} aria-label="Refresh download list">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              Refresh
            </Button>
          </div>
        </div>

        <Separator className="my-8" />

        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-6" aria-busy="true" aria-label="Loading downloads">
            {[0, 1].map((i) => (
              <Card key={i}>
                <CardContent className="flex items-center gap-4 p-6">
                  <Skeleton className="h-12 w-12 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-1/2" />
                    <Skeleton className="h-4 w-3/4" />
                  </div>
                  <Skeleton className="h-10 w-28" />
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Error state */}
        {!loading && error && (
          <Card className="border-destructive/40">
            <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
              <PackageOpen className="h-10 w-10 text-destructive" aria-hidden="true" />
              <div>
                <p className="font-semibold text-foreground">Could not load the download list</p>
                <p className="text-sm text-muted-foreground">{error}</p>
              </div>
              <Button onClick={load} variant="outline">
                <RefreshCw className="h-4 w-4 mr-2" aria-hidden="true" />
                Try again
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Empty state */}
        {!loading && !error && files.length === 0 && (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
              <PackageOpen className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
              <p className="font-medium text-foreground">No zip files found in the workspace yet.</p>
            </CardContent>
          </Card>
        )}

        {/* Featured packages */}
        {!loading && !error && featured.length > 0 && (
          <section aria-label="Latest release packages" className="mb-10">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-foreground">
              <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
              Latest release packages
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {featured.map((f) => (
                <Card
                  key={f.relPath}
                  className="border-primary/25 bg-gradient-to-br from-primary/5 via-background to-accent/10 transition-shadow hover:shadow-md"
                >
                  <CardContent className="flex h-full flex-col gap-4 p-6">
                    <div className="flex items-start gap-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                        <FileArchive className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-foreground">{humanizeName(f.name)}</h3>
                        <p className="truncate text-xs text-muted-foreground">{f.name}</p>
                      </div>
                    </div>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {FEATURED_COPY[f.name]?.blurb ?? 'Project archive.'}
                    </p>
                    <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatBytes(f.sizeBytes)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Updated {formatDate(f.modifiedAt)}
                      </span>
                    </div>
                    {/* Primary download — static URL (proxy forces attachment). */}
                    <Button asChild className="w-full" size="lg">
                      <a href={f.url} download={f.name} aria-label={`Download ${f.name}`}>
                        <Download className="h-4 w-4 mr-2" aria-hidden="true" />
                        Download
                      </a>
                    </Button>
                    {/* Bulletproof fallback — API route always forces attachment. */}
                    <p className="text-center text-xs text-muted-foreground">
                      Download not starting?{' '}
                      <a
                        href={f.fallbackUrl}
                        className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
                      >
                        Use the direct download link
                      </a>
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
            {/* Featured zips missing (e.g. renamed/moved) — still show raw links */}
            {missingFeatured.map((name) => (
              <Card key={name} className="border-dashed">
                <CardContent className="p-4 text-sm text-muted-foreground">
                  Expected package <span className="font-mono">{name}</span> was not found in the workspace.
                </CardContent>
              </Card>
            ))}
          </section>
        )}

        {/* Grouped remaining files */}
        {!loading && !error && groups.length > 0 && (
          <div className="space-y-8">
            {groups.map((group) => (
              <section key={group.title} aria-label={group.title}>
                <h2 className="mb-3 text-lg font-semibold text-foreground">{group.title}</h2>
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  <ul className="divide-y divide-border">
                    {group.items.map((f) => (
                      <li
                        key={f.relPath}
                        className="flex flex-col gap-3 p-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                            <FileArchive className="h-4.5 w-4.5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">{f.name}</p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                              <span className="font-mono">{f.relPath}</span>
                              <span>{formatBytes(f.sizeBytes)}</span>
                              <span>{formatDate(f.modifiedAt)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 sm:pl-4">
                          <Button asChild variant="outline" size="sm" className="w-full sm:w-auto">
                            <a
                              href={f.url}
                              download={f.isStatic ? f.name : undefined}
                              aria-label={`Download ${f.name}`}
                            >
                              <Download className="h-4 w-4 mr-2" aria-hidden="true" />
                              Download
                            </a>
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            ))}
          </div>
        )}

        <p className="mt-10 text-center text-xs text-muted-foreground">
          All files are served as real zip downloads. If a download still fails, the server may have gone to sleep —
          refresh the preview once and try again.
        </p>
      </div>
    </section>
  )
}
