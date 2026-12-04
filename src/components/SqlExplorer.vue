<template>
  <!-- A column: title bar, view tabs, then the view, which takes what is left
       (flex, not a subtracted constant, DESIGN.md "Height and scrolling"). -->
  <v-container
    fluid
    class="pa-0"
    style="height: 100%; overflow: hidden; display: flex; flex-direction: column">
    <!-- ── Top Status Bar ────────────────────────────────────────── -->
    <v-toolbar flat color="transparent" class="px-2" style="flex: 0 0 auto">
      <div class="text-h6 d-flex align-center ga-2">
        <v-icon>mdi-console</v-icon>
        SQL
      </div>

      <v-spacer />

      <!-- Status chips -->
      <v-chip v-if="sqlEngine.isInitializing.value" color="info" size="small" class="mr-2">
        <v-icon start size="x-small">mdi-loading mdi-spin</v-icon>
        Initialising…
      </v-chip>

      <v-chip
        v-else-if="sqlEngine.isInitialized.value"
        color="success"
        size="small"
        variant="tonal"
        class="mr-2">
        <v-icon start size="x-small">mdi-check-circle</v-icon>
        Ready
      </v-chip>

      <v-chip v-else size="small" variant="tonal" class="mr-2">
        <v-icon start size="x-small">mdi-circle-outline</v-icon>
        Idle
      </v-chip>

      <!-- Live memory usage chip (Chromium only — hidden on Firefox/Safari) -->
      <v-chip
        v-if="currentMemoryMB !== null"
        :color="memoryChipColor"
        size="small"
        variant="tonal"
        class="mr-2">
        <v-icon start size="x-small">mdi-memory</v-icon>
        {{ currentMemoryMB }} MB
        <v-tooltip activator="parent" location="bottom">
          JS heap usage
          <span v-if="heapLimitMB">/ {{ heapLimitMB }} MB limit</span>
          · Storage: In-memory
        </v-tooltip>
      </v-chip>

      <v-chip size="small" variant="tonal" class="mr-2">
        <v-icon start size="x-small">mdi-connection</v-icon>
        Pool {{ poolStats.active }}/{{ poolStats.size }}
        <v-tooltip activator="parent" location="bottom">
          {{ poolStats.active }} active / {{ poolStats.size }} open / {{ poolStats.max }} max
          <span v-if="poolStats.queued">· {{ poolStats.queued }} queued</span>
        </v-tooltip>
      </v-chip>

      <v-btn
        icon="mdi-broom"
        size="small"
        variant="text"
        :loading="isFreeing"
        @click="handleFreeMemory"
        class="mr-1">
        <v-icon></v-icon>
        <v-tooltip activator="parent" location="bottom">
          Free RAM — close idle connections, flush caches
        </v-tooltip>
      </v-btn>

      <DuckDBSettingsDialog :on-free-memory="handleFreeMemory" />

      <v-btn icon="mdi-refresh" size="small" variant="text" @click="showResetDialog = true">
        <v-icon></v-icon>
        <v-tooltip activator="parent" location="bottom">Reset engine</v-tooltip>
      </v-btn>
    </v-toolbar>

    <!-- Two views of one page, as tabs like every other page in the console:
         the editor, and every run from every tab. -->
    <v-tabs
      v-model="sqlEngine.store.view"
      class="border-b sql-view-tabs"
      style="flex: 0 0 auto"
      aria-label="SQL view">
      <v-tab value="editor">Editor</v-tab>
      <v-tab value="history">
        History
        <span v-if="sqlEngine.store.queryHistory.length" class="text-medium-emphasis ml-2">
          {{ sqlEngine.store.queryHistory.length }}
        </span>
      </v-tab>
    </v-tabs>

    <!-- ── Main Layout ───────────────────────────────────────────── -->
    <div
      v-show="sqlEngine.store.view === 'editor'"
      style="display: flex; flex: 1 1 auto; min-height: 0">
      <!-- Left Sidebar: folds by animating the wrapper's width, never by unmounting,
           so the tree keeps its state and the editor grows instead of jumping. -->
      <div
        class="sql-fold"
        :class="{ 'sql-fold--out': sidebarCollapsed, 'sql-fold--dragging': isResizing }"
        :style="{ width: sidebarCollapsed ? '0px' : sidebarWidth + 5 + 'px' }"
        :inert="sidebarCollapsed || undefined">
        <div
          :style="{ width: sidebarWidth + 'px' }"
          style="
            flex: 0 0 auto;
            height: 100%;
            display: flex;
            flex-direction: column;
            border-right: 1px solid rgba(var(--v-theme-on-surface), 0.12);
          ">
          <!-- Object Browser Tree (primary content — takes remaining space) -->
          <div style="flex: 1; min-height: 0; overflow: hidden">
            <SqlNavigationTree
              :attached-catalogs="sqlEngine.attachedCatalogs.value"
              @item-selected="handleTreeItemSelected"
              @attach-warehouse="handleAutoAttachWarehouse"
              @preview-table="handlePreviewTable"
              @show-ddl="handleShowDDL"
              @copy-path="handleCopyPath"
              @insert-select="handleInsertSelect" />
          </div>

          <v-divider />

          <!-- Collapsible panels below the tree -->
          <div style="max-height: 40%; overflow-y: auto; flex-shrink: 0">
            <v-expansion-panels v-model="openPanels" multiple variant="accordion">
              <!-- ── Extensions Panel ──────────────────────────────── -->
              <v-expansion-panel value="extensions">
                <v-expansion-panel-title class="text-subtitle-2">
                  <v-icon size="small" class="mr-2">mdi-puzzle-outline</v-icon>
                  Extensions
                  <v-spacer />
                  <v-btn
                    icon="mdi-plus"
                    size="x-small"
                    variant="text"
                    @click.stop="showExtensionDialog = true"
                    class="mr-2"></v-btn>
                </v-expansion-panel-title>
                <v-expansion-panel-text>
                  <v-list density="compact" v-if="userExtensions.length">
                    <v-list-item
                      v-for="ext in userExtensions"
                      :key="ext"
                      :title="ext"
                      class="text-caption">
                      <template v-slot:prepend>
                        <v-icon size="x-small" color="success">mdi-check-circle</v-icon>
                      </template>
                      <template v-slot:append>
                        <v-btn
                          icon="mdi-close"
                          size="x-small"
                          variant="text"
                          density="compact"
                          @click="handleRemoveExtension(ext)"></v-btn>
                      </template>
                    </v-list-item>
                  </v-list>
                  <div v-else class="text-caption text-medium-emphasis pa-2">
                    No custom extensions installed
                  </div>
                </v-expansion-panel-text>
              </v-expansion-panel>
            </v-expansion-panels>
          </div>
        </div>
        <!-- Resize Divider -->
        <div
          @mousedown="startSidebarResize"
          style="
            width: 5px;
            cursor: col-resize;
            user-select: none;
            flex-shrink: 0;
            transition: background 0.2s;
          "
          :style="{
            background:
              dividerHover || isResizing
                ? 'rgb(var(--v-theme-primary))'
                : 'rgba(var(--v-theme-on-surface), 0.12)',
          }"
          @mouseenter="dividerHover = true"
          @mouseleave="dividerHover = false" />
      </div>

      <!-- Right: SQL Editor + Results -->
      <div style="flex: 1; height: 100%; overflow-y: auto; min-width: 0">
        <v-container fluid>
          <v-row>
            <v-col cols="12">
              <v-card flat>
                <v-card-text class="pa-3">
                  <!-- Not initialised hint -->
                  <v-alert
                    v-if="!sqlEngine.isInitialized.value && !sqlEngine.isInitializing.value"
                    type="info"
                    variant="tonal"
                    class="mb-3">
                    <div class="text-body-2">
                      Press
                      <strong>Execute</strong>
                      or call
                      <code>initialize()</code>
                      to start the SQL engine.
                    </div>
                  </v-alert>

                  <!-- Fold + query tabs: the tabs name what the editor holds -->
                  <div class="sql-tabs-row d-flex align-center">
                    <v-tooltip
                      location="bottom"
                      :text="sidebarCollapsed ? 'Show explorer' : 'Hide explorer'">
                      <template #activator="{ props: tooltipProps }">
                        <v-btn
                          v-bind="tooltipProps"
                          :icon="
                            sidebarCollapsed
                              ? 'mdi-chevron-double-right'
                              : 'mdi-chevron-double-left'
                          "
                          size="small"
                          variant="text"
                          color="secondary"
                          class="mr-1"
                          @click="sidebarCollapsed = !sidebarCollapsed"></v-btn>
                      </template>
                    </v-tooltip>
                    <v-tabs
                      v-model="activeTabIndex"
                      color="primary"
                      density="compact"
                      class="sql-query-tabs flex-grow-1"
                      style="min-width: 0"
                      show-arrows>
                      <!-- A div, not a button: Firefox starts no drag from a <button>. -->
                      <v-tab
                        v-for="(tab, index) in currentSqlTabs"
                        :key="tab.id"
                        :value="index"
                        tag="div"
                        tabindex="0"
                        class="text-none"
                        :class="{
                          'sql-tab--dragging': drag.id === tab.id,
                          'sql-tab--drop-before': drag.overId === tab.id && drag.before,
                          'sql-tab--drop-after': drag.overId === tab.id && !drag.before,
                        }"
                        title="Double-click to rename, drag to move"
                        draggable="true"
                        @click="handleTabClick(tab.id)"
                        @contextmenu.prevent="openTabMenu($event, index, tab.id)"
                        @dragstart="onTabDragStart($event, tab.id)"
                        @dragover="onTabDragOver($event, tab.id)"
                        @dragleave="onTabDragLeave(tab.id)"
                        @drop.prevent="onTabDrop(tab.id)"
                        @dragend="onTabDragEnd">
                        <!-- Pinned: a pin instead of the close button; clicking it unpins. -->
                        <v-icon
                          v-if="tab.pinned"
                          size="16"
                          class="sql-tab-pin mr-1"
                          :aria-label="`Unpin ${tab.name}`"
                          title="Unpin"
                          @click.stop="setPinned(tab.id, false)">
                          mdi-pin
                        </v-icon>
                        <v-icon
                          v-else
                          size="18"
                          class="sql-tab-close mr-1"
                          :aria-label="`Close ${tab.name}`"
                          @click.stop="handleCloseTab(tab.id)">
                          mdi-close
                        </v-icon>
                        <span
                          class="text-body-2"
                          @dblclick.stop="startRenameTab(tab.id, tab.name)"
                          style="cursor: pointer">
                          {{ tab.name }}
                        </span>
                        <!-- This tab's actions; the tab becomes active first, so they act on it. -->
                        <v-menu location="bottom start">
                          <template #activator="{ props: menuProps }">
                            <v-icon
                              v-bind="menuProps"
                              size="18"
                              class="sql-tab-menu ml-2"
                              :aria-label="`Actions for ${tab.name}`"
                              @click.stop="selectTab(index, tab.id)">
                              mdi-dots-vertical
                            </v-icon>
                          </template>
                          <v-list density="compact" min-width="200">
                            <template v-for="item in tabActions" :key="item.title">
                              <v-divider v-if="item.divider" class="my-1" />
                              <v-list-item
                                :prepend-icon="item.icon"
                                :title="item.title"
                                :disabled="item.disabled"
                                @click="item.run()"></v-list-item>
                            </template>
                          </v-list>
                        </v-menu>
                      </v-tab>
                      <v-tooltip location="bottom" text="New query">
                        <template #activator="{ props: tooltipProps }">
                          <v-btn
                            v-bind="tooltipProps"
                            icon="mdi-plus"
                            size="small"
                            variant="text"
                            class="ml-1 align-self-center"
                            aria-label="New query"
                            @click="handleAddTab"></v-btn>
                        </template>
                      </v-tooltip>
                    </v-tabs>
                    <!-- Right-click a tab: the same menu as its ⋮. -->
                    <v-menu v-model="tabMenu.open" :target="[tabMenu.x, tabMenu.y]">
                      <v-list density="compact" min-width="200">
                        <template v-for="item in tabActions" :key="item.title">
                          <v-divider v-if="item.divider" class="my-1" />
                          <v-list-item
                            :prepend-icon="item.icon"
                            :title="item.title"
                            :disabled="item.disabled"
                            @click="item.run()"></v-list-item>
                        </template>
                      </v-list>
                    </v-menu>
                  </div>

                  <!-- Editor toolbar: what acts on the query -->
                  <div class="sql-editor-toolbar d-flex align-center ga-1">
                    <!-- What is used all the time stays visible; .sql files are under SQL. -->
                    <v-tooltip location="bottom" :text="`Format (${keys.format})`">
                      <template #activator="{ props: tooltipProps }">
                        <v-btn
                          v-bind="tooltipProps"
                          prepend-icon="mdi-auto-fix"
                          aria-label="Format"
                          density="comfortable"
                          variant="text"
                          class="text-none"
                          :disabled="sqlEngine.isInitializing.value"
                          @click="formatSQL()">
                          <span class="sql-tb-label">Format</span>
                        </v-btn>
                      </template>
                    </v-tooltip>
                    <v-btn
                      prepend-icon="mdi-content-copy"
                      aria-label="Copy"
                      title="Copy"
                      density="comfortable"
                      variant="text"
                      class="text-none"
                      @click="copySQL()">
                      <span class="sql-tb-label">Copy</span>
                    </v-btn>
                    <v-btn
                      prepend-icon="mdi-eraser"
                      aria-label="Clear"
                      title="Clear"
                      density="comfortable"
                      variant="text"
                      class="text-none"
                      :disabled="sqlEngine.isInitializing.value || !sqlQuery.trim()"
                      @click="sqlEditorRef?.clearContent()">
                      <span class="sql-tb-label">Clear</span>
                    </v-btn>
                    <v-menu location="bottom start">
                      <template #activator="{ props: menuProps }">
                        <v-btn
                          v-bind="menuProps"
                          prepend-icon="mdi-file-document-outline"
                          aria-label=".sql files"
                          title=".sql files"
                          append-icon="mdi-menu-down"
                          density="comfortable"
                          variant="text"
                          class="text-none">
                          <span class="sql-tb-label">SQL</span>
                        </v-btn>
                      </template>
                      <v-list density="compact" min-width="240">
                        <v-list-item
                          prepend-icon="mdi-upload"
                          title="Open .sql file…"
                          subtitle="or drop it on the editor"
                          @click="sqlFileInput?.click()"></v-list-item>
                        <v-list-item
                          prepend-icon="mdi-download"
                          title="Download .sql"
                          :disabled="!sqlQuery.trim()"
                          @click="downloadTab"></v-list-item>
                      </v-list>
                    </v-menu>
                    <!-- The picker behind "Open .sql file…"; one or more files, each its own tab. -->
                    <input
                      ref="sqlFileInput"
                      type="file"
                      accept=".sql,text/plain"
                      multiple
                      hidden
                      aria-hidden="true"
                      @change="onSqlFilesPicked" />
                    <v-spacer />
                    <v-tooltip location="bottom" text="Keyboard shortcuts">
                      <template #activator="{ props: tooltipProps }">
                        <v-btn
                          v-bind="tooltipProps"
                          icon="mdi-keyboard-outline"
                          aria-label="Keyboard shortcuts"
                          size="small"
                          variant="text"
                          class="mr-1"
                          @click="showShortcuts = true"></v-btn>
                      </template>
                    </v-tooltip>
                    <!-- Where the query runs; Remote is shown, not yet available. -->
                    <!-- Controlled: only Browser can be chosen, so a click on Remote leaves it as is. -->
                    <v-btn-toggle
                      :model-value="sqlEngine.store.runOn"
                      mandatory
                      density="compact"
                      variant="outlined"
                      divided
                      rounded="lg"
                      color="primary"
                      class="sql-run-on mr-2"
                      aria-label="Run on"
                      @update:model-value="
                        (v: SqlRunTarget) => v === 'browser' && (sqlEngine.store.runOn = v)
                      ">
                      <v-btn
                        value="browser"
                        density="comfortable"
                        class="text-none"
                        prepend-icon="mdi-web"
                        aria-label="Browser"
                        title="Run in this browser (DuckDB WASM)">
                        <span class="sql-tb-label sql-tb-label--run-on">Browser</span>
                      </v-btn>
                      <!-- Not `disabled`: a disabled button gets no hover, and a wrapper
                           around it breaks the group's borders. It only looks disabled. -->
                      <v-btn
                        value="remote"
                        density="comfortable"
                        class="text-none sql-run-on__soon"
                        prepend-icon="mdi-server-network"
                        aria-label="Remote (coming soon)"
                        aria-disabled="true"
                        :ripple="false">
                        <span class="sql-tb-label sql-tb-label--run-on">Remote</span>
                        <v-tooltip activator="parent" location="bottom">
                          Remote execution — coming soon
                        </v-tooltip>
                      </v-btn>
                    </v-btn-toggle>
                    <v-btn
                      v-if="sqlEngine.isQuerying.value"
                      variant="tonal"
                      density="comfortable"
                      color="error"
                      class="text-none"
                      title="Cancel (Esc)"
                      @click="sqlEngine.cancelQuery()">
                      <v-icon start>mdi-stop</v-icon>
                      Cancel
                    </v-btn>
                    <v-tooltip v-else location="bottom" :text="runShortcutHint">
                      <template #activator="{ props: tooltipProps }">
                        <v-btn
                          v-bind="tooltipProps"
                          variant="flat"
                          density="comfortable"
                          class="text-none"
                          :color="sqlQuery.trim() ? 'primary' : undefined"
                          @click="executeQuery()"
                          :disabled="!sqlQuery.trim() || sqlEngine.isInitializing.value">
                          <v-icon start>mdi-play</v-icon>
                          {{ hasSelection ? 'Run selection' : 'Run' }}
                        </v-btn>
                      </template>
                    </v-tooltip>
                  </div>

                  <!-- History of this tab's runs beside the editor -->
                  <div class="d-flex" style="min-height: 0">
                    <SqlHistoryRail
                      v-model:expanded="historyRailExpanded"
                      :entries="tabHistory"
                      :style="{ height: editorHeight + 'vh' }"
                      @replace="replaceFromHistory"
                      @open-new-tab="openHistoryInNewTab"
                      @insert="insertFromHistory"
                      @rename="sqlEngine.store.renameHistoryEntry"
                      @delete="sqlEngine.store.removeHistoryEntry" />
                    <!-- A .sql file dropped anywhere here opens in a new tab (the editor
                         hands its file drops over; text from the tree is inserted as before). -->
                    <div
                      style="flex: 1 1 auto; min-width: 0"
                      @dragover="onFileDragOver"
                      @drop="onFileDrop">
                      <!-- SQL Editor — fun loader while engine initialises -->
                      <div
                        v-if="sqlEngine.isInitializing.value"
                        class="sql-skeleton-editor d-flex flex-column align-center justify-center"
                        :style="{ minHeight: editorHeight + 'vh', overflow: 'hidden' }">
                        <l-helix
                          size="45"
                          speed="2.5"
                          color="rgb(var(--v-theme-primary))"></l-helix>
                        <span class="text-caption text-medium-emphasis mt-4">
                          Initialising DuckDB engine…
                        </span>
                      </div>
                      <SqlEditor
                        v-else
                        ref="sqlEditorRef"
                        v-model="sqlQuery"
                        placeholder="SELECT 42 AS answer;"
                        :schema="editorSchema"
                        :fetch-completions="lazyFetchCompletions"
                        :min-height="editorHeight + 'vh'"
                        @click="updateCursorPosition"
                        @keyup="updateCursorPosition"
                        :running="sqlEngine.isQuerying.value"
                        file-drop
                        @drop-files="openSqlFiles"
                        @run="executeQuery()"
                        @run-statement="runStatementAtCursor"
                        @cancel="sqlEngine.cancelQuery()" />
                    </div>
                  </div>

                  <!-- Status bar: where the cursor is and what Run would do -->
                  <div
                    v-if="!sqlEngine.isInitializing.value"
                    class="sql-status-bar d-flex align-center ga-3 text-caption">
                    <span>Ln {{ cursorLineCol.line }}, Col {{ cursorLineCol.col }}</span>
                    <span v-if="statementCount > 1">{{ statementCount }} statements</span>
                    <span v-if="hasSelection">selection</span>
                    <span v-if="fileMessage" class="sql-file-message" role="status">
                      {{ fileMessage }}
                    </span>
                  </div>

                  <!-- Editor resize handle -->
                  <div
                    @mousedown="startEditorResize"
                    style="
                      height: 5px;
                      cursor: row-resize;
                      user-select: none;
                      transition: background 0.2s;
                    "
                    :style="{
                      background:
                        editorResizeHover || isResizingEditor
                          ? 'rgb(var(--v-theme-primary))'
                          : 'transparent',
                    }"
                    @mouseenter="editorResizeHover = true"
                    @mouseleave="editorResizeHover = false">
                    <div
                      style="
                        text-align: center;
                        font-size: 10px;
                        color: rgba(var(--v-theme-on-surface), 0.4);
                        line-height: 5px;
                        user-select: none;
                      ">
                      ⋮
                    </div>
                  </div>

                  <!-- Results bar -->
                  <div v-if="hasAnyResults" class="d-flex align-center ga-2 mt-2 mb-2">
                    <v-chip
                      v-if="activeResult"
                      density="comfortable"
                      variant="tonal"
                      :color="activeResult.truncated ? 'warning' : undefined">
                      <span v-if="activeResult.truncated">
                        {{ activeResult.rowCount.toLocaleString() }} of
                        {{ activeResult.totalRowCount.toLocaleString() }} rows
                      </span>
                      <span v-else>{{ activeResult.rowCount }} rows</span>
                      · {{ activeResult.executionTimeMs.toFixed(0) }}ms
                    </v-chip>
                    <v-chip
                      v-else-if="activeError"
                      density="comfortable"
                      variant="tonal"
                      color="error">
                      Error
                    </v-chip>
                    <v-spacer />
                    <v-btn
                      variant="text"
                      density="comfortable"
                      class="text-none"
                      prepend-icon="mdi-table-remove"
                      :disabled="!hasAnyResults"
                      @click="dropResults">
                      Clear results
                    </v-btn>
                    <v-btn
                      variant="text"
                      density="comfortable"
                      class="text-none"
                      prepend-icon="mdi-download"
                      :disabled="!activeResult"
                      @click="downloadCSV">
                      Download CSV
                    </v-btn>
                    <v-btn
                      variant="text"
                      density="comfortable"
                      class="text-none"
                      :prepend-icon="showColumnDocs ? 'mdi-text-box' : 'mdi-text-box-outline'"
                      :disabled="!activeResult"
                      :loading="docsLoading"
                      :active="showColumnDocs"
                      @click="toggleColumnDocs">
                      Field docs
                    </v-btn>
                  </div>

                  <!-- Memory Warning -->
                  <v-alert
                    v-if="memoryWarning"
                    type="warning"
                    icon="mdi-memory"
                    closable
                    @click:close="memoryWarning = null"
                    class="mb-3"
                    density="compact">
                    {{ memoryWarning }}
                  </v-alert>

                  <!-- Error (for active result tab) -->
                  <EngineErrorAlert
                    :error="activeError"
                    title="Query Error"
                    icon="mdi-bug"
                    closable
                    class="mb-3"
                    @close="queryResults[activeResultTab].error = null" />

                  <!-- Result Tabs (only shown when multiple statements) -->
                  <v-tabs
                    v-if="queryResults.length > 1"
                    v-model="activeResultTab"
                    density="compact"
                    class="mb-2"
                    height="32">
                    <v-tab
                      v-for="(entry, idx) in queryResults"
                      :key="idx"
                      :value="idx"
                      size="small"
                      class="text-caption">
                      <v-progress-circular
                        v-if="entry.state === 'running'"
                        indeterminate
                        size="12"
                        width="2"
                        class="mr-1" />
                      <v-icon
                        v-else-if="entry.state === 'waiting'"
                        size="x-small"
                        class="mr-1 text-medium-emphasis">
                        mdi-clock-outline
                      </v-icon>
                      <v-icon
                        v-else
                        size="x-small"
                        :color="entry.error ? 'error' : 'success'"
                        class="mr-1"
                        :aria-label="entry.error ? 'Failed' : 'Succeeded'">
                        {{ entry.error ? 'mdi-close-circle' : 'mdi-check-circle' }}
                      </v-icon>
                      {{ entry.label }}
                    </v-tab>
                  </v-tabs>

                  <!-- Results Table -->
                  <v-card v-if="activeResult" variant="outlined">
                    <v-card-text class="pa-0" style="overflow-x: auto">
                      <!-- Truncation warning -->
                      <v-alert
                        v-if="activeResult.truncated"
                        type="warning"
                        variant="tonal"
                        density="compact"
                        class="ma-2">
                        Result truncated to
                        {{ activeResult.rowCount.toLocaleString() }} rows (query produced
                        {{ activeResult.totalRowCount.toLocaleString() }} rows). Add a
                        <code>LIMIT</code>
                        clause to your query to control the result size.
                      </v-alert>
                      <v-data-table-virtual
                        :headers="resultHeaders"
                        :items="resultItems"
                        :height="tableHeight"
                        density="compact"
                        fixed-header
                        class="text-caption sql-result-table"
                        item-height="28">
                        <template
                          v-for="h in resultHeaders"
                          :key="`header-${h.key}`"
                          #[`header.${h.key}`]="{ column }">
                          <div class="d-flex flex-column column-head">
                            <span>{{ column.title }}</span>
                            <template v-if="showColumnDocs">
                              <span v-if="columnDocs[h.key]" class="column-doc">
                                {{ columnDocs[h.key] }}
                              </span>
                              <span v-else class="column-doc column-doc--empty">
                                No docs available
                              </span>
                            </template>
                          </div>
                        </template>
                        <template
                          v-for="h in resultHeaders"
                          :key="h.key"
                          #[`item.${h.key}`]="{ value }">
                          <CellValue :value="value" @open="openCell(h.title, value)" />
                        </template>
                      </v-data-table-virtual>
                      <CellValueDialog v-model="cellDialog.open" :state="cellDialog" />
                    </v-card-text>

                    <!-- Resize handle -->
                    <div
                      @mousedown="startTableResize"
                      style="
                        height: 5px;
                        cursor: row-resize;
                        user-select: none;
                        transition: background 0.2s;
                        border-top: 1px solid rgba(var(--v-theme-on-surface), 0.12);
                      "
                      :style="{
                        background:
                          tableResizeHover || isResizingTable
                            ? 'rgb(var(--v-theme-primary))'
                            : 'transparent',
                      }"
                      @mouseenter="tableResizeHover = true"
                      @mouseleave="tableResizeHover = false">
                      <div
                        style="
                          text-align: center;
                          font-size: 10px;
                          color: rgba(var(--v-theme-on-surface), 0.4);
                          line-height: 5px;
                          user-select: none;
                        ">
                        ⋮
                      </div>
                    </div>
                  </v-card>

                  <!-- Query running state: on the statement that is running, not
                       under another statement's result. -->
                  <v-card
                    v-if="activeState === 'running'"
                    variant="outlined"
                    class="d-flex flex-column align-center justify-center pa-8">
                    <l-hourglass
                      size="40"
                      speed="1.75"
                      color="rgb(var(--v-theme-primary))"></l-hourglass>
                    <span class="text-caption text-medium-emphasis mt-4">Running query…</span>
                  </v-card>
                  <v-card
                    v-else-if="activeState === 'waiting'"
                    variant="outlined"
                    class="d-flex flex-column align-center justify-center pa-8 text-medium-emphasis">
                    <v-icon size="32">mdi-clock-outline</v-icon>
                    <span class="text-caption mt-2">
                      Waits for the statements before it to finish.
                    </span>
                  </v-card>

                  <!-- Empty state -->
                  <v-empty-state
                    v-else-if="
                      sqlEngine.isInitialized.value && !sqlEngine.isQuerying.value && !hasAnyResults
                    "
                    icon="mdi-database-off-outline"
                    title="No Results"
                    text="Execute a query to see results here"></v-empty-state>
                </v-card-text>
              </v-card>
            </v-col>
          </v-row>
        </v-container>
      </div>
    </div>

    <!-- ── History view: every run, from every tab ─────────────────── -->
    <div v-if="sqlEngine.store.view === 'history'" style="flex: 1 1 auto; min-height: 0">
      <SqlHistoryView
        :entries="sqlEngine.store.queryHistory"
        :tab-names="tabNames"
        @go-to-tab="historyGoToTab"
        @open-new-tab="historyOpenNewTab"
        @replace="historyReplace"
        @rename="sqlEngine.store.renameHistoryEntry"
        @delete="sqlEngine.store.removeHistoryEntry"
        @clear="sqlEngine.store.clearHistory()" />
    </div>

    <!-- ── Install Extension Dialog ──────────────────────────────── -->
    <v-dialog v-model="showExtensionDialog" max-width="440">
      <v-card>
        <v-card-title class="text-subtitle-1 d-flex align-center py-3">
          <v-icon color="primary" class="mr-2">mdi-puzzle-plus-outline</v-icon>
          Install Extension
        </v-card-title>
        <v-card-text>
          <v-text-field
            v-model="extensionName"
            label="Extension Name"
            variant="outlined"
            density="comfortable"
            placeholder="e.g. spatial, json, parquet"
            hint="Will be fetched from DuckDB's extension repository"
            persistent-hint
            @keyup.enter="handleInstallExtension" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="showExtensionDialog = false">Cancel</v-btn>
          <v-btn
            variant="flat"
            color="primary"
            :disabled="!extensionName.trim()"
            :loading="isInstallingExt"
            @click="handleInstallExtension">
            Install &amp; Load
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ── Reset Confirmation Dialog ─────────────────────────────── -->
    <v-dialog v-model="showResetDialog" max-width="440">
      <v-card>
        <v-card-title class="text-subtitle-1 d-flex align-center py-3">
          <v-icon color="warning" class="mr-2">mdi-alert</v-icon>
          Reset SQL Engine?
        </v-card-title>
        <v-card-text>
          <p>
            This will destroy the current DuckDB instance, detach catalogs, and remove query
            history.
          </p>
          <p class="text-body-2 text-medium-emphasis mb-0">
            The engine will be re-initialised on the next query.
          </p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="showResetDialog = false">Cancel</v-btn>
          <v-btn color="error" variant="elevated" @click="handleReset">Reset</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ── Close Tab Confirmation Dialog ──────────────────────────── -->
    <v-dialog v-model="showCloseTabDialog" max-width="440">
      <v-card>
        <v-card-title class="text-subtitle-1 d-flex align-center py-3">
          <v-icon color="warning" class="mr-2">mdi-alert</v-icon>
          Close Query Tab?
        </v-card-title>
        <v-card-text>
          <p class="mb-2">Are you sure you want to close "{{ tabToClose?.name }}"?</p>
          <p class="text-body-2 text-medium-emphasis mb-0">
            The SQL query in this tab will be permanently deleted and cannot be recovered.
          </p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="cancelCloseTab">Cancel</v-btn>
          <v-btn color="error" variant="elevated" @click="confirmCloseTab">Delete Tab</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ── Rename Tab Dialog ─────────────────────────────────────── -->
    <v-dialog v-model="showShortcuts" max-width="480">
      <v-card>
        <v-card-title class="text-subtitle-1 d-flex align-center py-3">
          <v-icon color="secondary" class="mr-2">mdi-keyboard-outline</v-icon>
          Keyboard shortcuts
          <v-spacer />
          <v-btn
            icon="mdi-close"
            size="small"
            variant="text"
            aria-label="Close"
            @click="showShortcuts = false"></v-btn>
        </v-card-title>
        <v-card-text class="pt-0">
          <v-table density="compact">
            <tbody>
              <tr v-for="row in shortcutRows" :key="row.action">
                <td style="width: 40%; white-space: nowrap">
                  <kbd class="sql-kbd">{{ row.keys }}</kbd>
                </td>
                <td>{{ row.action }}</td>
              </tr>
            </tbody>
          </v-table>
        </v-card-text>
      </v-card>
    </v-dialog>

    <v-dialog v-model="showRenameDialog" max-width="440">
      <v-card>
        <v-card-title class="text-subtitle-1 d-flex align-center py-3">
          <v-icon color="primary" class="mr-2">mdi-pencil-outline</v-icon>
          Rename Query
        </v-card-title>
        <v-card-text>
          <v-text-field
            v-model="newTabName"
            label="Query Name"
            autofocus
            @keyup.enter="confirmRename"
            @keyup.esc="cancelRename"
            variant="outlined"
            density="comfortable"
            hide-details="auto"
            hint="Press Enter to save, Esc to cancel"
            persistent-hint
            :error="!!renameError"
            :error-messages="renameError" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="cancelRename">Cancel</v-btn>
          <v-btn
            color="primary"
            variant="flat"
            @click="confirmRename"
            :disabled="!newTabName.trim()">
            Rename
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ── Close Other Tabs Confirmation Dialog ──────────────────── -->
    <v-dialog v-model="showCloseOtherTabsDialog" max-width="440">
      <v-card>
        <v-card-title class="text-subtitle-1 d-flex align-center py-3">
          <v-icon color="warning" class="mr-2">mdi-alert</v-icon>
          Close Other Tabs?
        </v-card-title>
        <v-card-text>
          <p class="mb-2">
            Close the other tabs and keep "{{ tabToKeep?.name }}"?
            <template v-if="otherPinnedCount > 0 && !closeOthersIncludePinned">
              Pinned tabs stay.
            </template>
          </p>
          <p class="text-body-2 text-medium-emphasis mb-0">
            <template v-if="otherTabsCount > 0">
              {{ otherTabsCount }} tab{{ otherTabsCount !== 1 ? 's' : '' }} will be permanently
              deleted and cannot be recovered.
            </template>
            <template v-else>All other tabs are pinned; tick below to close them too.</template>
          </p>
          <v-checkbox
            v-if="otherPinnedCount > 0"
            v-model="closeOthersIncludePinned"
            :label="`Also close pinned tabs (${otherPinnedCount})`"
            density="compact"
            hide-details
            class="mt-2" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="cancelCloseOtherTabs">Cancel</v-btn>
          <v-btn
            color="error"
            variant="elevated"
            :disabled="otherTabsCount === 0"
            @click="confirmCloseOtherTabs">
            Close Other Tabs
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Table Preview Dialog -->
    <v-dialog v-model="showPreviewDialog" max-width="800" scrollable>
      <v-card>
        <v-card-title class="text-subtitle-1 d-flex align-center py-3">
          <v-icon size="small" class="mr-2">mdi-eye-outline</v-icon>
          {{ previewTitle }}
          <v-spacer />
          <v-btn
            icon="mdi-close"
            size="small"
            variant="text"
            @click="showPreviewDialog = false"></v-btn>
        </v-card-title>
        <v-divider />
        <v-card-text class="pa-0" style="max-height: 500px; overflow: auto">
          <div v-if="isPreviewLoading" class="text-center py-8">
            <v-progress-circular indeterminate size="48" color="primary" />
            <div class="text-caption mt-2 text-medium-emphasis">Loading preview…</div>
          </div>
          <div v-else-if="previewError" class="pa-4">
            <v-alert type="error" variant="tonal" density="compact">{{ previewError }}</v-alert>
          </div>
          <v-data-table-virtual
            v-else-if="previewResult"
            :headers="previewHeaders"
            :items="previewItems"
            :height="previewTableHeight"
            density="compact"
            fixed-header
            class="text-caption"
            item-height="36">
            <template v-for="h in previewHeaders" :key="h.key" #[`item.${h.key}`]="{ value }">
              <CellValue :value="value" @open="openCell(h.title, value)" />
            </template>
          </v-data-table-virtual>
        </v-card-text>
        <v-divider />
        <v-card-actions class="px-4 py-2">
          <span class="text-caption text-medium-emphasis">
            <template v-if="previewResult">
              {{ previewResult.rowCount }} row{{ previewResult.rowCount !== 1 ? 's' : '' }} &middot;
              {{ previewResult.columns.length }} column{{
                previewResult.columns.length !== 1 ? 's' : ''
              }}
              &middot; {{ previewResult.executionTimeMs.toFixed(0) }}ms
            </template>
          </span>
          <v-spacer />
          <v-btn
            v-if="previewTablePath"
            size="small"
            variant="text"
            @click="copyPreviewPath"
            prepend-icon="mdi-content-copy">
            Copy path
          </v-btn>
          <v-btn
            v-if="previewResult"
            size="small"
            variant="text"
            @click="insertPreviewQuery"
            prepend-icon="mdi-code-tags">
            Insert SELECT
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- DDL Dialog -->
    <v-dialog v-model="showDDLDialog" max-width="1200" height="80vh" scrollable>
      <v-card style="height: 100%; display: flex; flex-direction: column">
        <v-card-title class="text-subtitle-1 d-flex align-center py-3">
          <v-icon size="small" class="mr-2">mdi-code-tags</v-icon>
          {{ ddlTitle }}
          <v-spacer />
          <v-btn
            icon="mdi-close"
            size="small"
            variant="text"
            @click="showDDLDialog = false"></v-btn>
        </v-card-title>
        <v-divider />
        <v-tabs v-model="ddlTab" density="compact" class="px-2">
          <v-tab
            v-for="t in ddlTabs"
            :key="t.value"
            :value="t.value"
            :disabled="!ddlStatements[t.value]"
            size="small"
            class="text-caption">
            <v-icon size="small" class="mr-1">{{ t.icon }}</v-icon>
            {{ t.label }}
          </v-tab>
        </v-tabs>
        <v-divider />
        <v-card-text class="pa-0" style="flex: 1 1 auto; min-height: 0; overflow: hidden">
          <div v-if="isDDLLoading" class="text-center py-8">
            <v-progress-circular indeterminate size="48" color="primary" />
            <div class="text-caption mt-2 text-medium-emphasis">Loading metadata…</div>
          </div>
          <div v-else-if="ddlError" class="pa-4">
            <v-alert type="error" variant="tonal" density="compact">{{ ddlError }}</v-alert>
          </div>
          <!-- Bound to the dialog minus its title, tabs and actions so the editor
               scrolls internally instead of overflowing the card. -->
          <SqlEditor
            v-else
            :model-value="ddlContent"
            readonly
            min-height="calc(80vh - 160px)"
            placeholder="" />
        </v-card-text>
        <v-divider />
        <v-card-actions class="px-4 py-2">
          <v-spacer />
          <v-btn
            size="small"
            variant="text"
            @click="insertDDLIntoEditor"
            prepend-icon="mdi-application-import"
            :disabled="!ddlContent">
            Insert into editor
          </v-btn>
          <v-btn
            size="small"
            variant="text"
            @click="copyDDLToClipboard"
            prepend-icon="mdi-content-copy"
            :disabled="!ddlContent">
            Copy SQL
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script lang="ts" setup>
import {
  reactive,
  ref,
  shallowRef,
  onMounted,
  onBeforeUnmount,
  inject,
  computed,
  watch,
} from 'vue';
import { useSqlEngine } from '../composables/useSqlEngine';
import { useUserStore } from '../stores/user';
import { useVisualStore, type SqlTab } from '../stores/visual';
import { useCsvDownload } from '../composables/useCsvDownload';
import { useCellViewer } from '../composables/useCellViewer';
import { useDuckDBSettingsStore } from '../stores/duckdbSettings';
import { useSqlStore, type SqlRunTarget } from '../stores/sql';
import { useFunctions } from '../plugins/functions';
import { stsDisabled } from '../common/vendedCredentials';
import { Type } from '../common/enums';
import type { SqlHistoryEntry, SqlQueryResult } from '../composables/sql/types';
import {
  ident,
  isKeyword,
  join,
  keyword,
  lineComment,
  literal,
  splitStatements,
  sql,
  statementAt,
  tableIdent,
  userSql,
  type Sql,
} from '../composables/sql/sql';
import type {
  TableMetadataWritable,
  ViewMetadataWritable,
  StructField,
  Type as IcebergType,
  StructType,
  ListType,
  MapType,
  PartitionField,
  SortField,
  ViewVersion,
  SqlViewRepresentation,
} from '../gen/iceberg/types.gen';
import SqlEditor from './SqlEditor.vue';
import SqlNavigationTree from './SqlNavigationTree.vue';
import DuckDBSettingsDialog from './DuckDBSettingsDialog.vue';
import EngineErrorAlert from './EngineErrorAlert.vue';
import SqlHistoryRail from './SqlHistoryRail.vue';
import SqlHistoryView from './SqlHistoryView.vue';
import { treeItemSql } from '../composables/sql/treeItemSql';
import {
  downloadText,
  isSqlFile,
  sqlFromFile,
  tabFileName,
  tabNameFromFile,
  tabToSql,
} from '../composables/sql/sqlFile';
import { errorLocation, splitEngineError } from '../composables/sql/queryError';
import CellValue from './CellValue.vue';
import CellValueDialog from './CellValueDialog.vue';
import { helix, hourglass } from 'ldrs';

