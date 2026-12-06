// dsh-notifier adapter: telegram
// POST https://api.telegram.org/bot<TOKEN>/sendMessage，纯文本发送（不设 parse_mode，
// 对任意 markdown/普通文本最稳）。配置：botToken（@BotFather 获取，secret）+ chatId。

import { postJson, responseJson, str, num, NotifyError, ERROR_CODES } from './_shared.mjs'

export const type = 'telegram'

const DEFAULT_API_BASE = 'https://api.telegram.org'

/** 校验并归一化配置；缺失抛中文指引。 */
export function resolve(cfg = {}) {
  const botToken = str(cfg.botToken)
  const chatId = str(cfg.chatId)
  const missing = []
  if (botToken === '') missing.push('botToken（Telegram Bot Token，@BotFather 获取）')
  if (chatId === '') missing.push('chatId（接收者的 chat id，可向 @userinfobot 查询）')
  if (missing.length > 0) {
    throw new NotifyError(`telegram 未配置：${missing.join('、')} 未填写`, ERROR_CODES.NOT_CONFIGURED)
  }
  const apiBase = (str(cfg.apiBase) || DEFAULT_API_BASE).replace(/\/+$/, '')
  return { botToken, chatId, apiBase, timeoutMs: num(cfg.timeoutMs, 10000, 1000, 60000) }
}

/**
 * Telegram 把失败原因放在响应体的 `description`（例如 `Bad Request: chat not found`）。
 *
 * G-53 让公开文案只保留「渠道名 + HTTP 状态码」，理由是响应体可能含网关内部地址或
 * HTML 错误页原文。但 400/401 的 `description` 是 Telegram 自己给的可读文本，
 * 不含内部地址，而它恰好就是让人能自助改配置的那句话——只报 `HTTP 400` 等于把
 * 唯一有用的信息藏起来。
 *
 * 因此只对这两个状态码补充该字段，其余（429 退避、5xx 网关）保持原样。
 */
function withPlatformDetail(error) {
  const description = typeof error?.json?.description === 'string' ? error.json.description.trim() : ''
  const status = Number(error?.status)
  if (description === '' || (status !== 400 && status !== 401)) return error
  // 只收单行、限长，避免把多行正文或超长文本带进公开文案。
  const safe = description.replace(/\s+/g, ' ').slice(0, 200)
  const wrapped = new NotifyError(`${error.publicMessage ?? error.message}: ${safe}`, error.code, { detail: error.detail })
  if (error.status !== undefined) wrapped.status = error.status
  if (error.text !== undefined) wrapped.text = error.text
  return wrapped
}

/** 发送一条通知到指定 chat。msg.silent（路由覆盖）映射为原生 disable_notification：静默送达不响铃。 */
export async function send(resolved, msg) {
  const url = `${resolved.apiBase}/bot${resolved.botToken}/sendMessage`
  const body = {
    chat_id: resolved.chatId,
    text: msg.title.length > 0 ? `${msg.title}\n\n${msg.content}` : msg.content,
    disable_web_page_preview: true,
    ...(msg.silent === true ? { disable_notification: true } : {}),
  }
  let response
  try {
    response = await postJson(url, body, { timeoutMs: resolved.timeoutMs, channel: 'telegram' })
  } catch (error) {
    throw withPlatformDetail(error)
  }
  const payload = await responseJson(response, 'telegram', { requireKey: 'ok', successValue: true })
  if (payload?.result === undefined) {
    throw new NotifyError('telegram 返回格式异常：缺少 result', ERROR_CODES.API_ERROR)
  }
}
