---
title: "Base64 Encoder/Decoder"
description: "Online tool to encode text to Base64 and decode Base64 back to text."
date: 2026-03-15
layout: "page"
category: "encoding"
keywords: ["base64", "encode", "decode"]
tool_related: ["binary", "html"]
---

Base64 is an encoding scheme used to represent binary data in an ASCII string format. It's commonly used when binary data needs to be transferred over media that are designed to deal with textual data.

{{< tool id="base64" >}}

### Examples and limits
Encoding `你好` produces `5L2g5aW9`. This tool reads and writes UTF-8 text, not arbitrary binary files. The result is generated locally and is not uploaded. Use **Download UTF-8 text** to preserve decoded line endings; the preview and clipboard may normalize them.

### How to use
- **To Encode**: Paste your plain text into the input box and click the **Encode** button.
- **To Decode**: Paste your Base64 encoded string into the input box and click the **Decode** button.

### Understanding Base64
Base64 is not encryption. It's a way to represent data in a format that's safe for transport.
