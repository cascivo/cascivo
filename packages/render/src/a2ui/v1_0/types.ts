export interface A2uiV1ErrorMessage {
  version: '1.0'
  error: {
    code: string
    message: string
    surfaceId?: string
    functionCallId?: string
    path?: string
  }
}

export interface A2uiV1ActionMessage {
  version: '1.0'
  action: {
    name: string
    surfaceId: string
    sourceComponentId: string
    timestamp: string
    context: Record<string, unknown>
    userMessage?: string
    catalogId?: string
    metadata?: Readonly<Record<string, unknown>>
  }
}

export interface A2uiV1CallAgentFunctionMessage {
  version: '1.0'
  callAgentFunction: {
    surfaceId: string
    functionCallId: string
    callFunction: {
      '@call': string
      catalogId: string
      args?: Record<string, unknown>
    }
  }
}

export interface A2uiV1RendererFunctionResponseMessage {
  version: '1.0'
  rendererFunctionResponse: {
    functionCallId: string
    value?: unknown
    error?: { code: string; message: string }
  }
}

export type A2uiV1RendererMessage =
  | A2uiV1ActionMessage
  | A2uiV1CallAgentFunctionMessage
  | A2uiV1RendererFunctionResponseMessage
  | A2uiV1ErrorMessage

export interface A2uiV1Capabilities {
  '1.0': {
    supportedCatalogIds: string[]
  }
}

export interface A2uiV1RendererDataModel {
  version: '1.0'
  surfaces: Record<string, unknown>
}
