<template>
  <div class="app-shell" :data-theme="theme">
    <aside class="sidebar">
      <div class="brand-card">
        <p class="eyebrow">GUI Database Tool</p>
        <h1>数据库实验台</h1>
        <p class="subcopy">一边连接 MySQL / Redis，一边看结构、改数据、让 Agent 帮你解释和起草 SQL。</p>
      </div>

      <div class="control-card">
        <div class="control-row">
          <span>主题</span>
          <button class="ghost compact" @click="toggleTheme">{{ theme === 'dark' ? '浅色' : '深色' }}</button>
        </div>
        <div class="control-row">
          <span>Agent</span>
          <strong :class="agentHealth.success ? 'ok' : 'muted'">{{ agentHealth.success ? '在线' : '离线' }}</strong>
        </div>
      </div>

      <nav class="nav-card">
        <button
          v-for="item in sections"
          :key="item.key"
          :class="['nav-button', { active: activeSection === item.key }]"
          @click="activeSection = item.key"
        >
          <span class="nav-title">{{ item.label }}</span>
          <small>{{ item.note }}</small>
        </button>
      </nav>

      <div class="status-card">
        <div class="status-line">
          <span>MySQL</span>
          <strong :class="mysqlState.connected ? 'ok' : 'muted'">
            {{ mysqlState.connected ? mysqlState.config?.database || '已连接' : '未连接' }}
          </strong>
        </div>
        <div class="status-line">
          <span>Redis</span>
          <strong :class="redisState.connected ? 'ok' : 'muted'">
            {{ redisState.connected ? `db ${redisState.config?.db ?? 0}` : '未连接' }}
          </strong>
        </div>
      </div>
    </aside>

    <main class="workspace">
      <section class="topbar">
        <div>
          <p class="eyebrow">Workspace</p>
          <h2>{{ currentSectionTitle }}</h2>
        </div>
        <div class="topbar-chip">{{ currentSectionHint }}</div>
      </section>

      <section v-if="activeSection === 'connections'" class="page">
        <div class="feature-grid">
          <article class="panel accent-panel">
            <div class="panel-head">
              <div>
                <h3>连接 MySQL</h3>
                <p>如果目标库不存在，后端会先尝试自动建库，再正式连接。</p>
              </div>
              <button class="ghost compact" @click="refreshMysqlStatus">刷新状态</button>
            </div>

            <form class="form-grid" @submit.prevent="connectMysql">
              <label>
                <span>Host</span>
                <input v-model="mysqlForm.host" placeholder="127.0.0.1" />
              </label>
              <label>
                <span>Port</span>
                <input v-model.number="mysqlForm.port" type="number" placeholder="3306" />
              </label>
              <label>
                <span>User</span>
                <input v-model="mysqlForm.user" placeholder="root" />
              </label>
              <label>
                <span>Password</span>
                <input v-model="mysqlForm.password" type="password" placeholder="password" />
              </label>
              <label class="full">
                <span>Database</span>
                <input v-model="mysqlForm.database" placeholder="demo_db" />
              </label>
              <div class="actions full">
                <button :disabled="mysqlBusy">{{ mysqlBusy ? '连接中...' : '连接 MySQL' }}</button>
                <button type="button" class="ghost" @click="disconnectMysql">断开</button>
              </div>
            </form>
          </article>

          <article class="panel warm-panel">
            <div class="panel-head">
              <div>
                <h3>连接 Redis</h3>
                <p>保留最常见的 key / value 操作，适合做简单实验。</p>
              </div>
              <button class="ghost compact" @click="refreshRedisStatus">刷新状态</button>
            </div>

            <form class="form-grid" @submit.prevent="connectRedis">
              <label>
                <span>Host</span>
                <input v-model="redisForm.host" placeholder="127.0.0.1" />
              </label>
              <label>
                <span>Port</span>
                <input v-model.number="redisForm.port" type="number" placeholder="6379" />
              </label>
              <label>
                <span>Password</span>
                <input v-model="redisForm.password" type="password" placeholder="可留空" />
              </label>
              <label>
                <span>DB</span>
                <input v-model.number="redisForm.db" type="number" min="0" placeholder="0" />
              </label>
              <div class="actions full">
                <button :disabled="redisBusy">{{ redisBusy ? '连接中...' : '连接 Redis' }}</button>
                <button type="button" class="ghost" @click="disconnectRedis">断开</button>
              </div>
            </form>
          </article>
        </div>
      </section>

      <section v-if="activeSection === 'mysql'" class="page">
        <div class="mysql-layout">
          <aside class="panel table-panel">
            <div class="panel-head">
              <div>
                <h3>表列表</h3>
                <p>{{ mysqlTables.length }} 张表</p>
              </div>
              <button class="ghost compact" @click="loadMysqlTables" :disabled="!mysqlState.connected">刷新</button>
            </div>

            <div v-if="!mysqlState.connected" class="empty-state">先在连接页连接 MySQL。</div>
            <div v-else-if="mysqlTables.length === 0" class="empty-state">当前数据库还没有表。</div>
            <button
              v-for="table in mysqlTables"
              v-else
              :key="table"
              :class="['table-chip', { active: selectedTable === table }]"
              @click="selectTable(table)"
            >
              {{ table }}
            </button>
          </aside>

          <div class="content-stack">
            <article class="panel">
              <div class="panel-head">
                <div>
                  <h3>表结构</h3>
                  <p>{{ selectedTable ? `当前表：${selectedTable}` : '选择表后显示字段信息' }}</p>
                </div>
              </div>

              <div v-if="!selectedTable" class="empty-state">选择一张表后再查看结构。</div>
              <table v-else-if="schemaColumns.length" class="info-table">
                <thead>
                  <tr>
                    <th>字段</th>
                    <th>类型</th>
                    <th>主键</th>
                    <th>可空</th>
                    <th>默认值</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="column in schemaColumns" :key="column.name">
                    <td>{{ column.name }}</td>
                    <td>{{ column.type }}</td>
                    <td>{{ column.primaryKey ? '是' : '否' }}</td>
                    <td>{{ column.nullable ? '是' : '否' }}</td>
                    <td>{{ formatCell(column.defaultValue) }}</td>
                  </tr>
                </tbody>
              </table>
              <div v-else class="empty-state">没有字段信息。</div>
            </article>

            <article class="panel">
              <div class="panel-head">
                <div>
                  <h3>数据浏览</h3>
                  <p>筛选、排序、分页都在这里。</p>
                </div>
                <button class="ghost compact" @click="loadTableRows" :disabled="!selectedTable">刷新数据</button>
              </div>

              <div class="toolbar">
                <label>
                  <span>筛选字段</span>
                  <select v-model="query.filterColumn">
                    <option value="">全部</option>
                    <option v-for="column in schemaColumns" :key="column.name" :value="column.name">{{ column.name }}</option>
                  </select>
                </label>
                <label>
                  <span>筛选值</span>
                  <input v-model="query.filterValue" placeholder="包含匹配" />
                </label>
                <label>
                  <span>每页</span>
                  <select v-model.number="query.pageSize">
                    <option :value="10">10</option>
                    <option :value="20">20</option>
                    <option :value="50">50</option>
                  </select>
                </label>
                <div class="actions">
                  <button @click="applyFilter" :disabled="!selectedTable">查询</button>
                  <button class="ghost" @click="resetFilter" :disabled="!selectedTable">重置</button>
                </div>
              </div>

              <div v-if="!selectedTable" class="empty-state">选择表后显示数据。</div>
              <div v-else-if="tableLoading" class="empty-state">加载中...</div>
              <div v-else-if="tableRows.length === 0" class="empty-state">当前条件下没有数据。</div>
              <div v-else class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th v-for="column in schemaColumns" :key="column.name">
                        <button class="sort-button" @click="toggleSort(column.name)">
                          {{ column.name }}
                          <span v-if="query.sortBy === column.name">{{ query.sortOrder === 'asc' ? '↑' : '↓' }}</span>
                        </button>
                      </th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(row, index) in tableRows" :key="rowKey(row, index)">
                      <td v-for="column in schemaColumns" :key="column.name">{{ formatCell(row[column.name]) }}</td>
                      <td>
                        <div class="inline-actions">
                          <button class="ghost compact" @click="openEditRow(row)">编辑</button>
                          <button class="danger compact" @click="deleteRow(row)">删除</button>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div class="footer-bar">
                <button class="ghost compact" @click="changePage(-1)" :disabled="query.page <= 1">上一页</button>
                <span>第 {{ query.page }} / {{ totalPagesLabel }} 页，共 {{ totalRows }} 条</span>
                <button class="ghost compact" @click="changePage(1)" :disabled="query.page >= totalPagesSafe">下一页</button>
              </div>
            </article>

            <div class="duo-grid">
              <article class="panel">
                <div class="panel-head">
                  <div>
                    <h3>{{ editMode ? '编辑行' : '新增行' }}</h3>
                    <p>只显示当前表字段。</p>
                  </div>
                  <button class="ghost compact" @click="startCreate" :disabled="!selectedTable">切到新增</button>
                </div>

                <div v-if="!selectedTable" class="empty-state">选择表后可编辑数据。</div>
                <form v-else class="form-grid" @submit.prevent="submitRow">
                  <label v-for="column in editableColumns" :key="column.name">
                    <span>
                      {{ column.name }}
                      <em v-if="column.primaryKey">PK</em>
                    </span>
                    <input
                      v-model="rowForm[column.name]"
                      :disabled="editMode && primaryKeyColumns.some((item) => item.name === column.name)"
                      :placeholder="column.type"
                    />
                  </label>
                  <div class="actions full">
                    <button :disabled="rowSubmitting || !selectedTable">
                      {{ rowSubmitting ? '提交中...' : editMode ? '保存修改' : '新增一行' }}
                    </button>
                    <button type="button" class="ghost" @click="clearRowForm">清空</button>
                  </div>
                </form>
              </article>

              <article class="panel sql-panel">
                <div class="panel-head">
                  <div>
                    <h3>SQL 预览</h3>
                    <p>最近一次操作对应的示意 SQL。</p>
                  </div>
                </div>
                <pre>{{ mysqlSqlPreview || '执行查询、新增、编辑或删除后，会在这里显示 SQL。' }}</pre>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section v-if="activeSection === 'redis'" class="page">
        <div class="feature-grid">
          <article class="panel">
            <div class="panel-head">
              <div>
                <h3>命令操作</h3>
                <p>适合熟悉 PING、SET、GET、TTL、INCR。</p>
              </div>
            </div>

            <div class="command-grid">
              <button @click="pingRedis" :disabled="!redisState.connected">PING</button>
              <button class="ghost" @click="runIncr" :disabled="!redisState.connected">INCR</button>
            </div>

            <form class="form-grid" @submit.prevent="runSet">
              <label>
                <span>SET Key</span>
                <input v-model="redisOps.setKey" placeholder="demo:key" />
              </label>
              <label>
                <span>Value</span>
                <input v-model="redisOps.setValue" placeholder="hello" />
              </label>
              <label>
                <span>TTL</span>
                <input v-model.number="redisOps.setTtl" type="number" min="1" placeholder="可留空" />
              </label>
              <div class="actions full">
                <button :disabled="!redisState.connected">SET</button>
              </div>
            </form>

            <form class="form-grid" @submit.prevent="runGet">
              <label>
                <span>GET Key</span>
                <input v-model="redisOps.getKey" placeholder="demo:key" />
              </label>
              <div class="actions full">
                <button :disabled="!redisState.connected">GET</button>
                <button type="button" class="ghost" @click="runTtl" :disabled="!redisState.connected">TTL</button>
              </div>
            </form>

            <form class="form-grid" @submit.prevent="runIncr">
              <label class="full">
                <span>INCR Key</span>
                <input v-model="redisOps.incrKey" placeholder="counter:visits" />
              </label>
              <div class="actions full">
                <button :disabled="!redisState.connected">执行 INCR</button>
              </div>
            </form>
          </article>

          <article class="panel sql-panel">
            <div class="panel-head">
              <div>
                <h3>结果和命令预览</h3>
                <p>看最近一次 Redis 返回和对应命令。</p>
              </div>
            </div>
            <div class="result-card">
              <strong>{{ redisResult.title || '暂无结果' }}</strong>
              <p>{{ redisResult.message || '连接后执行命令。' }}</p>
              <pre>{{ redisResult.payload || '{}' }}</pre>
            </div>
            <pre class="redis-preview">{{ redisSqlPreview || '执行命令后会显示对应 Redis 指令。' }}</pre>
          </article>
        </div>
      </section>

      <section v-if="activeSection === 'agent'" class="page">
        <div class="feature-grid">
          <article class="panel accent-panel">
            <div class="panel-head">
              <div>
                <h3>Agent 提问</h3>
                <p>只做解释、建议和 SQL 草稿，不自动执行写操作。</p>
              </div>
              <button class="ghost compact" @click="refreshAgentHealth">检查服务</button>
            </div>

            <form class="form-grid" @submit.prevent="runAgent">
              <label class="full">
                <span>能力</span>
                <select v-model="agentForm.mode">
                  <option value="explain_schema">explain_schema</option>
                  <option value="draft_sql">draft_sql</option>
                  <option value="debug_query">debug_query</option>
                </select>
              </label>
              <label class="full">
                <span>问题</span>
                <textarea v-model="agentForm.question" rows="7" placeholder="比如：帮我解释 users 表里每个字段的作用"></textarea>
              </label>
              <div class="actions full">
                <button :disabled="agentBusy">{{ agentBusy ? '处理中...' : '运行 Agent' }}</button>
              </div>
            </form>
          </article>

          <article class="panel sql-panel">
            <div class="panel-head">
              <div>
                <h3>Agent 返回</h3>
                <p>会自动带上当前数据库、当前表和表结构上下文。</p>
              </div>
            </div>
            <div class="result-card">
              <strong>{{ agentAnswer.title || '暂无结果' }}</strong>
              <p>{{ agentAnswer.message || '提交问题后，这里显示返回内容。' }}</p>
              <div class="markdown-body" v-html="agentAnswerHtml"></div>
            </div>
          </article>
        </div>
      </section>
    </main>

    <transition name="toast">
      <div v-if="toast.message" :class="['toast', toast.type]">{{ toast.message }}</div>
    </transition>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import axios from 'axios';

