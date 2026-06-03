import OpenAI from 'openai'

let clientInstance: OpenAI | null = null

function getClient(): OpenAI {
  if (!clientInstance) {
    clientInstance = new OpenAI()
  }
  return clientInstance
}

// TODO: Future re-indexing support will require tracking embedding model name and
// dimensions per DecisionEvent (e.g., in embeddingModelVersion field). Currently
// all embeddings use text-embedding-3-small at 1536 dims — re-indexing requires
// comparing stored dimensions against the current model's output dimensions.
export async function generateEmbedding(text: string): Promise<number[]> {
  const client = getClient()
  const response = await client.embeddings.create({
    model: 'text-embedding-3-small',
    input: text,
    dimensions: 1536,
  })
  return response.data[0].embedding
}
