---
'@cascivo/react': patch
---

Keyboard and a11y fixes. `Menu` focuses its first enabled item once the popover is open, opens on ArrowDown from the trigger and returns focus to the trigger on close. Nested `TreeView` items no longer pass keydown to their ancestors (ArrowDown from a deep item, Enter on a leaf). `AlertDialog` is a modal `<dialog>` (`showModal()`): Tab stays inside, the page behind is inert, Escape stays blocked and focus returns to the opener; the props API is unchanged. A keyboard open of `DatePicker` focuses the selected day, else today. `DateRangePicker` leaves layout while closed, becomes a full-width sheet below 40rem with its months stacked, names its dialog and wires `aria-controls`. `Menubar` moves between menus with ArrowLeft/ArrowRight. `Tooltip` and `HoverCard` write `position-visibility: anchor-visible` with the deprecated `anchors-visible` as fallback.