const THEME_KEY = 'gui-db-theme';

const sections = [
  { key: 'connections', label: '连接', note: 'MySQL / Redis' },
  { key: 'mysql', label: 'MySQL', note: '表结构与 CRUD' },
  { key: 'redis', label: 'Redis', note: '基础命令' },
  { key: 'agent', label: 'Agent', note: '解释 / SQL / 排错' },
];

const activeSection = ref('connections');
const theme = ref('light');
const mysqlBusy = ref(false);
const redisBusy = ref(false);
const agentBusy = ref(false);
const tableLoading = ref(false);
const rowSubmitting = ref(false);
const mysqlTables = ref([]);
const selectedTable = ref('');
const schemaColumns = ref([]);
const tableRows = ref([]);
const totalRows = ref(0);
const mysqlSqlPreview = ref('');
const redisSqlPreview = ref('');
const editMode = ref(false);
const editingPrimaryKey = ref({});

const mysqlForm = reactive({
  host: '127.0.0.1',
  port: 3306,
  user: 'root',
  password: '',
  database: '',
});

const redisForm = reactive({
  host: '127.0.0.1',
  port: 6379,
  password: '',
  db: 0,
});

const mysqlState = reactive({
  connected: false,
  config: null,
});

const redisState = reactive({
  connected: false,
  config: null,
});

