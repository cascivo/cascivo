// Literal contract class names, so the shipped source needs no runtime import of @cascivo/css
// (not on npm). classes.test.ts pins every entry to the contract.
export const c = {
  button: {
    button: 'cv-button-button',
    label: 'cv-button-label',
  },
  input: {
    error: 'cv-input-error',
    hint: 'cv-input-hint',
    input: 'cv-input-input',
    label: 'cv-input-label',
    wrapper: 'cv-input-wrapper',
  },
  textarea: {
    error: 'cv-textarea-error',
    hint: 'cv-textarea-hint',
    label: 'cv-textarea-label',
    textarea: 'cv-textarea-textarea',
    wrapper: 'cv-textarea-wrapper',
  },
  checkbox: {
    control: 'cv-checkbox-control',
    input: 'cv-checkbox-input',
    label: 'cv-checkbox-label',
    wrapper: 'cv-checkbox-wrapper',
  },
  select: {
    chevron: 'cv-select-chevron',
    error: 'cv-select-error',
    field: 'cv-select-field',
    hint: 'cv-select-hint',
    label: 'cv-select-label',
    select: 'cv-select-select',
    wrapper: 'cv-select-wrapper',
  },
  field: {
    description: 'cv-field-description',
    error: 'cv-field-error',
    field: 'cv-field-field',
  },
  alert: {
    action: 'cv-alert-action',
    alert: 'cv-alert-alert',
    body: 'cv-alert-body',
    content: 'cv-alert-content',
    dismiss: 'cv-alert-dismiss',
    icon: 'cv-alert-icon',
    title: 'cv-alert-title',
  },
  card: {
    card: 'cv-card-card',
    content: 'cv-card-content',
    footer: 'cv-card-footer',
    header: 'cv-card-header',
    headerActions: 'cv-card-headerActions',
    headerMain: 'cv-card-headerMain',
    headerRow: 'cv-card-headerRow',
    title: 'cv-card-title',
  },
  badge: {
    badge: 'cv-badge-badge',
  },
  flex: {
    flex: 'cv-flex-flex',
    'flex-item': 'cv-flex-flex-item',
  },
  label: {
    label: 'cv-label-label',
    marker: 'cv-label-marker',
    srOnly: 'cv-label-srOnly',
  },
} as const
