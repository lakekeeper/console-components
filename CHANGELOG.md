# Changelog

## [0.42.0](https://github.com/lakekeeper/console-components/compare/v0.41.0...v0.42.0) (2026-12-30)


### Features

* **sql:** upgrade DuckDB-Wasm and Iceberg to DuckDB 2.0.0 ([#394](https://github.com/lakekeeper/console-components/issues/394)) ([d4641ab](https://github.com/lakekeeper/console-components/commit/d4641abbd83a9150a571d799b29384967fb87341))
* **ui:** change storage settings without the credential (LK-1055) ([d41d8e6](https://github.com/lakekeeper/console-components/commit/d41d8e61c10b9e24e235619c8eb8cd8ce8b8abca))


### Bug Fixes

* **sql:** go back to DuckDB 1.x (revert [#394](https://github.com/lakekeeper/console-components/issues/394)) ([efba4ce](https://github.com/lakekeeper/console-components/commit/efba4ce3b6616dc6d3976f1bc6e90d68ee54dd6d))
* **ui:** keep storage edits through a reload and gate the credential by mode ([70f45cc](https://github.com/lakekeeper/console-components/commit/70f45ccbb0008814c15bddcbebd70fb21112d0d3))
* **ui:** keep the stored credential mode and tag rows through a reload ([5015427](https://github.com/lakekeeper/console-components/commit/5015427b50af2effe8f8d5d78cc80ba4738f0ad4))

## [0.41.0](https://github.com/lakekeeper/console-components/compare/v0.40.0...v0.41.0) (2026-12-21)


### Features

* regenerate the management, catalog and generic-table clients ([109f7d3](https://github.com/lakekeeper/console-components/commit/109f7d381c5fb5fd38ddf3232e82924fc72d39c6))
* **ui:** explain an empty warehouse list ([65eb352](https://github.com/lakekeeper/console-components/commit/65eb352c9a3c2991b261cd7b37d99995dd08f092))
* **ui:** purge choice for generic tables and a clearer namespace delete ([c44237b](https://github.com/lakekeeper/console-components/commit/c44237b1f2473bb48265dc7ecd243682f78d2ef1))
* **ui:** share storage providers and regions ([66ffe68](https://github.com/lakekeeper/console-components/commit/66ffe68bfbb222413efe80685f72967ab125a744))

## [0.40.0](https://github.com/lakekeeper/console-components/compare/v0.39.0...v0.40.0) (2026-12-21)


### Features

* **ui:** No credential option for S3 and STACKIT warehouses ([071e54b](https://github.com/lakekeeper/console-components/commit/071e54bcfec0b99efe3f271b88c5be0fc09e1fb9))
* **ui:** one save for warehouse storage settings, picking the credential or profile route from what changed ([071e54b](https://github.com/lakekeeper/console-components/commit/071e54bcfec0b99efe3f271b88c5be0fc09e1fb9))
* **ui:** read-only warehouse storage settings no longer look editable ([335a8d8](https://github.com/lakekeeper/console-components/commit/335a8d8f599b5e29c853c5b442e647de513a8e41))


### Bug Fixes

* **sql:** show DECIMAL values and integer sums as numbers ([aaccbc4](https://github.com/lakekeeper/console-components/commit/aaccbc4de99b581a70dd64f0255ee01d4d28fcdf))
* **sql:** show infinite dates, dates before year 1 and nanosecond times correctly ([aaccbc4](https://github.com/lakekeeper/console-components/commit/aaccbc4de99b581a70dd64f0255ee01d4d28fcdf))
* **sql:** show INTERVAL, UNION, FLOAT and BLOB values as DuckDB writes them ([aaccbc4](https://github.com/lakekeeper/console-components/commit/aaccbc4de99b581a70dd64f0255ee01d4d28fcdf))
* **sql:** show NaN and infinity as nan, inf and -inf ([aaccbc4](https://github.com/lakekeeper/console-components/commit/aaccbc4de99b581a70dd64f0255ee01d4d28fcdf))
* **sql:** show the fields of an unnamed tuple such as (1, 2) as an array ([aaccbc4](https://github.com/lakekeeper/console-components/commit/aaccbc4de99b581a70dd64f0255ee01d4d28fcdf))
* **sql:** show values inside lists, arrays, structs and maps as DuckDB writes them ([aaccbc4](https://github.com/lakekeeper/console-components/commit/aaccbc4de99b581a70dd64f0255ee01d4d28fcdf))
* **ui:** the column profiler reads DECIMAL columns at the right scale and shows no mean for an all-NULL column ([aaccbc4](https://github.com/lakekeeper/console-components/commit/aaccbc4de99b581a70dd64f0255ee01d4d28fcdf))

## [0.39.0](https://github.com/lakekeeper/console-components/compare/v0.38.0...v0.39.0) (2026-12-15)


### Features

* **ui:** hide project selection on single-project servers; the console works in the default project only ([2bb081f](https://github.com/lakekeeper/console-components/commit/2bb081f9a1f8e016a1b46b7f65c8d2e78c1dbb65))

## [0.38.0](https://github.com/lakekeeper/console-components/compare/v0.37.0...v0.38.0) (2026-12-11)


### Features

* set and show allow-object-tagging on S3 warehouses ([#384](https://github.com/lakekeeper/console-components/issues/384)) ([46d83af](https://github.com/lakekeeper/console-components/commit/46d83af093403817be8e1e4207143cc0c7060d1d))

## [0.37.0](https://github.com/lakekeeper/console-components/compare/v0.36.0...v0.37.0) (2026-12-05)


### ⚠ BREAKING CHANGES

* **ui:** rename LoQE to SQL; saved tabs, history and settings move to the new names

### Features

* **ui:** Browser/Remote run toggle in the SQL editor (Remote shown, not yet available) ([16f80de](https://github.com/lakekeeper/console-components/commit/16f80de2ab57ec405cad1480b87f5a64146c19ee))
* **ui:** pin, move and drag SQL query tabs; Close other tabs can include pinned tabs ([16f80de](https://github.com/lakekeeper/console-components/commit/16f80de2ab57ec405cad1480b87f5a64146c19ee))
* **ui:** remove the Chart view from SQL results ([16f80de](https://github.com/lakekeeper/console-components/commit/16f80de2ab57ec405cad1480b87f5a64146c19ee))
* **ui:** rename LoQE to SQL; saved tabs, history and settings move to the new names ([16f80de](https://github.com/lakekeeper/console-components/commit/16f80de2ab57ec405cad1480b87f5a64146c19ee))

## [0.36.0](https://github.com/lakekeeper/console-components/compare/v0.35.0...v0.36.0) (2026-11-26)


### Features

* **ui:** choose how many rows the table preview reads ([4a89657](https://github.com/lakekeeper/console-components/commit/4a89657f0cc75306a8566facf9f13482f24e63a7))
* **ui:** copy the name in delete confirmations with one click ([e8f68bf](https://github.com/lakekeeper/console-components/commit/e8f68bfd075423bb223089997fdf35ed4adeb58d))
* **ui:** export and import LoQE queries as .sql files ([465c04d](https://github.com/lakekeeper/console-components/commit/465c04dd277d704a45968f6ef7a00475f1f8c7b8))
* **ui:** leaner LoQE editor toolbar with an SQL menu and per-tab actions ([465c04d](https://github.com/lakekeeper/console-components/commit/465c04dd277d704a45968f6ef7a00475f1f8c7b8))
* **ui:** search results replace the tree, ranked by exact match then similarity ([7bfa84a](https://github.com/lakekeeper/console-components/commit/7bfa84a4195351a595b6cab95a4ba104c1083f91))
* **ui:** warehouse-wide search always visible in the navigation tree ([7bfa84a](https://github.com/lakekeeper/console-components/commit/7bfa84a4195351a595b6cab95a4ba104c1083f91))


### Bug Fixes

* **ui:** hide delete on managed warehouses from non-instance admins ([9d1e6ae](https://github.com/lakekeeper/console-components/commit/9d1e6aef4a679405febbbedccfdb1edfd284c82c))
* **ui:** render the table preview virtually so wide tables stay fast ([4a89657](https://github.com/lakekeeper/console-components/commit/4a89657f0cc75306a8566facf9f13482f24e63a7))
* **ui:** table preview stays inside its card and scrolls sideways with the trackpad ([4a89657](https://github.com/lakekeeper/console-components/commit/4a89657f0cc75306a8566facf9f13482f24e63a7))

## [0.35.0](https://github.com/lakekeeper/console-components/compare/v0.34.0...v0.35.0) (2026-11-15)


### Features

* **ui:** drag tables, views and fields from the LoQE tree into the editor ([637bcc3](https://github.com/lakekeeper/console-components/commit/637bcc3c72762bae450090268bf34df7e9657ef6))
* **ui:** LoQE History view: every run with its figures and the plan as it ran, as a graph and a list ([637bcc3](https://github.com/lakekeeper/console-components/commit/637bcc3c72762bae450090268bf34df7e9657ef6))
* **ui:** LoQE keeps run history in IndexedDB, up to 10 000 runs ([637bcc3](https://github.com/lakekeeper/console-components/commit/637bcc3c72762bae450090268bf34df7e9657ef6))


### Bug Fixes

* **ui:** LoQE Cancel and Esc stop a running query, and the query timeout ends it ([637bcc3](https://github.com/lakekeeper/console-components/commit/637bcc3c72762bae450090268bf34df7e9657ef6))
* **ui:** LoQE results show dates and times as DuckDB writes them ([637bcc3](https://github.com/lakekeeper/console-components/commit/637bcc3c72762bae450090268bf34df7e9657ef6))
* **ui:** LoQE scripts show each statement's state, and Cancel stops the whole script ([637bcc3](https://github.com/lakekeeper/console-components/commit/637bcc3c72762bae450090268bf34df7e9657ef6))
* **ui:** LoQE timestamps keep nanoseconds and microseconds at the ends of the calendar ([637bcc3](https://github.com/lakekeeper/console-components/commit/637bcc3c72762bae450090268bf34df7e9657ef6))
* **ui:** namespace move permission checks send the destination the server requires ([637bcc3](https://github.com/lakekeeper/console-components/commit/637bcc3c72762bae450090268bf34df7e9657ef6))
* **ui:** table column Analyze works on full-range numeric columns ([637bcc3](https://github.com/lakekeeper/console-components/commit/637bcc3c72762bae450090268bf34df7e9657ef6))

## [0.34.0](https://github.com/lakekeeper/console-components/compare/v0.33.0...v0.34.0) (2026-11-14)


### ⚠ BREAKING CHANGES

* **ui:** one Contents table for namespaces and warehouses, replacing the per-type tabs and removing their components
* **loqe:** names with quotes or semicolons work in previews, generated SQL and Run, and LoQE builds SQL through a typed API exported as sql, ident, literal, num and tableIdent
* **ui:** useLoQE().query(), useLoQE().queryBuffer() and LoQEEngine.query() take an Sql instead of a string, and LoQEEngine.getDB() is replaced by registerFileBuffer() and dropFile(). The console and console-plus use none of them.

### Features

* **loqe:** names with quotes or semicolons work in previews, generated SQL and Run, and LoQE builds SQL through a typed API exported as sql, ident, literal, num and tableIdent ([efa81ba](https://github.com/lakekeeper/console-components/commit/efa81ba7fbe86cdb24960a439873898f3e5fdc8a))
* **ui:** deletion profile and protection chips open their settings with a hint ([c179103](https://github.com/lakekeeper/console-components/commit/c179103a4aff64639c2c6d17354090f1480c0f75))
* **ui:** details side panel in Contents with Iceberg metadata, view SQL, tags and properties ([c179103](https://github.com/lakekeeper/console-components/commit/c179103a4aff64639c2c6d17354090f1480c0f75))
* **ui:** instance-admin-managed warehouses open Warehouse settings with only the admin-only parts locked ([6d90d9d](https://github.com/lakekeeper/console-components/commit/6d90d9d566bd135de4403d13d9c13b2f2af6ec83))
* **ui:** LoQE editor keyboard: Tab accepts suggestions, run, run statement, cancel, format and a shortcuts dialog ([16d837e](https://github.com/lakekeeper/console-components/commit/16d837e1a407525b9abbe1a1d2ae8a73252e953f))
* **ui:** LoQE query history per tab with naming, delete, replace and open in new tab, and a runs-per-tab setting ([16d837e](https://github.com/lakekeeper/console-components/commit/16d837e1a407525b9abbe1a1d2ae8a73252e953f))
* **ui:** LoQE suggestions for catalogs, schemas, tables and columns with types, hover info and error underlines ([16d837e](https://github.com/lakekeeper/console-components/commit/16d837e1a407525b9abbe1a1d2ae8a73252e953f))
* **ui:** one Contents table for namespaces and warehouses, replacing the per-type tabs and removing their components ([c179103](https://github.com/lakekeeper/console-components/commit/c179103a4aff64639c2c6d17354090f1480c0f75))
* **ui:** refreshed LoQE layout with labelled toolbar, tabs row, status bar and smooth explorer fold ([16d837e](https://github.com/lakekeeper/console-components/commit/16d837e1a407525b9abbe1a1d2ae8a73252e953f))
* **ui:** regenerate the management client (register_table, change_security_mode, search by UUID or location) ([6d90d9d](https://github.com/lakekeeper/console-components/commit/6d90d9d566bd135de4403d13d9c13b2f2af6ec83))
* **ui:** task details in a side panel beside the task lists, and export DetailsSidePanel ([c179103](https://github.com/lakekeeper/console-components/commit/c179103a4aff64639c2c6d17354090f1480c0f75))


### Bug Fixes

* **loqe:** accept the open completion with Tab before indenting ([131c867](https://github.com/lakekeeper/console-components/commit/131c8677fa96a29017de9ea148d66dea51ce9a77))
* **loqe:** export userSql, read doubled quotes in table refs, unique secret per catalog ([131c867](https://github.com/lakekeeper/console-components/commit/131c8677fa96a29017de9ea148d66dea51ce9a77))
* **ui:** lay out free-text tags as separated tonal notes ([131c867](https://github.com/lakekeeper/console-components/commit/131c8677fa96a29017de9ea148d66dea51ce9a77))
* **ui:** list the update_storage_credential warehouse action ([efa81ba](https://github.com/lakekeeper/console-components/commit/efa81ba7fbe86cdb24960a439873898f3e5fdc8a))
* **ui:** open table settings from the protection chip and point at the switch ([131c867](https://github.com/lakekeeper/console-components/commit/131c8677fa96a29017de9ea148d66dea51ce9a77))
* **ui:** remove Updated By column from users list ([131c867](https://github.com/lakekeeper/console-components/commit/131c8677fa96a29017de9ea148d66dea51ce9a77))

## [0.33.0](https://github.com/lakekeeper/console-components/compare/v0.32.0...v0.33.0) (2026-11-06)


### Features

* **ui:** follow LoQE query tabs opened from outside the explorer ([d9a79ef](https://github.com/lakekeeper/console-components/commit/d9a79ef2ba8c69c1daf672a4e7d3c981da5d485d))

## [0.32.0](https://github.com/lakekeeper/console-components/compare/v0.31.0...v0.32.0) (2026-11-06)


### Features

* rename the write_data relation to write in the permission dialog ([7e8d4cf](https://github.com/lakekeeper/console-components/commit/7e8d4cf36f9544310f4c756040f712edf7847938))


### Bug Fixes

* **loqe:** ask for commit, not drop or rename, when an ALTER is refused ([7e8d4cf](https://github.com/lakekeeper/console-components/commit/7e8d4cf36f9544310f4c756040f712edf7847938))
* **ui:** gate the namespace Settings menu on real permissions ([e2f5f28](https://github.com/lakekeeper/console-components/commit/e2f5f288898f1071bb0bf4ceadf5d63c0e7922d7))

## [0.31.0](https://github.com/lakekeeper/console-components/compare/v0.30.1...v0.31.0) (2026-11-04)


### Features

* **ui:** add Zarr and Icechunk generic table icons ([#325](https://github.com/lakekeeper/console-components/issues/325)) ([3d60b35](https://github.com/lakekeeper/console-components/commit/3d60b35fe2a8127cd235c049d125d78535410bf5))
* **ui:** offer the new write_data relation in the permission dialog ([12f6134](https://github.com/lakekeeper/console-components/commit/12f6134f8a19a918e0d39cfe7a5a1fec70bb0748))

## [0.30.1](https://github.com/lakekeeper/console-components/compare/v0.30.0...v0.30.1) (2026-11-02)


### Bug Fixes

* **ui:** correct the rights, paging and reopen handling of a tabular move ([bdba01e](https://github.com/lakekeeper/console-components/commit/bdba01e862cb3a9266952a1952a7b32cc09c10b2))

## [0.30.0](https://github.com/lakekeeper/console-components/compare/v0.29.0...v0.30.0) (2026-11-02)


### Features

* **ui:** add an STS session-policy principal switch for S3 ([6266d92](https://github.com/lakekeeper/console-components/commit/6266d925aaf2bcc8265608733e315e1858cd4d7a))
* **ui:** move a table, view or generic table to another namespace ([6266d92](https://github.com/lakekeeper/console-components/commit/6266d925aaf2bcc8265608733e315e1858cd4d7a))
* **ui:** regenerate the management client for Lakekeeper 0.15 ([6266d92](https://github.com/lakekeeper/console-components/commit/6266d925aaf2bcc8265608733e315e1858cd4d7a))


### Bug Fixes

* **ui:** offer namespace delete and move when authentication is disabled ([6266d92](https://github.com/lakekeeper/console-components/commit/6266d925aaf2bcc8265608733e315e1858cd4d7a))
* **ui:** send the renamed stackit-access-key credential type ([6266d92](https://github.com/lakekeeper/console-components/commit/6266d925aaf2bcc8265608733e315e1858cd4d7a))

## [0.29.0](https://github.com/lakekeeper/console-components/compare/v0.28.0...v0.29.0) (2026-10-07)


### Features

* **ui:** follow Lakekeeper 0.14 grant changes ([6217c14](https://github.com/lakekeeper/console-components/commit/6217c14e85212cbcb547cc60e4ccb5a51daf02dd))
* **ui:** list another principal's grants only with read_subtree_grants ([6217c14](https://github.com/lakekeeper/console-components/commit/6217c14e85212cbcb547cc60e4ccb5a51daf02dd))


### Bug Fixes

* **ui:** address review findings on grant wording, empty state and role-check retry ([6217c14](https://github.com/lakekeeper/console-components/commit/6217c14e85212cbcb547cc60e4ccb5a51daf02dd))

## [0.28.0](https://github.com/lakekeeper/console-components/compare/v0.27.1...v0.28.0) (2026-10-05)


### Features

* **ui:** edit tags and properties where they are shown ([3ed9a9a](https://github.com/lakekeeper/console-components/commit/3ed9a9adb0fc8e5cfbdaf00f5371cd3431876381))
* **ui:** faster tag picker, inline column tagging without bulk mode, tidier tag groups ([3ed9a9a](https://github.com/lakekeeper/console-components/commit/3ed9a9adb0fc8e5cfbdaf00f5371cd3431876381))


### Bug Fixes

* **ui:** namespace, table and view pages gate row actions per item and say when metadata or protection is refused ([3ed9a9a](https://github.com/lakekeeper/console-components/commit/3ed9a9adb0fc8e5cfbdaf00f5371cd3431876381))
* **ui:** permission composables report when they have answered; project rights for the named project; task pages recognise 403 ([3ed9a9a](https://github.com/lakekeeper/console-components/commit/3ed9a9adb0fc8e5cfbdaf00f5371cd3431876381))
* **ui:** roles, users, projects and pickers say when a listing is refused instead of showing it empty ([3ed9a9a](https://github.com/lakekeeper/console-components/commit/3ed9a9adb0fc8e5cfbdaf00f5371cd3431876381))
* **ui:** tag chips ignore stale loads; tag rights retry after errors other than a refusal ([3ed9a9a](https://github.com/lakekeeper/console-components/commit/3ed9a9adb0fc8e5cfbdaf00f5371cd3431876381))
* **ui:** task pages, explorers and tag permissions report refusals in place and gate their controls ([3ed9a9a](https://github.com/lakekeeper/console-components/commit/3ed9a9adb0fc8e5cfbdaf00f5371cd3431876381))
* **ui:** warehouse settings gated per right, refused reads and statistics said in place ([3ed9a9a](https://github.com/lakekeeper/console-components/commit/3ed9a9adb0fc8e5cfbdaf00f5371cd3431876381))

## [0.27.1](https://github.com/lakekeeper/console-components/compare/v0.27.0...v0.27.1) (2026-10-04)


### Bug Fixes

* **ui:** name what each storage validation check looks at, not its passing outcome ([c8e79a7](https://github.com/lakekeeper/console-components/commit/c8e79a7f5c11e6f9b776c72004506a487ac657ab))
* **ui:** name what each storage validation check looks at, not its passing outcome [#309](https://github.com/lakekeeper/console-components/issues/309) ([7a8d829](https://github.com/lakekeeper/console-components/commit/7a8d829674543bcf5b0868ccea05efb7edaa5d7f))

## [0.27.0](https://github.com/lakekeeper/console-components/compare/v0.26.0...v0.27.0) (2026-10-04)


### Features

* **ui:** LoQE object browser usability pass ([4ef3f32](https://github.com/lakekeeper/console-components/commit/4ef3f3201fa0a62cd8884a673fbbd56aa0e5a6cb))
* **ui:** warehouse tree on par with LoQE, with pins shared between both trees ([4ef3f32](https://github.com/lakekeeper/console-components/commit/4ef3f3201fa0a62cd8884a673fbbd56aa0e5a6cb))


### Bug Fixes

* **ui:** clarify role ID labels and nested-members toggle ([116ac77](https://github.com/lakekeeper/console-components/commit/116ac7711b62ecc6d9b2a8f772d169a8841a001e))
* **ui:** dialogs opened from an actions menu no longer close with it ([39408d2](https://github.com/lakekeeper/console-components/commit/39408d201ef679ee68b50a15eae4f19544d816d1))
* **ui:** LoQE refresh keeps a picked warehouse beyond the first page ([4ef3f32](https://github.com/lakekeeper/console-components/commit/4ef3f3201fa0a62cd8884a673fbbd56aa0e5a6cb))
* **ui:** role members editable wherever manage_role_assignments allows it, with a sturdier add-member picker ([116ac77](https://github.com/lakekeeper/console-components/commit/116ac7711b62ecc6d9b2a8f772d169a8841a001e))
* **ui:** single-tag editor without the list filters ([39408d2](https://github.com/lakekeeper/console-components/commit/39408d201ef679ee68b50a15eae4f19544d816d1))
* **ui:** warehouse tree loads a filtered warehouse beyond the first page ([4ef3f32](https://github.com/lakekeeper/console-components/commit/4ef3f3201fa0a62cd8884a673fbbd56aa0e5a6cb))

## [0.26.0](https://github.com/lakekeeper/console-components/compare/v0.25.0...v0.26.0) (2026-09-29)


### Features

* **ui:** compact the table overview onto two columns without card chrome ([04573f3](https://github.com/lakekeeper/console-components/commit/04573f358267e0a4cd5e354bffeaa52534bd0620))
* **ui:** delete provider-owned roles, with a force option for their grants ([04573f3](https://github.com/lakekeeper/console-components/commit/04573f358267e0a4cd5e354bffeaa52534bd0620))
* **ui:** give projects a page of their own and let the app bar switch them ([04573f3](https://github.com/lakekeeper/console-components/commit/04573f358267e0a4cd5e354bffeaa52534bd0620))
* **ui:** give tags, policies and the grants explorer the same pane shape ([04573f3](https://github.com/lakekeeper/console-components/commit/04573f358267e0a4cd5e354bffeaa52534bd0620))
* **ui:** name the STACKIT storage a warehouse is on ([04573f3](https://github.com/lakekeeper/console-components/commit/04573f358267e0a4cd5e354bffeaa52534bd0620))
* **ui:** one grants pane with a review of grants above and below a resource ([04573f3](https://github.com/lakekeeper/console-components/commit/04573f358267e0a4cd5e354bffeaa52534bd0620))
* **ui:** one identity row for warehouse, namespace, table and view headers ([04573f3](https://github.com/lakekeeper/console-components/commit/04573f358267e0a4cd5e354bffeaa52534bd0620))
* **ui:** rebuild home around what the estate holds ([04573f3](https://github.com/lakekeeper/console-components/commit/04573f358267e0a4cd5e354bffeaa52534bd0620))


### Bug Fixes

* **ui:** measure every pane's height where it sits, with one gap ([04573f3](https://github.com/lakekeeper/console-components/commit/04573f358267e0a4cd5e354bffeaa52534bd0620))


### Performance Improvements

* **ui:** virtualize the grants table and stop the warehouse tree re-rendering ([04573f3](https://github.com/lakekeeper/console-components/commit/04573f358267e0a4cd5e354bffeaa52534bd0620))

## [0.25.0](https://github.com/lakekeeper/console-components/compare/v0.24.0...v0.25.0) (2026-09-23)


### Features

* **ui:** check whether the browser itself can reach warehouse storage ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** enable table preview for STACKIT warehouses ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** show Iceberg field docs and tidy the table preview ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))


### Bug Fixes

* **ui:** close the warehouse settings dialog after a storage save ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** correct nav-tree refreshes, doc staleness and the storage probe ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** explain an empty table health tab instead of rendering nothing ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** keep statistics legends on screen when a chart scrolls ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** keep statistics x-axis labels readable ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** keep the navigation trees usable with many warehouses ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** make statistics time axes readable and scrollable ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** make the app bar GitHub link opt-in and lighten the help icon ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** pin async tree work to the selection that started it ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** refresh the navigation tree when tables change ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))
* **ui:** stop window panes blending into a light background ([5bc7c0c](https://github.com/lakekeeper/console-components/commit/5bc7c0c7429baf34186b2dddf16dcb918ab91ecc))

## [0.24.0](https://github.com/lakekeeper/console-components/compare/v0.23.0...v0.24.0) (2026-09-17)


### Features

* **loqe:** read ADLS warehouses via the azure_wasm community extension ([#281](https://github.com/lakekeeper/console-components/issues/281)) ([c6a77b9](https://github.com/lakekeeper/console-components/commit/c6a77b937bb646fb1c449e49fa880043ead0dc97))
* **ui:** establish why a storage request failed instead of blaming CORS ([31604a5](https://github.com/lakekeeper/console-components/commit/31604a59c446883a76dd8c4d019b2c25f9f48ce4))
* **ui:** export permissionActions from the package entry ([31604a5](https://github.com/lakekeeper/console-components/commit/31604a59c446883a76dd8c4d019b2c25f9f48ce4))
* **ui:** link the dependency list from Server Information ([31604a5](https://github.com/lakekeeper/console-components/commit/31604a59c446883a76dd8c4d019b2c25f9f48ce4))
* **ui:** order and hide storage providers in the Add-Warehouse rail ([e2ea8ab](https://github.com/lakekeeper/console-components/commit/e2ea8aba61034c43a3635742fc927ad9c76248d2))
* **ui:** preview markdown, SQL and config files in the storage explorer ([31604a5](https://github.com/lakekeeper/console-components/commit/31604a59c446883a76dd8c4d019b2c25f9f48ce4))


### Bug Fixes

* **ui:** allow remote signing and vended credentials at the same time ([31604a5](https://github.com/lakekeeper/console-components/commit/31604a59c446883a76dd8c4d019b2c25f9f48ce4))
* **ui:** size task tables from their container, not the viewport ([31604a5](https://github.com/lakekeeper/console-components/commit/31604a59c446883a76dd8c4d019b2c25f9f48ce4))

## [0.23.0](https://github.com/lakekeeper/console-components/compare/v0.22.0...v0.23.0) (2026-09-11)


### Features

* **ui:** add STACKIT as a warehouse storage provider ([5d3b22d](https://github.com/lakekeeper/console-components/commit/5d3b22d4945f36254d3a70bacb2cf50a37c2c3be))
* **ui:** let the app annotate every grants pane ([5d3b22d](https://github.com/lakekeeper/console-components/commit/5d3b22d4945f36254d3a70bacb2cf50a37c2c3be))
* **ui:** mark provider-owned roles and gate their writes ([5d3b22d](https://github.com/lakekeeper/console-components/commit/5d3b22d4945f36254d3a70bacb2cf50a37c2c3be))
* **ui:** show transitive role membership, and make roles navigable ([5d3b22d](https://github.com/lakekeeper/console-components/commit/5d3b22d4945f36254d3a70bacb2cf50a37c2c3be))


### Bug Fixes

* **ui:** don't blame CORS when a warehouse has STS disabled ([5d3b22d](https://github.com/lakekeeper/console-components/commit/5d3b22d4945f36254d3a70bacb2cf50a37c2c3be))
* **ui:** gate tag edit and delete on the tag's own actions ([5d3b22d](https://github.com/lakekeeper/console-components/commit/5d3b22d4945f36254d3a70bacb2cf50a37c2c3be))
* **ui:** make the role page's sections read alike ([5d3b22d](https://github.com/lakekeeper/console-components/commit/5d3b22d4945f36254d3a70bacb2cf50a37c2c3be))
* **ui:** restore tag management when authentication is disabled ([5d3b22d](https://github.com/lakekeeper/console-components/commit/5d3b22d4945f36254d3a70bacb2cf50a37c2c3be))
* **ui:** stop grant refusals raising a snackbar, and survive partial access ([5d3b22d](https://github.com/lakekeeper/console-components/commit/5d3b22d4945f36254d3a70bacb2cf50a37c2c3be))

## [0.22.0](https://github.com/lakekeeper/console-components/compare/v0.21.0...v0.22.0) (2026-08-19)


### Features

* **ui:** move and rename namespaces ([94d1d38](https://github.com/lakekeeper/console-components/commit/94d1d386a98f2fefa6a84a9586260924f598dbff))


### Bug Fixes

* **ui:** enforce the UserOrRole invariant the schema stopped expressing ([94d1d38](https://github.com/lakekeeper/console-components/commit/94d1d386a98f2fefa6a84a9586260924f598dbff))
* **ui:** show the storage layout in warehouse details, and let the tab scroll ([94d1d38](https://github.com/lakekeeper/console-components/commit/94d1d386a98f2fefa6a84a9586260924f598dbff))

## [0.21.0](https://github.com/lakekeeper/console-components/compare/v0.20.0...v0.21.0) (2026-08-13)


### Features

* **ui:** display Iceberg field documentation ([5c05592](https://github.com/lakekeeper/console-components/commit/5c055929fa2c602d3b133b2707e84adfe08ee7c1))
* **ui:** one fullscreen settings modal for tables, views, generic tables and namespaces ([ad99bed](https://github.com/lakekeeper/console-components/commit/ad99bedeea899a344b95a63f208ba4aead9c6504))
* **ui:** read column tags in one request instead of one per column ([ad99bed](https://github.com/lakekeeper/console-components/commit/ad99bedeea899a344b95a63f208ba4aead9c6504))
* **ui:** rebuild tag management as fullscreen modals ([ad99bed](https://github.com/lakekeeper/console-components/commit/ad99bedeea899a344b95a63f208ba4aead9c6504))
* **ui:** rebuild the warehouse storage form and unify the storage update flows ([ad99bed](https://github.com/lakekeeper/console-components/commit/ad99bedeea899a344b95a63f208ba4aead9c6504))


### Bug Fixes

* **ui:** make Reset discard edits in the warehouse update flows ([ad99bed](https://github.com/lakekeeper/console-components/commit/ad99bedeea899a344b95a63f208ba4aead9c6504))

## [0.20.0](https://github.com/lakekeeper/console-components/compare/v0.19.0...v0.20.0) (2026-08-09)


### Features

* **ui:** add StyleGuide reference component documenting canonical design patterns ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))


### Bug Fixes

* **ui:** fix Add/Edit Role button color and label capitalization ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** fix dark-theme tooltip and snackbar unreadable due to low-contrast token pairing ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** fix dialog action button order to put neutral cancel before primary/destructive ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** fix icon-only buttons rendering blank when paired with a tooltip ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** fix WarehouseAddDialog crash caused by structuredClone on reactive state ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** improve DateTimePicker popup spacing and width consistency ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** normalize button color/variant for cancel, destructive, and primary actions ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** normalize LoQE SQL editor toolbar button sizing ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** remove decorative primary/secondary gradient background on login and no-access pages ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** reset WarehouseAddDialog form state after a successful warehouse creation ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** route hardcoded colors through theme tokens for dark-mode and white-label safety ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))
* **ui:** shrink AppBar logo size ([5da9099](https://github.com/lakekeeper/console-components/commit/5da90990fe2f60064b37f39cf5b40c4a2853e55b))

## [0.19.0](https://github.com/lakekeeper/console-components/compare/v0.18.0...v0.19.0) (2026-08-07)


### ⚠ BREAKING CHANGES

* **ui:** rename LakekeeperRoleAction export to LakekeeperRoleActionKind

### Features

* **ui:** add Alibaba Cloud OSS storage support ([#242](https://github.com/lakekeeper/console-components/issues/242)) ([48097b5](https://github.com/lakekeeper/console-components/commit/48097b50acddf5cf82c61d536c348ea157bcba50))
* **ui:** add No-Access page for instance-level 403 (login-style, server URL for admin, logout + Tetris) ([1c9693f](https://github.com/lakekeeper/console-components/commit/1c9693f85ae101c54cad5687f32f30d677a777a7))
* **ui:** governance tags — project-scoped tag definitions, entity/column attachments, reverse-lookup viewer ([c711070](https://github.com/lakekeeper/console-components/commit/c711070c63e08e39b0b71ecc7a0f85dd42062822))
* **ui:** per-tag permissions via the shared PermissionAssignDialog (ownership/apply relations) ([c711070](https://github.com/lakekeeper/console-components/commit/c711070c63e08e39b0b71ecc7a0f85dd42062822))
* **ui:** permission explorer gains a Tags scope ([c711070](https://github.com/lakekeeper/console-components/commit/c711070c63e08e39b0b71ecc7a0f85dd42062822))
* **ui:** tag detail routed page with Details/Permissions/Attachments tabs ([c711070](https://github.com/lakekeeper/console-components/commit/c711070c63e08e39b0b71ecc7a0f85dd42062822))


### Bug Fixes

* **ui:** facet-style tab groups use crossfade instead of a directional slide ([c711070](https://github.com/lakekeeper/console-components/commit/c711070c63e08e39b0b71ecc7a0f85dd42062822))
* **ui:** harden getErrorCode to read statusCode/code so 403 detection is not shape-fragile ([1c9693f](https://github.com/lakekeeper/console-components/commit/1c9693f85ae101c54cad5687f32f30d677a777a7))
* **ui:** match Aliyun OSS endpoints by exact hostname via shared predicate ([7a330cd](https://github.com/lakekeeper/console-components/commit/7a330cd3ed2504ee4c36b77b8e99d0a4be901e5e))
* **ui:** pagination, stale-response races, and other CodeRabbit findings on the tag components ([c711070](https://github.com/lakekeeper/console-components/commit/c711070c63e08e39b0b71ecc7a0f85dd42062822))
* **ui:** rename LakekeeperRoleAction export to LakekeeperRoleActionKind ([c711070](https://github.com/lakekeeper/console-components/commit/c711070c63e08e39b0b71ecc7a0f85dd42062822))
* **ui:** show Aliyun OSS icon in nav trees and warehouse overview ([e4cbafc](https://github.com/lakekeeper/console-components/commit/e4cbafc7ee361f10e5d3db05c13bd3da0b8e4438))
* **ui:** stop createUser from snackbar-ing on a 403 ([1c9693f](https://github.com/lakekeeper/console-components/commit/1c9693f85ae101c54cad5687f32f30d677a777a7))
* **ui:** suppress the instance-access-denied 403 snackbar in setError; per-resource 403s still notify ([1c9693f](https://github.com/lakekeeper/console-components/commit/1c9693f85ae101c54cad5687f32f30d677a777a7))
* **ui:** tab-switch animation stalled by router.replace's navigation-guard pipeline; use history.replaceState ([c711070](https://github.com/lakekeeper/console-components/commit/c711070c63e08e39b0b71ecc7a0f85dd42062822))

## [0.18.0](https://github.com/lakekeeper/console-components/compare/v0.17.1...v0.18.0) (2026-07-23)


### Features

* reserve 0.17.x patch range for the rel-0-13 line (bump main to 0.18.0) ([fea4f5c](https://github.com/lakekeeper/console-components/commit/fea4f5c07b928e0360cf3002e2cd84a8af5dfbd5))

## [0.17.1](https://github.com/lakekeeper/console-components/compare/v0.17.0...v0.17.1) (2026-07-20)


### Bug Fixes

* **ui:** grant project-task actions in authn-off permission fallback ([730df09](https://github.com/lakekeeper/console-components/commit/730df094ebbbb7054b05510d7e1496578589c0b4))
* **ui:** suppress error snackbar on best-effort project-task probe ([730df09](https://github.com/lakekeeper/console-components/commit/730df094ebbbb7054b05510d7e1496578589c0b4))

## [0.17.0](https://github.com/lakekeeper/console-components/compare/v0.16.0...v0.17.0) (2026-07-12)


### Features

* **ui:** add post-logout redirect override and disable options to auth config ([4750067](https://github.com/lakekeeper/console-components/commit/4750067499d27d71be9ebc0f90c28e3904729b3d))


### Bug Fixes

* **ui:** keep LoQE DuckDB engine warm across previews with grace-period teardown ([4750067](https://github.com/lakekeeper/console-components/commit/4750067499d27d71be9ebc0f90c28e3904729b3d))

## [0.16.0](https://github.com/lakekeeper/console-components/compare/v0.15.2...v0.16.0) (2026-07-06)


### Features

* **ui:** add schema JSON view + Table/JSON toggle to schema popup ([87728f3](https://github.com/lakekeeper/console-components/commit/87728f373324dccde6fdcfa67912e217afc3cf16))


### Bug Fixes

* **ui:** render nested struct/list/map columns in table Schema panel ([87728f3](https://github.com/lakekeeper/console-components/commit/87728f373324dccde6fdcfa67912e217afc3cf16))

## [0.15.2](https://github.com/lakekeeper/console-components/compare/v0.15.1...v0.15.2) (2026-07-03)


### Bug Fixes

* **ui:** vendor DuckDB extensions at build time so airgapped LoQE can load httpfs/iceberg ([87df188](https://github.com/lakekeeper/console-components/commit/87df188b35f07d73dc51a52dcf2ac25474b86dc9))

## [0.15.1](https://github.com/lakekeeper/console-components/compare/v0.15.0...v0.15.1) (2026-07-03)


### Bug Fixes

* **ui:** airgap LoQE by pinning DuckDB extension repository to self-hosted mirror ([7fa3fe3](https://github.com/lakekeeper/console-components/commit/7fa3fe3f88d832945584d98e1f0704f5431ed7bd))

## [0.15.0](https://github.com/lakekeeper/console-components/compare/v0.14.3...v0.15.0) (2026-06-29)


### Features

* **ui:** export shared lakekeeperLightTheme and lakekeeperDarkTheme (light + dark) ([529775e](https://github.com/lakekeeper/console-components/commit/529775e96ead2cb25f50d04639bbe77c0a7761ba))
* **ui:** friendlier DuckDB query error handling ([529775e](https://github.com/lakekeeper/console-components/commit/529775e96ead2cb25f50d04639bbe77c0a7761ba))


### Bug Fixes

* **ui:** theme-align PermissionMatrixDialog, LoQEExplorer dividers, and LoginPage background ([529775e](https://github.com/lakekeeper/console-components/commit/529775e96ead2cb25f50d04639bbe77c0a7761ba))
* **ui:** use mdi-bucket-outline for S3-compatible storage in warehouse and LoQE nav trees ([529775e](https://github.com/lakekeeper/console-components/commit/529775e96ead2cb25f50d04639bbe77c0a7761ba))

## [0.14.3](https://github.com/lakekeeper/console-components/compare/v0.14.2...v0.14.3) (2026-06-28)


### Bug Fixes

* added CORS message for Firefox and fix for access token race condition ([#221](https://github.com/lakekeeper/console-components/issues/221)) ([38812d5](https://github.com/lakekeeper/console-components/commit/38812d52242edecfa4795cb884e9d88c005b6ec3))

## [0.14.2](https://github.com/lakekeeper/console-components/compare/v0.14.1...v0.14.2) (2026-06-27)


### Bug Fixes

* **ui:** surface blocked object-storage fetch as a clear CORS/credentials error in LoQE ([5b65078](https://github.com/lakekeeper/console-components/commit/5b65078e7b8d72146de10c85079475337afe8ea2))

## [0.14.1](https://github.com/lakekeeper/console-components/compare/v0.14.0...v0.14.1) (2026-06-27)


### Bug Fixes

* **ui:** don't call whoami or redirect to login when authentication is disabled ([0ec9148](https://github.com/lakekeeper/console-components/commit/0ec9148d0232cd40fcf61de02b1c03807485c4fe))
* **ui:** keep snackbar feedback on auth errors when authentication is disabled ([0ec9148](https://github.com/lakekeeper/console-components/commit/0ec9148d0232cd40fcf61de02b1c03807485c4fe))

## [0.14.0](https://github.com/lakekeeper/console-components/compare/v0.13.1...v0.14.0) (2026-06-24)


### Features

* **ui:** add Datasets feature with storage explorer enhancements ([0835c10](https://github.com/lakekeeper/console-components/commit/0835c10a0ce0bc12e8b614ce755db5422aca2863))


### Bug Fixes

* **ui:** polish datasets file explorer and delete redirect ([0835c10](https://github.com/lakekeeper/console-components/commit/0835c10a0ce0bc12e8b614ce755db5422aca2863))

## [0.13.1](https://github.com/lakekeeper/console-components/compare/v0.13.0...v0.13.1) (2026-06-24)


### Bug Fixes

* **ui:** detach report-builder resize listeners on unmount ([addcd8e](https://github.com/lakekeeper/console-components/commit/addcd8e2d14bb4ce130983f607e33a0c3e5c5c7e))
* **ui:** escape user report name in report builder print/PDF output ([addcd8e](https://github.com/lakekeeper/console-components/commit/addcd8e2d14bb4ce130983f607e33a0c3e5c5c7e))
* **ui:** hide aggregation control for pie charts in the report builder ([addcd8e](https://github.com/lakekeeper/console-components/commit/addcd8e2d14bb4ce130983f607e33a0c3e5c5c7e))
* **ui:** log non-permission warehouse-list errors in the usage dialog ([addcd8e](https://github.com/lakekeeper/console-components/commit/addcd8e2d14bb4ce130983f607e33a0c3e5c5c7e))
* **ui:** never export plaintext bucket prefix while masking in the usage dialog ([addcd8e](https://github.com/lakekeeper/console-components/commit/addcd8e2d14bb4ce130983f607e33a0c3e5c5c7e))
* **ui:** shell-quote storage endpoint in the generated usage script ([addcd8e](https://github.com/lakekeeper/console-components/commit/addcd8e2d14bb4ce130983f607e33a0c3e5c5c7e))
* **ui:** snapshot saved report chartConfig so it does not alias live UI state ([addcd8e](https://github.com/lakekeeper/console-components/commit/addcd8e2d14bb4ce130983f607e33a0c3e5c5c7e))

## [0.13.0](https://github.com/lakekeeper/console-components/compare/v0.12.0...v0.13.0) (2026-06-24)


### Features

* **ui:** add branch-aware snapshots table and schema view/compare dialogs ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))
* **ui:** add entity action cog menus to tables, views, generic tables and namespaces (rename, delete protection, change properties, delete) ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))
* **ui:** add storage Files explorer with DuckDB-powered preview (parquet/avro/csv/json), download and credential renewal for S3/ADLS/GCS ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))
* **ui:** add usage report builder (configurable charts, PNG/PDF export) and usage datum dialog ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))
* **ui:** expand Table Health with configuration, column statistics, storage composition and an on-demand column profiler ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))
* **ui:** fold warehouse rename into the Warehouse Settings dialog and show the storage-provider icon in the header ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))
* **ui:** move warehouse and table maintenance into the header cog with General/Security/Maintenance grouping ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))
* **ui:** redesign view details with at-a-glance tiles, identity, SQL definition with version picker and schema evolution ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))
* **ui:** refine navigation trees with indent lines, compact leaf rows, active-route highlight and OneLake icon ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))


### Bug Fixes

* **ui:** pin DuckDB to 1.4.x with builtin extensions to restore LoQE create/insert/delete ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))
* **ui:** remove duplicate warehouse delete-protection toggle from namespaces view ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))
* **ui:** renew expired vended storage credentials and remove the redundant raw tab ([47ecd93](https://github.com/lakekeeper/console-components/commit/47ecd931114ad65a5d5c735eaf5474c655efd4c8))

## [0.12.0](https://github.com/lakekeeper/console-components/compare/v0.11.0...v0.12.0) (2026-06-19)


### Features

* **ui:** add multi-select bulk remove to role owners ([1153366](https://github.com/lakekeeper/console-components/commit/1153366c4d341c43911f6b4a500079ce6d5ef94e))


### Bug Fixes

* **ui:** show owners above members on role detail ([1153366](https://github.com/lakekeeper/console-components/commit/1153366c4d341c43911f6b4a500079ce6d5ef94e))

## [0.11.0](https://github.com/lakekeeper/console-components/compare/v0.10.1...v0.11.0) (2026-06-18)


### Features

* **ui:** id-aware member search ([08b7f9e](https://github.com/lakekeeper/console-components/commit/08b7f9eba930bc75c650b6ebe56b7242a80093fc))
* **ui:** single-page role detail with members, owners, and shared principal search ([08b7f9e](https://github.com/lakekeeper/console-components/commit/08b7f9eba930bc75c650b6ebe56b7242a80093fc))


### Bug Fixes

* **ui:** role Permissions manages ownership only, not membership ([08b7f9e](https://github.com/lakekeeper/console-components/commit/08b7f9eba930bc75c650b6ebe56b7242a80093fc))

## [0.10.1](https://github.com/lakekeeper/console-components/compare/v0.10.0...v0.10.1) (2026-06-18)


### Bug Fixes

* **ui:** re-vend LoQE storage credentials on table preview ([776b126](https://github.com/lakekeeper/console-components/commit/776b126f98a93506f0974461edb302b53f641923))

## [0.10.0](https://github.com/lakekeeper/console-components/compare/v0.9.0...v0.10.0) (2026-06-18)


### Features

* **ui:** functions wrappers for role membership and warehouse managed-by ([5ae9bec](https://github.com/lakekeeper/console-components/commit/5ae9becb1ed55544fdebab7e6090a05706ee5e26))
* **ui:** role Members component ([5ae9bec](https://github.com/lakekeeper/console-components/commit/5ae9becb1ed55544fdebab7e6090a05706ee5e26))
* **ui:** table details redesign, bulk table/view delete, activity chart, nav default-collapse ([5ae9bec](https://github.com/lakekeeper/console-components/commit/5ae9becb1ed55544fdebab7e6090a05706ee5e26))
* **ui:** warehouse managed-by controls + instance-admin gating ([5ae9bec](https://github.com/lakekeeper/console-components/commit/5ae9becb1ed55544fdebab7e6090a05706ee5e26))

## [0.9.0](https://github.com/lakekeeper/console-components/compare/v0.8.0...v0.9.0) (2026-06-17)


### Features

* **ui:** add Microsoft OneLake storage backend ([f51e5a3](https://github.com/lakekeeper/console-components/commit/f51e5a34997ceec2b2a6cf3df234b452a4293a8c))


### Bug Fixes

* **ui:** OneLake supports only client-credentials and system identity ([f51e5a3](https://github.com/lakekeeper/console-components/commit/f51e5a34997ceec2b2a6cf3df234b452a4293a8c))

## [0.8.0](https://github.com/lakekeeper/console-components/compare/v0.7.2...v0.8.0) (2026-06-08)


### Features

* **ui:** add \`pickable\` mode + \`+\` action button to WarehousesNavigationTree ([4fcbb4a](https://github.com/lakekeeper/console-components/commit/4fcbb4a1a47df1fcbe684ebe64f8bb1977764dc9))
* **ui:** add generic-table (Lance/Delta/Vortex/…) support across navigation, list, detail, and search ([4fcbb4a](https://github.com/lakekeeper/console-components/commit/4fcbb4a1a47df1fcbe684ebe64f8bb1977764dc9))
* **ui:** add Iceberg format-version policy editor to warehouse create and "Catalog Settings" dialogs ([4fcbb4a](https://github.com/lakekeeper/console-components/commit/4fcbb4a1a47df1fcbe684ebe64f8bb1977764dc9))
* **ui:** add per-queue maintenance summary (last/next/run-now/reschedule/cancel) inside TaskManager ([4fcbb4a](https://github.com/lakekeeper/console-components/commit/4fcbb4a1a47df1fcbe684ebe64f8bb1977764dc9))
* **ui:** rename "Change Deletion" to "Catalog Settings" combining deletion + format policy in one update ([4fcbb4a](https://github.com/lakekeeper/console-components/commit/4fcbb4a1a47df1fcbe684ebe64f8bb1977764dc9))
* **ui:** unify Iceberg + generic tables under one Tables tab with format icons and type filter ([4fcbb4a](https://github.com/lakekeeper/console-components/commit/4fcbb4a1a47df1fcbe684ebe64f8bb1977764dc9))

## [0.7.2](https://github.com/lakekeeper/console-components/compare/v0.7.1...v0.7.2) (2026-05-27)


### Bug Fixes

* **ui:** improve Server Information version and commit SHA display ([c6cbeaf](https://github.com/lakekeeper/console-components/commit/c6cbeafbbf2f629e749e773303e4ff50aea845b3))

## [0.7.1](https://github.com/lakekeeper/console-components/compare/v0.7.0...v0.7.1) (2026-05-27)


### Bug Fixes

* **ui:** drop obsolete baseUrl and ignoreDeprecations from tsconfig ([3e6fe00](https://github.com/lakekeeper/console-components/commit/3e6fe00021170cc0173369e7885dea4a993d2d29))

## [0.7.0](https://github.com/lakekeeper/console-components/compare/v0.6.2...v0.7.0) (2026-05-25)


### Features

* **ui:** add multi-select provider filter and Provider column to role list, truncate description with tooltip ([bd7f56c](https://github.com/lakekeeper/console-components/commit/bd7f56c2e8282166f2ed2d8effcd37801ec7fd28))
* **ui:** redesign role detail card with avatar, chips, two-column metadata grid and scrollable description ([bd7f56c](https://github.com/lakekeeper/console-components/commit/bd7f56c2e8282166f2ed2d8effcd37801ec7fd28))


### Bug Fixes

* **ui:** encode listRoles array query params as key[]=value so serde_qs backend accepts provider/source filters ([bd7f56c](https://github.com/lakekeeper/console-components/commit/bd7f56c2e8282166f2ed2d8effcd37801ec7fd28))
* **ui:** remove frontend-only role name min length and description max length ([bd7f56c](https://github.com/lakekeeper/console-components/commit/bd7f56c2e8282166f2ed2d8effcd37801ec7fd28))

## [0.6.2](https://github.com/lakekeeper/console-components/compare/v0.6.1...v0.6.2) (2026-05-23)


### Bug Fixes

* **deps:** bump @hey-api/openapi-ts to ^0.97 and regenerate SDKs ([9161551](https://github.com/lakekeeper/console-components/commit/9161551cda9f561b8bf67c5cd667f45d7b3f37fe))

## [0.6.1](https://github.com/lakekeeper/console-components/compare/v0.6.0...v0.6.1) (2026-05-23)


### Bug Fixes

* **docs:** typos in README (backeend, browaser) ([8be40f1](https://github.com/lakekeeper/console-components/commit/8be40f1a53c029681eeb7eb944e9c6140ad00f30))

## [0.6.0](https://github.com/lakekeeper/console-components/compare/v0.5.7...v0.6.0) (2026-05-22)


### Features

* **ui:** edition-gated Lakekeeper / Enterprise Version row ([11c766f](https://github.com/lakekeeper/console-components/commit/11c766f6d1c2f989cce22bcf9063d998cd6f8a93))
* **ui:** Export item added to AppBar help menu ([11c766f](https://github.com/lakekeeper/console-components/commit/11c766f6d1c2f989cce22bcf9063d998cd6f8a93))
* **ui:** FeedbackDialog (OSS) wired to AppBar with mailto draft ([11c766f](https://github.com/lakekeeper/console-components/commit/11c766f6d1c2f989cce22bcf9063d998cd6f8a93))
* **ui:** SupportBundleDialog with Copy and Download JSON actions ([11c766f](https://github.com/lakekeeper/console-components/commit/11c766f6d1c2f989cce22bcf9063d998cd6f8a93))
* **ui:** two-column Server Information + Console layout in ServerOverview ([11c766f](https://github.com/lakekeeper/console-components/commit/11c766f6d1c2f989cce22bcf9063d998cd6f8a93))
* **ui:** User Surveys row in UI Configuration ([11c766f](https://github.com/lakekeeper/console-components/commit/11c766f6d1c2f989cce22bcf9063d998cd6f8a93))

## [0.5.7](https://github.com/lakekeeper/console-components/compare/v0.5.6...v0.5.7) (2026-04-29)


### Bug Fixes

* **ui:** detach LoQE catalog on warehouse rename ([feee389](https://github.com/lakekeeper/console-components/commit/feee3892ae8ca2fdcd21d41071a5ffb1ea1d7f22))

## [0.5.6](https://github.com/lakekeeper/console-components/compare/v0.5.5...v0.5.6) (2026-04-24)


### Bug Fixes

* **ui:** normalize catalog URLs and add copy buttons in ServerOverview ([4fde698](https://github.com/lakekeeper/console-components/commit/4fde69843efec630ddfdc0f50937797e8916dd91))

## [0.5.5](https://github.com/lakekeeper/console-components/compare/v0.5.4...v0.5.5) (2026-04-21)


### Bug Fixes

* **ui:** fix stale warehouse name in TablePreview after rename ([5e6d843](https://github.com/lakekeeper/console-components/commit/5e6d8437b5fdbfff406d8efd08125143a671dd64))
* **ui:** refresh nav tree on warehouse rename and add ([5e6d843](https://github.com/lakekeeper/console-components/commit/5e6d8437b5fdbfff406d8efd08125143a671dd64))
* **ui:** replace JSON toggle with import warehouse button in add dialog ([5e6d843](https://github.com/lakekeeper/console-components/commit/5e6d8437b5fdbfff406d8efd08125143a671dd64))

## [0.5.4](https://github.com/lakekeeper/console-components/compare/v0.5.3...v0.5.4) (2026-04-20)


### Bug Fixes

* **ui:** add view select action and rename S3 credential key fields ([2ffbd4d](https://github.com/lakekeeper/console-components/commit/2ffbd4d9c59e406de3d43bcf079ca101a538a198))

## [0.5.3](https://github.com/lakekeeper/console-components/compare/v0.5.2...v0.5.3) (2026-04-20)


### Bug Fixes

* **ui:** correct types entry path for TypeScript 6 ([cee9bc5](https://github.com/lakekeeper/console-components/commit/cee9bc54adcf2abc6f18bc3d7bc9ed6e5fb267b1))

## [0.5.2](https://github.com/lakekeeper/console-components/compare/v0.5.1...v0.5.2) (2026-04-20)


### Bug Fixes

* **ui:** enlarge DDL dialog and respect custom extension repo for httpfs ([d3e1851](https://github.com/lakekeeper/console-components/commit/d3e18515d1ea5cf4855941a28977a0ea710e597b))

## [0.5.1](https://github.com/lakekeeper/console-components/compare/v0.5.0...v0.5.1) (2026-04-19)


### Bug Fixes

* **deps:** bump vite to ^7.3.2 (security), prettier to ^3.8.3, typescript-eslint to ^8.58.2 ([6357007](https://github.com/lakekeeper/console-components/commit/6357007f680ff22430af46e8e437d9d6485e0542))

## [0.5.0](https://github.com/lakekeeper/console-components/compare/v0.4.1...v0.5.0) (2026-03-30)


### Features

* **ui:** add memory card game to server-offline page ([86466b6](https://github.com/lakekeeper/console-components/commit/86466b6990001a908872adaddb90ce4c0be7e3d4))
* **ui:** show connection diagnostics on server-offline page ([86466b6](https://github.com/lakekeeper/console-components/commit/86466b6990001a908872adaddb90ce4c0be7e3d4))

## [0.4.1](https://github.com/lakekeeper/console-components/compare/v0.4.0...v0.4.1) (2026-03-24)


### Bug Fixes

* always show snackbar on 403 errors ([#113](https://github.com/lakekeeper/console-components/issues/113)) ([47e6994](https://github.com/lakekeeper/console-components/commit/47e699457f3332c5345e6a8b0aee6218b791b6e0))
* claude.md ([fda8b0a](https://github.com/lakekeeper/console-components/commit/fda8b0a79651ee8d29d1cd7aac6df7856f51b2dc))

## [0.4.0](https://github.com/lakekeeper/console-components/compare/v0.3.9...v0.4.0) (2026-03-22)


### Features

* **ui:** add kebab actions menu to LoQE tree and search results ([f9b1032](https://github.com/lakekeeper/console-components/commit/f9b10322d599770cb2d68e9cb9a54215ff1938e6))

## [0.3.9](https://github.com/lakekeeper/console-components/compare/v0.3.8...v0.3.9) (2026-03-22)


### Bug Fixes

* **ui:** reduce tree page size and add load-more pagination ([9dc5a90](https://github.com/lakekeeper/console-components/commit/9dc5a90cbeef6f94f523aa6fb873d545ddb862ef))

## [0.3.8](https://github.com/lakekeeper/console-components/compare/v0.3.7...v0.3.8) (2026-03-21)


### Bug Fixes

* trigger release 0.3.8 ([c3af6e1](https://github.com/lakekeeper/console-components/commit/c3af6e187d072646dc4d5edda2d284a772915fa8))
* **ui:** improve error handling for auth, navigation, and 403/404 responses ([d8c1b52](https://github.com/lakekeeper/console-components/commit/d8c1b523fcfe614d382a6ce0abb4aaf16ee03aeb))

## [0.3.7](https://github.com/lakekeeper/console-components/compare/v0.3.6...v0.3.7) (2026-03-21)


### Bug Fixes

* **ui:** hide only chart card on statistics 403 instead of showing error snackbar ([4e53dc8](https://github.com/lakekeeper/console-components/commit/4e53dc821c0bfd2b99c68ae27bee1b91a7dbdd0b))
* **ui:** improve error handling for auth, navigation, and 403/404 responses ([d8c1b52](https://github.com/lakekeeper/console-components/commit/d8c1b523fcfe614d382a6ce0abb4aaf16ee03aeb))
* **ui:** namespace permissions GRANT button missing due to missing warehouseId prop ([4e53dc8](https://github.com/lakekeeper/console-components/commit/4e53dc821c0bfd2b99c68ae27bee1b91a7dbdd0b))
* **ui:** navigation tree auto-expands to reflect current route ([4e53dc8](https://github.com/lakekeeper/console-components/commit/4e53dc821c0bfd2b99c68ae27bee1b91a7dbdd0b))
* **ui:** navigation tree auto-updates on namespace/table/view create and delete ([4e53dc8](https://github.com/lakekeeper/console-components/commit/4e53dc821c0bfd2b99c68ae27bee1b91a7dbdd0b))
* **ui:** refresh button preserves expanded tree state ([4e53dc8](https://github.com/lakekeeper/console-components/commit/4e53dc821c0bfd2b99c68ae27bee1b91a7dbdd0b))

## [0.3.6](https://github.com/lakekeeper/console-components/compare/v0.3.5...v0.3.6) (2026-03-15)


### Bug Fixes

* add sts endpoint ([#99](https://github.com/lakekeeper/console-components/issues/99)) ([4a14bbf](https://github.com/lakekeeper/console-components/commit/4a14bbf51284d9e27e083426a6e31ecb42e46017))

## [0.3.5](https://github.com/lakekeeper/console-components/compare/v0.3.4...v0.3.5) (2026-03-14)


### Bug Fixes

* **ui:** adapt component heights for 14-inch MacBook screens ([#97](https://github.com/lakekeeper/console-components/issues/97)) ([7cee696](https://github.com/lakekeeper/console-components/commit/7cee696e30960253d8b2030a19e0d163f7a91a8e))

## [0.3.4](https://github.com/lakekeeper/console-components/compare/v0.3.3...v0.3.4) (2026-03-13)


### Bug Fixes

* use snapshot-log for branch visualization row assignment ([#95](https://github.com/lakekeeper/console-components/issues/95)) ([3ffb227](https://github.com/lakekeeper/console-components/commit/3ffb2276f826e4d697b315898fb663c5ad519142))

## [0.3.3](https://github.com/lakekeeper/console-components/compare/v0.3.2...v0.3.3) (2026-03-09)


### Bug Fixes

* update CORS config to include write methods and wildcard headers ([#93](https://github.com/lakekeeper/console-components/issues/93)) ([d32b559](https://github.com/lakekeeper/console-components/commit/d32b55989645d5326a59523d7693b897ec51f2a0))

## [0.3.2](https://github.com/lakekeeper/console-components/compare/v0.3.1...v0.3.2) (2026-03-09)


### Bug Fixes

* correct style.css exports path to match actual build output ([#91](https://github.com/lakekeeper/console-components/issues/91)) ([5ab0f33](https://github.com/lakekeeper/console-components/commit/5ab0f3358c6ba506f41880fc006fffacfb11c95d))

## [0.3.1](https://github.com/lakekeeper/console-components/compare/v0.3.0...v0.3.1) (2026-03-09)


### Bug Fixes

* maintenance ([#89](https://github.com/lakekeeper/console-components/issues/89)) ([6b9ce9a](https://github.com/lakekeeper/console-components/commit/6b9ce9ae26267b7f0b195ea3582543e87d608189))

## [0.3.0](https://github.com/lakekeeper/console-components/compare/v0.2.31...v0.3.0) (2026-03-08)


### Features

* **ui:** add community action cards to Home page ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** add CONTRIBUTING.md, ROADMAP.md, feature request template, and proposal workflow ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** add GitHub stars button to AppBar linked to repository ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** add HomeStatistics dashboard with project/warehouse/table/view counts and API calls area chart ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** add ProjectStatistics with D3 interactive charts replacing Chart.js ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** add server-side filtering and rename support to NamespaceTables and NamespaceViews ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** add snapshot comparison dialog and warehouse statistics ([#87](https://github.com/lakekeeper/console-components/issues/87)) ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** add SnapshotCompare component for side-by-side snapshot diff with delta metrics, summary changes table, and schema diff ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** add WarehouseStatistics component with D3 stacked area charts, server-side filtering, time aggregation, and vertical tab layout ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** refactor TableVersioningVisualization with refresh button and comparison panel ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** remove deprecated WarehouseStatisticsDialog and clean up dead code ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))


### Bug Fixes

* **ui:** collapse redundant getEndpointStatistics branches ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** compute uncategorized status codes for Other filter in WarehouseStatistics ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** disconnect previous ResizeObserver before creating new one in HomeStatistics ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** escape CSV fields and revoke object URLs in statistics downloads ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))
* **ui:** use handleError instead of console.error for statistics error handling ([a2adeb2](https://github.com/lakekeeper/console-components/commit/a2adeb2ea2f5ac94bfcd69a123c4c20f0f00f990))

## [0.2.31](https://github.com/lakekeeper/console-components/compare/v0.2.30...v0.2.31) (2026-03-07)


### Bug Fixes

* **ui:** correct versioning tab action menu behavior ([#85](https://github.com/lakekeeper/console-components/issues/85)) ([afeeb43](https://github.com/lakekeeper/console-components/commit/afeeb43f475c0a12074d912704a69a9359861796))

## [0.2.30](https://github.com/lakekeeper/console-components/compare/v0.2.29...v0.2.30) (2026-03-02)


### Bug Fixes

* **ui:** handle sub-namespaces with dots in API calls, DuckDB SQL, and SQL autocomplete ([373676b](https://github.com/lakekeeper/console-components/commit/373676b03f3648b398d3ae0262776d6e36ad27b7))

## [0.2.29](https://github.com/lakekeeper/console-components/compare/v0.2.28...v0.2.29) (2026-03-01)


### Bug Fixes

* added branch and props ([#81](https://github.com/lakekeeper/console-components/issues/81)) ([9685a87](https://github.com/lakekeeper/console-components/commit/9685a8710fe39709f47da7f25bd015f1233be70b))

## [0.2.28](https://github.com/lakekeeper/console-components/compare/v0.2.27...v0.2.28) (2026-03-01)


### Bug Fixes

* added storage location option ([#79](https://github.com/lakekeeper/console-components/issues/79)) ([ef1932b](https://github.com/lakekeeper/console-components/commit/ef1932b97a5e985bc1b38977a1ebd9d3915de753))

## [0.2.27](https://github.com/lakekeeper/console-components/compare/v0.2.26...v0.2.27) (2026-02-20)


### Bug Fixes

* add fuzzy search with scroll-to-node and active highlight ([#77](https://github.com/lakekeeper/console-components/issues/77)) ([7e1fd7b](https://github.com/lakekeeper/console-components/commit/7e1fd7b3a9121d157e706d001d9d22869450db90))

## [0.2.26](https://github.com/lakekeeper/console-components/compare/v0.2.25...v0.2.26) (2026-02-20)


### Bug Fixes

* query overload LoQE development ([#75](https://github.com/lakekeeper/console-components/issues/75)) ([0e681aa](https://github.com/lakekeeper/console-components/commit/0e681aad6e09a48b4b3e64a23b7c1e260a55c35a))

## [0.2.25](https://github.com/lakekeeper/console-components/compare/v0.2.24...v0.2.25) (2026-02-16)


### Bug Fixes

* ui improvements ([#73](https://github.com/lakekeeper/console-components/issues/73)) ([e90ff0d](https://github.com/lakekeeper/console-components/commit/e90ff0d916bd30c8784b53fa94c6455376137b98))

## [0.2.24](https://github.com/lakekeeper/console-components/compare/v0.2.23...v0.2.24) (2026-02-13)


### Bug Fixes

* register form ui ([#71](https://github.com/lakekeeper/console-components/issues/71)) ([5b257a8](https://github.com/lakekeeper/console-components/commit/5b257a86ed5374a0c1140851eb9a9d7203829694))

## [0.2.23](https://github.com/lakekeeper/console-components/compare/v0.2.22...v0.2.23) (2026-02-13)


### Bug Fixes

* added register table ([#69](https://github.com/lakekeeper/console-components/issues/69)) ([9e5198b](https://github.com/lakekeeper/console-components/commit/9e5198b3f861f222fe34c7f6385ef34ccd3507a3))

## [0.2.22](https://github.com/lakekeeper/console-components/compare/v0.2.21...v0.2.22) (2026-02-01)


### Bug Fixes

* token create and project task config ([#67](https://github.com/lakekeeper/console-components/issues/67)) ([ca5ca52](https://github.com/lakekeeper/console-components/commit/ca5ca5219259f45a238be8e09b1c611c781ae601))

## [0.2.21](https://github.com/lakekeeper/console-components/compare/v0.2.20...v0.2.21) (2026-01-29)


### Bug Fixes

* store/restore nav on reload ([#64](https://github.com/lakekeeper/console-components/issues/64)) ([2266414](https://github.com/lakekeeper/console-components/commit/2266414254f8c0115277f595b958af0da1f0ca8f))

## [0.2.20](https://github.com/lakekeeper/console-components/compare/v0.2.19...v0.2.20) (2026-01-29)


### Bug Fixes

* added duckdb improvements ([#61](https://github.com/lakekeeper/console-components/issues/61)) ([f1b559e](https://github.com/lakekeeper/console-components/commit/f1b559ed685902faa331251818aeb6226fe70cab))

## [0.2.19](https://github.com/lakekeeper/console-components/compare/v0.2.18...v0.2.19) (2025-12-31)


### Bug Fixes

* ui storage options s3 ([#58](https://github.com/lakekeeper/console-components/issues/58)) ([4c0f864](https://github.com/lakekeeper/console-components/commit/4c0f864be2d419eaaad37a83746f17672e030be0))

## [0.2.18](https://github.com/lakekeeper/console-components/compare/v0.2.17...v0.2.18) (2025-12-30)


### Bug Fixes

* error message ([#56](https://github.com/lakekeeper/console-components/issues/56)) ([54d3923](https://github.com/lakekeeper/console-components/commit/54d392377d6aaae09803217feaf998468e7ec8db))

## [0.2.17](https://github.com/lakekeeper/console-components/compare/v0.2.16...v0.2.17) (2025-12-30)


### Bug Fixes

* project task tab respecting permission ([#54](https://github.com/lakekeeper/console-components/issues/54)) ([63ffc44](https://github.com/lakekeeper/console-components/commit/63ffc44d9bcc97b34be6c2f25a07f08e0af69a34))

## [0.2.16](https://github.com/lakekeeper/console-components/compare/v0.2.15...v0.2.16) (2025-12-30)


### Bug Fixes

* added project tasks and gcs for duckdb ([#52](https://github.com/lakekeeper/console-components/issues/52)) ([9b754e0](https://github.com/lakekeeper/console-components/commit/9b754e05b8865a5a2307eca1d79fbaf1c0f17f71))

## [0.2.15](https://github.com/lakekeeper/console-components/compare/v0.2.14...v0.2.15) (2025-12-29)


### Bug Fixes

* loading duckdb worker ([#50](https://github.com/lakekeeper/console-components/issues/50)) ([c8ec473](https://github.com/lakekeeper/console-components/commit/c8ec4731a034798317ab399c47b15538379cf394))

## [0.2.14](https://github.com/lakekeeper/console-components/compare/v0.2.13...v0.2.14) (2025-12-28)


### Bug Fixes

* duckdb http wasm ([#48](https://github.com/lakekeeper/console-components/issues/48)) ([1f999b6](https://github.com/lakekeeper/console-components/commit/1f999b61aa1435728369dd9d4091c0dacc372de8))

## [0.2.13](https://github.com/lakekeeper/console-components/compare/v0.2.12...v0.2.13) (2025-12-21)


### Bug Fixes

* login slot ([#46](https://github.com/lakekeeper/console-components/issues/46)) ([e0eacef](https://github.com/lakekeeper/console-components/commit/e0eacef885e9b2a6d01b4e41d3c62bc21517bed8))

## [0.2.12](https://github.com/lakekeeper/console-components/compare/v0.2.11...v0.2.12) (2025-12-20)


### Bug Fixes

* ui and actions ([#44](https://github.com/lakekeeper/console-components/issues/44)) ([2004e2a](https://github.com/lakekeeper/console-components/commit/2004e2ae32fe07d80801e6f7f8d665d26d55fbf3))

## [0.2.11](https://github.com/lakekeeper/console-components/compare/v0.2.10...v0.2.11) (2025-12-17)


### Bug Fixes

* rremove http catalog from duckdb wasm ([#42](https://github.com/lakekeeper/console-components/issues/42)) ([dd4bc91](https://github.com/lakekeeper/console-components/commit/dd4bc9148800311f599ea1fb7863f30caf826bf9))

## [0.2.10](https://github.com/lakekeeper/console-components/compare/v0.2.9...v0.2.10) (2025-12-17)


### Bug Fixes

* release ([#40](https://github.com/lakekeeper/console-components/issues/40)) ([8766cc8](https://github.com/lakekeeper/console-components/commit/8766cc85ce48c2b02adc248dbcd8914cb20c4363))

## [0.2.9](https://github.com/lakekeeper/console-components/compare/v0.2.8...v0.2.9) (2025-12-17)


### Bug Fixes

* small issues with types and update duckdb ([#38](https://github.com/lakekeeper/console-components/issues/38)) ([aba048e](https://github.com/lakekeeper/console-components/commit/aba048edf0f3ee892ff8642325df5bc05a0183a9))

## [0.2.8](https://github.com/lakekeeper/console-components/compare/v0.2.7...v0.2.8) (2025-12-13)


### Bug Fixes

* authorization split catalog and authorizer ([#36](https://github.com/lakekeeper/console-components/issues/36)) ([8453907](https://github.com/lakekeeper/console-components/commit/845390763656c6b5b23b08335ba6972711309a1e))

## [0.2.7](https://github.com/lakekeeper/console-components/compare/v0.2.6...v0.2.7) (2025-11-13)


### Bug Fixes

* filter permissions and projects ([#34](https://github.com/lakekeeper/console-components/issues/34)) ([d506313](https://github.com/lakekeeper/console-components/commit/d506313c540380f02acdaf96b7ba1543b1b03d50))

## [0.2.6](https://github.com/lakekeeper/console-components/compare/v0.2.5...v0.2.6) (2025-11-13)


### Bug Fixes

* re-login on 401 ([#32](https://github.com/lakekeeper/console-components/issues/32)) ([30029d5](https://github.com/lakekeeper/console-components/commit/30029d57e8b59a4b058d0151b4c1d19420114828))

## [0.2.5](https://github.com/lakekeeper/console-components/compare/v0.2.4...v0.2.5) (2025-11-12)


### Bug Fixes

* added permissions check and role search ([#29](https://github.com/lakekeeper/console-components/issues/29)) ([b45046c](https://github.com/lakekeeper/console-components/commit/b45046ceaf46ba88e83cec8835affeabecb9f849))
* notifications ([#31](https://github.com/lakekeeper/console-components/issues/31)) ([9182b54](https://github.com/lakekeeper/console-components/commit/9182b549fc8a0d7186e4d2fc912a06b478c3e9ae))

## [0.2.4](https://github.com/lakekeeper/console-components/compare/v0.2.3...v0.2.4) (2025-11-09)


### Bug Fixes

* role permissions  ([#27](https://github.com/lakekeeper/console-components/issues/27)) ([46f96e8](https://github.com/lakekeeper/console-components/commit/46f96e83f2a06db31e736c86f8bde7b0c5b157de))

## [0.2.3](https://github.com/lakekeeper/console-components/compare/v0.2.2...v0.2.3) (2025-11-06)


### Bug Fixes

* external role visibility ([#25](https://github.com/lakekeeper/console-components/issues/25)) ([b4eba4a](https://github.com/lakekeeper/console-components/commit/b4eba4a76d834d71ab318331dfc51eaf0c38308e))

## [0.2.2](https://github.com/lakekeeper/console-components/compare/v0.2.1...v0.2.2) (2025-11-04)


### Bug Fixes

* update dependencies and resolve configuration issues ([#23](https://github.com/lakekeeper/console-components/issues/23)) ([f846412](https://github.com/lakekeeper/console-components/commit/f8464122644dbb243363d980d3d7d5a5394c269a))

## [0.2.1](https://github.com/lakekeeper/console-components/compare/v0.2.0...v0.2.1) (2025-11-02)


### Bug Fixes

* support https catalogs for duckdb wasm ([#18](https://github.com/lakekeeper/console-components/issues/18)) ([cc8004e](https://github.com/lakekeeper/console-components/commit/cc8004e68d8a912c09be588d35e75387fc1ee5f6))

## [0.2.0](https://github.com/lakekeeper/console-components/compare/v0.1.2...v0.2.0) (2025-11-01)


### Features

* DuckDB browser query  ([#16](https://github.com/lakekeeper/console-components/issues/16)) ([68ea6e5](https://github.com/lakekeeper/console-components/commit/68ea6e5819508d3a825027228985fa88f57462ad))

## [0.1.2](https://github.com/lakekeeper/console-components/compare/v0.1.1...v0.1.2) (2025-10-13)


### Bug Fixes

* add dark mode theme support with OS preference detection ([5b40894](https://github.com/lakekeeper/console-components/commit/5b4089439c69e66d8ed9fabb642f0261a700706d))

## [0.1.1](https://github.com/lakekeeper/console-components/compare/v0.1.0...v0.1.1) (2025-10-12)


### Bug Fixes

* use npm install --force to handle optional dependencies in CI ([5f89caf](https://github.com/lakekeeper/console-components/commit/5f89caf872c8ebeea74cfd15620231f746820f87))

## [0.1.0](https://github.com/lakekeeper/console-components/compare/v0.0.1...v0.1.0) (2025-10-12)


### Features

* release ([#3](https://github.com/lakekeeper/console-components/issues/3)) ([fd8efcd](https://github.com/lakekeeper/console-components/commit/fd8efcd59966c6783a6ac466ddbc0f4c08cfb2e5))
* release ([#5](https://github.com/lakekeeper/console-components/issues/5)) ([0253a55](https://github.com/lakekeeper/console-components/commit/0253a555380a52150f6969405780cd3fb43b93ff))
* release mechnics ([#4](https://github.com/lakekeeper/console-components/issues/4)) ([bbe8d3d](https://github.com/lakekeeper/console-components/commit/bbe8d3d9daccff4ea36c922c41ea3f216336b7d1))


### Bug Fixes

* add build job to create GitHub releases ([667fc78](https://github.com/lakekeeper/console-components/commit/667fc788aa79e14247c5093525cade9829869984))
* add pull_request trigger to release workflow ([1a8699f](https://github.com/lakekeeper/console-components/commit/1a8699f17242c24c6a5199295b71ba3df73ffe9c))
* update release manifest to match current version ([81c73f1](https://github.com/lakekeeper/console-components/commit/81c73f11f8338d2e16e7f9e15b56b7ed29987a21))
* update release manifest to match current version ([#7](https://github.com/lakekeeper/console-components/issues/7)) ([cdebe97](https://github.com/lakekeeper/console-components/commit/cdebe973d689909400742a369b4eda03ba990b60))
* use RELEASE_PLEASE_TOKEN for creating PRs ([f90d4a0](https://github.com/lakekeeper/console-components/commit/f90d4a078fc1fdb1d2c3c61149c57fcaec45d34b))
