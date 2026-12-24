import { basicAdapters } from '../basic-catalog'
import { cascivoCatalog } from '../surface'
import type { A2uiRenderCatalog } from '../surface'
import {
  A2UI_V1_BASIC_CATALOG_ID,
  A2UI_V1_CATALOG_ID,
  basicV1CatalogSpec,
  cascivoV1CatalogSpec,
} from './spec'

const hasOwn = (value: object, key: string): boolean => Object.hasOwn(value, key)

export const basicV1Catalog: A2uiRenderCatalog = {
  id: A2UI_V1_BASIC_CATALOG_ID,
  protocolVersion: '1.0',
  kind: 'basic',
  adapter: (component) => (hasOwn(basicAdapters, component) ? basicAdapters[component] : undefined),
}

export const cascivoV1Catalog: A2uiRenderCatalog = {
  ...cascivoCatalog,
  id: A2UI_V1_CATALOG_ID,
  protocolVersion: '1.0',
}

export const defaultV1Catalogs = [cascivoV1Catalog, basicV1Catalog] as const
export const defaultV1CatalogSpecs = [cascivoV1CatalogSpec, basicV1CatalogSpec] as const
