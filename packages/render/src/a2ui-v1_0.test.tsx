import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
  A2UI_V1_BASIC_CATALOG_ID,
  A2UI_V1_CATALOG_ID,
  A2uiV1Surface,
  createA2uiV1Store,
  defaultCatalogs,
  defaultCatalogSpecs,
} from './a2ui-v1_0'
import type { A2uiV1Store } from './a2ui-v1_0'
import { officialRendererErrors } from './test-utils/a2ui-v1-renderer-schema'

const SID = 's'

function setup(
  components: readonly unknown[],
  options: {
    catalogId?: string
    dataModel?: Record<string, unknown>
    sendDataModel?: boolean
  } = {},
) {
  const store = createA2uiV1Store({
    catalogs: defaultCatalogSpecs,
    limits: { remoteTimeoutMs: 1000 },
  })
  const errors = store.apply({
    version: '1.0',
    createSurface: {
      surfaceId: SID,
      catalogId: options.catalogId ?? A2UI_V1_BASIC_CATALOG_ID,
      components,
      ...(options.dataModel === undefined ? {} : { dataModel: options.dataModel }),
      ...(options.sendDataModel === undefined ? {} : { sendDataModel: options.sendDataModel }),
    },
  })
  return { store, errors }
}

function mount(
  store: A2uiV1Store,
  extra: Partial<ComponentProps<typeof A2uiV1Surface>> = {},
): ReturnType<typeof render> {
  return render(
    <A2uiV1Surface store={store} surfaceId={SID} catalogs={defaultCatalogs} {...extra} />,
  )
}

