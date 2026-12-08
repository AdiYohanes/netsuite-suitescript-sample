# Audit 03: template merge helper

**Source:** [BKnights/KotN-Netsuite, `kotnMergeTemplate.js`](https://github.com/BKnights/KotN-Netsuite/blob/ad2e488/kotnMergeTemplate.js)
**Type:** Template merge helper, called from a RESTlet or Suitelet. 55 lines.
**Reviewed:** static only. No sandbox run.
**Licence:** none declared. Quoted below for commentary only, nothing copied into this repo.

## What it does

Loads an email template, injects caller-supplied extra fields into the template text, adds the
primary and secondary records to a template renderer, and returns a file. It has two paths: the
Freemarker path, which builds the merge manually, and the legacy path, which calls
`nlapiMergeRecord`.

## Verdict

**This is the sample where a name-by-name conversion cannot work.** Two of the APIs it relies on
have no 2.1 method with the same job: `nlapiMergeRecord` and `renderer.setTemplate(string)`.
Checked against Oracle's official 2.1 stubs, not from memory:

| 1.0 call | 2.1 `N/render` |
|---|---|
| `nlapiMergeRecord(...)` | No `mergeRecord`. Closest is `render.mergeEmail({ templateId, ... })` returning an `EmailMergeResult` |
| `nlapiCreateTemplateRenderer()` | `render.create()` |
| `renderer.setTemplate(text)` | No string setter. Only `setTemplateById(options)` and `setTemplateByScriptId(options)` |
| `renderer.addRecord(type, rec)` | `renderer.addRecord(options)` |
| `renderer.renderToString()` | `renderer.renderAsString()` |
| `nlapiLoadFile(id)` | `file.load({ id })` |
| `nlapiCreateFile(name, type, content)` | `file.create({ name, fileType, contents })` |

The script's central trick is string replacement inside the template text, then handing the
patched text to the renderer. Since 2.1 removed the string setter, that trick has to be redesigned,
not translated.

Estimated effort: 4-6 hours, plus a review of every caller.

## Findings

| # | Line | Finding | Impact |
|---|---|---|---|
| 1 | 6 | `nlapiMergeRecord` has no 2.1 method | Converted code does not run at all |
| 2 | 48-50 | `setTemplate(text)` has no 2.1 method | The custom-field injection needs a new design |
| 3 | 13-14 | `nlapiLoadFile(...).getValue()` | Becomes `file.load(...).contents` |
| 4 | 53 | `nlapiCreateFile` argument order | 2.1 uses an options object |
| 5 | 48-53 | One renderer, two renders | Renderer state carries over between renders |
| 6 | 19, 24 | `extraFields` used without a default | Throws when the caller omits it |
| 7 | 20, 25 | `a || A || a` case fallback | Fails on mixed case, and `''` counts as missing |
| 8 | 29-33 | Field probing to detect record type | Field availability varies by record type |

### 1. The missing method

```javascript
return nlapiMergeRecord(templateId, primType, primId, secType, secId, extraFields);
```

There is no `render.mergeRecord`. The 2.1 module exposes `mergeEmail`, which returns an
`EmailMergeResult` object, not a file, and takes a different options shape. Something like:

```javascript
// illustrative only, options must be confirmed against the target template type
var result = render.mergeEmail({
  templateId: templateId,
  entity: { id: primId, type: primType }
});
```

Because the return type also changes, every caller that expects a file has to be checked. This is
the type of change that a mapping table lists as "manual review" and a scripted converter gets
wrong quietly.

### 2. The missing setter

The script builds its output by patching the template text:

```javascript
content = content.replace(custFieldPatt, function(a, m) {
    return extraFields[m] || extraFields[m.toUpperCase()] || extraFields[m.toLowerCase()] || '';
});
...
renderer.setTemplate(tmplt);
return renderer.renderToString();
```

In 2.1, `TemplateRenderer` has `setTemplateById` and `setTemplateByScriptId` only, both taking an
options object that identifies a template record. There is no way to hand it a modified string.

Three real options, each with a different trade-off:

| Approach | How | Cost |
|---|---|---|
| Patch the template record before rendering | Write the patched text to a temporary template record, render by ID, delete it | Extra record writes, cleanup risk |
| Render first, patch after | Merge with the stored template, then replace placeholders in the output | Simple, but placeholders inside Freemarker logic will not work |
| Scriptable template plus data source | Store the logic in the template, pass fields via `addRecord` / custom data source | Cleanest, biggest change to callers |

That decision cannot be made without knowing what the templates contain, which is exactly the
kind of question a client pays someone to ask.

### 3. Renderer reuse

`getRendered` is called twice on the same renderer, once for the subject and once for the content.
Records added earlier stay attached, and the template is reset in between. It works in 1.0, and
the same object model exists in 2.1, but the second render is not guaranteed to be independent of
the first. Two renderers, or one render reused for both strings, is cheaper and easier to reason
about.

### 4. Silent failure on missing extra fields

If `extraFields` is omitted, the `replace` callback throws on the first `{{...}}` match. If a
template uses mixed-case placeholders, the three-way lookup misses it. Using `||` also means an
intentionally empty replacement is treated as "not supplied" and falls through to the next case.

**Fix:** `extraFields = extraFields || {}`, and a single case-insensitive map built once.

## Conversion plan

1. Inventory the callers: who passes `primType`, who passes `secType`, and who expects a file back.
2. Decide the template strategy: patch before render, patch after render, or scriptable template.
3. Map file calls to `file.load` and `file.create` with an options object; keep the HTML document
   file type.
4. Rebuild the renderer with `render.create()`, `addRecord({...})`, `setTemplateById`, `renderAsString`.
5. Normalise `extraFields` and make placeholder lookup case-insensitive.
6. Tests: Freemarker path, legacy path, missing extra fields, mixed-case placeholder, both records present.

## What I could not check

- Which template version the production templates actually use.
- Whether the legacy `nlapiMergeRecord` path is still reachable, or dead code.
- Whether the merged output is emailed, saved, or returned to a UI. That decides how much of the
  return-type change matters.
