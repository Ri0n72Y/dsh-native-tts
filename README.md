# dsh-native-tts

![用内置语音将文案保存为 WAV](docs/preview.zh.svg)

`generate_speech` 把 DSH 内置的 `@deepseek-ai/dsh-text-to-speech` 暴露给 Agent。官方服务负责音色和长度校验、语音合成及流管理。插件把返回的 PCM 封装成 WAV，按会话权限写入工作目录。

## 安装

兼容范围为 DSH 0.3.0-rc.4 至 0.4.0-rc.2（含两端），构建需要 Node.js 22.13 或更高版本。启用官方 read-aloud bundle，将默认语音提供方设为 `deepseek-tts`，并启用宿主的文件系统及沙箱策略服务。

在仓库根目录执行：

```sh
npm install
npm test
```

在 DSH 插件管理中加载构建后的本地目录，启用并重载。

## 使用

```json
{
  "text": "欢迎使用语音合成。",
  "voice": "stella",
  "output": "sample.wav"
}
```

| 参数 | 说明 |
| --- | --- |
| text | 必填，非空纯文本。长度上限由语音提供方决定。 |
| voice | 可选，默认为 stella。 |
| output | 可选，仅接受 WAV 文件名。省略时自动生成唯一文件名。 |

文件保存在当前会话工作目录，已有文件不会被覆盖。工具返回 JSON 文本，包含绝对路径 `path`、音色 `voice`、时长 `seconds` 和文件大小 `bytes`。

## 使用限制与隐私

- 仅适用于允许写入的本地工作目录。插件通过宿主文件系统按会话沙箱策略写入文件。
- 输出为 16 位单声道 PCM WAV，采样率由提供方指定。单次 PCM 数据上限为 64 MiB。
- 输入文本会发送至宿主配置的云端语音服务，可能产生费用。认证由宿主管理。
- 自动化测试使用模拟音频流，不会请求云端服务。

## 开发检查

运行时直接向宿主注册 JSON Schema 工具，无需加载额外 SDK 包。构建阶段只剥离类型。开发时运行 npm install，并在 node_modules/@deepseek-ai 下链接同版本已构建的 cordis、dsh-tools、dsh-working-directory、dsh-text-to-speech、dsh-fs 和 dsh-sandbox-policy。运行 npm run check 执行严格类型检查及单元测试。SDK 缺失时类型检查会失败。