const agentHealth = reactive({
  success: false,
  message: '未检查',
});

const query = reactive({
  page: 1,
  pageSize: 10,
  sortBy: '',
  sortOrder: 'asc',
  filterColumn: '',
  filterValue: '',
});

const rowForm = reactive({});

const redisOps = reactive({
  setKey: '',
  setValue: '',
  setTtl: null,
  getKey: '',
  incrKey: 'counter:visits',
});

const redisResult = reactive({
  title: '',
  message: '',
  payload: '',
});

const agentForm = reactive({
  mode: 'explain_schema',
  question: '',
});

const agentAnswer = reactive({
  title: '',
  message: '',
  payload: '',
});
const agentAnswerHtml = computed(() => renderMarkdown(agentAnswer.payload || ''));

const toast = reactive({
  message: '',
  type: 'success',
});

let toastTimer = null;

const primaryKeyColumns = computed(() => schemaColumns.value.filter((column) => column.primaryKey));
const editableColumns = computed(() => {
  if (editMode.value) {
    return schemaColumns.value;
  }
  return schemaColumns.value.filter((column) => !String(column.extra || '').includes('auto_increment'));
});
const totalPagesSafe = computed(() => Math.max(1, Math.ceil(totalRows.value / query.pageSize) || 1));
const totalPagesLabel = computed(() => (totalRows.value === 0 ? 0 : totalPagesSafe.value));