helix.register();
hourglass.register();

// ── Props ─────────────────────────────────────────────────────────────

const props = withDefaults(
  defineProps<{
    /** Base URL prefix for DuckDB WASM assets. */
    baseUrlPrefix?: string;
    /** Max pooled connections. */
    maxConnections?: number;
    /** Auto-initialise the engine on mount. */
    autoInit?: boolean;
  }>(),
  {
    baseUrlPrefix: '',
    maxConnections: 4,
    autoInit: false,
  },
);

// ── Injections ────────────────────────────────────────────────────────

const appConfig = inject<any>('appConfig', { enabledAuthentication: false });
const userStore = useUserStore();
const visualStore = useVisualStore();
const csvDownload = useCsvDownload();
const functions = useFunctions();

// Click-to-view for long / JSON cells (shared with the table preview grid).
const { cellDialog, openCell } = useCellViewer();

// ── SQL composable ──────────────────────────────────────────────────

const sqlEngine = useSqlEngine({
  baseUrlPrefix: props.baseUrlPrefix || appConfig.baseUrlPrefix || '',
  maxConnections: props.maxConnections,
});

// ── Local state ───────────────────────────────────────────────────────

// Use a fixed key for the SQL page's tabs in the visual store
const SQL_TAB_KEY = '__sql__';

