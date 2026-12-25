import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { describe, expect, it } from 'vitest'
import { createServer } from './server'

async function connect(): Promise<Client> {
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'test', version: '0' })
  await Promise.all([createServer().connect(serverSide), client.connect(clientSide)])
  return client
}

function textOf(result: Awaited<ReturnType<Client['callTool']>>): string {
  const [first] = result.content as { type: string; text?: string }[]
  return first?.text ?? ''
}

describe('A2UI MCP surface', () => {
  it('gets catalogs and validates messages through tools', async () => {
    const client = await connect()
    const catalog = JSON.parse(
      textOf(
        await client.callTool({
          name: 'get_a2ui_catalog',
          arguments: {},
        }),
      ),
    )
    expect(catalog).toMatchObject({
      version: '1.0',
      catalogId: 'https://cascivo.com/a2ui/v1_0/catalog.json',
      mimeType: 'application/a2ui+json',
    })
    const valid = JSON.parse(
      textOf(
        await client.callTool({
          name: 'validate_a2ui',
          arguments: {
            message: {
              version: '1.0',
              createSurface: {
                surfaceId: 's',
                catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
                components: [{ id: 'root', component: 'Text', text: 'Hello' }],
              },
            },
          },
        }),
      ),
    )
    expect(valid).toEqual({ valid: true, errors: [] })
    const invalid = JSON.parse(
      textOf(
        await client.callTool({
          name: 'validate_a2ui',
          arguments: {
            message: { version: '1.0', updateDataModel: { surfaceId: 's', path: '/x' } },
          },
        }),
      ),
    )
    expect(invalid.valid).toBe(false)
  })

  it('serves four offline catalog resources', async () => {
    const client = await connect()
    const { resources } = await client.listResources()
    expect(resources).toHaveLength(4)
    const result = await client.readResource({ uri: 'a2ui://catalog/v1_0/cascivo.json' })
    expect(result.contents[0]).toMatchObject({
      uri: 'a2ui://catalog/v1_0/cascivo.json',
      mimeType: 'application/a2ui+json',
    })
    const text = result.contents[0]?.text
    expect(typeof text).toBe('string')
    expect(JSON.parse(text ?? '')).toMatchObject({ protocolVersion: '1.0' })
  })

  it('returns a catalog-grounded generation prompt', async () => {
    const client = await connect()
    const { prompts } = await client.listPrompts()
    expect(prompts.map((prompt) => prompt.name)).toContain('generate_a2ui')
    const result = await client.getPrompt({ name: 'generate_a2ui', arguments: {} })
    expect(result.messages[0]?.content).toMatchObject({ type: 'text' })
    const content = result.messages[0]?.content
    expect(content && 'text' in content ? content.text : '').toContain(
      'https://cascivo.com/a2ui/v1_0/catalog.json',
    )
  })
})
