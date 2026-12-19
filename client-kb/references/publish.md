# 在客户自己的账号上线

使用当前环境安装的 Sites 技能和原生工具，遵循该版本的发布流程。Node.js 18 或更高版本即可构建，无需安装项目依赖。只操作当前客户明确使用的文件夹与账号。不要把整个客户工作区交给站点的版本管理。

## 名称

站点和首页默认叫“知识星球”。仅在客户指定其他名称时，在项目根的 `.kb/name.txt` 写入其选择的单行名称，首次建站使用同一标题。更新时保留客户的选择，改名沿用原站点和网址。

## 初次开通

1. 在客户的固定项目根运行 `node "$KB" status`。没有初始化时直接运行 `start`。根目录保留本地的 `知识笔记/` 与 `.kb/`，只有其独立子目录 `kb-site/` 作为静态站点工程，输出为 `dist/index.html`。所有 kb.mjs 命令从客户根目录运行，Sites 工程命令只从 kb-site 运行。
2. 当 project_id 和 manifest 都为空且确为首次启动，调用 Sites 的 create_site，标题用“知识星球”或客户自选名，使用不含客户信息的随机唯一短名。保持仅所有者可见。不要从模板、其他客户或历史聊天复制站点 ID。申请返回不明时先查找本次创建结果，不能盲目重建。
3. 用当前 Sites 的 set-project-id 工具立即在 kb-site 写入返回的 project_id 和静态目录 dist。把仅含 project_id 的 JSON 通过标准输入交给 `node "$KB" bind`。绑定后用 status 核实两处一致。若已有清单但绑定缺失，先用 get_site 验证为本次客户刚创建的目标才可补绑。
4. 用 get_site 核实身份、所有权和访问范围。若当前账号不能确认是所有者、出现其他访问者、目标不一致，或无法确定当前客户的站点，不上传该项目数据。保留本地变更并说明原因。没有项目绑定时不要仅凭显示名选择旧站。

## 更新同一地址

- 每次同步核对 `status`、`kb-site/.openai/hosting.json` 与 get_site。只更新对应的 private 站点。已有绑定但本地清单丢失时按 Sites 规范恢复该站源码，不能另建。若已有别人更新的版本或最新部署版本 ID 与 last.version 不符，先核实并保留对方修改。
- 在根运行 `node "$KB" build`。它只用标记展示的摘要生成页面，不包含未展示笔记和关联。检查构建条数、hash 和实际页面。网页作为私有版本提交，平台可能留存历史。确认 kb-site 工程只含部署清单、允许的工程元数据和生成页面，不带客户原始文件、其他项目或任何凭据。
- 未变且上次成功就返回原链接。首次用注册时的源码访问，更新用当前站点的 create_source_repository_write_credential。按 Sites 官方工作流提交、打包并调用 save_version_and_deploy_private 或该版本等效的仅所有者发布流程。凭据仅走官方工具和标准输入，不写文件。客户端不需要手动执行这些操作。
- 部署处于 pending、building 或 publishing 时查询 get_deployment_status。保留在途的部署 ID，重试先查原任务。仅成功且返回网址时，把实际回执里的 project_id、id、version_id、status、url 以及本次构建的 hash 合并为 JSON，通过标准输入交给 `node "$KB" receipt`。不得编造回执。再查 status，needsPublish 应为 false。把站点链接给客户。
- 若尚未开通 Sites、原生工具缺失或平台要求账号操作，不用其他平台代发。运行 build 后可本地打开 kb-site/dist/index.html，并说明上线未完成及具体原因。后续用户说“继续上线”时复用已有状态。
