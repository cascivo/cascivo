---
'@cascivo/render': patch
'@cascivo/mcp': patch
'@cascivo/registry': minor
'cascivo': patch
---

Parse ViewConfig, registry, CLI, and MCP payloads at untrusted boundaries with actionable path-specific errors. Wire validation into both JSON playgrounds, add registry index parsing, and reject malformed envelopes, unsafe URLs, excessive depth, and oversized node collections before they reach state.
