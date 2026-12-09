---
'@cascivo/mcp': minor
---

Agent-facing fixes across the MCP tools:

- **Names:** every tool that takes a component name resolves it the same way (kebab, Pascal, snake case, `charts/line-chart`, an alias); a miss suggests a few close names instead of listing the registry.
- **Search:** `search_components` and `select_component` score per token with stopwords on top of the whole-phrase score, and know intent synonyms (autocomplete → Combobox, choose one → Select/RadioGroup, hover → Tooltip).
- **`scaffold_view`** picks components with `select_component`'s ranking; with no match it returns an empty view and a `hint` instead of a Badge.
- **`validate_view`** checks props against the view grammar: a bad enum value is an error listing the valid values, an unknown prop a warning.
- **Annotations:** every tool states `readOnlyHint`, `destructiveHint` and `openWorldHint`.
- **`get_component {target: "html"}`** returns the unit's `cv-*` contract classes and anatomy and, where one exists, the custom element's tag, attributes and events.
- **`get_guide {section}`:** a guide over 12 KB returns its intro and heading index; `section` returns one part; an unknown section errors and lists the headings.
- **Errors, not empty results:** an unknown `get_tokens` group, `list_templates` category or tag, or `get_view_grammar` component errors with the valid values; `validate_component` with no source errors instead of reporting valid.
- **`create_theme {scheme}`:** `light` (default), `dark`, or `both` (`<name>` and `<name>-dark`).
- **CLI runs:** `add_to_project`, `add_template`, `create_app` and `compose_app` run `npx -y cascivo@<version>` pinned to the CLI built with the server, asynchronously, with a timeout (5 minutes, 10 for `create`); `add_to_project` takes `cwd`, and every `cwd` must be an absolute existing directory.
- **One theme list:** `get_variant_matrix` takes and reports the same twelve themes as `create_app` and `compose_app`.