const sqlQuery = ref('');
const sqlEditorRef = ref<InstanceType<typeof SqlEditor> | null>(null);
const cursorPosition = ref(0);
const hasSelection = ref(false);
const editorSchema = ref<Record<string, any> | undefined>(undefined);

/** Stable reference for the lazy completions callback */
const lazyFetchCompletions = (qualifier: string) => sqlEngine.fetchCompletionItems(qualifier);

/** 1-based line and column of the cursor, for the status bar. */
const cursorLineCol = computed(() => {
  const before = sqlQuery.value.slice(0, cursorPosition.value);
  const lineStart = before.lastIndexOf('\n') + 1;
  return { line: before.split('\n').length, col: before.length - lineStart + 1 };
});
const statementCount = computed(() => splitStatements(userSql(sqlQuery.value)).length);

// SQL Tabs
const activeTabIndex = ref(0);
const showCloseTabDialog = ref(false);
const tabToClose = ref<{ id: string; name: string } | null>(null);
const showRenameDialog = ref(false);
const tabToRename = ref<string | null>(null);
const newTabName = ref('');
const renameError = ref('');
const showCloseOtherTabsDialog = ref(false);
const tabToKeep = ref<{ id: string; name: string } | null>(null);
/** Whether "Close other tabs" closes pinned tabs too. */
const closeOthersIncludePinned = ref(false);
const lastExecutedTabName = ref('');

