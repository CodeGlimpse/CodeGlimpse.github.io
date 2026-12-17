---
title: "JSONPath Query"
description: "Filter and inspect JSON values with JSONPath expressions."
date: 2026-08-25
layout: "page"
category: "data"
keywords: ["JSONPath", "JSON", "query", "filter"]
tool_related: ["json", "yaml"]
---

The JSONPath tool queries nested JSON properties, array indexes, and wildcard results locally in the browser.

Numeric values in the output keep their original spelling, including long integers, decimals, and exponents. Another application may still round a number when parsing the copied JSON. Duplicate object member names still use the last value.

{{< tool id="jsonpath" >}}

### Examples and limits

Supported syntax includes $, dot properties, array indexes, bracket properties, and the * wildcard. Recursive descent and filter expressions are not supported.

### Usage

- Use $.users[*].name to query every user name.
- Use `$["a.b"]` or `$['a.b']` for a literal key containing a dot. `$["*"]` matches the key `*`, while `$[*]` matches every child.
- Results include the matching path and value. Paste a path back into the query to select that exact value.
- Invalid JSON or expressions show an inline error.
