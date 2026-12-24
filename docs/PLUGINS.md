# Plugins

AI-DLC plugins are strict-additive folders containing `plugin.json` with a valid name/version and
contribution arrays for `stages`, `agents`, `scopes`, `sensors`, and `contributions`. Contribution
paths must be relative inside the plugin (no absolute or `..` escapes, no duplicates).

On `pi`/`pig`, `projectPluginForHarness` maps a validated plugin to `.pi/plugins/<name>` or
`.pig/plugins/<name>` with a projection marker; `applyPluginProjection` refuses to overwrite an
existing non-plugin directory.
