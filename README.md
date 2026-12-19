# Session trash

Session trash 给 DeepSeek Harness 的左侧栏增加一个「回收站」入口，并在会话菜单里加入「移到回收站」。你可以先把会话收起来，确认不再需要后再永久删除。

仓库：<https://github.com/proyrbreginald/dsh-session-trash>

## 安装

```sh
git clone https://github.com/proyrbreginald/dsh-session-trash.git
```

然后在 DSH 的 **Plugins** 页面选择 **Add plugin**，选中克隆下来的 `dsh-session-trash` 目录；或在当前 profile 中用插件管理器安装这个本地目录。

## 使用

1. 在左侧栏任意会话的「…」菜单里选择 **移到回收站**。会话会立即从侧栏、会话列表和内容搜索中消失，但日志和工作区记录仍然保留。
2. 如果会话仍有运行中的回合、后台任务或计划任务，会先询问是否停止这些活动；确认后才会移入回收站。普通的移动会显示带 **撤销** 的提示。
3. 点击左侧栏的 **回收站** 查看已移入的会话。每一行可以：
   - **恢复**：会话回到原来的工作区位置，重新出现在侧栏中。
   - **永久删除**：确认后永久删除该会话的对话记录、会话文件、工作区记账、归档/置顶状态和投影缓存。
4. **清空回收站** 会依次永久删除回收站里的所有会话；部分条目失败时会保留这些条目并显示失败数量。
5. 回收站面板支持按标题或工作区路径搜索，并显示当前回收站数量。

## 行为说明

- 移入回收站只改变可见性，不移动或删除会话日志。恢复后工作区和手动排序位置保持不变。
- 确认停止活动后，插件会通过 DSH 的工作区停止路径取消当前回合、终止该会话的后台任务、删除它的计划任务，并丢弃排队中的输入；恢复会话不会让这些任务续跑。
- 永久删除会先停止该会话的所有活动；对尚未落盘的活动会话会先刷新写入，再删除 JSONL 会话目录、投影缓存以及归档/置顶/工作区记账。如果文件删除失败，插件会保留回收站记录，方便重试。
- 被回收站隐藏的会话不会出现在侧栏、归档筛选、搜索、`session_query.listSessions`、`session_query.searchSessions`、`session_query.filterSessions` 以及由 `api-session/added` 事件重新加入的列表中。直到永久删除前，持有会话 ID 的代码仍可直接读取它；绕过这些查询入口的消费者（例如直接读取工作区 sessionIds 或持久化文件列表的代码）仍可能看到它。
- 永久删除会释放会话文件和记录，但 DSH 当前没有公开 API 可以销毁仍驻留在宿主内存中的 Agent；插件会用隐藏标记阻止它重新出现。插件下一次加载时，如果该 ID 已没有存活的 Agent 且日志已删除，就会清理这个标记。
- 隐藏是通过共享的 `sessionQuery` 查询过滤实现的，因此依赖该查询判断会话引用关系的功能（例如实验性 worktree 的自动清理）会把回收站中的会话视为不存在。使用 worktree 时，建议在归档清理前确认相关回收站会话不再需要。
- 出于安全考虑，回收站路由只接受来自本机回环地址、与请求 Host 完全同源并携带插件请求头的页面请求；DSH 自身的登录认证仍然生效。
- 这些操作只对用户界面开放，不向 Agent 暴露工具，避免模型在未确认时删除会话。
- 停用或卸载插件后，隐藏过滤会停止，尚未永久删除的会话会重新出现；回收站记录仍保留在存储域中，重新启用插件后可以继续管理。
- 当前 DSH 没有为“隐藏会话”提供公开扩展点，因此插件在 `sessionQuery.listSessions`、`sessionQuery.searchSessions` 和 `sessionQuery.filterSessions` 上安装可卸载的过滤包装，并监听 `api-session/added` 再次移除隐藏会话。它只过滤回收站中的 ID，并在插件卸载时恢复原方法。
- 如果 profile 里同时安装了其他直接删除会话的插件（例如 `dsh-delete-sessions`），会话菜单会同时出现多个删除入口，且那些入口不会经过回收站。建议只保留一个删除流程；本插件不会自动停用其他插件。

## 显示资源

插件提供中英文插件管理页标题与说明、原创的 36×36 SVG 图标；详情页使用本 README 作为回退内容。

## 开发与测试

Host 冒烟测试不依赖 DSH 源码：

```sh
node tests/host.smoke.mjs
node --check index.js
node --check client.js
```

客户端渲染、真实存储域和真实 Cordis service proxy 集成测试需要一份 DSH 0.3.0-rc.4 源码 checkout，并通过 `DSH_CHECKOUT` 指定：

```sh
export DSH_CHECKOUT=/path/to/deepseek-harness
node tests/client.render.mjs
cd "$DSH_CHECKOUT"
DSH_CHECKOUT="$PWD" node --import tsx/esm /path/to/dsh-session-trash/tests/domain.integration.mts
DSH_CHECKOUT="$PWD" node --import tsx/esm /path/to/dsh-session-trash/tests/query-proxy.integration.mts
```

GitHub Actions 会运行 Host 冒烟测试和语法检查。`main` 分支是发布分支；每个独立改动单独提交并推送，版本变化时同步更新 `CHANGELOG.md` 并打版本 tag。
