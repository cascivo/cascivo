import type { ReactNode } from 'react'
import { A2uiSurface } from '../surface'
import type { A2uiRenderCatalog } from '../surface'
import { getA2uiV1InnerStore, mapInnerError } from './store'
import type { A2uiV1Store } from './store'
import type { A2uiV1ActionMessage, A2uiV1ErrorMessage, A2uiV1RendererDataModel } from './types'

export interface A2uiV1SurfaceProps {
  readonly store: A2uiV1Store
  readonly surfaceId: string
  readonly catalogs: readonly A2uiRenderCatalog[]
  readonly onAction?: (
    message: A2uiV1ActionMessage,
    metadata: { a2uiRendererDataModel?: A2uiV1RendererDataModel },
  ) => void
  readonly onError?: (message: A2uiV1ErrorMessage) => void
  readonly openUrl?: (url: string) => void
  readonly locale?: string
  readonly fallback?: ReactNode
}

export function A2uiV1Surface({
  store,
  surfaceId,
  catalogs,
  onAction,
  onError,
  openUrl,
  locale,
  fallback,
}: A2uiV1SurfaceProps): ReactNode {
  const inner = getA2uiV1InnerStore(store)
  return (
    <A2uiSurface
      store={inner}
      surfaceId={surfaceId}
      catalogs={catalogs}
      {...(openUrl === undefined ? {} : { openUrl })}
      {...(locale === undefined ? {} : { locale })}
      {...(fallback === undefined ? {} : { fallback })}
      onError={(error) => onError?.(mapInnerError(error))}
      onAction={(message, metadata) => {
        if (onAction === undefined) return
        const action = message.action
        const model = metadata.a2uiClientDataModel
        const rendererDataModel =
          model === undefined ? undefined : { version: '1.0' as const, surfaces: model.surfaces }
        onAction(
          {
            version: '1.0',
            action: {
              name: action.name,
              surfaceId: action.surfaceId,
              sourceComponentId: action.sourceComponentId,
              timestamp: action.timestamp,
              context: action.context,
              ...(action.userMessage === undefined ? {} : { userMessage: action.userMessage }),
              ...(action.catalogId === undefined ||
              action.catalogId === store.defaultCatalogId(surfaceId)
                ? {}
                : { catalogId: action.catalogId }),
              ...(action.metadata === undefined ? {} : { metadata: action.metadata }),
            },
          },
          rendererDataModel === undefined ? {} : { a2uiRendererDataModel: rendererDataModel },
        )
      }}
    />
  )
}
