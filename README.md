# dsh-native-tts

DSH 0.3.0-rc.4 本地会话的纯宿主插件。只注册 `generate_speech`，不提供 GUI、HTTP 服务或额外模型会话。

## 安装与验收

使用 Node 22.13+，先启用 DSH 官方 read-aloud bundle，确认内置 DeepSeek 朗读可用。插件依赖宿主提供 tools、workingDirectory、textToSpeech 和 @deepseek-ai/dsh-tools。默认 Provider 必须为 deepseek-tts。

在本仓库运行 `npm test`，再运行 `npm pack`。从 DSH 的插件管理中安装本地构建包，启用 bundle 并重载。Git 安装的 prepare 会生成 lib，若安装器禁用生命周期脚本，请先在本地构建再安装。开发环境若不能解析 SDK，请将对应版本的 dsh-tools 链接到 node_modules/@deepseek-ai/。

在可写的本地会话中请求“只调用一次 generate_speech，朗读下列原文，保存为 question.wav，完成后交付文件”。工具参数示例：

```json
{"text":"老师老师，ERP 出问题了怎么办？","voice":"stella","output":"question.wav"}
```

只有 text 必填。默认音色 stella，默认文件名带 UUID。返回 JSON 文本，含绝对路径 path、voice、seconds、bytes。检查 WAV 可播放、原文正确、24 kHz 单声道 16 位。再次使用同名文件应在合成前失败。测试使用模拟 PCM，不代表 Windows Desktop 登录态实测。

## 执行路径

原会话的脚本通过加载内置模块并模拟注册来取得 Provider。这里直接从已注册的 textToSpeech.resolve 取得同一类 Provider，仍调用 provider.synthesize({ text, voice }, signal)，按顺序拼接 PCM 并封装 RIFF/WAV。没有模拟认证或读取凭证文件。认证与请求目的地沿用宿主 Provider 配置。原文会发送到该云端服务，可能计费。

仅支持本地可写会话，宿主使用 Node 文件系统写入当前工作目录的新文件，不适用于远程主机或只读环境。仅接受简单 WAV 文件名，不覆盖，不自动重试。单次文本上限由 Provider 决定，PCM 上限 64 MiB。若工具不可见，先检查官方 bundle、SDK 和服务依赖；不要扫描凭证或拆包。
