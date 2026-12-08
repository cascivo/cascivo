---
'@cascivo/react': minor
---

Component API consistency (additive):

- Modal, Sheet, HeaderPanel and AlertDialog accept `onOpenChange(open)` alongside their existing `onClose` / `onConfirm` / `onCancel`.
- `defaultValue` for Editable, OtpInput, RatingGroup, ReorderList, SegmentedControl, TagsInput and WheelPicker; `defaultChecked` for Swap (matching Toggle).
- Alert and Toast accept the canonical `Tone` vocabulary (`destructive` still works); Toast gains an `info` look. ProgressBar and InlineLoading `status` accept the `Progress` vocabulary (legacy values still work).
- PasswordInput, Editable, OtpInput, LogViewer and Popover no longer write controlled props into signals during render.
- Calendar, DateRangePicker and NumberInput reuse cached `Intl` formatters instead of building new ones every render; NumberInput now formats in the active cascivo locale.