// Preview dialog state
const showPreviewDialog = ref(false);
// Sized to the rows, up to 400px. Compact tables are a 40px header and 36px
// rows, plus room for a horizontal scrollbar when the columns overflow; sizing
// for 28px cut a short result off under its header.
const previewTableHeight = computed(() =>
  Math.min(400, 40 + Math.max(previewItems.value.length, 1) * 36 + 14),
);
const isPreviewLoading = ref(false);
const previewResult = ref<SqlQueryResult | null>(null);
const previewError = ref<string | null>(null);
const previewTitle = ref('');
const previewTablePath = shallowRef<Sql | null>(null);

const previewHeaders = computed(() => {
  if (!previewResult.value) return [];
  return previewResult.value.columns.map((col) => ({
    title: col,
    key: col,
    sortable: false,
  }));
});

const previewItems = computed(() => {
  if (!previewResult.value) return [];
  const cols = previewResult.value.columns;
  return previewResult.value.rows.map((row) => {
    const obj: Record<string, string> = {};
    for (let i = 0; i < cols.length; i++) {
      obj[cols[i]] = formatCell(row[i]);
    }
    return obj;
  });
});

// DDL dialog state
const showDDLDialog = ref(false);
const isDDLLoading = ref(false);
const ddlStatements = ref<SqlTemplates>({ create: '', insert: '', delete: '', drop: '' });
const ddlTab = ref<SqlTemplateKind>('create');
const ddlError = ref<string | null>(null);
const ddlTitle = ref('');
const ddlContent = computed(() => ddlStatements.value[ddlTab.value] || '');
const ddlTabs: { value: SqlTemplateKind; label: string; icon: string }[] = [
  { value: 'create', label: 'Create', icon: 'mdi-table-plus' },
  { value: 'insert', label: 'Insert', icon: 'mdi-table-row-plus-after' },
  { value: 'delete', label: 'Delete', icon: 'mdi-table-row-remove' },
  { value: 'drop', label: 'Drop', icon: 'mdi-table-remove' },
];

// Race-condition guards: monotonically increasing request tokens
let previewRequestToken = 0;
let ddlRequestToken = 0;

// Multi-result state (one entry per statement when running multiple queries)
interface ResultEntry {
  label: string;
  result: SqlQueryResult | null;
  error: string | null;
  /** Character offset of the statement in the source text (for highlighting). */
  from: number;
  to: number;
  /** Where a statement of a script stands: queued, running now, or finished. */
  state: 'waiting' | 'running' | 'done';
}
const queryResults = ref<ResultEntry[]>([]);
const activeResultTab = ref(0);
const lastExecutedSql = ref('');
/** Where the last run's source text starts in the editor, so result tabs highlight the right span. */
const lastRunOffset = ref(0);

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
/** Key labels as this platform writes them. */
const keys = isMac
  ? {
      run: '⌘↵',
      runStatement: '⇧⌘↵',
      format: '⇧⌥F',
      complete: '⌘I or ⌃Space',
      comment: '⌘/',
      find: '⌘F',
      nextMatch: '⌘D',
    }
  : {
      run: 'Ctrl+Enter',
      runStatement: 'Shift+Ctrl+Enter',
      format: 'Shift+Alt+F',
      complete: 'Ctrl+Space',
      comment: 'Ctrl+/',
      find: 'Ctrl+F',
      nextMatch: 'Ctrl+D',
    };
const runShortcutHint = `${keys.run} run · ${keys.runStatement} run statement at cursor`;

// ── Per-tab history rail ──────────────────────────────────────────────

const activeTabId = computed(() => currentSqlTabs.value[activeTabIndex.value]?.id);
const tabHistory = computed(() =>
  activeTabId.value ? sqlEngine.store.historyForTab(activeTabId.value) : [],
);
const historyRailExpanded = computed({
  get: () => sqlEngine.store.historyRailExpanded,
  set: (value: boolean) => (sqlEngine.store.historyRailExpanded = value),
});
const tabNames = computed(() => new Map(currentSqlTabs.value.map((t) => [t.id, t.name])));

/** Put a past query in the editor in place of its text, to adjust before running; undo brings the old text back. */
function replaceFromHistory(text: string) {
  sqlQuery.value = text;
}

/**
 * Open a past query in a new tab named after the run: the name it was given, or
 * `History 2026-11-13 20:34:12` in the same form as other tab names. The tab is created holding the text: the
 * editor follows the store's active tab, so setting the editor alone would be
 * overwritten by the new tab's empty content.
 */
