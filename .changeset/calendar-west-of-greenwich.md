---
'@cascivo/react': patch
'@cascivo/docs': patch
'@cascivo/docspack': patch
'@cascivo/elements': patch
'@cascivo/mcp': patch
---

Calendar, DatePicker and DateRangePicker name the right month, weekday and day west of Greenwich. They formatted midnight UTC in the reader's zone, so all of the Americas saw "December 2026" above January and the weekday columns one off.