describe('A2UI v1.0 public renderer', () => {
  it('renders initial data on the first render and mixes component catalogs', () => {
    const { store, errors } = setup(
      [
        { id: 'root', component: 'Column', children: ['basic', 'cascivo'] },
        { id: 'basic', component: 'Text', text: { '@path': '/name' } },
        {
          id: 'cascivo',
          component: 'Text',
          '@catalogId': A2UI_V1_CATALOG_ID,
          children: 'Cascivo',
        },
      ],
      { dataModel: { name: 'Ada' } },
    )
    expect(errors).toEqual([])
    mount(store)
    expect(screen.getByText('Ada')).toBeTruthy()
    expect(screen.getByText('Cascivo')).toBeTruthy()
  })

  it('renders simple Markdown as React without injecting HTML', () => {
    const { store, errors } = setup([
      {
        id: 'root',
        component: 'Text',
        text: '# Hello **world**\n\n<script>alert(1)</script>',
      },
    ])
    expect(errors).toEqual([])
    mount(store)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hello world')
    expect(screen.getByText('world').tagName).toBe('STRONG')
    expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy()
    expect(document.querySelector('script')).toBeNull()
  })

  it('supports TextField placeholder and two-way binding', () => {
    const { store, errors } = setup(
      [
        {
          id: 'root',
          component: 'TextField',
          label: 'Name',
          value: { '@path': '/name' },
          placeholder: 'Your name',
        },
      ],
      { dataModel: { name: 'Ada' } },
    )
    expect(errors).toEqual([])
    mount(store)
    const input = screen.getByPlaceholderText('Your name') as HTMLInputElement
    expect(input.value).toBe('Ada')
    fireEvent.change(input, { target: { value: 'Grace' } })
    expect(store.dataModel(SID)).toEqual({ name: 'Grace' })
  })

  it('maps Slider steps to native range intervals', () => {
    const { store, errors } = setup(
      [
        {
          id: 'root',
          component: 'Slider',
          label: 'Volume',
          min: 0,
          max: 10,
          value: { '@path': '/volume' },
          steps: 5,
        },
      ],
      { dataModel: { volume: 2 } },
    )
    expect(errors).toEqual([])
    mount(store)
    const slider = screen.getByRole('slider') as HTMLInputElement
    expect(slider.step).toBe('2')
    fireEvent.change(slider, { target: { value: '4' } })
    expect(store.dataModel(SID)).toEqual({ volume: 4 })
  })

  it('renders native video with a safe poster URL', () => {
    const { store, errors } = setup([
      {
        id: 'root',
        component: 'Video',
        url: 'https://example.com/movie.mp4',
        posterUrl: 'https://example.com/poster.jpg',
        '@accessibility': { label: 'Movie' },
      },
    ])
    expect(errors).toEqual([])
    const { container } = mount(store)
    const video = container.querySelector('video')
    expect(video?.getAttribute('src')).toBe('https://example.com/movie.mp4')
    expect(video?.getAttribute('poster')).toBe('https://example.com/poster.jpg')
    expect(video?.hasAttribute('controls')).toBe(true)
    expect(video?.getAttribute('aria-label')).toBe('Movie')
  })

  it('plumbs live, description, and hidden accessibility attributes reactively', () => {
    const { store, errors } = setup(
      [
        {
          id: 'root',
          component: 'Text',
          text: 'Status',
          '@accessibility': {
            live: 'polite',
            description: 'Updated status',
            hidden: { '@path': '/hidden' },
          },
        },
      ],
      { dataModel: { hidden: false } },
    )
    expect(errors).toEqual([])
    mount(store)
    const text = screen.getByText('Status')
    const region = text.closest('[aria-live]')
    expect(region?.getAttribute('aria-live')).toBe('polite')
    expect(region?.getAttribute('aria-description')).toBe('Updated status')
    expect(region?.getAttribute('aria-hidden')).toBeNull()
    act(() => {
      store.apply({
        version: '1.0',
        updateDataModel: { surfaceId: SID, path: '/hidden', value: true },
      })
    })
    expect(region?.getAttribute('aria-hidden')).toBe('true')
  })

  it('evaluates @index only inside list templates', () => {
    const { store, errors } = setup(
      [
        {
          id: 'root',
          component: 'List',
          children: { componentId: 'item', path: '/items' },
        },
        {
          id: 'item',
          component: 'Text',
          text: { '@call': '@index', args: { offset: 1 } },
        },
      ],
      { dataModel: { items: [{}, {}, {}] } },
    )
    expect(errors).toEqual([])
    mount(store)
    expect(screen.getByText('1')).toBeTruthy()
    expect(screen.getByText('2')).toBeTruthy()
    expect(screen.getByText('3')).toBeTruthy()
  })

  it('emits v1 actions with resolved userMessage, metadata, catalog identity, and model', () => {
    const onAction = vi.fn()
    const { store, errors } = setup(
      [
        {
          id: 'root',
          component: 'Button',
          '@catalogId': A2UI_V1_BASIC_CATALOG_ID,
          child: 'label',
          action: {
            event: {
              name: 'submit',
              userMessage: { '@path': '/message' },
              context: { name: { '@path': '/name' } },
            },
            metadata: { extensions: { org_example: { source: 'test' } } },
          },
        },
        {
          id: 'label',
          component: 'Text',
          '@catalogId': A2UI_V1_BASIC_CATALOG_ID,
          text: 'Submit',
        },
      ],
      {
        catalogId: A2UI_V1_CATALOG_ID,
        dataModel: { name: 'Ada', message: 'Submitted' },
        sendDataModel: true,
      },
    )
    expect(errors).toEqual([])
    mount(store, { onAction })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(officialRendererErrors(onAction.mock.calls[0]?.[0])).toEqual([])
    expect(onAction).toHaveBeenCalledWith(
      {
        version: '1.0',
        action: {
          name: 'submit',
          surfaceId: SID,
          sourceComponentId: 'root',
          timestamp: expect.any(String),
          context: { name: 'Ada' },
          userMessage: 'Submitted',
          catalogId: A2UI_V1_BASIC_CATALOG_ID,
          metadata: { extensions: { org_example: { source: 'test' } } },
        },
      },
      {
        a2uiRendererDataModel: {
          version: '1.0',
          surfaces: { [SID]: { name: 'Ada', message: 'Submitted' } },
        },
      },
    )
  })

  it('re-renders when a schema-free agent function response arrives', () => {
    const { store, errors } = setup(
      [
        {
          id: 'root',
          component: 'Text',
          text: {
            '@call': 'remoteText',
            args: { value: { '@path': '/name' } },
          },
        },
      ],
      { dataModel: { name: 'Ada' } },
    )
    expect(errors).toEqual([])
    mount(store)
    const [request] = store.drainMessages()
    expect(officialRendererErrors(request)).toEqual([])
    expect(request).toMatchObject({
      callAgentFunction: {
        surfaceId: SID,
        callFunction: { '@call': 'remoteText', args: { value: 'Ada' } },
      },
    })
    const functionCallId =
      request && 'callAgentFunction' in request ? request.callAgentFunction.functionCallId : ''
    act(() => {
      store.apply({
        version: '1.0',
        agentFunctionResponse: { functionCallId, value: 'Resolved' },
      })
    })
    expect(screen.getByText('Resolved')).toBeTruthy()
  })
})