function openHistoryInNewTab(entry: SqlHistoryEntry) {
  const text = entry.sql;
  const d = new Date(entry.executedAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const base =
    `History ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  openInNewTab(entry.name ?? base, text);
}

/**
 * A new tab holding `text`, named `wanted` or, when a tab has that name,
 * `wanted (2)` and so on; it becomes the active tab.
 */
function openInNewTab(wanted: string, text: string) {
  const taken = new Set(currentSqlTabs.value.map((t) => t.name));
  let name = wanted;
  for (let n = 2; taken.has(name); n++) name = `${wanted} (${n})`;

  const tab = visualStore.addSqlTab(SQL_TAB_KEY);
  visualStore.renameSqlTab(SQL_TAB_KEY, tab.id, name);
  visualStore.updateSqlTabContent(SQL_TAB_KEY, tab.id, text);
  activeTabIndex.value = currentSqlTabs.value.length - 1;
  sqlQuery.value = text;
}

// ── .sql files: download a tab, open files into tabs ─────────────────

const sqlFileInput = ref<HTMLInputElement | null>(null);
/** A short note in the status bar about files that were not opened; clears itself. */
const fileMessage = ref('');
let fileMessageTimer: ReturnType<typeof setTimeout> | undefined;
/** Larger than any query; a file this big is data, not SQL to edit. */
const MAX_SQL_FILE_BYTES = 5 * 1024 * 1024;

function noteFiles(text: string) {
  fileMessage.value = text;
  clearTimeout(fileMessageTimer);
  fileMessageTimer = setTimeout(() => (fileMessage.value = ''), 6000);
}

/** The active tab's SQL as `<tab-name>.sql`, the tab's name as a comment header. */
function downloadTab() {
  if (!sqlQuery.value.trim()) return;
  const name = currentSqlTabs.value[activeTabIndex.value]?.name ?? '';
  downloadText(tabFileName(name), tabToSql(name, sqlQuery.value));
}

/**
 * Open each `.sql` (or plain-text) file in a new tab named after the file,
 * without the header SQL writes on export. Other files are skipped with a
 * note in the status bar.
 */
async function openSqlFiles(files: File[]) {
  // Each file keeps its own reason, so the note says what to change.
  const tooBig: string[] = [];
  const notSql: string[] = [];
  const unreadable: string[] = [];
  for (const file of files) {
    if (!isSqlFile(file)) {
      notSql.push(file.name);
      continue;
    }
    if (file.size > MAX_SQL_FILE_BYTES) {
      tooBig.push(file.name);
      continue;
    }
    try {
      openInNewTab(tabNameFromFile(file.name), sqlFromFile(await file.text()));
    } catch {
      unreadable.push(file.name);
    }
  }
  const notes = [
    notSql.length && `${notSql.join(', ')}: only .sql or plain-text files open as a query`,
    tooBig.length && `${tooBig.join(', ')}: larger than 5 MB`,
    unreadable.length && `${unreadable.join(', ')}: could not be read`,
  ].filter(Boolean);
  if (notes.length) noteFiles(`Not opened: ${notes.join('; ')}.`);
  else fileMessage.value = '';
}

async function onSqlFilesPicked(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  // Picking the same file again must fire `change` again.
  input.value = '';
  await openSqlFiles(files);
}

const hasFiles = (event: DragEvent) => !!event.dataTransfer?.types.includes('Files');

/** Accept a file drag over the editor area, so the browser does not open the file itself. */
function onFileDragOver(event: DragEvent) {
  if (!hasFiles(event) || event.defaultPrevented) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
}

/** A file dropped beside the editor (or while it loads); the editor handles drops on itself. */
function onFileDrop(event: DragEvent) {
  const files = event.dataTransfer?.files;
  if (event.defaultPrevented || !files?.length) return;
  event.preventDefault();
  void openSqlFiles(Array.from(files));
}

// ── History view → editor ───────────────────────────────────────────
// Every action that puts a query in front of the reader also takes them to it.

function historyGoToTab(tabId: string) {
  sqlEngine.store.view = 'editor';
  goToTab(tabId);
}

function historyOpenNewTab(entry: SqlHistoryEntry) {
  sqlEngine.store.view = 'editor';
  openHistoryInNewTab(entry);
}

function historyReplace(sql: string) {
  sqlEngine.store.view = 'editor';
  loadFromHistory(sql);
}

/** Switch to the tab that ran a query, while it is still open, as a tab click does. */
function goToTab(tabId: string) {
  if (currentSqlTabs.value.some((t) => t.id === tabId)) handleTabClick(tabId);
}

function insertFromHistory(text: string) {
  sqlEditorRef.value?.insertAtCursor?.(text);
}

/**
 * Esc cancels a running query wherever the focus is — after a click on Run it
 * sits on the button, not in the editor. The editor handles Esc itself (and
 * marks the event handled); an open dialog or menu keeps Esc for closing.
 */
function cancelOnEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || !sqlEngine.isQuerying.value) return;
  if (document.querySelector('.v-overlay--active')) return;
  sqlEngine.cancelQuery();
}
onMounted(() => window.addEventListener('keydown', cancelOnEscape));
onBeforeUnmount(() => window.removeEventListener('keydown', cancelOnEscape));

/** The shortcuts sheet, one row per key. */
const shortcutRows = [
  { keys: keys.run, action: 'Run the selection, or everything' },
  { keys: keys.runStatement, action: 'Run the statement at the cursor' },
  { keys: 'Esc', action: 'Cancel the running query' },
  { keys: keys.complete, action: 'Show suggestions' },
  { keys: 'Tab / ↵', action: 'Accept a suggestion' },
  { keys: keys.format, action: 'Format' },
  { keys: keys.comment, action: 'Comment lines in or out' },
  { keys: keys.find, action: 'Find and replace' },
  { keys: keys.nextMatch, action: 'Add the next match to the selection' },
  { keys: 'Esc, Tab', action: 'Leave the editor' },
];
const showShortcuts = ref(false);

// Right-click menu on a query tab. It acts on that tab, so the tab is selected first.
const tabMenu = reactive({ open: false, x: 0, y: 0 });
function selectTab(index: number, tabId: string) {
  activeTabIndex.value = index;
  handleTabClick(tabId);
}
function openTabMenu(e: MouseEvent, index: number, tabId: string) {
  selectTab(index, tabId);
  tabMenu.x = e.clientX;
  tabMenu.y = e.clientY;
  tabMenu.open = true;
}
function renameActiveTab() {
  const tab = currentSqlTabs.value[activeTabIndex.value];
  if (tab) startRenameTab(tab.id, tab.name);
}

/**
 * What a tab's menu (⋮ and right-click) offers, for the active tab (opening the
 * menu activates its tab); .sql download is under SQL.
 */
const tabActions = computed(() => {
  const tabs = currentSqlTabs.value;
  const index = activeTabIndex.value;
  const tab = tabs[index];
  const pinned = !!tab?.pinned;
  const sameGroup = (t: SqlTab) => !!t.pinned === pinned;
  const actions: {
    title: string;
    icon: string;
    disabled: boolean;
    divider?: boolean;
    run: () => void;
  }[] = [
    { title: 'Rename', icon: 'mdi-pencil-outline', disabled: !tab, run: renameActiveTab },
    {
      title: pinned ? 'Unpin tab' : 'Pin tab',
      icon: pinned ? 'mdi-pin-off-outline' : 'mdi-pin-outline',
      disabled: !tab,
      run: () => tab && setPinned(tab.id, !pinned),
    },
    {
      title: 'Move left',
      icon: 'mdi-arrow-left',
      divider: true,
      disabled: !tab || index === 0 || !sameGroup(tabs[index - 1]),
      run: () => tab && moveTab(tab.id, index - 1),
    },
    {
      title: 'Move right',
      icon: 'mdi-arrow-right',
      disabled: !tab || index === tabs.length - 1 || !sameGroup(tabs[index + 1]),
      run: () => tab && moveTab(tab.id, index + 1),
    },
    {
      // Whether pinned tabs go too is asked in the confirmation.
      title: 'Close other tabs',
      icon: 'mdi-close-box-multiple-outline',
      divider: true,
      disabled: tabs.length <= 1,
      run: () => tab && handleCloseOtherTabs(tab.id),
    },
  ];
  return actions;
});

// ── Pin and move ──────────────────────────────────────────────────────

/** After the order changed, point the tab bar at the same active tab again. */
function syncActiveTabIndex() {
  const active = visualStore.getActiveSqlTab(SQL_TAB_KEY);
  if (active) activeTabIndex.value = currentSqlTabs.value.findIndex((t) => t.id === active.id);
}

function setPinned(tabId: string, pinned: boolean) {
  visualStore.setSqlTabPinned(SQL_TAB_KEY, tabId, pinned);
  syncActiveTabIndex();
}

function moveTab(tabId: string, toIndex: number) {
  visualStore.moveSqlTab(SQL_TAB_KEY, tabId, toIndex);
  syncActiveTabIndex();
}

/** Drag to reorder: the drop lands before or after the tab under the pointer. */
const drag = reactive<{ id: string | null; overId: string | null; before: boolean }>({
  id: null,
  overId: null,
  before: true,
});

function onTabDragStart(e: DragEvent, tabId: string) {
  drag.id = tabId;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    // Firefox starts no drag without data.
    e.dataTransfer.setData('text/plain', tabId);
    setTabDragImage(e.dataTransfer, e.currentTarget as HTMLElement, tabId);
  }
}

/**
 * The browser's own drag image is a see-through copy of the tab: over the tab
 * bar the names run into each other. Drag an opaque chip with the name instead.
 */
function setTabDragImage(dt: DataTransfer, tabEl: HTMLElement, tabId: string) {
  const name = currentSqlTabs.value.find((t) => t.id === tabId)?.name ?? '';
  const chip = document.createElement('div');
  chip.textContent = name;
  const style = getComputedStyle(tabEl);
  // On <body> the theme's variables are not set: take the colours from the tab.
  const themeVar = (name: string) => style.getPropertyValue(`--v-theme-${name}`).trim();
  Object.assign(chip.style, {
    position: 'fixed',
    top: '-1000px',
    left: '-1000px',
    padding: '6px 12px',
    borderRadius: '6px',
    font: style.font,
    whiteSpace: 'nowrap',
    background: `rgb(${themeVar('surface')})`,
    color: `rgb(${themeVar('on-surface')})`,
    border: `1px solid rgb(${themeVar('primary')})`,
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
  });
  // On <body>: inside the tab bar a transformed, clipped parent could blank it.
  document.body.appendChild(chip);
  dt.setDragImage(chip, 16, 16);
  // The image is taken now; the element is no longer needed.
  setTimeout(() => chip.remove());
}

function onTabDragOver(e: DragEvent, tabId: string) {
  if (!drag.id || drag.id === tabId) return;
  const tabs = currentSqlTabs.value;
  const dragged = tabs.find((t) => t.id === drag.id);
  const over = tabs.find((t) => t.id === tabId);
  // A tab stays in its group: no drop between pinned and unpinned ones.
  if (!dragged || !over || !!dragged.pinned !== !!over.pinned) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  drag.overId = tabId;
  drag.before = e.clientX < box.left + box.width / 2;
}

function onTabDragLeave(tabId: string) {
  if (drag.overId === tabId) drag.overId = null;
}

function onTabDrop(tabId: string) {
  const id = drag.id;
  if (id && id !== tabId) {
    const tabs = currentSqlTabs.value;
    const from = tabs.findIndex((t) => t.id === id);
    let to = tabs.findIndex((t) => t.id === tabId) + (drag.before ? 0 : 1);
    if (from < to) to -= 1; // the dragged tab leaves its old place first
    moveTab(id, to);
  }
  onTabDragEnd();
}

function onTabDragEnd() {
  drag.id = null;
  drag.overId = null;
}

/** The currently visible result (driven by the active tab). */
const activeResult = computed<SqlQueryResult | null>(
  () => queryResults.value[activeResultTab.value]?.result ?? null,
);
const activeError = computed<string | null>(
  () => queryResults.value[activeResultTab.value]?.error ?? null,
);
const hasAnyResults = computed(() => queryResults.value.length > 0);
/** The shown statement's state; `running` too while a run has no tab yet. */
const activeState = computed<ResultEntry['state'] | null>(() => {
  const entry = queryResults.value[activeResultTab.value];
  if (entry) return entry.state;
  return sqlEngine.isQuerying.value ? 'running' : null;
});

// Highlight the corresponding statement in the editor when the user switches result tabs
watch(activeResultTab, (idx) => {
  const entry = queryResults.value[idx];
  const offset = lastRunOffset.value;
  if (entry && queryResults.value.length > 1) {
    sqlEditorRef.value?.setSelection?.(offset + entry.from, offset + entry.to);
  }
});

// Sidebar
const sidebarCollapsed = ref(false);
// Wide enough for the warehouse picker's label beside its two buttons.
const sidebarWidth = ref(320);
const dividerHover = ref(false);
const isResizing = ref(false);

// SQL editor resize
const editorHeight = ref(30);
const isResizingEditor = ref(false);
const editorResizeHover = ref(false);

// Result table resize
const tableHeight = ref(400);
const isResizingTable = ref(false);
const tableResizeHover = ref(false);

// Expansion panels
const openPanels = ref<string[]>([]);

// Dialogs
const showExtensionDialog = ref(false);
const showResetDialog = ref(false);

// Extension form
const extensionName = ref('');
const isInstallingExt = ref(false);

// Extensions list — driven by the persisted Pinia store (user-installed only)
const sqlStore = useSqlStore();
const userExtensions = computed(() => sqlStore.installedExtensions);

// Memory monitoring
const duckdbSettings = useDuckDBSettingsStore();
const memoryWarning = ref<string | null>(null);
const currentMemoryMB = ref<number | null>(duckdbSettings.getMemoryUsageMB());
const heapLimitMB = ref<number | null>(duckdbSettings.getMemoryLimitMB());
const isFreeing = ref(false);
let memoryPollTimer: ReturnType<typeof setInterval> | null = null;

// Pool stats — refreshed on the same interval as memory because
// ConnectionPool is a plain class (not reactive to Vue).
const poolStats = ref({ size: 0, active: 0, available: 0, queued: 0, max: 0 });

const memoryChipColor = computed(() => {
  if (currentMemoryMB.value === null) return undefined;
  if (duckdbSettings.memoryLimitMB > 0 && currentMemoryMB.value >= duckdbSettings.memoryLimitMB)
    return 'error';
  if (
    duckdbSettings.memoryWarningThresholdMB > 0 &&
    currentMemoryMB.value >= duckdbSettings.memoryWarningThresholdMB
  )
    return 'warning';
  return 'success';
});

function refreshMemory() {
  currentMemoryMB.value = duckdbSettings.getMemoryUsageMB();
  heapLimitMB.value = duckdbSettings.getMemoryLimitMB();
  try {
    poolStats.value = {
      size: sqlEngine.engine.pool.size,
      active: sqlEngine.engine.pool.activeCount,
      available: sqlEngine.engine.pool.availableCount,
      queued: sqlEngine.engine.pool.queuedCount,
      max: sqlEngine.engine.pool.maxPoolSize,
    };
  } catch {
    // Engine not initialised yet — keep previous values
  }
}

// ── Tab computed ──────────────────────────────────────────────────────

const currentSqlTabs = computed(() => visualStore.getSqlTabs(SQL_TAB_KEY));

const otherTabsCount = computed(() => (tabToKeep.value ? tabsClosedByCloseOthers.value.length : 0));

// ── Tab management ────────────────────────────────────────────────────

function handleAddTab() {
  visualStore.addSqlTab(SQL_TAB_KEY);
  activeTabIndex.value = currentSqlTabs.value.length - 1;
  sqlQuery.value = '';
}

function handleCloseTab(tabId: string) {
  const tab = currentSqlTabs.value.find((t) => t.id === tabId);
  if (!tab) return;
  tabToClose.value = { id: tab.id, name: tab.name };
  showCloseTabDialog.value = true;
}

function cancelCloseTab() {
  showCloseTabDialog.value = false;
  tabToClose.value = null;
}

function confirmCloseTab() {
  if (!tabToClose.value) return;
  visualStore.removeSqlTab(SQL_TAB_KEY, tabToClose.value.id);
  const activeTab = visualStore.getActiveSqlTab(SQL_TAB_KEY);
  if (activeTab) {
    activeTabIndex.value = currentSqlTabs.value.findIndex((t) => t.id === activeTab.id);
    sqlQuery.value = activeTab.content;
  }
  showCloseTabDialog.value = false;
  tabToClose.value = null;
}

function startRenameTab(tabId: string, currentName: string) {
  tabToRename.value = tabId;
  newTabName.value = currentName;
  renameError.value = '';
  showRenameDialog.value = true;
}

function cancelRename() {
  showRenameDialog.value = false;
  tabToRename.value = null;
  newTabName.value = '';
  renameError.value = '';
}

function confirmRename() {
  if (!tabToRename.value || !newTabName.value.trim()) return;
  const isDuplicate = currentSqlTabs.value.some(
    (tab) => tab.id !== tabToRename.value && tab.name === newTabName.value.trim(),
  );
  if (isDuplicate) {
    renameError.value = `A query with the name "${newTabName.value.trim()}" already exists. Please choose a different name.`;
    return;
  }
  visualStore.renameSqlTab(SQL_TAB_KEY, tabToRename.value, newTabName.value);
  showRenameDialog.value = false;
  tabToRename.value = null;
  newTabName.value = '';
  renameError.value = '';
}

function handleCloseOtherTabs(tabId: string) {
  const tab = currentSqlTabs.value.find((t) => t.id === tabId);
  if (!tab) return;
  tabToKeep.value = { id: tab.id, name: tab.name };
  closeOthersIncludePinned.value = false;
  showCloseOtherTabsDialog.value = true;
}

/** Other pinned tabs: the confirmation offers closing them only when there are some. */
const otherPinnedCount = computed(
  () => currentSqlTabs.value.filter((t) => t.id !== tabToKeep.value?.id && t.pinned).length,
);

/** The tabs "Close other tabs" would close: pinned ones only when asked. */
const tabsClosedByCloseOthers = computed(() =>
  currentSqlTabs.value.filter(
    (t) => t.id !== tabToKeep.value?.id && (closeOthersIncludePinned.value || !t.pinned),
  ),
);

function cancelCloseOtherTabs() {
  showCloseOtherTabsDialog.value = false;
  tabToKeep.value = null;
}

function confirmCloseOtherTabs() {
  if (!tabToKeep.value) return;
  const tabsToClose = [...tabsClosedByCloseOthers.value];
  tabsToClose.forEach((tab) => {
    visualStore.removeSqlTab(SQL_TAB_KEY, tab.id);
  });
  visualStore.setActiveSqlTab(SQL_TAB_KEY, tabToKeep.value.id);
  const activeTab = visualStore.getActiveSqlTab(SQL_TAB_KEY);
  if (activeTab) {
    sqlQuery.value = activeTab.content;
    syncActiveTabIndex();
  }
  showCloseOtherTabsDialog.value = false;
  tabToKeep.value = null;
}

function handleTabClick(tabId: string) {
  // Save current tab's content before switching
  const currentTab = visualStore.getActiveSqlTab(SQL_TAB_KEY);
  if (currentTab) {
    visualStore.updateSqlTabContent(SQL_TAB_KEY, currentTab.id, sqlQuery.value);
  }
  // Switch to new tab
  visualStore.setActiveSqlTab(SQL_TAB_KEY, tabId);
  const newTab = visualStore.getActiveSqlTab(SQL_TAB_KEY);
  if (newTab) {
    sqlQuery.value = newTab.content;
    activeTabIndex.value = currentSqlTabs.value.findIndex((t) => t.id === tabId);
  }
}

// A tab can also be opened from outside — the console's nav menu adds one holding
// a query over a pinned table — so the editor follows the store's active tab,
// not only clicks here. Read on the id alone: the auto-save below rewrites the
// content on every keystroke.
watch(
  () => visualStore.getActiveSqlTab(SQL_TAB_KEY)?.id,
  (id) => {
    const tab = id && visualStore.getActiveSqlTab(SQL_TAB_KEY);
    if (!tab) return;
    activeTabIndex.value = currentSqlTabs.value.findIndex((t) => t.id === tab.id);
    if (sqlQuery.value !== tab.content) sqlQuery.value = tab.content;
  },
);

// Auto-save sqlQuery changes to active tab
watch(sqlQuery, (newValue) => {
  const activeTab = visualStore.getActiveSqlTab(SQL_TAB_KEY);
  if (activeTab) {
    visualStore.updateSqlTabContent(SQL_TAB_KEY, activeTab.id, newValue);
  }
});

// Seed top-level catalog names into the schema whenever catalogs change
// so typing "catalog" shows in name completions. Everything else is lazy.
watch(
  () => sqlEngine.attachedCatalogs.value,
  (catalogs) => {
    if (!catalogs || catalogs.length === 0) return;
    const schema: Record<string, any> = {};
    for (const cat of catalogs) {
      schema[cat.catalogName] = {};
    }
    editorSchema.value = schema;
  },
  { immediate: true },
);

// ── Handlers ──────────────────────────────────────────────────────────

/**
 * Run `source` (the text and where it starts in the editor). Without one, run
 * the selection, or the whole script when nothing is selected.
 */
async function executeQuery(source?: { text: string; from: number }) {
  if (sqlEngine.isQuerying.value || sqlEngine.isInitializing.value) return;
  if (!source) {
    const selectedText = sqlEditorRef.value?.getSelectedText?.() ?? '';
    source = selectedText.trim()
      ? { text: selectedText, from: sqlEditorRef.value?.getSelectionRange?.().from ?? 0 }
      : { text: sqlQuery.value, from: 0 };
  }
  const sourceText = source.text;
  if (!sourceText.trim()) return;
  lastExecutedSql.value = sourceText;
  lastRunOffset.value = source.from;

  // Track which tab executed this query
  const activeTab = visualStore.getActiveSqlTab(SQL_TAB_KEY);
  if (activeTab) {
    lastExecutedTabName.value = activeTab.name;
  }

  // Memory warning check
  memoryWarning.value = null;
  const memCheck = duckdbSettings.checkMemory();
  if (!memCheck.ok && memCheck.reason === 'warning') {
    memoryWarning.value = memCheck.message;
  }

  // Clear previous results immediately
  queryResults.value = [];
  activeResultTab.value = 0;
  columnDocs.value = {};
  showColumnDocs.value = false;
  sqlEngine.lastResult.value = null;
  sqlEngine.error.value = null;

  // Split input into individual statements, keeping track of positions
  // so we can highlight the relevant statement when the user clicks a tab.
  const statements = splitStatements(userSql(sourceText));
  const errorMarks: { from: number; to: number; message: string }[] = [];
  sqlEditorRef.value?.setErrors?.([]);

  // Every statement gets its tab up front, so a script shows what is still to
  // come, and the view follows the one running rather than staying on the first.
  // The script keeps its own list: "Clear results" empties `queryResults`
  // mid-run, and the remaining statements still run (and update entries no
  // longer shown) rather than finding nothing at their index.
  const entries = reactive<ResultEntry[]>(
    statements.map(({ from, to }, i) => ({
      label: statements.length === 1 ? 'Result' : `Query ${i + 1}`,
      result: null,
      error: null,
      from,
      to,
      state: 'waiting' as const,
    })),
  );
  queryResults.value = entries;

  for (let i = 0; i < statements.length; i++) {
    const { sql: statement, from, to } = statements[i];
    const entry = entries[i];
    const shown = queryResults.value === entries;
    entry.state = 'running';
    if (shown) activeResultTab.value = i;
    try {
      entry.result = await sqlEngine.query(statement, { tabId: activeTab?.id });
      entry.state = 'done';
    } catch {
      const message = sqlEngine.error.value;
      entry.error = message;
      entry.state = 'done';
      // Cancel stops the script, not only the statement it caught running.
      if (message && /query cancelled/i.test(message)) {
        for (const rest of entries.slice(i + 1)) {
          rest.error = 'Not run: the script was cancelled.';
          rest.state = 'done';
        }
        sqlEngine.error.value = null;
        break;
      }
      // Underline the spot DuckDB pointed at, where it pointed at one.
      const loc = message ? errorLocation(message, sourceText.slice(from, to)) : null;
      if (message && loc) {
        const engine = splitEngineError(message).engineMessage ?? message;
        errorMarks.push({
          from: source.from + from + loc.from,
          to: source.from + from + loc.to,
          message: engine.split('\n')[0],
        });
      }
      // Reset sqlEngine.error so it doesn't bleed into next statement
      sqlEngine.error.value = null;
    }
  }

  sqlEditorRef.value?.setErrors?.(errorMarks);

  // Show the last tab with results (or the last error tab), unless they were cleared.
  if (queryResults.value === entries) {
    const lastSuccessIdx = entries.findLastIndex((r) => r.result !== null);
    activeResultTab.value = lastSuccessIdx >= 0 ? lastSuccessIdx : entries.length - 1;
  }

  refreshMemory();
}

// ── Tree integration ──────────────────────────────────────────────────

function handleTreeItemSelected(item: {
  type: string;
  warehouseId: string;
  warehouseName: string;
  namespaceId?: string;
  name: string;
  fieldPath?: string[];
  fieldRole?: string;
}) {
  const textToInsert = treeItemSql(item);

  if (textToInsert) {
    insertAtCursor(textToInsert);
  }
}

async function handleFreeMemory() {
  isFreeing.value = true;
  try {
    // sqlEngine.freeMemory() clears lastResult + closes idle connections + CHECKPOINT + shrink_memory
    const result = await sqlEngine.freeMemory();
    refreshMemory();
    return result;
  } finally {
    isFreeing.value = false;
  }
}

function buildTablePath(item: { warehouseName: string; namespaceId: string; name: string }): Sql {
  return tableIdent(item.warehouseName, item.namespaceId, item.name);
}

async function handlePreviewTable(item: {
  type: string;
  warehouseId: string;
  warehouseName: string;
  namespaceId: string;
  name: string;
}) {
  const tablePath = buildTablePath(item);
  const token = ++previewRequestToken;
  previewTablePath.value = tablePath;
  previewTitle.value = `${item.name} (${item.type})`;
  previewResult.value = null;
  previewError.value = null;
  isPreviewLoading.value = true;
  showPreviewDialog.value = true;

  try {
    const result = await sqlEngine.query(sql`SELECT * FROM ${tablePath} LIMIT 50`);
    if (token !== previewRequestToken) return; // stale response
    previewResult.value = result;
  } catch (err: any) {
    if (token !== previewRequestToken) return;
    previewError.value = err?.message || 'Failed to load preview';
  } finally {
    if (token === previewRequestToken) {
      isPreviewLoading.value = false;
    }
  }
}

/** Put text into the SQL editor at the cursor, or start the query with it. */
function insertAtCursor(text: string) {
  if (!sqlQuery.value) {
    sqlQuery.value = text;
  } else {
    const before = sqlQuery.value.substring(0, cursorPosition.value);
    const after = sqlQuery.value.substring(cursorPosition.value);
    sqlQuery.value = before + text + after;
    cursorPosition.value += text.length;
  }
}

function insertPreviewQuery() {
  if (!previewTablePath.value) return;
  insertAtCursor(String(sql`SELECT * FROM ${previewTablePath.value} LIMIT 50`));
  showPreviewDialog.value = false;
}

async function copyPreviewPath() {
  if (!previewTablePath.value) return;
  await copyToClipboard(String(previewTablePath.value), 'Path copied to clipboard');
}

// ── DDL / Copy Path handlers ──────────────────────────────────────────

/** Shared clipboard helper with textarea fallback for insecure contexts. */
async function copyToClipboard(text: string, successMsg: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      visualStore.setSnackbarMsg({
        function: 'copyFailed',
        text: 'Failed to copy to clipboard',
        ttl: 3000,
        ts: Date.now(),
        type: Type.ERROR,
      });
      return;
    }
  }
  visualStore.setSnackbarMsg({
    function: 'copy',
    text: successMsg,
    ttl: 2000,
    ts: Date.now(),
    type: Type.SUCCESS,
  });
}

/**
 * Serialise an Iceberg Type to its DDL string representation.
 */
function typeToString(t: IcebergType): Sql {
  if (typeof t === 'string') return isKeyword(t) ? keyword(t) : ident(t);
  if (t.type === 'struct') {
    const st = t as StructType;
    const inner = join(
      st.fields.map(
        (f: StructField) =>
          sql`${ident(f.name)}: ${typeToString(f.type)}${f.required ? sql` NOT NULL` : sql``}`,
      ),
    );
    return sql`struct<${inner}>`;
  }
  if (t.type === 'list') {
    const lt = t as ListType;
    return sql`list<${typeToString(lt.element)}>`;
  }
  if (t.type === 'map') {
    const mt = t as MapType;
    return sql`map<${typeToString(mt.key)}, ${typeToString(mt.value)}>`;
  }
  return ident(String(t));
}

type SqlTemplateKind = 'create' | 'insert' | 'delete' | 'drop';
type SqlTemplates = Record<SqlTemplateKind, string>;

/** Resolve the current schema of a table/view metadata document. */
function currentSchema(
  schemas: any[] | undefined,
  schemaId: number | undefined,
): { fields?: StructField[] } | undefined {
  const list = schemas || [];
  return list.find((s) => (s as any)['schema-id'] === (schemaId ?? 0)) || list[0];
}

/**
 * A placeholder literal for an Iceberg type, valid as a DuckDB expression so the
 * generated INSERT runs as-is once the values are edited.
 */
function sampleValueForType(t: IcebergType): Sql {
  const name = typeof t === 'string' ? t : (t as any).type;
  if (name === 'boolean') return sql`false`;
  if (name === 'int' || name === 'long') return sql`0`;
  if (name === 'float' || name === 'double' || name.startsWith('decimal')) return sql`0.0`;
  if (name === 'date') return sql`DATE '1970-01-01'`;
  if (name === 'time') return sql`TIME '00:00:00'`;
  if (name.startsWith('timestamp')) return sql`TIMESTAMP '1970-01-01 00:00:00'`;
  if (name === 'string') return sql`''`;
  if (name === 'uuid') return sql`'00000000-0000-0000-0000-000000000000'`;
  return sql`NULL`;
}

/** INSERT … VALUES skeleton with one placeholder row, typed per column. */
function generateInsertDML(tablePath: Sql, metadata: TableMetadataWritable): Sql {
  const schema = currentSchema(metadata.schemas as any[], metadata['current-schema-id']);
  const fields = schema?.fields || [];
  if (!fields.length) return sql`INSERT INTO ${tablePath} VALUES ();\n`;

  const cols = join(
    fields.map((f: StructField) => sql`  ${ident(f.name)}`),
    sql`,\n`,
  );
  // Each value ends its line with a comma (but the last), then a comment naming the column.
  const values = join(
    fields.map((f: StructField, i: number) => {
      const comma = i < fields.length - 1 ? sql`,` : sql``;
      const about = `${f.name}: ${typeToString(f.type)}${f.required ? ' NOT NULL' : ''}`;
      return sql`  ${sampleValueForType(f.type)}${comma} ${lineComment(about)}`;
    }),
    sql``,
  );

  return sql`INSERT INTO ${tablePath} (\n${cols}\n) VALUES (\n${values});\n`;
}

/** DELETE skeleton with the first column as an editable predicate. */
function generateDeleteDML(tablePath: Sql, metadata: TableMetadataWritable): Sql {
  const schema = currentSchema(metadata.schemas as any[], metadata['current-schema-id']);
  const first = schema?.fields?.[0];
  const predicate = first
    ? sql`${ident(first.name)} = ${sampleValueForType(first.type)}`
    : sql`true`;
  const lines = [
    sql`-- Review the predicate before running: without it every row is deleted.`,
    sql`DELETE FROM ${tablePath}`,
    sql`WHERE ${predicate};`,
  ];
  return sql`${join(lines, sql`\n`)}\n`;
}

function generateDropDDL(path: Sql, kind: 'table' | 'view'): Sql {
  const objectKind = kind === 'view' ? sql`VIEW` : sql`TABLE`;
  return sql`-- Dropping is irreversible.\nDROP ${objectKind} ${path};\n`;
}

function generateTableDDL(tablePath: Sql, metadata: TableMetadataWritable): Sql {
  const lines: Sql[] = [];
  const schemaId = metadata['current-schema-id'] ?? 0;
  const schemas = metadata.schemas || [];
  const schema = schemas.find((s) => (s as any)['schema-id'] === schemaId) || schemas[0];

  lines.push(sql`CREATE TABLE ${tablePath} (`);
  if (schema?.fields?.length) {
    const cols = schema.fields.map((f: StructField) => {
      const notNull = f.required ? sql` NOT NULL` : sql``;
      const comment = f.doc ? sql` COMMENT ${literal(f.doc)}` : sql``;
      return sql`  ${ident(f.name)} ${typeToString(f.type)}${notNull}${comment}`;
    });
    lines.push(join(cols, sql`,\n`));
  }
  lines.push(sql`)`);

  // Partition spec
  const specId = metadata['default-spec-id'] ?? 0;
  const partSpecs = metadata['partition-specs'] || [];
  const partSpec = partSpecs.find((s) => (s as any)['spec-id'] === specId) || partSpecs[0];
  if (partSpec?.fields?.length) {
    const sourceNames: Record<number, string> = schema?.fields
      ? Object.fromEntries(schema.fields.map((f: StructField) => [f.id, f.name]))
      : {};
    const parts = partSpec.fields.map((pf: PartitionField) => {
      const col = ident(sourceNames[pf['source-id']] || `col_${pf['source-id']}`);
      return pf.transform === 'identity' ? col : sql`${keyword(pf.transform)}(${col})`;
    });
    lines.push(sql`PARTITIONED BY (${join(parts)})`);
  }

  // Sort order
  const sortId = metadata['default-sort-order-id'] ?? 0;
  const sortOrders = metadata['sort-orders'] || [];
  const sortOrder = sortOrders.find((s) => (s as any)['order-id'] === sortId) || sortOrders[0];
  if (sortOrder?.fields?.length) {
    const sourceNames: Record<number, string> = schema?.fields
      ? Object.fromEntries(schema.fields.map((f: StructField) => [f.id, f.name]))
      : {};
    const sorts = sortOrder.fields.map((sf: SortField) => {
      const col = ident(sourceNames[sf['source-id']] || `col_${sf['source-id']}`);
      const expr = sf.transform === 'identity' ? col : sql`${keyword(sf.transform)}(${col})`;
      const nullOrder = sf['null-order'] === 'nulls-first' ? sql`nulls-first` : sql`nulls-last`;
      return sql`${expr} ${keyword(sf.direction)} ${nullOrder}`;
    });
    lines.push(sql`SORTED BY (${join(sorts)})`);
  }

  // No LOCATION: the catalog owns the table location, and DuckDB/Iceberg writes
  // through the REST catalog reject a client-supplied one.

  // Properties
  if (metadata.properties && Object.keys(metadata.properties).length) {
    const props = Object.entries(metadata.properties).map(
      ([k, v]) => sql`  ${literal(k)} = ${literal(String(v))}`,
    );
    lines.push(sql`TBLPROPERTIES (\n${join(props, sql`,\n`)}\n)`);
  }

  return sql`${join(lines, sql`\n`)}\n`;
}

/** CREATE VIEW with the view's stored SQL as its body, shown as text. */
function generateViewDDL(viewPath: Sql, metadata: ViewMetadataWritable): string {
  const lines: Sql[] = [];
  const versionId = metadata['current-version-id'];
  const version: ViewVersion | undefined =
    metadata.versions.find((v) => v['version-id'] === versionId) || metadata.versions[0];

  // Schema
  const schemaId = version?.['schema-id'] ?? 0;
  const schemas = metadata.schemas || [];
  const schema = schemas.find((s) => (s as any)['schema-id'] === schemaId) || schemas[0];

  // Standard CREATE VIEW: only column names in the parenthesised list
  if (schema?.fields?.length) {
    const colNames = schema.fields.map((f: StructField) => sql`  ${ident(f.name)}`);
    lines.push(sql`CREATE VIEW ${viewPath} (`);
    lines.push(join(colNames, sql`,\n`));
    lines.push(sql`) AS`);
  } else {
    lines.push(sql`CREATE VIEW ${viewPath} AS`);
  }

  // SQL representation
  const sqlRep: SqlViewRepresentation | undefined = version?.representations?.find(
    (r): r is SqlViewRepresentation => r.type === 'sql',
  );
  const body = sqlRep?.sql || '-- (no SQL representation available)';
  let ddl = `${join(lines, sql`\n`)}\n${body}\n`;

  // Properties as comments
  if (metadata.properties && Object.keys(metadata.properties).length) {
    const comments = Object.entries(metadata.properties).map(([k, v]) =>
      lineComment(`  ${k} = ${v}`),
    );
    ddl += `\n-- View properties:\n${comments.join('')}`;
  }

  return ddl;
}

async function handleShowDDL(item: {
  type: string;
  warehouseId: string;
  warehouseName: string;
  namespaceId: string;
  name: string;
}) {
  const tablePath = buildTablePath(item);
  const token = ++ddlRequestToken;
  ddlTitle.value = `${item.name} (${item.type})`;
  ddlStatements.value = { create: '', insert: '', delete: '', drop: '' };
  ddlTab.value = 'create';
  ddlError.value = null;
  isDDLLoading.value = true;
  showDDLDialog.value = true;

  try {
    if (item.type === 'view') {
      const result = await functions.loadView(item.warehouseId, item.namespaceId, item.name, false);
      if (token !== ddlRequestToken) return;
      // Views have no rows of their own — only CREATE and DROP apply.
      ddlStatements.value = {
        create: generateViewDDL(tablePath, result.metadata),
        insert: '',
        delete: '',
        drop: String(generateDropDDL(tablePath, 'view')),
      };
    } else {
      const result = await functions.loadTable(
        item.warehouseId,
        item.namespaceId,
        item.name,
        false,
      );
      if (token !== ddlRequestToken) return;
      ddlStatements.value = {
        create: String(generateTableDDL(tablePath, result.metadata)),
        insert: String(generateInsertDML(tablePath, result.metadata)),
        delete: String(generateDeleteDML(tablePath, result.metadata)),
        drop: String(generateDropDDL(tablePath, 'table')),
      };
    }
  } catch (err: any) {
    if (token !== ddlRequestToken) return;
    ddlError.value = err?.message || 'Failed to load metadata';
  } finally {
    if (token === ddlRequestToken) {
      isDDLLoading.value = false;
    }
  }
}

/** A SELECT over every column, dropped at the cursor; `*` if the schema did not load. */
function handleInsertSelect(item: {
  type: string;
  warehouseId: string;
  warehouseName: string;
  namespaceId: string;
  name: string;
  columns: string[];
}) {
  if (!item.warehouseName || !item.namespaceId) return;
  const cols = item.columns.length
    ? join(
        item.columns.map((c) => sql`  ${ident(c)}`),
        sql`,\n`,
      )
    : sql`  *`;
  insertAtCursor(String(sql`SELECT\n${cols}\nFROM ${buildTablePath(item)}\nLIMIT 100;`));
}

async function handleCopyPath(item: {
  type: string;
  warehouseId: string;
  warehouseName: string;
  namespaceId: string;
  name: string;
}) {
  const tablePath = buildTablePath(item);
  await copyToClipboard(String(tablePath), 'Path copied to clipboard');
}

async function copyDDLToClipboard() {
  if (!ddlContent.value) return;
  await copyToClipboard(ddlContent.value, 'SQL copied to clipboard');
}

/** Drop the active statement into the SQL editor at the cursor. */
function insertDDLIntoEditor() {
  const sql = ddlContent.value;
  if (!sql) return;
  insertAtCursor(sql);
  showDDLDialog.value = false;
}

async function handleAutoAttachWarehouse(wh: {
  warehouseId: string;
  warehouseName: string;
  catalogUrl: string;
}) {
  // Skip if already attached (live engine) or already persisted (being restored)
  if (sqlEngine.attachedCatalogs.value.some((c) => c.catalogName === wh.warehouseName)) return;
  if (sqlEngine.store.attachedCatalogs[wh.warehouseName]) return;

  try {
    // The tree already skips these; this covers any other caller. With STS off the
    // ATTACH has nothing to authenticate with, and the download error it produces
    // would be reported as a bucket CORS problem.
    const warehouse = await functions.getWarehouse(wh.warehouseId, false);
    if (stsDisabled(warehouse?.['storage-profile'] as Record<string, any>)) {
      console.info('[SQL] Not attaching', wh.warehouseName, '— vended credentials (STS) are off');
      return;
    }

    const token = appConfig.enabledAuthentication ? userStore.user?.access_token || '' : '';
    const projectId = visualStore.projectSelected['project-id'] || undefined;
    await sqlEngine.attachCatalog({
      catalogName: wh.warehouseName,
      restUri: wh.catalogUrl,
      accessToken: token,
      projectId,
    });
    // Clear completion caches so autocomplete picks up new catalog
    sqlEngine.clearCompletionCache();
  } catch (e) {
    console.warn('[SQL] Auto-attach failed for', wh.warehouseName, e);
    // Non-fatal — user can still manually attach via dialog
  }
}

/**
 * Run the statement holding the cursor. Between statements, the one before
 * the cursor counts, as in other SQL editors; before the first, the first.
 */
function runStatementAtCursor() {
  const cursor = sqlEditorRef.value?.getCursorPosition?.() ?? 0;
  const statement = statementAt(userSql(sqlQuery.value), cursor);
  if (!statement) return;
  executeQuery({ text: sqlQuery.value.slice(statement.from, statement.to), from: statement.from });
}

function updateCursorPosition() {
  if (sqlEditorRef.value && typeof sqlEditorRef.value.getCursorPosition === 'function') {
    cursorPosition.value = sqlEditorRef.value.getCursorPosition();
    hasSelection.value = !!(sqlEditorRef.value.getSelectedText?.() ?? '').length;
  }
}

async function handleInstallExtension() {
  if (!extensionName.value.trim()) return;
  isInstallingExt.value = true;
  try {
    await sqlEngine.installExtension(extensionName.value.trim());
    extensionName.value = '';
    showExtensionDialog.value = false;
  } catch (e) {
    sqlEngine.error.value = e instanceof Error ? e.message : String(e);
  } finally {
    isInstallingExt.value = false;
  }
}

function handleRemoveExtension(name: string) {
  sqlEngine.removeExtension(name);
}

async function handleReset() {
  showResetDialog.value = false;
  await sqlEngine.resetDatabase();
  sqlQuery.value = '';
}

function loadFromHistory(sql: string) {
  sqlQuery.value = sql;
}

async function copySQL() {
  if (!sqlQuery.value.trim()) return;
  try {
    await navigator.clipboard.writeText(sqlQuery.value);
  } catch {
    // Fallback for insecure contexts
    const ta = document.createElement('textarea');
    ta.value = sqlQuery.value;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  visualStore.setSnackbarMsg({
    function: 'copySQL',
    text: 'SQL copied to clipboard',
    ttl: 2000,
    ts: Date.now(),
    type: Type.SUCCESS,
  });
}

function dropResults() {
  queryResults.value = [];
  activeResultTab.value = 0;
  columnDocs.value = {};
  showColumnDocs.value = false;
  sqlEngine.lastResult.value = null;
  sqlEngine.error.value = null;
}

function formatSQL() {
  sqlEditorRef.value?.formatContent();
}

function downloadCSV() {
  csvDownload.downloadCSV(activeResult.value, { baseFilename: 'sql_results' });
}

function formatCell(value: any): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

// ── Virtual table data ────────────────────────────────────────────────

/** Column headers for v-data-table-virtual */
const resultHeaders = computed(() => {
  const result = activeResult.value;
  if (!result) return [];
  return result.columns.map((col) => ({
    title: col,
    key: col,
    sortable: false,
  }));
});

// ── Column descriptions (Iceberg field docs) ──────────────────────────

const showColumnDocs = ref(false);
const columnDocs = ref<Record<string, string>>({});
const docsLoading = ref(false);
/** Warehouse name → id, resolved once: SQL names catalogs, the API needs ids. */
let warehouseIdsByName: Record<string, string> | null = null;

/** The statement behind the active result tab, falling back to the whole script. */
const activeStatementSql = computed(() => {
  const entry = queryResults.value[activeResultTab.value];
  if (!entry || entry.from === entry.to) return lastExecutedSql.value;
  return lastExecutedSql.value.slice(entry.from, entry.to);
});

/**
 * Three-part table references in a statement — `FROM "cat"."ns"."tbl"` and its
 * JOIN and unquoted forms. Only fully qualified names are of interest: a doc
 * lives in the catalog, so a name that does not address one has nothing to
 * look up.
 */
function extractTableRefs(sql: string): { catalog: string; namespace: string; table: string }[] {
  const refs: { catalog: string; namespace: string; table: string }[] = [];
  const clause =
    /\b(?:from|join)\s+((?:"(?:[^"]|"")+"|[A-Za-z_][\w$]*)(?:\s*\.\s*(?:"(?:[^"]|"")+"|[A-Za-z_][\w$]*)){2})/gi;
  for (const match of sql.matchAll(clause)) {
    // A quote inside a quoted name is written twice (`"a""b"` is `a"b`).
    const parts = [...match[1].matchAll(/"((?:[^"]|"")+)"|([A-Za-z_][\w$]*)/g)].map((p) =>
      p[1] !== undefined ? p[1].replace(/""/g, '"') : p[2],
    );
    if (parts.length === 3) {
      refs.push({ catalog: parts[0], namespace: parts[1], table: parts[2] });
    }
  }
  return refs;
}

