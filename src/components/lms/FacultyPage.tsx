'use client'

import { useEffect, useState } from 'react'
import { useAppStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { ArrowLeft, Users, GraduationCap } from 'lucide-react'

interface FacultyMember {
  id: string
  name: string
  title: string
  bio: string
  image: string | null
  order: number
}

export function FacultyPage() {
  const navigate = useAppStore((s) => s.navigate)
  const [members, setMembers] = useState<FacultyMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        const res = await fetch('/api/faculty')
        if (!res.ok) throw new Error('Failed to load faculty')
        const data = await res.json()
        if (!cancelled) setMembers(data)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load faculty')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-10 sm:py-16 max-w-6xl">
        {/* Back button */}
        <Button
          variant="ghost"
          size="sm"
          className="mb-6 text-muted-foreground hover:text-foreground"
          onClick={() => navigate('about')}
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to About
        </Button>

        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 mb-4">
            <Users className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-3" style={{ fontFamily: 'var(--font-heading), Playfair Display, serif' }}>
            Our Faculty &amp; Team
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Meet the dedicated pastors, educators, and leaders who guide DreamCraft Christian Institute
            with wisdom, faith, and a passion for equipping the next generation of Christian servants.
          </p>
        </div>

        {/* Loading state */}
        {loading && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="border-border/50">
                <CardContent className="p-6 flex flex-col items-center text-center">
                  <Skeleton className="h-28 w-28 rounded-full mb-4" />
                  <Skeleton className="h-5 w-32 mb-2" />
                  <Skeleton className="h-4 w-40 mb-4" />
                  <Skeleton className="h-3 w-full mb-2" />
                  <Skeleton className="h-3 w-full mb-2" />
                  <Skeleton className="h-3 w-3/4" />
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Error state */}
        {error && !loading && (
          <Card className="border-destructive/50 max-w-md mx-auto">
            <CardContent className="p-8 text-center">
              <p className="text-destructive mb-4">{error}</p>
              <Button variant="outline" onClick={() => window.location.reload()}>
                Try Again
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Empty state */}
        {!loading && !error && members.length === 0 && (
          <Card className="border-border/50 max-w-md mx-auto">
            <CardContent className="p-8 text-center">
              <GraduationCap className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">
                Faculty profiles are being prepared. Please check back soon.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Faculty grid */}
        {!loading && !error && members.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 stagger-children">
            {members.map((member) => (
              <Card
                key={member.id}
                className="card-hover border-border/50 overflow-hidden"
              >
                <CardContent className="p-6 flex flex-col items-center text-center">
                  <Avatar className="h-28 w-28 mb-4 border-4 border-primary/10">
                    {member.image ? (
                      <AvatarImage src={member.image} alt={member.name} />
                    ) : null}
                    <AvatarFallback className="text-2xl font-semibold bg-primary/10 text-primary">
                      {member.name
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <h3 className="font-semibold text-foreground text-lg mb-1">
                    {member.name}
                  </h3>
                  <p className="text-sm text-primary font-medium mb-3">
                    {member.title}
                  </p>
                  {member.bio && (
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {member.bio}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* CTA */}
        {!loading && !error && members.length > 0 && (
          <div className="text-center mt-12">
            <Button className="bg-primary hover:bg-primary/90" onClick={() => navigate('courses')}>
              Explore Our Courses
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