const currentSectionTitle = computed(() => {
  if (activeSection.value === 'connections') return '连接数据库';
  if (activeSection.value === 'mysql') return 'MySQL 工作区';
  if (activeSection.value === 'redis') return 'Redis 实验区';
  return 'LangGraph Agent';
});

const currentSectionHint = computed(() => {
  if (activeSection.value === 'connections') return '先建立连接，再进入操作页';
  if (activeSection.value === 'mysql') return selectedTable.value ? `当前表：${selectedTable.value}` : '先选择一张表';
  if (activeSection.value === 'redis') return '基础命令直接操作';
  return '通过 Nest 转发到 Python 服务';
});

watch(theme, (value) => {
  localStorage.setItem(THEME_KEY, value);
  document.documentElement.style.colorScheme = value;
});

function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark';
}

function showToast(message, type = 'success') {
  toast.message = message;
  toast.type = type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.message = '';
  }, 2500);
}

function formatCell(value) {
  if (value === null || value === undefined || value === '') {
    return 'NULL';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

function rowKey(row, index) {
  if (primaryKeyColumns.value.length) {
    return primaryKeyColumns.value.map((column) => row[column.name]).join('__');
  }
  return `${selectedTable.value}-${index}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineMarkdown(value) {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/_([^_]+)_/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
}

function renderMarkdown(markdown) {
  if (!markdown) {
    return '<p class="markdown-empty">鎻愪氦闂鍚庯紝杩欓噷鏄剧ず杩斿洖鍐呭銆?</p>';
  }

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let index = 0;
  let inCodeBlock = false;
  let codeLanguage = '';
  let codeLines = [];
  let listType = null;
  let listItems = [];

  const flushList = () => {
    if (!listType || !listItems.length) {
      listType = null;
      listItems = [];
      return;
    }
    const tag = listType === 'ol' ? 'ol' : 'ul';
    blocks.push(`<${tag}>${listItems.map((item) => `<li>${item}</li>`).join('')}</${tag}>`);
    listType = null;
    listItems = [];
  };

  const flushCodeBlock = () => {
    const languageClass = codeLanguage ? ` class="language-${escapeHtml(codeLanguage)}"` : '';
    blocks.push(`<pre><code${languageClass}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
    inCodeBlock = false;
    codeLanguage = '';
    codeLines = [];
  };

  while (index < lines.length) {
    const line = lines[index];

    if (inCodeBlock) {
      if (line.startsWith('```')) {
        flushCodeBlock();
      } else {
        codeLines.push(line);
      }
      index += 1;
      continue;
    }

    if (line.startsWith('```')) {
      flushList();
      inCodeBlock = true;
      codeLanguage = line.slice(3).trim();
      codeLines = [];
      index += 1;
      continue;
    }

    if (!line.trim()) {
      flushList();
      index += 1;
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      blocks.push(`<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`);
      index += 1;
      continue;
    }

    const quoteMatch = line.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushList();
      blocks.push(`<blockquote><p>${renderInlineMarkdown(quoteMatch[1])}</p></blockquote>`);
      index += 1;
      continue;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (listType && listType !== 'ol') {
        flushList();
      }
      listType = 'ol';
      listItems.push(renderInlineMarkdown(orderedMatch[1]));
      index += 1;
      continue;
    }

    const unorderedMatch = line.match(/^[-*]\s+(.+)$/);
    if (unorderedMatch) {
      if (listType && listType !== 'ul') {
        flushList();
      }
      listType = 'ul';
      listItems.push(renderInlineMarkdown(unorderedMatch[1]));
      index += 1;
      continue;
    }

    flushList();
    const paragraphLines = [line];
    index += 1;
    while (index < lines.length && lines[index].trim()) {
      const nextLine = lines[index];
      if (
        nextLine.startsWith('```') ||
        /^(#{1,6})\s+/.test(nextLine) ||
        /^>\s?/.test(nextLine) ||
        /^\d+\.\s+/.test(nextLine) ||
        /^[-*]\s+/.test(nextLine)
      ) {
        break;
      }
      paragraphLines.push(nextLine);
      index += 1;
    }
    blocks.push(`<p>${renderInlineMarkdown(paragraphLines.join('<br />'))}</p>`);
  }

  flushList();
  if (inCodeBlock) {
    flushCodeBlock();
  }

  return blocks.join('');
}

function normalizeValue(value) {
  if (value === '') {
    return null;
  }
  return value;
}

function resetRowForm() {
  Object.keys(rowForm).forEach((key) => {
    rowForm[key] = '';
  });
  schemaColumns.value.forEach((column) => {
    rowForm[column.name] = '';
  });
}

function clearRowForm() {
  editMode.value = false;
  editingPrimaryKey.value = {};
  resetRowForm();
}

function startCreate() {
  editMode.value = false;
  editingPrimaryKey.value = {};
  resetRowForm();
}

function openEditRow(row) {
  editMode.value = true;
  editingPrimaryKey.value = {};
  schemaColumns.value.forEach((column) => {
    rowForm[column.name] = row[column.name] == null ? '' : String(row[column.name]);
    if (column.primaryKey) {
      editingPrimaryKey.value[column.name] = row[column.name];
    }
  });
}

async function apiCall(request) {
  try {
    const response = await request();
    return response.data;
  } catch (error) {
    const message = error.response?.data?.message || error.response?.data?.error || error.message || '请求失败';
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message));
  }
}