/** Field docs for every table the active statement reads, keyed by column name. */
async function resolveColumnDocs(): Promise<Record<string, string>> {
  const refs = extractTableRefs(activeStatementSql.value);
  if (refs.length === 0) return {};

  if (!warehouseIdsByName) {
    const response = await functions.listWarehouses(false);
    warehouseIdsByName = Object.fromEntries(
      (response?.warehouses ?? []).map((wh: any) => [wh.name, wh.id]),
    );
  }

  const docs: Record<string, string> = {};
  for (const ref of refs) {
    const warehouseId = warehouseIdsByName?.[ref.catalog];
    if (!warehouseId) continue;
    try {
      const result: any = await functions.loadTable(warehouseId, ref.namespace, ref.table, false);
      const schemas = result?.metadata?.schemas ?? [];
      const schema =
        schemas.find((sc: any) => sc['schema-id'] === result?.metadata?.['current-schema-id']) ??
        schemas[schemas.length - 1];
      for (const field of schema?.fields ?? []) {
        // First table wins: a column name repeated across joined tables is
        // ambiguous, and guessing which doc applies is worse than showing none.
        if (field?.doc && !(field.name in docs)) docs[field.name] = field.doc;
      }
    } catch {
      /* a table we cannot load simply contributes no docs */
    }
  }
  return docs;
}

