import { NextRequest, NextResponse } from 'next/server'
import { ingestMockArtifact } from '@/lib/pipeline/ingest'
import { runPipeline } from '@/lib/pipeline/candidates'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const ingestResult = await ingestMockArtifact(body)

    let pipeline = null
    if (ingestResult.isNewVersion && ingestResult.reassessmentNeeded) {
      pipeline = await runPipeline(ingestResult.artifact.id)
    }

    return NextResponse.json({ ingestResult, pipeline }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