async function refreshMysqlStatus() {
  const result = await apiCall(() => axios.get('/api/mysql/status'));
  mysqlState.connected = result.data.connected;
  mysqlState.config = result.data.config;
  if (mysqlState.connected) {
    await loadMysqlTables();
  }
}

async function connectMysql() {
  mysqlBusy.value = true;
  try {
    const result = await apiCall(() => axios.post('/api/mysql/connect', mysqlForm));
    mysqlState.connected = result.data.connected;
    mysqlState.config = result.data;
    showToast(result.message);
    activeSection.value = 'mysql';
    await loadMysqlTables();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    mysqlBusy.value = false;
  }
}

async function disconnectMysql() {
  try {
    const result = await apiCall(() => axios.post('/api/mysql/disconnect'));
    mysqlState.connected = false;
    mysqlState.config = null;
    mysqlTables.value = [];
    selectedTable.value = '';
    schemaColumns.value = [];
    tableRows.value = [];
    totalRows.value = 0;
    mysqlSqlPreview.value = '';
    showToast(result.message);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function loadMysqlTables() {
  if (!mysqlState.connected) {
    return;
  }
  try {
    const result = await apiCall(() => axios.get('/api/mysql/tables'));
    mysqlTables.value = result.data;
    if (mysqlTables.value.length && !mysqlTables.value.includes(selectedTable.value)) {
      await selectTable(mysqlTables.value[0]);
    }
    if (!mysqlTables.value.length) {
      selectedTable.value = '';
      schemaColumns.value = [];
      tableRows.value = [];
      totalRows.value = 0;
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function selectTable(table) {
  selectedTable.value = table;
  query.page = 1;
  editMode.value = false;
  await loadSchema();
  resetRowForm();
  await loadTableRows();
}

async function loadSchema() {
  if (!selectedTable.value) {
    return;
  }
  const result = await apiCall(() => axios.get(`/api/mysql/tables/${selectedTable.value}/schema`));
  schemaColumns.value = result.data;
}

async function loadTableRows() {
  if (!selectedTable.value) {
    return;
  }
  tableLoading.value = true;
  try {
    const result = await apiCall(() =>
      axios.get(`/api/mysql/tables/${selectedTable.value}/rows`, {
        params: {
          page: query.page,
          pageSize: query.pageSize,
          sortBy: query.sortBy,
          sortOrder: query.sortOrder,
          filterColumn: query.filterColumn,
          filterValue: query.filterValue,
        },
      }),
    );
    tableRows.value = result.data.rows;
    totalRows.value = result.data.total;
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    tableLoading.value = false;
  }
}

function applyFilter() {
  query.page = 1;
  loadTableRows();
}

function resetFilter() {
  query.page = 1;
  query.sortBy = '';
  query.sortOrder = 'asc';
  query.filterColumn = '';
  query.filterValue = '';
  loadTableRows();
}

function toggleSort(column) {
  if (query.sortBy === column) {
    query.sortOrder = query.sortOrder === 'asc' ? 'desc' : 'asc';
  } else {
    query.sortBy = column;
    query.sortOrder = 'asc';
  }
  loadTableRows();
}

function changePage(offset) {
  const next = query.page + offset;
  if (next < 1 || next > totalPagesSafe.value) {
    return;
  }
  query.page = next;
  loadTableRows();
}

async function submitRow() {
  if (!selectedTable.value) {
    return;
  }
  rowSubmitting.value = true;
  try {
    const payload = {};
    editableColumns.value.forEach((column) => {
      payload[column.name] = normalizeValue(rowForm[column.name]);
    });

    let result;
    if (editMode.value) {
      result = await apiCall(() =>
        axios.patch(`/api/mysql/tables/${selectedTable.value}/rows`, {
          primaryKey: editingPrimaryKey.value,
          values: payload,
        }),
      );
    } else {
      result = await apiCall(() =>
        axios.post(`/api/mysql/tables/${selectedTable.value}/rows`, {
          values: payload,
        }),
      );
    }

    mysqlSqlPreview.value = result.sqlPreview || '';
    showToast(result.message);
    clearRowForm();
    await loadTableRows();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    rowSubmitting.value = false;
  }
}

async function deleteRow(row) {
  if (!selectedTable.value) {
    return;
  }
  const primaryKey = {};
  primaryKeyColumns.value.forEach((column) => {
    primaryKey[column.name] = row[column.name];
  });
  try {
    const result = await apiCall(() =>
      axios.delete(`/api/mysql/tables/${selectedTable.value}/rows`, {
        data: { primaryKey },
      }),
    );
    mysqlSqlPreview.value = result.sqlPreview || '';
    showToast(result.message);
    await loadTableRows();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function refreshRedisStatus() {
  const result = await apiCall(() => axios.get('/api/redis/status'));
  redisState.connected = result.data.connected;
  redisState.config = result.data.config;
}

async function connectRedis() {
  redisBusy.value = true;
  try {
    const result = await apiCall(() => axios.post('/api/redis/connect', redisForm));
    redisState.connected = result.data.connected;
    redisState.config = result.data;
    showToast(result.message);
    activeSection.value = 'redis';
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    redisBusy.value = false;
  }
}

async function disconnectRedis() {
  try {
    const result = await apiCall(() => axios.post('/api/redis/disconnect'));
    redisState.connected = false;
    redisState.config = null;
    redisSqlPreview.value = '';
    redisResult.title = '';
    redisResult.message = '';
    redisResult.payload = '';
    showToast(result.message);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function updateRedisResult(title, message, payload, preview = '') {
  redisResult.title = title;
  redisResult.message = message;
  redisResult.payload = JSON.stringify(payload, null, 2);
  redisSqlPreview.value = preview;
}

async function pingRedis() {
  try {
    const result = await apiCall(() => axios.get('/api/redis/ping'));
    updateRedisResult('PING', result.message, result.data, 'PING');
    showToast('PING 成功');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function runSet() {
  try {
    const result = await apiCall(() =>
      axios.post('/api/redis/set', {
        key: redisOps.setKey,
        value: redisOps.setValue,
        ttl: redisOps.setTtl,
      }),
    );
    updateRedisResult('SET', result.message, result.data, result.sqlPreview);
    showToast(result.message);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function runGet() {
  try {
    const result = await apiCall(() => axios.get(`/api/redis/get/${encodeURIComponent(redisOps.getKey)}`));
    updateRedisResult('GET', result.message, result.data, result.sqlPreview);
    showToast(result.message);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function runTtl() {
  try {
    const result = await apiCall(() => axios.get(`/api/redis/ttl/${encodeURIComponent(redisOps.getKey)}`));
    updateRedisResult('TTL', result.message, result.data, result.sqlPreview);
    showToast(result.message);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function runIncr() {
  try {
    const result = await apiCall(() => axios.post('/api/redis/incr', { key: redisOps.incrKey }));
    updateRedisResult('INCR', result.message, result.data, result.sqlPreview);
    showToast(result.message);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function refreshAgentHealth() {
  const result = await apiCall(() => axios.get('/api/agent/health'));
  agentHealth.success = result.success;
  agentHealth.message = result.message;
}

async function runAgent() {
  agentBusy.value = true;
  try {
    const result = await apiCall(() =>
      axios.post('/api/agent/run', {
        mode: agentForm.mode,
        question: agentForm.question,
        context: {
          database: mysqlState.config?.database || null,
          selectedTable: selectedTable.value || null,
          schema: schemaColumns.value,
        },
      }),
    );
    agentAnswer.title = agentForm.mode;
    agentAnswer.message = result.message;
    agentAnswer.payload = result.data?.answer || '';
    showToast(result.message);
  } catch (error) {
    agentAnswer.title = agentForm.mode;
    agentAnswer.message = error.message;
    agentAnswer.payload = '';
    showToast(error.message, 'error');
  } finally {
    agentBusy.value = false;
  }
}

onMounted(async () => {
  theme.value = localStorage.getItem(THEME_KEY) || 'light';
  document.documentElement.style.colorScheme = theme.value;
  try {
    await refreshMysqlStatus();
    await refreshRedisStatus();
    await refreshAgentHealth();
  } catch {
    return;
  }
});
</script>

<style>
:root {
  --font-stack: "Trebuchet MS", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}

* {
  box-sizing: border-box;
}

html,
body,
#app {
  margin: 0;
  min-height: 100%;
}

body {
  font-family: var(--font-stack);
}

button,
input,
select,
textarea {
  font: inherit;
}

.app-shell {
  min-height: 100vh;
  display: grid;
  grid-template-columns: 296px minmax(0, 1fr);
  background: var(--app-bg);
  color: var(--text);
}

.app-shell[data-theme='light'] {
  color-scheme: light;
  --app-bg:
    radial-gradient(circle at top left, rgba(214, 92, 52, 0.16), transparent 20%),
    radial-gradient(circle at 80% 10%, rgba(25, 132, 197, 0.12), transparent 22%),
    linear-gradient(180deg, #fcfaf5 0%, #f4efe7 100%);
  --sidebar-bg: rgba(255, 251, 245, 0.88);
  --panel: rgba(255, 255, 255, 0.78);
  --panel-strong: rgba(255, 255, 255, 0.94);
  --panel-soft: rgba(177, 113, 62, 0.08);
  --line: rgba(108, 88, 73, 0.16);
  --text: #241a14;
  --muted: #766558;
  --accent: #cc5a2c;
  --accent-deep: #9f3d16;
  --accent-blue: #2c7a9b;
  --danger: #c94c4c;
  --input-bg: #fffdfa;
  --code-bg: #f4ede3;
  --code-text: #493629;
  --shadow: 0 18px 48px rgba(82, 54, 33, 0.12);
}

.app-shell[data-theme='dark'] {
  color-scheme: dark;
  --app-bg:
    radial-gradient(circle at top left, rgba(255, 132, 76, 0.18), transparent 18%),
    radial-gradient(circle at 80% 10%, rgba(55, 156, 219, 0.16), transparent 22%),
    linear-gradient(180deg, #191411 0%, #120f0d 100%);
  --sidebar-bg: rgba(27, 21, 17, 0.86);
  --panel: rgba(35, 27, 22, 0.82);
  --panel-strong: rgba(43, 31, 25, 0.94);
  --panel-soft: rgba(255, 148, 92, 0.12);
  --line: rgba(255, 211, 180, 0.12);
  --text: #f7eee8;
  --muted: #b49d8f;
  --accent: #ff8b57;
  --accent-deep: #ffb08d;
  --accent-blue: #6bc6e8;
  --danger: #f17373;
  --input-bg: #1f1814;
  --code-bg: #16110e;
  --code-text: #ffd8bf;
  --shadow: 0 18px 54px rgba(0, 0, 0, 0.35);
}

.sidebar {
  padding: 28px 20px;
  border-right: 1px solid var(--line);
  background: var(--sidebar-bg);
  backdrop-filter: blur(18px);
}

.brand-card,
.control-card,
.nav-card,
.status-card,
.panel,
.topbar {
  border: 1px solid var(--line);
  box-shadow: var(--shadow);
}

.brand-card,
.control-card,
.nav-card,
.status-card {
  padding: 18px;
  border-radius: 24px;
  background: var(--panel);
}

.control-card,
.nav-card,
.status-card {
  margin-top: 18px;
}

.eyebrow {
  margin: 0 0 10px;
  font-size: 12px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--accent);
}

.brand-card h1,
.topbar h2,
.panel h3 {
  margin: 0;
}

.subcopy,
.panel-head p,
.result-card p,
.topbar-chip,
.status-line,
.control-row,
.empty-state,
.summary,
.footer-bar {
  color: var(--muted);
}

.subcopy {
  margin: 12px 0 0;
  line-height: 1.7;
}

.control-row,
.status-line,
.footer-bar,
.summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.control-row + .control-row,
.status-line + .status-line {
  margin-top: 12px;
}

.ok {
  color: var(--accent-deep);
}

.muted {
  color: var(--muted);
}

.nav-button,
.table-chip,
button {
  border: 0;
  cursor: pointer;
  transition: transform 0.18s ease, opacity 0.18s ease, background 0.18s ease;
}

button:hover:not(:disabled) {
  transform: translateY(-1px);
}

button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

button {
  padding: 12px 18px;
  border-radius: 14px;
  background: linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 72%, white));
  color: #fffaf7;
}

.ghost {
  background: var(--panel-soft);
  color: var(--text);
}

.danger {
  background: linear-gradient(135deg, var(--danger), color-mix(in srgb, var(--danger) 65%, black));
}

.compact {
  padding: 8px 12px;
  border-radius: 12px;
}

.nav-button {
  width: 100%;
  margin-bottom: 10px;
  padding: 14px 16px;
  border-radius: 18px;
  background: transparent;
  color: var(--text);
  text-align: left;
}

.nav-button:last-child,
.table-chip:last-child {
  margin-bottom: 0;
}

.nav-button.active {
  background: linear-gradient(135deg, var(--panel-soft), rgba(44, 122, 155, 0.12));
}

.nav-title {
  display: block;
  font-size: 16px;
  font-weight: 700;
}

.nav-button small {
  display: block;
  margin-top: 4px;
  color: var(--muted);
}

.workspace {
  padding: 26px;
}

.topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18px;
  margin-bottom: 22px;
  padding: 24px 26px;
  border-radius: 30px;
  background: var(--panel-strong);
}

.topbar-chip {
  max-width: 320px;
  padding: 12px 14px;
  border-radius: 999px;
  background: var(--panel-soft);
}

.page,
.content-stack,
.result-card {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.feature-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.mysql-layout {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: 18px;
}

.duo-grid {
  display: grid;
  grid-template-columns: 1.1fr 0.9fr;
  gap: 18px;
}

.table-panel {
  align-self: start;
  position: sticky;
  top: 24px;
}

.panel {
  padding: 22px;
  border-radius: 28px;
  background: var(--panel);
}

.accent-panel {
  background:
    linear-gradient(180deg, rgba(204, 90, 44, 0.06), rgba(204, 90, 44, 0)),
    var(--panel);
}

.warm-panel {
  background:
    linear-gradient(180deg, rgba(44, 122, 155, 0.08), rgba(44, 122, 155, 0)),
    var(--panel);
}

.panel-head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.panel-head p {
  margin: 6px 0 0;
  line-height: 1.6;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.form-grid label,
.toolbar label {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-grid span,
.toolbar span {
  font-size: 13px;
  color: var(--muted);
}

.form-grid em {
  margin-left: 8px;
  font-style: normal;
  color: var(--accent-blue);
}

.full {
  grid-column: 1 / -1;
}

input,
select,
textarea {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 12px 14px;
  background: var(--input-bg);
  color: var(--text);
}

textarea {
  resize: vertical;
}

input:focus,
select:focus,
textarea:focus {
  outline: none;
  border-color: color-mix(in srgb, var(--accent) 60%, transparent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 12%, transparent);
}

.actions,
.inline-actions,
.command-grid {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}

.table-chip {
  width: 100%;
  margin-bottom: 10px;
  padding: 12px 14px;
  border-radius: 16px;
  background: var(--panel-soft);
  color: var(--text);
  text-align: left;
}

.table-chip.active {
  background: linear-gradient(135deg, var(--panel-soft), rgba(44, 122, 155, 0.1));
}

.empty-state {
  padding: 24px 10px;
  text-align: center;
}

.toolbar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
  gap: 12px;
  margin-bottom: 16px;
}

.table-wrap {
  overflow: auto;
}

.info-table,
.data-table {
  width: 100%;
  border-collapse: collapse;
}

.info-table th,
.info-table td,
.data-table th,
.data-table td {
  padding: 14px 12px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}

.info-table th,
.data-table th {
  font-size: 13px;
  color: var(--muted);
}

.sort-button {
  padding: 0;
  background: transparent;
  color: inherit;
  border-radius: 0;
}

.summary {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}

.sql-panel pre,
.result-card pre,
.redis-preview {
  margin: 0;
  padding: 16px;
  border-radius: 20px;
  background: var(--code-bg);
  color: var(--code-text);
  white-space: pre-wrap;
  word-break: break-word;
  overflow: auto;
}

.redis-preview {
  margin-top: 14px;
}

.toast {
  position: fixed;
  right: 24px;
  bottom: 24px;
  padding: 12px 16px;
  border-radius: 14px;
  box-shadow: var(--shadow);
}

.toast.success {
  background: rgba(42, 168, 108, 0.94);
  color: #f4fff8;
}

.toast.error {
  background: rgba(201, 76, 76, 0.95);
  color: #fff7f7;
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.2s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(10px);
}

@media (max-width: 1180px) {
  .app-shell,
  .feature-grid,
  .mysql-layout,
  .duo-grid {
    grid-template-columns: 1fr;
  }

  .sidebar {
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }

  .table-panel {
    position: static;
  }
}

@media (max-width: 720px) {
  .workspace,
  .sidebar {
    padding: 16px;
  }

  .topbar,
  .panel-head,
  .footer-bar {
    flex-direction: column;
    align-items: flex-start;
  }

  .form-grid,
  .toolbar {
    grid-template-columns: 1fr;
  }
}
</style>