/**
 * Docs are fetched on demand rather than with every result: they cost one
 * `loadTable` per referenced table, and most queries are run without ever
 * asking for them.
 */
async function toggleColumnDocs() {
  if (showColumnDocs.value) {
    showColumnDocs.value = false;
    return;
  }
  // The result the docs are being fetched for. Switching tabs, running a new
  // query or dropping the results all replace it, and docs resolved for a result
  // nobody is looking at any more would label the wrong columns.
  const requestedFor = activeResult.value;
  docsLoading.value = true;
  try {
    const docs = await resolveColumnDocs();
    if (activeResult.value !== requestedFor) return;
    columnDocs.value = docs;
    // Always switched on, even when nothing resolved: each column then says so
    // under its name, which answers "does this field have a doc?" directly.
    showColumnDocs.value = true;
  } catch (error) {
    // Only the catalog lookups behind the docs failed — the result itself is
    // fine and stays on screen, so this is a notification, not an error state.
    functions.handleError(error, 'SqlExplorer.toggleColumnDocs', true);
  } finally {
    docsLoading.value = false;
  }
}

/** Row items as objects keyed by column name (lazy — only built once per result) */
const resultItems = computed(() => {
  const result = activeResult.value;
  if (!result) return [];
  const cols = result.columns;
  return result.rows.map((row) => {
    const obj: Record<string, string> = {};
    for (let i = 0; i < cols.length; i++) {
      obj[cols[i]] = formatCell(row[i]);
    }
    return obj;
  });
});

