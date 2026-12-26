---
title: "SQL 格式化工具"
description: "在线格式化和压缩常见 SQL 查询语句。"
date: 2026-08-25
layout: "page"
category: "development"
keywords: ["SQL", "数据库", "格式化", "查询"]
tool_related: ["json", "diff"]
---

SQL 工具适合快速整理 SELECT、JOIN、WHERE、GROUP BY 和 ORDER BY 查询。

{{< tool id="sql" >}}

### 示例与限制

工具进行轻量级 SQL 词法格式化，不连接数据库，也不验证具体数据库方言。输入只在浏览器本地处理。

### 使用说明

- 格式化会按子句和逻辑条件换行。
- 压缩会移除多余空白。
- 保留字符串、带引号的标识符、参数占位符和注释内容；行注释后和用于续接字符串的换行不会被压缩掉。PostgreSQL 的美元符号定界字符串（如使用 `$说明$` 的标签）会原样保留。
- 未闭合的引号、注释或不支持的字符会显示错误，不会静默删除。工具不验证查询的数据库语义。