// ── Resize handlers ───────────────────────────────────────────────────

function startSidebarResize(e: MouseEvent) {
  isResizing.value = true;
  const startX = e.clientX;
  const startW = sidebarWidth.value;

  const onMove = (ev: MouseEvent) => {
    sidebarWidth.value = Math.max(200, Math.min(500, startW + ev.clientX - startX));
  };
  const onUp = () => {
    isResizing.value = false;
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  };
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
}

function startEditorResize(e: MouseEvent) {
  isResizingEditor.value = true;
  const startY = e.clientY;
  const startH = editorHeight.value;

  const onMove = (ev: MouseEvent) => {
    const deltaVh = ((ev.clientY - startY) / window.innerHeight) * 100;
    editorHeight.value = Math.max(10, Math.min(60, startH + deltaVh));
  };
  const onUp = () => {
    isResizingEditor.value = false;
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  };
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
  document.body.style.cursor = 'row-resize';
  document.body.style.userSelect = 'none';
}

function startTableResize(e: MouseEvent) {
  isResizingTable.value = true;
  const startY = e.clientY;
  const startH = tableHeight.value;

  const onMove = (ev: MouseEvent) => {
    tableHeight.value = Math.max(150, Math.min(800, startH + ev.clientY - startY));
  };
  const onUp = () => {
    isResizingTable.value = false;
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  };
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
  document.body.style.cursor = 'row-resize';
  document.body.style.userSelect = 'none';
}

// ── Lifecycle ─────────────────────────────────────────────────────────

onMounted(async () => {
  // Initialize the SQL page's tabs
  visualStore.initializeSqlTabs(SQL_TAB_KEY);

  // Load the active tab content
  const activeTab = visualStore.getActiveSqlTab(SQL_TAB_KEY);
  if (activeTab) {
    sqlQuery.value = activeTab.content;
    activeTabIndex.value = currentSqlTabs.value.findIndex((t) => t.id === activeTab.id);
  }

  // Poll memory usage every 5 seconds
  refreshMemory();
  memoryPollTimer = setInterval(refreshMemory, 5000);

  // Always initialise the engine on mount — this restores persisted
  // catalogs + extensions so the user doesn't have to re-attach manually.
  try {
    await sqlEngine.initialize();
  } catch {
    // Error captured in sqlEngine.error
  }
});

onBeforeUnmount(() => {
  clearTimeout(fileMessageTimer);
  if (memoryPollTimer) {
    clearInterval(memoryPollTimer);
    memoryPollTimer = null;
  }
});
</script>

<style scoped>
/* Remote is not available yet: looks disabled, keeps its hover for the tooltip. */
.sql-run-on__soon {
  opacity: 0.45;
  cursor: not-allowed;
}
.sql-run-on__soon :deep(.v-btn__overlay) {
  display: none;
}
/* Editor chrome: one quiet row of tabs, one of actions, the editor, a status line. */
/* Sidebar fold: width animates to zero over the fixed-width contents. */
.sql-fold {
  display: flex;
  flex: 0 0 auto;
  height: 100%;
  overflow: hidden;
  transition: width 0.2s ease;
}
.sql-fold--dragging {
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .sql-fold {
    transition: none;
  }
}
.sql-tabs-row {
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  margin-bottom: 6px;
}
.sql-query-tabs :deep(.v-tab) {
  letter-spacing: normal;
  min-width: 0;
}
/* Drag to reorder: the dragged tab fades, a bar marks where it would land. */
.sql-tab--dragging {
  opacity: 0.5;
}
.sql-tab--drop-before {
  box-shadow: inset 2px 0 0 rgb(var(--v-theme-primary));
}
.sql-tab--drop-after {
  box-shadow: inset -2px 0 0 rgb(var(--v-theme-primary));
}
.sql-tab-close,
.sql-tab-pin,
.sql-tab-menu {
  opacity: 0.7;
  border-radius: 4px;
  padding: 2px;
  box-sizing: content-box;
}
.sql-tab-close:hover,
.sql-tab-pin:hover,
.sql-tab-menu:hover {
  opacity: 1;
  background: rgba(var(--v-theme-on-surface), 0.08);
}
.sql-editor-toolbar {
  padding: 2px 0 6px;
  /* Labels drop by the toolbar's own width (the tree beside it folds), icons stay. */
  container-type: inline-size;
}
.sql-run-on,
.sql-editor-toolbar > .v-btn:last-child,
.sql-editor-toolbar > :last-child {
  flex-shrink: 0;
}
@container (max-width: 860px) {
  .sql-tb-label:not(.sql-tb-label--run-on) {
    display: none;
  }
  .sql-editor-toolbar :deep(.v-btn:has(.sql-tb-label:not(.sql-tb-label--run-on)) .v-btn__prepend) {
    margin-inline: 0;
  }
}
@container (max-width: 480px) {
  .sql-tb-label--run-on {
    display: none;
  }
  .sql-run-on :deep(.v-btn__prepend) {
    margin-inline: 0;
  }
}
.sql-run-on {
  height: 32px;
  border-color: rgba(var(--v-theme-on-surface), 0.16);
}
.sql-status-bar {
  padding: 4px 6px 0;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-variant-numeric: tabular-nums;
}
.sql-file-message {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: rgb(var(--v-theme-warning));
}
.sql-kbd {
  display: inline-block;
  padding: 0 5px;
  border-radius: 4px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.16);
  background: rgba(var(--v-theme-on-surface), 0.04);
  font-family: inherit;
  font-size: 0.75em;
  line-height: 1.6;
  color: inherit;
  opacity: 0.85;
}
/* Column description under the header name. Bounded and wrapping, so a long
   doc cannot push the rows out of a results pane the user is resizing. */
.column-head {
  min-width: 0;
}

.column-doc {
  font-size: 0.6875rem;
  line-height: 1.3;
  font-weight: 400;
  opacity: 0.7;
  white-space: normal;
  max-width: 240px;
  margin-top: 2px;
}

/* Quieter still than a real doc: absence should not compete with content */
.column-doc--empty {
  opacity: 0.4;
  font-style: italic;
}

.font-monospace {
  font-family: 'Courier New', Courier, monospace;
}

/* Skeleton editor effect while DuckDB initialises */
.sql-skeleton-editor {
  background: rgba(var(--v-theme-on-surface), 0.04);
  border-radius: 4px;
}
</style>
