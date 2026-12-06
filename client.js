window.__ModuleLoader__.load({
  id: '@leonhardthust/dsh-notifier',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const {
      Component, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore,
    } = React

    const PANEL_ID = 'dsh-notifier'
    const RPC_CHANNEL = '/dsh-notifier'
    const NS = 'dsh-notifier.native'
    const DE_CONSENT_URL = '/api/decision-engine/consent'
    const DE_LEGACY_ACTIONS = ['approve', 'reject', 'always']
    const DE_ACTIONS = [...DE_LEGACY_ACTIONS, 'return']
    // DE 的 owner 路由只在票据已结算/已过期/不可见时回这一个确定 404；队列被禁用是 409。
    const DE_ALREADY_SETTLED = 'unknown request or action'
    const isDeChild = item => typeof item?.rootSessionId === 'string' && item.rootSessionId.length > 0 && item.rootSessionId !== item.sessionId
    const canSettleDe = (item, action, actions) => !!item && actions.includes(action) && (action !== 'always' || !isDeChild(item))

    const zh = Object.freeze({
      title: '通知与控制',
      intro: 'DSH 的通知、远程响应与运行状态',
      needsAttention: '需要你处理',
      running: '正在运行',
      channels: '远程通知渠道',
      activity: '最近活动',
      viewAll: '查看全部',
      manageChannels: '管理渠道',
      addChannel: '添加渠道',
      noChannels: '尚未配置远程通知渠道',
      noChannelsHint: '配置一个远程渠道后，DSH 的重要事件可以送到你的手机或聊天工具。',
      setupChannel: '设置远程通知渠道',
      setupFirst: '设置第一个远程通知渠道',
      desktopTitle: '桌面通知',
      desktopIntro: '在这台电脑上弹出系统通知，只在本机显示，不经过任何网络服务。',
      notificationSettingsHint: '系统通知、分类投递规则与已静音会话。',
      desktopToggle: '在这台电脑上显示通知',
      desktopOn: '已开启',
      desktopOff: '未开启',
      desktopUnsupported: '此系统不支持',
      desktopBestEffort: '未专门适配，按标准方式尝试',
      soundLabel: '提示音',
      soundAuto: '仅紧急通知出声',
      soundAlways: '总是出声',
      soundNever: '静音',
      desktopTestAccepted: '已交给系统通知中心。没看到的话，检查系统的勿扰或专注模式。',
      managedByYaml: '由配置文件（cordis.patch.yml）启用，这里不能关闭。',
      suppressTitle: '远程通知抑制',
      suppressIntro: '仅用于远程投递矩阵中的“跟随在场状态”。系统通知可用且你在这台电脑前时跳过远程渠道。',
      suppressFocus: 'DSH 窗口在前台时',
      suppressFocusHint: '窗口可见并处于焦点。',
      suppressUnlock: '计算机解锁时',
      suppressUnlockHint: '需要操作系统提供解锁状态。',
      suppressUnlockUnsupported: '当前界面无法读取系统解锁状态，此项暂不生效（不会伪造该能力）。',
      suppressWake: '计算机唤醒后',
      suppressWakeHint: '唤醒后的 5 分钟内。',
      suppressWebNote: 'Web 版只能把窗口可见与焦点作为依据。',
      suppressDesktopOff: '桌面通知未开启：远程发送保持不变。',
      suppressActive: '“跟随在场状态”的远程通知已抑制',
      suppressIdle: '“跟随在场状态”的远程通知未抑制',
      suppressUnavailable: '当前服务不支持远程抑制设置。',
      otherLocal: '其他本机提醒',
      bellTitle: '终端响铃',
      bellHint: '只在终端里运行 DSH 时能听到。',
      openDesktop: '设置桌面通知',
      setupIntro: '选择你已经在使用的渠道，保存后发送一条真实测试通知。',
      saveAndTest: '保存并测试',
      save: '保存',
      test: '发送测试通知',
      testing: '正在发送测试通知…',
      testDelivered: '测试通知已送达',
      testAccepted: '测试消息已发送',
      testAcceptedHint: '已发送到提供方，请到客户端确认收到。',
      testFailed: '未能送达',
      complete: '完成',
      retry: '重试',
      back: '返回',
      notify: '通知',
      control: '远程控制',
      healthy: '正常',
      ready: '可用',
      degraded: '最近失败',
      starting: '连接中',
      restartPending: '等待重启',
      disabled: '已停用',
      unavailable: '不可用',
      unconfigured: '未配置',
      runningOk: '运行正常',
      needsAction: '需要处理',
      connectionLost: '无法读取 dsh-notifier 状态',
      reconnecting: '正在重新连接 DSH…',
      loading: '正在读取通知状态…',
      tasks: '任务',
      noTasks: '暂无任务',
      noActivity: '暂无最近活动',
      reject: '拒绝',
      submit: '提交选择',
      handledElsewhere: '已在其他位置处理',
      expired: '已过期',
      submitting: '正在提交…',
      advanced: '打开高级管理台',
      advancedDisabled: '高级管理台未启用',
      refresh: '刷新',
      configured: '已配置',
      recent20: '近 20 次',
      delivered: '送达',
      skipped: '跳过',
      failed: '失败',
      lastSuccess: '最近成功',
      lastFailure: '最近失败',
      reason: '原因',
      inboundRestartHint: '保存远程控制配置后，需要重启 DSH 才会重新建立连接。',
      applyHot: '保存后立即生效',
      applyRestart: '保存后等待重启生效',
      setupActivationTitle: '设置通知',
      setupActivationBody: 'dsh-notifier 已启用。配置一个通知渠道即可开始使用。',
      later: '稍后',
      startSetup: '开始设置',
      pluginReady: '通知已就绪',
      openControl: '打开通知与控制',
      pluginAdvanced: '独立管理台用于成员、路由、会话策略以及故障恢复。',
      unknownError: '发生未知错误',
      staleData: '连接中断，当前显示的是上次成功读取的数据。',
      renderFailed: '通知与控制界面发生错误',
      deApprovals: '决策引擎审批',
      deRefresh: '刷新决策引擎审批',
      deRefreshing: '正在刷新审批列表…',
      deRefreshed: '审批列表已更新。',
      deReadFailed: '读取审批列表失败。请刷新重试。',
      deSessionOnly: '当前决策引擎只支持会话内审批。请打开原会话的「审批」标签处理。',
      deLastSync: '最近成功同步',
      deNeverSynced: '尚未成功同步',
      deNoApprovals: '全部会话当前没有待审项。',
      deApprove: '批准本次调用',
      deReject: '拒绝本次调用',
      deAlways: '本会话总是允许',
      deReturn: '退回修改',
      deFeedback: '反馈（退回修改时必填）',
      deDecisionRecorded: '已记录本次决定。',
      deDecisionUnknown: '无法确认本次决定，请到原会话查看。',
      deDecisionSettled: '该票已失效或已被处理，本次点击未生效。',
      deOpenSession: '打开会话',
    })

    const en = Object.freeze({
      title: 'Notify & Control',
      intro: 'Notifications, remote responses, and runtime state for DSH',
      needsAttention: 'Needs your attention',
      running: 'Running',
      channels: 'Remote channels',
      activity: 'Recent activity',
      viewAll: 'View all',
      manageChannels: 'Manage channels',
      addChannel: 'Add channel',
      noChannels: 'No remote channel configured',
      noChannelsHint: 'Configure a remote channel to receive important DSH events on your phone or chat app.',
      setupChannel: 'Set up remote channel',
      setupFirst: 'Set up your first remote channel',
      desktopTitle: 'Desktop notifications',
      desktopIntro: 'Show system notifications on this computer. They stay on this device and use no network service.',
      notificationSettingsHint: 'System notifications, category delivery rules and muted sessions.',
      desktopToggle: 'Show notifications on this computer',
      desktopOn: 'On',
      desktopOff: 'Off',
      desktopUnsupported: 'Not supported on this system',
      desktopBestEffort: 'Not specifically adapted; using the standard method',
      soundLabel: 'Sound',
      soundAuto: 'Only for urgent notifications',
      soundAlways: 'Always',
      soundNever: 'Silent',
      desktopTestAccepted: 'Handed to the system notification center. If nothing appears, check Do Not Disturb / Focus settings.',
      managedByYaml: 'Enabled by configuration (cordis.patch.yml); it cannot be turned off here.',
      suppressTitle: 'Remote notification suppression',
      suppressIntro: 'Only applies to Remote delivery set to Follow presence. Skip remote channels while you are at this computer and system notifications are available.',
      suppressFocus: 'While the DSH window is focused',
      suppressFocusHint: 'The window is visible and focused.',
      suppressUnlock: 'While the computer is unlocked',
      suppressUnlockHint: 'Requires the OS to expose its lock state.',
      suppressUnlockUnsupported: 'This interface cannot read the OS lock state, so this option has no effect yet (it is not faked).',
      suppressWake: 'After the computer wakes',
      suppressWakeHint: 'For 5 minutes after wake.',
      suppressWebNote: 'The web build can only use window visibility and focus as evidence.',
      suppressDesktopOff: 'Desktop notifications are off: remote delivery is unchanged.',
      suppressActive: 'Follow presence remote delivery is paused',
      suppressIdle: 'Follow presence remote delivery is not suppressed',
      suppressUnavailable: 'This service does not support remote suppression settings.',
      otherLocal: 'Other local alerts',
      bellTitle: 'Terminal bell',
      bellHint: 'Only audible when DSH runs in a terminal.',
      openDesktop: 'Set up desktop notifications',
      setupIntro: 'Choose a channel you already use, save it, then send a real test notification.',
      saveAndTest: 'Save and test',
      save: 'Save',
      test: 'Send test notification',
      testing: 'Sending test notification…',
      testDelivered: 'Test notification delivered',
      testAccepted: 'Test message sent',
      testAcceptedHint: 'Sent to the provider — confirm receipt on your device.',
      testFailed: 'Delivery failed',
      complete: 'Done',
      retry: 'Retry',
      back: 'Back',
      notify: 'Notify',
      control: 'Remote control',
      healthy: 'Healthy',
      ready: 'Ready',
      degraded: 'Recent failure',
      starting: 'Connecting',
      restartPending: 'Restart pending',
      disabled: 'Disabled',
      unavailable: 'Unavailable',
      unconfigured: 'Not configured',
      runningOk: 'Running normally',
      needsAction: 'Needs attention',
      connectionLost: 'Unable to read dsh-notifier status',
      reconnecting: 'Reconnecting to DSH…',
      loading: 'Loading notification status…',
      tasks: 'Tasks',
      noTasks: 'No tasks',
      noActivity: 'No recent activity',
      reject: 'Reject',
      submit: 'Submit selection',
      handledElsewhere: 'Handled elsewhere',
      expired: 'Expired',
      submitting: 'Submitting…',
      advanced: 'Open advanced console',
      advancedDisabled: 'Advanced console is disabled',
      refresh: 'Refresh',
      configured: 'Configured',
      recent20: 'Last 20',
      delivered: 'Delivered',
      skipped: 'Skipped',
      failed: 'Failed',
      lastSuccess: 'Last success',
      lastFailure: 'Last failure',
      reason: 'Reason',
      inboundRestartHint: 'Restart DSH after saving remote-control settings to establish a new connection.',
      applyHot: 'Applies immediately after saving',
      applyRestart: 'Applies after restart',
      setupActivationTitle: 'Set up notification',
      setupActivationBody: 'dsh-notifier is enabled. Configure one notification channel to get started.',
      later: 'Later',
      startSetup: 'Start setup',
      pluginReady: 'Notifications are ready',
      openControl: 'Open Notify & Control',
      pluginAdvanced: 'The advanced console is for members, routing, session policy, and recovery.',
      unknownError: 'An unknown error occurred',
      staleData: 'Connection interrupted; showing the last successfully loaded data.',
      renderFailed: 'Notify & Control could not render',
      deApprovals: 'Decision Engine approvals',
      deRefresh: 'Refresh Decision Engine approvals',
      deRefreshing: 'Refreshing approvals…',
      deRefreshed: 'Approvals updated.',
      deReadFailed: 'Unable to load approvals. Refresh to retry.',
      deSessionOnly: 'This Decision Engine supports approvals only within a session. Open the Approvals tab in the original session.',
      deLastSync: 'Last successful sync',
      deNeverSynced: 'No successful sync yet',
      deNoApprovals: 'No pending approvals across sessions.',
      deApprove: 'Approve this call',
      deReject: 'Reject this call',
      deAlways: 'Always allow in this session',
      deReturn: 'Return for editing',
      deFeedback: 'Feedback (required when returning)',
      deDecisionRecorded: 'Decision recorded.',
      deDecisionUnknown: 'The decision could not be confirmed. Check the original session.',
      deDecisionSettled: 'This ticket was already handled or has expired; this click had no effect.',
      deOpenSession: 'Open session',
    })

    function resolveText(ctx, value) {
      if (typeof value === 'string') return value
      try {
        if (ctx?.locale?.resolveText) return ctx.locale.resolveText(value)
      } catch {}
      if (value && typeof value === 'object') return value.en ?? value.zh ?? ''
      return ''
    }

    function isLocalRow(row) {
      // scope 是新服务端的权威标记；按 type 兜底以兼容旧服务端。
      return row?.scope === 'local' || row?.type === 'desktop' || row?.type === 'bell'
    }

    const OVERLAY_POSITIONS = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right']
    const OVERLAY_ANIMATIONS = ['down', 'up', 'left', 'right', 'fade', 'none']
    const NOTICE_TEXT = {
      en: { notifications: 'Notification delivery', overlay: 'In-app overlay', system: 'System', remote: 'Remote', always: 'Always', focused: 'When focused', away: 'When away', never: 'Never', default: 'Follow presence', position: 'Position', animation: 'Animation', stack: 'Stack notifications', stackDirection: 'Stack direction', down: 'Down', up: 'Up', mute: 'Mute session', unmute: 'Unmute', muted: 'Muted sessions', muteMinutes: 'Mute durations (minutes, comma separated; always)', close: 'Dismiss notification', open: 'Open session', noneMuted: 'No muted sessions', unavailable: 'Notification settings unavailable', forever: 'Always', until: 'Until', saved: 'Saved', categories: 'Delivery by category' },
      zh: { notifications: '通知投递', overlay: '界面浮层', system: '系统', remote: '远程', always: '始终', focused: '有焦点时', away: '离开时', never: '不投递', default: '跟随在场状态', position: '位置', animation: '动画', stack: '堆叠通知', stackDirection: '堆叠方向', down: '向下', up: '向上', mute: '静音此会话', unmute: '取消静音', muted: '已静音会话', muteMinutes: '静音档位（分钟，逗号分隔；always 表示永久）', close: '关闭通知', open: '打开会话', noneMuted: '暂无已静音会话', unavailable: '通知设置暂不可用', forever: '永久', until: '截止', saved: '已保存', categories: '按分类投递' },
    }
    const CATEGORY_NAMES = {
      'session.cancelled': ['Session cancelled', '会话取消'], 'session.completed': ['Session completed', '会话完成'], 'session.error': ['Session error', '会话错误'], 'session.started': ['Session started', '会话开始'], 'session.status': ['Session status', '会话状态'], 'session.approval': ['Approval required', '等待审批'], 'session.survey': ['Question required', '等待回答'], 'session.message': ['Manual notification', '手动通知'],
      'todo.completed': ['Todo completed', '待办完成'], 'todo.cancelled': ['Todo cancelled', '待办取消'], 'todo.changed': ['Todo changed', '待办变更'], 'todo.paused': ['Todo paused', '待办暂停'], 'goal.completed': ['Goal completed', '目标完成'], 'goal.cancelled': ['Goal cancelled', '目标取消'], 'goal.changed': ['Goal changed', '目标变更'], 'goal.paused': ['Goal paused', '目标暂停'],
      'top-left': ['Top left', '左上'], 'top-center': ['Top center', '上方居中'], 'top-right': ['Top right', '右上'], 'bottom-left': ['Bottom left', '左下'], 'bottom-center': ['Bottom center', '下方居中'], 'bottom-right': ['Bottom right', '右下'], left: ['From right', '从右侧进入'], right: ['From left', '从左侧进入'], fade: ['Fade', '淡入'], none: ['None', '无'],
    }
    function noticeText(ctx, key) {
      const language = String(ctx?.locale?.current ?? '').toLowerCase().startsWith('zh') ? 'zh' : 'en'
      if (CATEGORY_NAMES[key]) return resolveText(ctx, { en: CATEGORY_NAMES[key][0], zh: CATEGORY_NAMES[key][1] })
      return resolveText(ctx, { en: NOTICE_TEXT.en[key] ?? key, zh: NOTICE_TEXT.zh[key] ?? key }) || NOTICE_TEXT[language][key] || key
    }
    function rendererFocused(page = document) {
      try { return page.visibilityState !== 'hidden' && typeof page.hasFocus === 'function' && page.hasFocus() === true } catch { return false }
    }
    function allowsOverlay(mode, page = document) {
      if (page.visibilityState === 'hidden') return false
      return mode === 'always' || (mode === 'focused' && rendererFocused(page)) || (mode === 'away' && !rendererFocused(page))
    }
    function overlayOptions(value) {
      return {
        position: OVERLAY_POSITIONS.includes(value?.position) ? value.position : 'top-right',
        animation: OVERLAY_ANIMATIONS.includes(value?.animation) ? value.animation : 'down',
        stack: value?.stack !== false,
        stackDirection: value?.stackDirection === 'up' ? 'up' : 'down',
      }
    }

    function installSessionActivation(controller, view = window) {
      let disposed = false
      let generation = 0
      const activate = async () => {
        const hash = view.location?.hash ?? ''
        if (!hash.startsWith('#dsh-notifier-session=')) return
        const current = ++generation
        let sessionId
        try { sessionId = decodeURIComponent(hash.slice('#dsh-notifier-session='.length)) } catch { return }
        if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/.test(sessionId)) return
        try {
          await controller.loadNotifications()
          if (disposed || current !== generation || view.location.hash !== hash) return
          if (controller.openNotice({ sessionId }) === false) return
          view.history?.replaceState?.(view.history.state, '', `${view.location.pathname}${view.location.search}`)
        } catch { /* Authentication or runtime unavailable: retain the link for a later retry. */ }
      }
      void activate()
      let wasReady = Boolean(controller.getSnapshot?.().notifications)
      const unsubscribe = controller.subscribe?.(() => {
        const ready = Boolean(controller.getSnapshot?.().notifications)
        if (ready && !wasReady) { wasReady = true; void activate() }
      })
      view.addEventListener?.('hashchange', activate)
      return () => { disposed = true; generation += 1; unsubscribe?.(); view.removeEventListener?.('hashchange', activate) }
    }

    function createRpcClient(ctx) {
      async function call(endpoint, payload = {}, signal) {
        const result = await ctx.connection.rpc.call(RPC_CHANNEL, endpoint, payload, signal)
        if (result?.ok === true) return result.value
        const err = new Error(result?.error?.message || `RPC failed: ${endpoint}`)
        err.code = result?.error?.code || 'internal'
        err.details = result?.error?.details
        throw err
      }
      return Object.freeze({ call })
    }

    function createDeConsentClient(publish) {
      const empty = () => ({ phase: 'idle', pending: [], actions: [], drafts: {}, acting: [], uncertain: [], lastSuccessAt: null,
        refreshing: false, refreshResult: null, feedback: null })
      let state = empty()
      let read = null
      let expiryTimer = null
      const writes = new Map()
      const update = patch => { state = { ...state, ...patch }; publish(state) }
      const expiresAtOf = item => typeof item?.expiresAt === 'number' && Number.isFinite(item.expiresAt) ? item.expiresAt : null
      const clearExpiry = () => {
        if (expiryTimer !== null) clearTimeout(expiryTimer)
        expiryTimer = null
      }
      // 过期清理只碰过期行自己的状态：pending 行、它的草稿、在途/未定标记。
      // 其它行、其它草稿和全局 feedback 一律保持原样。
      const pruneExpired = (now = Date.now()) => {
        const expired = new Set()
        for (const item of state.pending) {
          const at = expiresAtOf(item)
          if (at !== null && at <= now) expired.add(item.id)
        }
        if (expired.size === 0) return false
        update({
          pending: state.pending.filter(item => !expired.has(item.id)),
          drafts: Object.fromEntries(Object.entries(state.drafts).filter(([id]) => !expired.has(id))),
          acting: state.acting.filter(id => !expired.has(id)),
          uncertain: state.uncertain.filter(id => !expired.has(id)),
        })
        return true
      }
      // 到期即移除，不等 5s 轮询；下一次最近的到期时间重新挂表。服务端 listLive
      // 也会剔除过期票，这里保证本地投影在两次读取之间不展示已失效的票。
      const scheduleExpiry = () => {
        clearExpiry()
        if (state.phase !== 'ready' || state.pending.length === 0) return
        let next = Infinity
        for (const item of state.pending) {
          const at = expiresAtOf(item)
          if (at !== null && at < next) next = at
        }
        if (!Number.isFinite(next)) return
        const delay = Math.max(1, Math.min(next - Date.now(), 2_147_483_647))
        expiryTimer = setTimeout(() => {
          expiryTimer = null
          pruneExpired()
          scheduleExpiry()
        }, delay)
        expiryTimer?.unref?.()
      }
      const begin = () => {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 10_000)
        timer?.unref?.()
        const finish = () => clearTimeout(timer)
        return { signal: controller.signal, finish, cancel() { finish(); controller.abort() } }
      }
      const ownerFetch = (request, init) => fetch(DE_CONSENT_URL, {
        credentials: 'same-origin', cache: 'no-store', redirect: 'error', ...init, signal: request.signal,
      })
      const cancelRead = () => {
        const previous = read
        read = null
        previous?.cancel()
      }
      const reset = () => {
        cancelRead()
        clearExpiry()
        const previous = [...writes.values()]
        writes.clear()
        for (const request of previous) request.cancel()
        state = empty()
      }
      const hide = () => { reset(); update({ phase: 'absent' }) }
      const inaccessible = status => status === 401 || status === 403

      // 读取单飞：轮询、Home 刷新、epoch 重载与手动按钮都走这一个入口。一个在途
      // GET 只发一次，后到的触发**共享同一个 promise 与同一个已解析 payload**（而不是
      // 各自再发一次请求自己解析），因此并发读取不会互相覆盖 drafts / lastSuccessAt。
      function load(manual = false) {
        if (typeof fetch !== 'function' || (!manual && state.phase === 'session-only')) return Promise.resolve()
        if (read !== null) {
          if (manual && !read.manual) {
            read.manual = true
            update({ refreshing: true, refreshResult: null })
          }
          return read.promise
        }
        const request = begin()
        request.manual = manual
        read = request
        request.promise = Promise.resolve().then(async () => {
          if (read !== request) return
          try {
            const response = await ownerFetch(request, { method: 'GET' })
            if (read !== request) return
            if (request.signal.aborted) throw new Error('Consent read interrupted')
            if (response.status === 404 || inaccessible(response.status)) { hide(); return }
            if (response.status === 400) {
              // The known legacy route requires a session ID; it cannot enumerate a global list.
              const failure = await response.json()
              if (read !== request) return
              if (request.signal.aborted) throw new Error('Consent read interrupted')
              if (failure?.error === 'sessionId is required') {
                reset()
                update({ phase: 'session-only' })
                return
              }
            }
            if (!response.ok) throw new Error('Consent read failed')
            const payload = await response.json()
            if (read !== request) return
            if (request.signal.aborted) throw new Error('Consent read interrupted')
            if (typeof payload?.enabled !== 'boolean' || !Array.isArray(payload.pending)) throw new Error('Invalid consent response')
            if (!payload.enabled) { hide(); return }
            const ids = new Set()
            for (const item of payload.pending) {
              if (typeof item?.id !== 'string' || !item.id || ids.has(item.id)) throw new Error('Invalid consent identity')
              ids.add(item.id)
            }
            if (payload.actions !== undefined && !Array.isArray(payload.actions)) throw new Error('Invalid consent actions')
            const actions = payload.actions === undefined ? DE_LEGACY_ACTIONS : DE_ACTIONS.filter(action => payload.actions.includes(action))
            // 过期票即便出现在 payload 里也不进入投影，且只丢弃它自己的草稿。
            const now = Date.now()
            const pending = payload.pending.filter(item => {
              const at = expiresAtOf(item)
              return at === null || at > now
            })
            const visible = new Set(pending.map(item => item.id))
            const drafts = actions.includes('return') ? Object.fromEntries(Object.entries(state.drafts).filter(([id]) => visible.has(id))) : {}
            update({ phase: 'ready', pending, actions, drafts, lastSuccessAt: now, refreshing: false,
              uncertain: state.uncertain.filter(id => visible.has(id)), refreshResult: request.manual ? 'success' : null })
            scheduleExpiry()
            // 共享给所有等待者的是同一个 payload 对象；失败/隐藏路径解析 undefined。
            return payload
          } catch {
            if (read === request) {
              // A temporary failure cannot prove that a known legacy source was upgraded.
              if (state.phase === 'session-only') update({ refreshing: false, refreshResult: 'error' })
              else update({ phase: 'failed', refreshing: false, refreshResult: null })
            }
          } finally {
            request.finish()
            if (read === request) read = null
          }
        })
        if (manual) update({ refreshing: true, refreshResult: null })
        return request.promise
      }

      async function settle(id, action) {
        if (state.phase !== 'ready' || writes.has(id) || state.uncertain.includes(id)
          || !canSettleDe(state.pending.find(item => item.id === id), action, state.actions)) return false
        const feedback = deDraft(state, id)
        if (action === 'return' && !feedback.trim()) return false
        const body = JSON.stringify({ id, action, ...(state.actions.includes('return') && feedback ? { feedback } : {}) })
        const request = begin()
        writes.set(id, request)
        update({ acting: [...writes.keys()], feedback: null })
        let confirmed = false
        let alreadySettled = false
        try {
          const response = await ownerFetch(request, {
            method: 'POST', headers: { 'content-type': 'application/json' }, body,
          })
          if (writes.get(id) !== request) return false
          if (inaccessible(response.status)) { hide(); return false }
          if (response.ok) {
            const receipt = await response.json()
            confirmed = !request.signal.aborted && receipt?.ok === true && receipt.id === id && receipt.action === action
          } else if (response.status === 404) {
            // 首达结算的另一侧（另一窗口/手机/原会话）已经处理了这张票：DE 的
            // decideFromPanel 找不到 live 票据，固定回 404 + unknown request or action。
            // 这与响应丢失（未知）和队列被禁用（409）是不同结论，必须落成确定结果。
            const failure = await response.json().catch(() => null)
            alreadySettled = !request.signal.aborted && failure?.error === DE_ALREADY_SETTLED
          }
        } catch { /* A lost response leaves the outcome unknown until the owner can be read again. */ }
        finally { request.finish() }
        if (writes.get(id) !== request) return false
        writes.delete(id)
        cancelRead()
        update({
          acting: [...writes.keys()], refreshing: false, refreshResult: null,
          ...(confirmed ? {
            pending: state.pending.filter(item => item.id !== id),
            drafts: Object.fromEntries(Object.entries(state.drafts).filter(([key]) => key !== id)),
          } : alreadySettled ? {
            // 该票已失效：只移除这一行及其草稿，不改动其他行/草稿。
            pending: state.pending.filter(item => item.id !== id),
            drafts: Object.fromEntries(Object.entries(state.drafts).filter(([key]) => key !== id)),
            uncertain: state.uncertain.filter(key => key !== id),
          } : { uncertain: [...state.uncertain, id] }),
          feedback: confirmed ? 'recorded' : alreadySettled ? 'settled' : 'unknown',
        })
        scheduleExpiry()
        await load()
        return confirmed
      }

      return {
        load, settle,
        writeDraft(id, text) {
          if (!state.actions.includes('return') || !state.pending.some(item => item.id === id)
            || writes.has(id) || state.uncertain.includes(id) || typeof text !== 'string') return
          update({ drafts: { ...state.drafts, [id]: text } })
        },
        available: () => state.phase !== 'absent' && state.phase !== 'session-only',
        leave() {
          cancelRead()
          if (state.phase === 'ready' || state.refreshing) update({
            phase: state.phase === 'session-only' ? state.phase : 'stale', refreshing: false, refreshResult: null,
          })
        },
        reset,
      }
    }

    function deDraft(state, id) {
      return Object.hasOwn(state.drafts, id) ? state.drafts[id] : ''
    }

    class ErrorBoundary extends Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
      }
      static getDerivedStateFromError() { return { failed: true } }
      componentDidCatch() { /* 宿主 slot 保持存活；结构化 RPC 错误由视图自身展示。 */ }
      render() {
        if (!this.state.failed) return this.props.children
        return h('div', { className: 'dn-page dn-errorBoundary', role: 'alert' },
          h('strong', null, this.props.message || 'Notify & Control could not render'),
          h(Button, { onClick: () => this.setState({ failed: false }) }, this.props.retry || 'Retry'))
      }
    }

    function createController(ctx) {
      const rpc = createRpcClient(ctx)
      let snapshot = Object.freeze({
        view: { kind: 'home' },
        home: null,
        deConsent: null,
        channels: null,
        local: null,
        notifications: null,
        notices: [],
        tasks: null,
        activity: null,
        channel: null,
        busy: Object.freeze({}),
        error: null,
        epoch: null,
        revision: 0,
        staleAt: null,
        connectionState: 'connecting',
      })
      const listeners = new Set()
      let waitAbort = null
      let fallbackTimer = null
      let disposed = false
      // v0.12.1（P1-13）：同一资源只接受最新一代请求的响应，避免迟到数据覆盖当前视图。
      const generations = { home: 0, channels: 0, local: 0, channel: 0, tasks: 0, activity: 0 }
      let paused = false
      let noticeCursor
      let noticeEpoch
      let notificationRequest = null
      let noticeBaseline = true
      let noticeGeneration = 0
      let dePoll = null
      const deConsent = createDeConsentClient(value => emit({ deConsent: value }))

      async function loadNotifications({ baseline = false } = {}) {
        if (baseline) { noticeBaseline = true; noticeGeneration += 1 }
        const generation = noticeGeneration
        if (notificationRequest) {
          if (!baseline) return notificationRequest
          const previous = await notificationRequest.catch(() => undefined)
          if (disposed || generation !== noticeGeneration) return previous
        }
        const reset = noticeBaseline || noticeCursor === undefined
        const request = rpc.call('notifications.get', reset ? {} : { after: noticeCursor, epoch: noticeEpoch }).then(value => {
          if (disposed || generation !== noticeGeneration) return value
          const changedEpoch = noticeEpoch !== undefined && value.epoch !== noticeEpoch
          noticeCursor = value.cursor
          noticeEpoch = value.epoch
          noticeBaseline = false
          const mutedIds = new Set((value.muted ?? []).map(row => row.sessionId))
          const incoming = reset || changedEpoch ? [] : (value.items ?? []).filter(row => !mutedIds.has(row.sessionId) && allowsOverlay(row.mode))
          const options = overlayOptions(value.settings?.overlay)
          const previous = changedEpoch || reset ? [] : snapshot.notices.filter(row => !mutedIds.has(row.sessionId))
          const notices = [...incoming.slice().reverse(), ...previous].filter((row, index, rows) => rows.findIndex(item => item.id === row.id) === index).slice(0, options.stack ? 4 : 1)
          emit({ notifications: value, notices })
          return value
        }).finally(() => { if (notificationRequest === request) notificationRequest = null })
        notificationRequest = request
        return request
      }
      async function saveNotifications(patch) {
        setBusy('notifications', true)
        try { await rpc.call('notifications.save', patch); return await loadNotifications({ baseline: true }) }
        finally { setBusy('notifications', false) }
      }
      async function muteSession(sessionId, minutes) {
        setBusy('notifications', true)
        try {
          await rpc.call('notifications.mute', { sessionId, minutes })
          if (minutes !== null) emit({ notices: snapshot.notices.filter(row => row.sessionId !== sessionId) })
          return await loadNotifications({ baseline: true })
        } finally { setBusy('notifications', false) }
      }

      const emit = (patch) => {
        snapshot = Object.freeze({ ...snapshot, ...patch })
        for (const listener of [...listeners]) {
          try { listener() } catch {}
        }
      }
      const setBusy = (key, value) => emit({ busy: Object.freeze({ ...snapshot.busy, [key]: value }) })
      const setError = (error) => emit({ error: error ?? null })
      const clockPatch = (value) => {
        const incomingEpoch = typeof value?.epoch === 'string' && value.epoch !== '' ? value.epoch : snapshot.epoch
        const incomingRevision = Number.isFinite(Number(value?.revision)) ? Number(value.revision) : snapshot.revision
        const epochChanged = snapshot.epoch !== null && incomingEpoch !== null && incomingEpoch !== snapshot.epoch
        return {
          epochChanged,
          patch: {
            ...(epochChanged ? { home: null, channels: null, local: null, tasks: null, activity: null, channel: null } : {}),
            epoch: incomingEpoch,
            revision: epochChanged ? incomingRevision : Math.max(snapshot.revision, incomingRevision),
            connectionState: 'connected',
            staleAt: null,
          },
        }
      }
      const commit = (resource, value) => {
        const clock = clockPatch(value)
        if (clock.epochChanged) deConsent.reset()
        emit({ ...clock.patch, ...(clock.epochChanged ? { deConsent: null } : {}), [resource]: value, error: null })
        if (clock.epochChanged && dePoll !== null) void deConsent.load()
        return clock.epochChanged
      }

      function mountDeConsent() {
        if (disposed || dePoll !== null) return
        void deConsent.load()
        dePoll = setInterval(() => { if (!paused && deConsent.available()) void deConsent.load() }, 5_000)
        return () => {
          clearInterval(dePoll)
          dePoll = null
          deConsent.leave()
        }
      }

      async function loadHome() {
        const generation = ++generations.home
        try {
          const value = await rpc.call('surface.home')
          if (generation !== generations.home) return value
          commit('home', value)
          return value
        } catch (error) {
          if (generation !== generations.home) return null
          setError(error)
          throw error
        }
      }
      async function loadChannels() {
        const generation = ++generations.channels
        try {
          const value = await rpc.call('channels.list')
          if (generation !== generations.channels) return value
          commit('channels', value)
          return value
        } catch (error) {
          if (generation !== generations.channels) return null
          throw error
        }
      }
      async function loadLocal() {
        const generation = ++generations.local
        try {
          const value = await rpc.call('local.get')
          if (generation !== generations.local) return value
          commit('local', value)
          return value
        } catch (error) {
          if (generation !== generations.local) return null
          throw error
        }
      }
      async function loadChannel(type) {
        const generation = ++generations.channel
        try {
          const value = await rpc.call('channels.get', { type })
          if (generation !== generations.channel) return value
          if (snapshot.view.kind !== 'channel' || snapshot.view.type !== type) return value
          commit('channel', value)
          return value
        } catch (error) {
          if (generation !== generations.channel) return null
          throw error
        }
      }
      async function loadTasks() {
        const generation = ++generations.tasks
        try {
          const value = await rpc.call('tasks.list')
          if (generation !== generations.tasks) return value
          commit('tasks', value)
          return value
        } catch (error) {
          if (generation !== generations.tasks) return null
          throw error
        }
      }
      async function loadActivity() {
        const generation = ++generations.activity
        try {
          const value = await rpc.call('activity.list', { limit: 100 })
          if (generation !== generations.activity) return value
          commit('activity', value)
          return value
        } catch (error) {
          if (generation !== generations.activity) return null
          throw error
        }
      }
      async function refreshCurrent() {
        if (disposed) return false
        if (dePoll !== null && snapshot.view.kind === 'home') void deConsent.load()
        try {
          await loadNotifications().catch(() => {})
          const kind = snapshot.view.kind
          if (kind === 'channels') await loadChannels()
          else if (kind === 'local') await loadLocal()
          else if (kind === 'channel') await loadChannel(snapshot.view.type)
          else if (kind === 'tasks') await loadTasks()
          else if (kind === 'activity') await loadActivity()
          else await loadHome()
          emit({ staleAt: null, connectionState: 'connected' })
          return true
        } catch {
          const hasData = snapshot.home !== null || snapshot.channels !== null || snapshot.local !== null || snapshot.channel !== null || snapshot.tasks !== null || snapshot.activity !== null
          emit({ staleAt: Date.now(), connectionState: hasData ? 'stale' : 'disconnected' })
          return false
        }
      }
      async function saveChannel(type, direction, patch) {
        const key = `save:${type}:${direction}`
        setBusy(key, true)
        try {
          const value = await rpc.call('channels.save', { type, direction, patch })
          setError(null)
          await loadChannel(type)
          return value
        } finally {
          setBusy(key, false)
        }
      }
      async function saveLocal(type, enabled, options) {
        const key = `local:${type}`
        setBusy(key, true)
        try {
          const value = await rpc.call('local.save', { type, enabled, ...(options ? { options } : {}) })
          setError(null)
          await loadLocal()
          return value
        } catch (error) {
          await loadLocal().catch(() => {})
          throw error
        } finally {
          setBusy(key, false)
        }
      }
      /** 远程抑制策略（focus/unlock/wake）持久化；成功后重读 local 视图。 */
      async function saveSuppressionPolicy(patch) {
        const key = 'policy'
        setBusy(key, true)
        try {
          const value = await rpc.call('local.policy.save', patch)
          setError(null)
          await loadLocal()
          return value
        } catch (error) {
          await loadLocal().catch(() => {})
          throw error
        } finally {
          setBusy(key, false)
        }
      }
      /**
       * 上报本地 presence 证据（窗口可见/焦点）。尽力而为：presence 只是增强能力，
       * 失败绝不弹错误横幅、也不影响通知主链路。
       * Web 版只声明 focus 能力；unlock/wake 不伪造（服务端会拒绝 web 的越界声明）。
       */
      async function reportPresence(payload) {
        try {
          const value = await rpc.call('local.presence.report', payload)
          if (value?.suppression && snapshot.local !== null) {
            emit({ local: { ...snapshot.local, suppression: value.suppression } })
          }
          return value
        } catch {
          return null
        }
      }
      async function testChannel(type) {
        const key = `test:${type}`
        setBusy(key, true)
        try {
          const value = await rpc.call('channels.test', { type })
          setError(null)
          await loadChannel(type).catch(() => {})
          return value
        } finally {
          setBusy(key, false)
        }
      }
      async function settleQuestion(ref, action, options = []) {
        const key = `question:${ref}`
        setBusy(key, true)
        try {
          const value = await rpc.call('questions.settle', { ref, action, options })
          await loadHome().catch(() => {})
          return value
        } catch (error) {
          if (error?.code === 'dsh-notifier/conflict' || error?.code === 'dsh-notifier/already-handled') {
            await loadHome().catch(() => {})
            return { settled: false, alreadyHandled: true }
          }
          throw error
        } finally {
          setBusy(key, false)
        }
      }
      async function createStandaloneLaunch() {
        return rpc.call('standalone.createLaunch')
      }
      function navigate(view) {
        // v0.12.1（P2-10）：导航只负责切视图；目标视图的 mount effect 是唯一加载 owner。
        const changingChannel = view?.kind === 'channel'
          && (snapshot.view.kind !== 'channel' || snapshot.view.type !== view.type)
        if (changingChannel) generations.channel += 1
        emit({ view, error: null, ...(changingChannel ? { channel: null } : {}) })
      }
      function startWait() {
        if (disposed || paused || waitAbort !== null) return
        waitAbort = new AbortController()
        const signal = waitAbort.signal
        const loop = async () => {
          while (!disposed && !paused && !signal.aborted) {
            try {
          const value = await rpc.call('surface.wait', { after: snapshot.revision, timeoutMs: 25_000 }, signal)
          if (signal.aborted || disposed || paused) break
          if (value?.capacity === true) {
            const retryAfterMs = Math.max(500, Math.min(30_000, Number(value.retryAfterMs) || 1_000))
            await new Promise(resolve => setTimeout(resolve, retryAfterMs))
            continue
          }
          const epochChanged = typeof value?.epoch === 'string' && value.epoch !== '' && snapshot.epoch !== null && value.epoch !== snapshot.epoch
          if (epochChanged || Number(value?.revision ?? 0) > snapshot.revision) {
                const refreshed = await refreshCurrent()
                if (refreshed === true && !epochChanged) emit({ revision: Math.max(snapshot.revision, Number(value.revision) || 0) })
              }
            } catch (error) {
              if (signal.aborted || disposed) break
              await new Promise(resolve => setTimeout(resolve, 1_000))
            }
          }
        }
        void loop().finally(() => {
          if (waitAbort?.signal === signal) waitAbort = null
        })
      }
      function resumeWait() {
        if (!paused) return
        paused = false
        startWait()
      }
      function setActive(active) {
        const nextPaused = !active
        if (disposed || nextPaused === paused) return
        if (nextPaused) {
          paused = true
          waitAbort?.abort()
          waitAbort = null
        } else {
          void loadNotifications({ baseline: true }).catch(() => {})
          resumeWait()
          void refreshCurrent()
        }
      }
      function dispose() {
        disposed = true
        paused = true
        waitAbort?.abort()
        waitAbort = null
        if (fallbackTimer !== null) clearInterval(fallbackTimer)
        if (dePoll !== null) clearInterval(dePoll)
        dePoll = null
        deConsent.reset()
        listeners.clear()
      }

      // v0.12.1（P2-11）：页面不可见时不继续定时刷新。
      fallbackTimer = setInterval(() => { if (!paused && !disposed) void refreshCurrent() }, 30_000)

      return Object.freeze({
        getSnapshot: () => snapshot,
        subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
        loadHome, loadChannels, loadChannel, loadTasks, loadActivity,
        mountDeConsent, refreshDeConsent: () => deConsent.load(true), settleDeConsent: deConsent.settle, writeDeDraft: deConsent.writeDraft,
        loadLocal, saveLocal, saveSuppressionPolicy, reportPresence,
        loadNotifications, saveNotifications, muteSession,
        dismissNotice(id) { emit({ notices: snapshot.notices.filter(row => row.id !== id) }) },
        openNotice(row) {
          try {
            if (!row?.sessionId || typeof ctx.uiWorkspace?.openSession !== 'function') throw new Error('Session navigation unavailable')
            // Explicit navigation supersedes an in-flight startup workspace restoration.
            ctx.layout?.beginNavigation?.()
            ctx.uiWorkspace.openSession(row.sessionId)
            emit({ notices: snapshot.notices.filter(item => item.id !== row.id) })
            return true
          } catch (error) { setError(error); return false }
        },
        refreshCurrent, saveChannel, testChannel, settleQuestion, createStandaloneLaunch,
        navigate, startWait, setActive, dispose,
        // v0.12.1（P1-09）：视图必须能把业务失败写入统一错误出口。
        reportError(error) { setError(error ?? null) },
      })
    }

    function useController(controller) {
      return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
    }

    function useT(ctx) {
      const [, bump] = useState(0)
      useEffect(() => {
        if (!ctx?.locale?.subscribe) return
        return ctx.locale.subscribe(() => bump(value => value + 1))
      }, [ctx])
      return useMemo(() => {
        try {
          if (ctx?.locale?.bind) return ctx.locale.bind(NS)
        } catch {}
        const language = String(ctx?.locale?.current ?? '').toLowerCase()
        const dict = language.startsWith('zh') ? zh : en
        return key => dict[key] ?? en[key] ?? key
      }, [ctx, String(ctx?.locale?.current ?? '')])
    }

    function StateDot({ state }) {
      return h('span', { className: `dn-stateDot dn-stateDot--${state || 'idle'}`, 'aria-hidden': true })
    }

    function Button({ children, kind = 'default', type = 'button', className = '', ...props }) {
      return h('button', {
        ...props,
        type,
        className: `dn-button dn-button--${kind}${className ? ` ${className}` : ''}`,
      }, children)
    }

    function ErrorNotice({ error, t, onRetry }) {
      if (!error) return null
      const code = String(error?.code ?? 'dsh-notifier/internal')
      return h('div', { className: 'dn-error', role: 'alert', 'data-error-code': code },
        h('span', null, error?.message || t('unknownError')),
        onRetry ? h(Button, { onClick: onRetry }, t('retry')) : null)
    }

    function PageHead({ title, intro, actions }) {
      return h('header', { className: 'dn-pageHead' },
        h('div', null, h('h1', { className: 'dn-pageTitle' }, title),
          intro ? h('p', { className: 'dn-pageIntro' }, intro) : null),
        h('div', { className: 'dn-pageActions' }, actions))
    }

    function Section({ title, action, children }) {
      return h('section', { className: 'dn-section' },
        h('div', { className: 'dn-sectionHead' },
          h('h2', { className: 'dn-sectionTitle' }, title),
          action || null),
        children)
    }

    function StatusRow({ ctx, summary, t, onRetry }) {
      const status = summary?.status ?? 'loading'
      if (status === 'unavailable') {
        return h('div', { className: 'dn-statusLine dn-statusLine--error' },
          h(StateDot, { state: 'error' }),
          h('div', null,
            h('strong', null, t('connectionLost')),
            h('span', null, t('reconnecting')),
            typeof onRetry === 'function'
              ? h('button', { type: 'button', className: 'dn-link dn-inlineRetry', onClick: onRetry }, t('retry'))
              : null))
      }
      if (status === 'attention') {
        return h('div', { className: 'dn-statusLine' },
          h(StateDot, { state: 'warn' }),
          h('div', null,
            h('strong', null, t('needsAction')),
            h('span', null, resolveText(ctx, summary?.detail))))
      }
      if (status === 'unconfigured') {
        return h('div', { className: 'dn-statusLine' },
          h(StateDot, { state: 'idle' }),
          h('div', null,
            h('strong', null, t('noChannels')),
            h('span', null, t('noChannelsHint'))))
      }
      if (status === 'loading') {
        return h('div', { className: 'dn-statusLine' }, h(StateDot, { state: 'ongoing' }), h('strong', null, t('loading')))
      }
      return h('div', { className: 'dn-statusLine' },
        h(StateDot, { state: 'done' }),
        h('div', null,
          h('strong', null, t('runningOk')),
          h('span', null, resolveText(ctx, summary?.detail))))
    }

    function QuestionCard({ ctx, question, controller, t, busy }) {
      const [selected, setSelected] = useState([])
      const [notice, setNotice] = useState(null)
      const multiple = question?.multiple === true
      const expired = question?.status === 'expired'
      const toggle = (value) => {
        setSelected(current => multiple
          ? (current.includes(value) ? current.filter(item => item !== value) : [...current, value])
          : [value])
      }
      const settle = async (action) => {
        setNotice(null)
        try {
          const result = await controller.settleQuestion(question.ref, action, selected)
          if (result?.alreadyHandled === true) setNotice(t('handledElsewhere'))
        } catch (error) {
          setNotice(error?.message || t('unknownError'))
        }
      }
      return h('article', { className: 'dn-question' },
        h('div', { className: 'dn-questionMark', 'aria-hidden': true }, '?'),
        h('div', { className: 'dn-questionBody' },
          h('strong', { className: 'dn-rowTitle' }, resolveText(ctx, question?.question)),
          question?.context ? h('span', { className: 'dn-rowMeta' }, resolveText(ctx, question.context)) : null,
          expired
            ? h('span', { className: 'dn-rowMeta' }, `${t('expired')}${question?.expiresText ? ` · ${resolveText(ctx, question.expiresText)}` : ''}`)
            : null,
          expired ? null : h('div', { className: 'dn-options' },
            ...(question?.options ?? []).map(option =>
              h('button', {
                type: 'button',
                className: `dn-option ${selected.includes(option.value) ? 'is-selected' : ''}`,
                disabled: busy,
                onClick: () => toggle(option.value),
                key: option.value,
              }, resolveText(ctx, option.label)))),
          expired ? null : h('div', { className: 'dn-questionActions' },
            multiple ? h(Button, { disabled: busy || selected.length === 0, kind: 'primary', onClick: () => void settle('choose') }, busy ? t('submitting') : t('submit')) : null,
            !multiple && selected.length > 0 ? h(Button, { disabled: busy, kind: 'primary', onClick: () => void settle('choose') }, busy ? t('submitting') : t('submit')) : null,
            h(Button, { disabled: busy, onClick: () => void settle('reject') }, t('reject'))),
          notice ? h('p', { className: 'dn-note', role: 'status' }, notice) : null))
    }

    function TaskRow({ ctx, task }) {
      const attention = task?.attention === true
      return h('div', { className: 'dn-row' },
        h(StateDot, { state: attention ? 'warn' : task?.status === 'running' ? 'ongoing' : 'idle' }),
        h('div', { className: 'dn-rowMain' },
          h('strong', { className: 'dn-rowTitle' }, task?.taskRef || '(task)'),
          h('span', { className: 'dn-rowMeta' }, [task?.workspace, task?.status].filter(Boolean).join(' · '))),
        h('div', { className: 'dn-rowAside' },
          h('span', { className: 'dn-rowMeta' }, Array.isArray(task?.boundChannels) ? task.boundChannels.join(' · ') : ''),
          task?.relativeTime
            ? h('time', { className: 'dn-rowMeta', dateTime: task?.lastActivityAt || undefined }, resolveText(ctx, task.relativeTime))
            : null))
    }

    function ChannelRow({ ctx, channel, onOpen, t }) {
      const state = channel?.health?.state ?? 'unconfigured'
      const stateText = t(state === 'healthy' ? 'healthy'
        : state === 'ready' ? 'ready'
          : state === 'degraded' ? 'degraded'
            : state === 'starting' ? 'starting'
              : state === 'restart-pending' ? 'restartPending'
                : state === 'disabled' ? 'disabled'
                  : state === 'unavailable' ? 'unavailable' : 'unconfigured')
      const stateDot = state === 'healthy' || state === 'ready' ? 'done'
        : state === 'degraded' || state === 'restart-pending' ? 'warn'
          : state === 'starting' ? 'ongoing' : 'idle'
      const capabilities = [
        channel?.capabilities?.notify ? t('notify') : null,
        channel?.capabilities?.control ? t('control') : null,
      ].filter(Boolean).join(' · ')
      return h('button', { type: 'button', className: 'dn-row dn-rowButton', onClick: onOpen },
        h('span', { className: 'dn-channelGlyph', 'aria-hidden': true }, String(channel?.type ?? '?').slice(0, 2).toUpperCase()),
        h('span', { className: 'dn-rowMain' },
          h('strong', { className: 'dn-rowTitle' }, resolveText(ctx, channel?.label) || channel?.type),
          h('span', { className: 'dn-rowMeta' }, capabilities)),
        h('span', { className: 'dn-rowAside dn-stateText' }, h(StateDot, { state: stateDot }), stateText, ' ›'))
    }

    function ActivityRow({ ctx, item }) {
      const state = item?.level === 'error' ? 'error' : item?.level === 'warn' ? 'warn' : 'idle'
      return h('div', { className: 'dn-row' },
        h(StateDot, { state }),
        h('time', { className: 'dn-activityTime', dateTime: item?.at || undefined }, resolveText(ctx, item?.timeText)),
        h('div', { className: 'dn-rowMain' },
          h('strong', { className: 'dn-rowTitle' }, resolveText(ctx, item?.title)),
          item?.detail ? h('span', { className: 'dn-rowMeta' }, resolveText(ctx, item.detail)) : null))
    }

    function launchAdvancedConsole(controller, t, windowObject = window) {
      const popup = windowObject.open('about:blank', '_blank')
      if (!popup) return { opened: false }
      try { popup.opener = null } catch (error) { void error }
      try { popup.document.title = 'dsh-notifier' } catch (error) { void error }
      void controller.createStandaloneLaunch().then(result => {
        if (result?.available === true && typeof result.url === 'string' && result.url !== '') {
          popup.location.replace(result.url)
        } else {
          popup.document.body.textContent = t('advancedDisabled')
        }
      }).catch(error => {
        popup.document.body.textContent = error?.message || t('unknownError')
      })
      return { opened: true, popup }
    }

    function LocalRow({ local, onOpen, t }) {
      const platform = local?.platform ?? null
      const desktop = local?.desktop ?? null
      const unsupported = platform?.support === 'unsupported'
      const enabled = desktop?.enabled === true
      const stateText = unsupported ? t('desktopUnsupported') : enabled ? t('desktopOn') : t('desktopOff')
      return h('button', {
        type: 'button', className: 'dn-row dn-rowButton dn-localRow', onClick: onOpen,
        'aria-label': `${t('openDesktop')} · ${stateText}`,
      },
      h(StateDot, { state: !unsupported && enabled ? 'done' : 'idle' }),
      h('span', { className: 'dn-rowMain' },
        h('strong', { className: 'dn-rowTitle' }, t('desktopTitle')),
        h('span', { className: 'dn-rowMeta' }, t('notificationSettingsHint'))),
      h('span', { className: 'dn-rowAside dn-stateText' }, stateText, ' ›'))
    }

    function HomeView({ ctx, controller, state, t }) {
      const home = state.home
      useEffect(() => {
        void controller.loadHome().catch(error => controller.reportError(error))
        return controller.mountDeConsent()
      }, [])
      const openAdvanced = () => {
        launchAdvancedConsole(controller, t)
      }
      const actions = [
        h(Button, { key: 'refresh', onClick: () => void controller.refreshCurrent() }, t('refresh')),
        h(Button, {
          key: 'advanced',
          onClick: openAdvanced,
          'aria-label': t('advanced'),
          title: t('advanced'),
        }, '···'),
      ]
      const remoteChannels = (home?.channels ?? []).filter(channel => !isLocalRow(channel))
      return h('div', { className: 'dn-page' },
        h(PageHead, { title: t('title'), intro: t('intro'), actions }),
        h(StatusRow, { ctx, summary: home?.summary, t, onRetry: () => void controller.refreshCurrent() }),
        state.connectionState === 'stale'
          ? h('p', { className: 'dn-error', role: 'status' }, t('staleData'))
          : state.connectionState === 'disconnected'
            ? h('p', { className: 'dn-error', role: 'alert' }, t('connectionLost'))
          : null,
        (home?.questions?.length ?? 0) > 0
          ? h(Section, { title: `${t('needsAttention')}  ${home.questions.length}` },
              ...home.questions.slice(0, 3).map(question =>
                h(QuestionCard, {
                  key: question.ref, ctx, question, controller, t,
                  busy: state.busy[`question:${question.ref}`] === true,
                })))
          : null,
        h(DeConsentSection, { source: state.deConsent, controller, t }),
        h(Section, {
          title: t('running'),
          action: h('button', { className: 'dn-link', onClick: () => controller.navigate({ kind: 'tasks' }) }, `${t('viewAll')} →`),
        }, ...(home?.tasks?.length ? home.tasks.slice(0, 5).map(task => h(TaskRow, { key: task.taskRef, ctx, task })) : [h('p', { className: 'dn-empty', key: 'empty' }, t('noTasks'))])),
        h(Section, {
          title: t('desktopTitle'),
        }, h(LocalRow, {
          key: 'desktop', t,
          local: home?.local ?? null,
          onOpen: () => controller.navigate({ kind: 'local' }),
        })),
        h(Section, {
          title: t('channels'),
          action: h('button', { className: 'dn-link', onClick: () => controller.navigate({ kind: 'channels' }) }, `${t('manageChannels')} →`),
        }, ...(remoteChannels.length ? remoteChannels.slice(0, 5).map(channel =>
          h(ChannelRow, { key: channel.type, ctx, channel, t, onOpen: () => controller.navigate({ kind: 'channel', type: channel.type }) }))
          : [h('div', { className: 'dn-emptyState', key: 'empty' },
              h('strong', null, t('noChannels')),
              h('span', null, t('noChannelsHint')),
              h(Button, { kind: 'primary', onClick: () => controller.navigate({ kind: 'channels', setup: true }) }, t('setupChannel')))])),
        h(Section, {
          title: t('activity'),
          action: h('button', { className: 'dn-link', onClick: () => controller.navigate({ kind: 'activity' }) }, `${t('viewAll')} →`),
        }, ...(home?.activity?.length ? home.activity.slice(0, 5).map(item => h(ActivityRow, { key: item.id, ctx, item })) : [h('p', { className: 'dn-empty', key: 'empty' }, t('noActivity'))])))
    }

    function DeConsentSection({ source, controller, t }) {
      if (!source || source.phase === 'absent' || source.phase === 'idle') return null
      const display = value => typeof value === 'string' && value.trim().length > 0 ? value : null
      const time = value => new Date(value).toLocaleTimeString(undefined, {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
      })
      const status = source.refreshing || source.phase === 'stale' ? 'deRefreshing'
        : source.phase === 'failed' || source.refreshResult === 'error' ? 'deReadFailed' : source.refreshResult === 'success' ? 'deRefreshed' : null
      return h(Section, {
        title: source.pending.length ? `${t('deApprovals')} (${source.pending.length})` : t('deApprovals'),
        action: h(Button, {
          className: 'dn-consentRefresh',
          'aria-label': t('deRefresh'),
          'aria-disabled': source.refreshing,
          onClick: () => { if (!source.refreshing) void controller.refreshDeConsent() },
        }, '↻ ', t('refresh')),
      },
      source.phase === 'session-only'
        ? h('p', { className: 'dn-note' }, t('deSessionOnly'))
        : h('p', { className: 'dn-rowMeta' }, source.lastSuccessAt === null
          ? t('deNeverSynced') : `${t('deLastSync')} ${time(source.lastSuccessAt)}`),
      h('p', { className: 'dn-note', role: 'status' }, status ? t(status) : null),
      h('p', { className: 'dn-note', role: 'status' }, source.feedback === 'recorded' ? t('deDecisionRecorded')
        : source.feedback === 'settled' ? t('deDecisionSettled')
          : source.feedback === 'unknown' ? t('deDecisionUnknown') : null),
      source.phase === 'ready' && source.pending.length === 0 ? h('p', { className: 'dn-empty' }, t('deNoApprovals')) : null,
      ...source.pending.map(item => {
        const acting = source.acting.includes(item.id)
        const uncertain = source.uncertain.includes(item.id)
        const disabled = source.phase !== 'ready' || acting || uncertain
        const title = display(item.summary) || display(item.label) || display(item.tool) || item.id
        const explanation = display(item.explanation)
        const session = display(item.sessionId)
        const code = display(item.code) || display(item.argsPreview)
        const context = [display(item.tool), display(item.shell), display(item.environment?.sandbox), display(item.environment?.cwd)].filter(Boolean)
        const feedback = deDraft(source, item.id)
        const button = (action, label) => canSettleDe(item, action, source.actions) ? h(Button, {
          kind: action === 'approve' ? 'primary' : 'default',
          disabled: disabled || (action === 'return' && !feedback.trim()),
          onClick: () => void controller.settleDeConsent(item.id, action),
        }, t(label)) : null
        return h('article', { key: item.id, className: 'dn-question dn-consentCard', 'aria-busy': acting },
          h('div', { className: 'dn-questionBody' },
            h('strong', { className: 'dn-rowTitle' }, title),
            session ? h('span', { className: 'dn-rowMeta' }, session) : null,
            explanation ? h('span', { className: 'dn-rowMeta' }, explanation) : null,
            context.length ? h('span', { className: 'dn-rowMeta' }, context.join(' · ')) : null,
            code ? h('pre', { className: 'dn-consentCode', tabIndex: 0 }, h('code', null, code)) : null,
            source.actions.includes('return') ? h('label', { className: 'dn-consentFeedback' },
              h('span', { className: 'dn-rowMeta' }, t('deFeedback')),
              h('textarea', { rows: 3, value: feedback, readOnly: acting || uncertain,
                onChange: event => controller.writeDeDraft(item.id, event.target.value) })) : null,
            acting || uncertain ? h('span', { className: 'dn-rowMeta', role: 'status' }, t(acting ? 'submitting' : 'deDecisionUnknown')) : null,
            h('div', { className: 'dn-questionActions' },
              session ? h(Button, { onClick: () => controller.openNotice({ sessionId: session }) }, t('deOpenSession')) : null,
              button('reject', 'deReject'), button('return', 'deReturn'), button('always', 'deAlways'), button('approve', 'deApprove'))))
      }))
    }

    function SetupFlow({ ctx, controller, channels, onDone, t }) {
      const [type, setType] = useState(null)
      const [draft, setDraft] = useState({})
      const [phase, setPhase] = useState('choose')
      const [testResult, setTestResult] = useState(null)
      const [error, setError] = useState(null)
      const candidates = (channels ?? []).filter(channel => channel?.notify?.editable !== false && !isLocalRow(channel))
      const selected = candidates.find(channel => channel.type === type)
      const fields = selected?.notify?.fields ?? {}
      const setField = (key, value) => setDraft(current => ({ ...current, [key]: value }))
      const saveAndTest = async () => {
        setError(null)
        setTestResult(null)
        try {
          await controller.saveChannel(type, 'outbound', draft)
          setDraft(current => Object.fromEntries(
            Object.entries(current).filter(([key]) => fields[key]?.secret !== true),
          ))
          setPhase('testing')
          const result = await controller.testChannel(type)
          setTestResult(result)
          if (result?.status === 'delivered' || result?.status === 'accepted' || result?.delivered === true) {
            setPhase('done')
          } else if (result?.status === 'unknown' || result?.status === 'failed' || result?.delivered === false) {
            setPhase('form')
          } else {
            throw new Error('channels.test returned an invalid delivery result')
          }
        } catch (err) {
          setError(err)
          setPhase('form')
        }
      }
      if (phase === 'choose') {
        return h('div', { className: 'dn-setupCard' },
          h('h2', null, t('setupFirst')),
          h('p', null, t('setupIntro')),
          h('div', { className: 'dn-channelPicker' },
            ...candidates.map(channel =>
              h('button', {
                type: 'button', className: 'dn-pickerRow', key: channel.type,
                onClick: () => { setType(channel.type); setDraft({}); setPhase('form') },
              }, resolveText(ctx, channel.label) || channel.type, h('span', null, '›')))))
      }
      return h('div', { className: 'dn-setupCard' },
        h('div', { className: 'dn-detailBack' },
          h('button', { className: 'dn-link', onClick: () => { setPhase('choose'); setType(null) } }, `← ${t('back')}`)),
        h('h2', null, resolveText(ctx, selected?.label) || type),
        ...Object.entries(fields).map(([key, meta]) => {
          const secret = meta?.secret === true
          return h('label', { className: 'dn-field', key },
            h('span', null, resolveText(ctx, meta?.label) || key),
            h('input', {
              type: secret ? 'password' : 'text',
              value: draft[key] ?? '',
              placeholder: secret && meta?.configured === true ? t('configured') : '',
              onChange: event => setField(key, event.target.value),
            }),
            meta?.description ? h('small', null, resolveText(ctx, meta.description)) : null)
        }),
        error ? h('p', { className: 'dn-error', role: 'alert' }, error?.message || t('unknownError')) : null,
        (testResult?.status === 'unknown' || testResult?.status === 'failed' || testResult?.delivered === false)
          ? h('p', { className: 'dn-error', role: 'alert' },
          `${t('testFailed')}${testResult?.detail ? ` · ${resolveText(ctx, testResult.detail)}` : ''}`) : null,
        phase === 'testing' ? h('p', { className: 'dn-inlineStatus' }, h(StateDot, { state: 'ongoing' }), t('testing')) : null,
        phase === 'done'
          ? h('div', { className: 'dn-success' },
              h('strong', null, testResult?.status === 'delivered' ? t('testDelivered') : t('testAccepted')),
              testResult?.status !== 'delivered'
                ? h('p', { className: 'dn-note' }, resolveText(ctx, testResult?.providerDetail) || t('testAcceptedHint'))
                : null,
              h(Button, { kind: 'primary', onClick: onDone }, t('complete')))
          : h(Button, { kind: 'primary', disabled: phase === 'testing' || Object.keys(draft).length === 0, onClick: () => void saveAndTest() }, t('saveAndTest')))
    }

    function ChannelsView({ ctx, controller, state, t }) {
      const data = state.channels
      useEffect(() => { void controller.loadChannels().catch(error => controller.reportError(error)) }, [])
      const [setup, setSetup] = useState(state.view.setup === true)
      const channels = (data?.channels ?? []).filter(channel => !isLocalRow(channel))
      if (setup) return h('div', { className: 'dn-page' },
        h('div', { className: 'dn-detailBack' },
          h('button', { className: 'dn-link', onClick: () => setSetup(false) }, `← ${t('back')}`)),
        h(PageHead, { title: t('setupChannel') }),
        h(SetupFlow, { ctx, controller, channels, t, onDone: () => { setSetup(false); void controller.loadChannels().catch(error => controller.reportError(error)) } }))
      return h('div', { className: 'dn-page' },
        h('div', { className: 'dn-detailBack' },
          h('button', { className: 'dn-link', onClick: () => controller.navigate({ kind: 'home' }) }, `← ${t('back')}`)),
        h(PageHead, {
          title: t('channels'),
          actions: h(Button, { kind: 'primary', onClick: () => setSetup(true) }, t('addChannel')),
        }),
        h('div', { className: 'dn-list' },
          ...channels.map(channel => h(ChannelRow, {
            key: channel.type, ctx, channel, t,
            onOpen: () => controller.navigate({ kind: 'channel', type: channel.type }),
          }))))
    }

    // 纯函数返回元素（不是组件）：让 LocalView 的树里直接是 button，便于测试与读屏。
    function switchButton({ checked, disabled, label, onToggle }) {
      return h('button', {
        type: 'button',
        className: 'dn-switch',
        role: 'switch',
        'aria-checked': checked ? 'true' : 'false',
        'aria-label': label,
        disabled,
        onClick: () => void onToggle(),
      }, h('span', { className: 'dn-switchThumb', 'aria-hidden': true }))
    }

    function LocalView({ ctx, controller, state, t }) {
      useEffect(() => { void controller.loadLocal().catch(error => controller.reportError(error)) }, [])
      const [testResult, setTestResult] = useState(null)
      const local = state.local
      const platform = local?.platform ?? null
      const desktop = local?.desktop ?? null
      const bell = local?.bell ?? null
      const support = platform?.support ?? 'supported'
      const unsupported = support === 'unsupported'
      const desktopEnabled = desktop?.enabled === true
      const bellEnabled = bell?.enabled === true
      const desktopManagedByYaml = desktop?.managedBy === 'yaml'
      const bellManagedByYaml = bell?.managedBy === 'yaml'
      const desktopBusy = state.busy['local:desktop'] === true
      const bellBusy = state.busy['local:bell'] === true
      const busyTest = state.busy['test:desktop'] === true
      const sound = desktop?.sound ?? 'auto'
      const saveDesktop = (enabled, options) => {
        void controller.saveLocal('desktop', enabled, options).catch(error => controller.reportError(error))
      }
      const saveBell = (enabled) => {
        void controller.saveLocal('bell', enabled, { count: bell?.count ?? 1 }).catch(error => controller.reportError(error))
      }
      const runTest = () => {
        setTestResult(null)
        void controller.testChannel('desktop').then(value => setTestResult(value)).catch(error => {
          controller.reportError(error)
          setTestResult({ status: 'failed', detail: { en: String(error?.message ?? ''), zh: String(error?.message ?? '') } })
        })
      }
      const soundKeys = { auto: 'soundAuto', always: 'soundAlways', never: 'soundNever' }
      // v0.14.2：远程抑制策略。默认全开（用户要求），但只在桌面通知已启用且
      // 服务端确认运行在线时才真正抑制；unlock 需要客户端声明 OS 能力，web 永远没有。
      const suppression = local?.suppression ?? null
      const policy = suppression?.policy ?? { focus: true, unlock: true, wake: true }
      const capabilities = suppression?.capabilities ?? { focus: false, unlock: false, wake: false }
      const policyBusy = state.busy.policy === true
      const togglePolicy = key => {
        if (suppression === null || policyBusy) return
        void controller.saveSuppressionPolicy({ [key]: !(policy[key] === true) })
          .catch(error => controller.reportError(error))
      }
      const policyRow = (key, labelKey, hintKey, disabled = false) => h('div', { className: 'dn-switchRow' },
        h('div', { className: 'dn-rowMain' },
          h('strong', { className: 'dn-rowTitle' }, t(labelKey)),
          h('span', { className: 'dn-rowMeta' }, t(hintKey))),
        switchButton({
          checked: policy[key] === true,
          disabled: local === null || policyBusy || suppression === null || disabled,
          label: t(labelKey),
          onToggle: () => togglePolicy(key),
        }))
      const suppressionSection = h(Section, { title: t('suppressTitle') },
        h('p', { className: 'dn-note' }, t('suppressIntro')),
        suppression === null
          ? h('p', { className: 'dn-note' }, t('suppressUnavailable'))
          : h('div', null,
            suppression.active
              ? h('p', { className: 'dn-successText', role: 'status' }, t('suppressActive'))
              : h('p', { className: 'dn-note', role: 'status' }, t('suppressIdle')),
            !desktopEnabled ? h('p', { className: 'dn-note' }, t('suppressDesktopOff')) : null,
            policyRow('focus', 'suppressFocus', 'suppressFocusHint'),
            policyRow('unlock', 'suppressUnlock', 'suppressUnlockHint', capabilities.unlock !== true),
            capabilities.unlock !== true
              ? h('p', { className: 'dn-note' }, t('suppressUnlockUnsupported'))
              : null,
            policyRow('wake', 'suppressWake', 'suppressWakeHint'),
            suppression.evidence?.source === 'web' ? h('p', { className: 'dn-note' }, t('suppressWebNote')) : null))
      return h('div', { className: 'dn-page' },
        h('div', { className: 'dn-detailBack' },
          h('button', { className: 'dn-link', onClick: () => controller.navigate({ kind: 'home' }) }, `← ${t('back')}`)),
        h(PageHead, { title: t('desktopTitle'), intro: t('desktopIntro') }),
        h(ErrorNotice, { error: state.error, t, onRetry: () => void controller.loadLocal().catch(error => controller.reportError(error)) }),
        platform
          ? h('div', { className: 'dn-platformLine' },
              h(StateDot, { state: unsupported ? 'error' : support === 'best-effort' ? 'warn' : 'done' }),
              h('span', null, resolveText(ctx, platform.detail) || (unsupported ? t('desktopUnsupported') : support === 'best-effort' ? t('desktopBestEffort') : '')))
          : null,
        h('div', { className: 'dn-switchRow' },
          h('div', { className: 'dn-rowMain' },
            h('strong', { className: 'dn-rowTitle' }, t('desktopToggle')),
            support === 'best-effort' ? h('span', { className: 'dn-rowMeta' }, t('desktopBestEffort')) : null),
          switchButton({
            checked: desktopEnabled,
            // 不支持的平台只禁止新开启；已开启的开关要能关掉，否则用户被锁死。
            disabled: local === null || desktopBusy || desktopManagedByYaml || (unsupported && !desktopEnabled),
            label: t('desktopToggle'),
            onToggle: () => saveDesktop(!desktopEnabled, desktopEnabled ? undefined : { sound }),
          })),
        desktopManagedByYaml ? h('p', { className: 'dn-note' }, t('managedByYaml')) : null,
        h('div', { className: 'dn-soundRow' },
          h('span', { className: 'dn-fieldLabel' }, t('soundLabel')),
          h('div', { className: 'dn-radioGroup', role: 'radiogroup', 'aria-label': t('soundLabel') },
            ...Object.keys(soundKeys).map(option => h('button', {
              key: option,
              type: 'button',
              className: `dn-option ${sound === option ? 'is-selected' : ''}`,
              role: 'radio',
              'aria-checked': sound === option ? 'true' : 'false',
              disabled: !desktopEnabled || desktopBusy,
              onClick: () => { if (option !== sound) saveDesktop(true, { sound: option }) },
            }, t(soundKeys[option]))))),
        h('div', { className: 'dn-formActions' },
          h(Button, { disabled: !desktopEnabled || busyTest, onClick: runTest }, busyTest ? t('testing') : t('test'))),
        testResult
          ? h('p', {
              className: testResult.status === 'delivered' || testResult.status === 'accepted' ? 'dn-successText' : 'dn-error',
              role: 'status',
            },
            testResult.status === 'delivered'
              ? t('testDelivered')
              : testResult.status === 'accepted'
                ? t('desktopTestAccepted')
                : `${t('testFailed')}${testResult.detail ? ` · ${resolveText(ctx, testResult.detail)}` : ''}`)
          : null,
        h(NotificationSettings, { ctx, controller, state }),
        suppressionSection,
        h(Section, { title: t('otherLocal') },
          h('div', { className: 'dn-switchRow' },
            h('div', { className: 'dn-rowMain' },
              h('strong', { className: 'dn-rowTitle' }, t('bellTitle')),
              h('span', { className: 'dn-rowMeta' }, t('bellHint'))),
            switchButton({
              checked: bellEnabled,
              disabled: local === null || bellBusy || bellManagedByYaml,
              label: t('bellTitle'),
              onToggle: () => saveBell(!bellEnabled),
            })),
          bellManagedByYaml ? h('p', { className: 'dn-note' }, t('managedByYaml')) : null))
    }

    function ChannelDetailView({ ctx, controller, state, t }) {
      const data = state.channel
      const type = state.view.type
      const [drafts, setDrafts] = useState({ outbound: {}, inbound: {} })
      const [dirty, setDirty] = useState({ outbound: new Set(), inbound: new Set() })
      const dirtyRef = useRef(dirty)
      const revisions = useRef({ outbound: null, inbound: null })
      const [testResult, setTestResult] = useState(null)
      useEffect(() => { void controller.loadChannel(type).catch(error => controller.reportError(error)) }, [type])
      useEffect(() => {
        const channel = data?.channel
        if (!channel) return
        for (const direction of ['outbound', 'inbound']) {
          const section = direction === 'outbound' ? channel.notify : channel.control
          const nextRevision = section?.configRevision ?? null
          if (revisions.current[direction] === nextRevision) continue
          revisions.current[direction] = nextRevision
          setDrafts(current => {
            const next = { ...current, [direction]: { ...current[direction] } }
            for (const [key, value] of Object.entries(section?.editableValues ?? {})) {
              if (!dirtyRef.current[direction].has(key)) next[direction][key] = value
            }
            return next
          })
        }
      }, [data?.channel?.notify?.configRevision, data?.channel?.control?.configRevision])

      const channel = data?.channel
      if (!channel) return h('div', { className: 'dn-page' }, h(PageHead, { title: type }), h('p', null, t('loading')))

      function Direction({ direction, section }) {
        if (!section) return null
        const fields = section.fields ?? {}
        const patch = drafts[direction] ?? {}
        const setField = (key, value) => {
          setDirty(current => {
            const set = new Set(current[direction]); set.add(key)
            const next = { ...current, [direction]: set }
            dirtyRef.current = next
            return next
          })
          setDrafts(current => ({ ...current, [direction]: { ...current[direction], [key]: value } }))
        }
        const save = async () => {
          const payload = {}
          for (const key of dirty[direction]) payload[key] = patch[key]
          if (Object.keys(payload).length === 0) return
          try {
            await controller.saveChannel(type, direction, payload)
            // Secret values are write-only. A successful save must evict the submitted
            // plaintext from React state; the refreshed projection only carries
            // configured=true and must never rehydrate an old secret.
            setDrafts(current => {
              const nextDirection = { ...current[direction] }
              for (const key of Object.keys(payload)) {
                if (fields[key]?.secret === true) delete nextDirection[key]
              }
              return { ...current, [direction]: nextDirection }
            })
            setDirty(current => {
              const next = { ...current, [direction]: new Set() }
              dirtyRef.current = next
              return next
            })
          } catch (error) {
            controller.reportError(error)
          }
        }
        return h(Section, { title: direction === 'outbound' ? t('notify') : t('control') },
          ...Object.entries(fields).map(([key, meta]) =>
            h('label', { className: 'dn-field', key },
              h('span', null, resolveText(ctx, meta?.label) || key),
              h('input', {
                type: meta?.secret === true ? 'password' : 'text',
                value: patch[key] ?? '',
                placeholder: meta?.secret === true && meta?.configured === true ? t('configured') : '',
                onChange: event => setField(key, event.target.value),
              }),
              meta?.description ? h('small', null, resolveText(ctx, meta.description)) : null)),
          h('div', { className: 'dn-formActions' },
            h(Button, { kind: 'primary', disabled: dirty[direction].size === 0, onClick: () => void save() }, t('save')),
            direction === 'outbound'
              ? h(Button, {
                  disabled: state.busy[`test:${type}`] === true,
                  onClick: () => void controller.testChannel(type).then(setTestResult).catch(error => {
                    controller.reportError(error)
                    setTestResult({ delivered: false, detail: { en: String(error?.message ?? ''), zh: String(error?.message ?? '') } })
                  }),
                }, state.busy[`test:${type}`] === true ? t('testing') : t('test')) : null),
          h('p', { className: 'dn-rowMeta' }, section.applyMode === 'hot' ? t('applyHot') : section.applyMode === 'restart' ? t('applyRestart') : ''),
          direction === 'inbound' && section.applyMode === 'restart' ? h('p', { className: 'dn-note' }, t('inboundRestartHint')) : null,
          direction === 'outbound' && testResult
            ? h('p', { className: testResult.status === 'delivered' || testResult.status === 'accepted' || testResult.delivered === true ? 'dn-successText' : 'dn-error' },
                testResult.status === 'delivered' || testResult.delivered === true
                  ? t('testDelivered')
                  : testResult.status === 'accepted'
                    ? `${t('testAccepted')}${testResult.providerDetail ? ` · ${resolveText(ctx, testResult.providerDetail)}` : ''}`
                    : `${t('testFailed')}${testResult.detail ? ` · ${resolveText(ctx, testResult.detail)}` : ''}`)
            : null)
      }

      const health = channel.health ?? {}
      return h('div', { className: 'dn-page' },
        h('div', { className: 'dn-detailBack' },
          h('button', { className: 'dn-link', onClick: () => controller.navigate({ kind: 'channels' }) }, `← ${t('back')}`)),
        h(PageHead, { title: resolveText(ctx, channel.label) || type }),
        h(ErrorNotice, { error: state.error, t, onRetry: () => void controller.loadChannel(type).catch(error => controller.reportError(error)) }),
        h(Direction, { direction: 'outbound', section: channel.notify }),
        h(Direction, { direction: 'inbound', section: channel.control }),
        h(Section, { title: t('recent20') },
          h('div', { className: 'dn-healthGrid' },
            h('span', null, `${Number(health.delivered ?? 0)} ${t('delivered')}`),
            h('span', null, `${Number(health.skipped ?? 0)} ${t('skipped')}`),
            h('span', null, `${Number(health.failed ?? 0)} ${t('failed')}`)),
          health.lastSuccessAt ? h('p', { className: 'dn-rowMeta' }, `${t('lastSuccess')} · ${resolveText(ctx, health.lastSuccessText) || health.lastSuccessAt}`) : null,
          health.lastFailureAt ? h('p', { className: 'dn-rowMeta' }, `${t('lastFailure')} · ${resolveText(ctx, health.lastFailureText) || health.lastFailureAt}`) : null,
          health.lastFailureReason ? h('p', { className: 'dn-rowMeta' }, `${t('reason')} · ${resolveText(ctx, health.lastFailureReason)}`) : null))
    }

    function TasksView({ ctx, controller, state, t }) {
      useEffect(() => { void controller.loadTasks().catch(error => controller.reportError(error)) }, [])
      return h('div', { className: 'dn-page' },
        h('div', { className: 'dn-detailBack' }, h('button', { className: 'dn-link', onClick: () => controller.navigate({ kind: 'home' }) }, `← ${t('back')}`)),
        h(PageHead, { title: t('tasks') }),
        h('div', { className: 'dn-list' },
          ...(state.tasks?.tasks?.length ? state.tasks.tasks.map(task => h(TaskRow, { key: task.taskRef, ctx, task })) : [h('p', { className: 'dn-empty', key: 'empty' }, t('noTasks'))])))
    }

    function ActivityView({ ctx, controller, state, t }) {
      useEffect(() => { void controller.loadActivity().catch(error => controller.reportError(error)) }, [])
      return h('div', { className: 'dn-page' },
        h('div', { className: 'dn-detailBack' }, h('button', { className: 'dn-link', onClick: () => controller.navigate({ kind: 'home' }) }, `← ${t('back')}`)),
        h(PageHead, { title: t('activity') }),
        h('div', { className: 'dn-list' },
          ...(state.activity?.items?.length ? state.activity.items.map(item => h(ActivityRow, { key: item.id, ctx, item })) : [h('p', { className: 'dn-empty', key: 'empty' }, t('noActivity'))])))
    }

    function MainPanel({ controller, ctx }) {
      const state = useController(controller)
      const t = useT(ctx)
      useEffect(() => { controller.startWait() }, [])
      let view
      if (state.view.kind === 'channels') view = h(ChannelsView, { ctx, controller, state, t })
      else if (state.view.kind === 'channel') view = h(ChannelDetailView, { key: state.view.type, ctx, controller, state, t })
      else if (state.view.kind === 'local') view = h(LocalView, { ctx, controller, state, t })
      else if (state.view.kind === 'tasks') view = h(TasksView, { ctx, controller, state, t })
      else if (state.view.kind === 'activity') view = h(ActivityView, { ctx, controller, state, t })
      else view = h(HomeView, { ctx, controller, state, t })
      return h('div', { className: 'dn-scroll', key: `${state.view.kind}:${state.view.type ?? ''}` },
        view)
    }

    function NotificationOverlay({ ctx, controller }) {
      const state = useController(controller)
      useT(ctx)
      useEffect(() => {
        void controller.loadNotifications({ baseline: true }).catch(() => {})
        controller.startWait()
      }, [controller])
      const [, updateFocus] = useState(0)
      useEffect(() => {
        const update = () => updateFocus(value => value + 1)
        window.addEventListener?.('focus', update)
        window.addEventListener?.('blur', update)
        document.addEventListener?.('visibilitychange', update)
        return () => { window.removeEventListener?.('focus', update); window.removeEventListener?.('blur', update); document.removeEventListener?.('visibilitychange', update) }
      }, [])
      const options = overlayOptions(state.notifications?.settings?.overlay)
      const rows = (state.notices ?? []).filter(row => allowsOverlay(row.mode))
      if (!rows.length) return null
      return h('section', { className: 'dn-noticeViewport', 'data-position': options.position, 'data-direction': options.stackDirection, 'aria-label': noticeText(ctx, 'notifications'), 'aria-live': 'polite' },
        ...rows.map(row => h(NotificationCard, { key: `${state.notifications?.epoch}:${row.id}`, ctx, controller, row, options, minutes: state.notifications?.settings?.muteMinutes ?? [5, 10, 15, 30, 'always'], busy: state.busy.notifications === true })))
    }
    function NotificationCard({ ctx, controller, row, options, minutes, busy }) {
      const [hovered, setHovered] = useState(false)
      const [focused, setFocused] = useState(false)
      const [menuOpen, setMenuOpen] = useState(false)
      const [actionError, setActionError] = useState(null)
      const [actionPending, setActionPending] = useState(false)
      const errorText = resolveText(ctx, { en: 'Action failed. Please retry or open Notify & Control.', zh: '操作失败，请重试或打开“通知与控制”。' })
      const openSession = () => {
        setActionError(null)
        try { if (controller.openNotice(row) === false) setActionError(errorText) }
        catch { setActionError(errorText) }
      }
      const muteSession = async value => {
        setActionError(null)
        setActionPending(true)
        try { await controller.muteSession(row.sessionId, value) }
        catch { setActionError(errorText) }
        finally { setActionPending(false) }
      }
      const interacting = hovered || focused || menuOpen || actionPending || actionError !== null
      useEffect(() => {
        if (interacting) return
        const timer = setTimeout(() => controller.dismissNotice(row.id), 8000)
        return () => clearTimeout(timer)
      }, [row.id, interacting, controller])
      return h('article', {
        className: 'dn-notice', 'data-animation': options.animation,
        onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false),
        onFocus: () => setFocused(true),
        onBlur: event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) },
      },
      h('button', { type: 'button', className: 'dn-noticeOpen', disabled: !row.sessionId, 'aria-label': `${noticeText(ctx, 'open')}: ${row.sessionTitle || row.sessionId || ''} — ${resolveText(ctx, row.title)}`, 'aria-describedby': `dn-notice-body-${row.id}`, onClick: openSession },
        h('small', null, row.sessionTitle || row.sessionId || ''), h('strong', null, resolveText(ctx, row.title)), h('span', { id: `dn-notice-body-${row.id}` }, resolveText(ctx, row.body))),
      h('div', { className: 'dn-noticeActions' },
        row.sessionId ? h('details', { onToggle: event => setMenuOpen(event.currentTarget.open) },
          h('summary', { 'aria-label': noticeText(ctx, 'mute') }, noticeText(ctx, 'mute')),
          h('div', { className: 'dn-muteChoices' }, ...minutes.map(value => h('button', { key: value, type: 'button', disabled: busy || actionPending, onClick: () => muteSession(value) }, value === 'always' ? noticeText(ctx, 'forever') : `${value} min`)))) : null,
        h('button', { type: 'button', className: 'dn-toastClose', 'aria-label': noticeText(ctx, 'close'), onClick: () => controller.dismissNotice(row.id) }, '×')),
        actionError ? h('p', { className: 'dn-error', role: 'alert' }, actionError) : null)
    }

    function NotificationSettings({ ctx, controller, state }) {
      useEffect(() => { void controller.loadNotifications().catch(error => controller.reportError(error)) }, [controller])
      const data = state.notifications
      const [durationDraft, setDurationDraft] = useState(null)
      const [durationError, setDurationError] = useState(null)
      const label = key => noticeText(ctx, key)
      if (!data?.settings) return h('p', { className: 'dn-note' }, label('unavailable'))
      const settings = data.settings
      const options = overlayOptions(settings.overlay)
      const busy = state.busy.notifications === true
      const save = patch => void controller.saveNotifications(patch).catch(error => controller.reportError(error))
      const select = (key, value, values, onChange) => h('label', { className: 'dn-field', key }, h('span', null, label(key)), h('select', { value, disabled: busy, onChange: event => onChange(event.target.value) }, ...values.map(option => h('option', { key: option, value: option }, label(option)))))
      return h('div', null,
        h(Section, { title: label('overlay') },
          select('position', options.position, OVERLAY_POSITIONS, value => save({ overlay: { position: value } })),
          select('animation', options.animation, OVERLAY_ANIMATIONS, value => save({ overlay: { animation: value } })),
          h('div', { className: 'dn-switchRow' }, label('stack'), switchButton({ checked: options.stack, disabled: busy, label: label('stack'), onToggle: () => save({ overlay: { stack: !options.stack } }) })),
          select('stackDirection', options.stackDirection, ['down', 'up'], value => save({ overlay: { stackDirection: value } }))),
        h(Section, { title: label('categories') }, h('div', { className: 'dn-matrixScroll' }, h('table', { className: 'dn-deliveryMatrix' },
          h('thead', null, h('tr', null, h('th', null, ''), ...['overlay', 'system', 'remote'].map(destination => h('th', { key: destination, scope: 'col' }, label(destination))))),
          h('tbody', null, ...Object.entries(settings.rules ?? {}).map(([category, rule]) => h('tr', { key: category }, h('th', { scope: 'row' }, label(category)), ...['overlay', 'system', 'remote'].map(destination => h('td', { key: destination }, h('select', { 'aria-label': `${label(category)}: ${label(destination)}`, value: rule[destination], disabled: busy, onChange: event => save({ rules: { [category]: { [destination]: event.target.value } } }) }, ...(destination === 'remote' && !['session.approval', 'session.survey'].includes(category) ? ['default', 'always', 'focused', 'away', 'never'] : ['always', 'focused', 'away', 'never']).map(mode => h('option', { key: mode, value: mode }, label(mode)))))))))))),
        h(Section, { title: label('muted') },
          h('label', { className: 'dn-field' }, label('muteMinutes'), h('input', { value: durationDraft ?? settings.muteMinutes.join(', '), disabled: busy, onChange: event => setDurationDraft(event.target.value) })),
          h(Button, { disabled: busy || durationDraft === null, onClick: () => {
            const values = durationDraft.split(',').map(value => value.trim()).map(value => value === 'always' ? value : Number(value))
            if (!values.length || values.length > 8 || new Set(values).size !== values.length || values.some(value => value !== 'always' && (!Number.isInteger(value) || value < 1 || value > 10080))) { setDurationError(resolveText(ctx, { en: 'Enter 1–8 unique durations separated by commas: whole minutes from 1 to 10080, or always. Example: 5, 30, always.', zh: '请输入 1–8 个不重复档位，以逗号分隔：1–10080 的整数分钟，或 always（永久）。例如：5, 30, always。' })); return }
            setDurationError(null)
            void controller.saveNotifications({ muteMinutes: values }).then(() => setDurationDraft(null)).catch(error => controller.reportError(error))
          } }, resolveText(ctx, { en: 'Save durations', zh: '保存档位' })),
          durationError ? h('p', { className: 'dn-error', role: 'alert' }, durationError) : null,
          ...(data.muted?.length ? data.muted.map(row => h('div', { key: row.sessionId, className: 'dn-row' }, h('span', { className: 'dn-rowMain' }, row.sessionTitle || row.sessionId, h('small', null, row.until === null ? label('forever') : `${label('until')} ${new Date(row.until).toLocaleString()}`)), h(Button, { disabled: busy, onClick: () => void controller.muteSession(row.sessionId, null).catch(error => controller.reportError(error)) }, label('unmute')))) : [h('p', { className: 'dn-note', key: 'empty' }, label('noneMuted'))])))
    }

    function SidebarIcon({ size = 18, active = false }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 20 20', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.45, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, 'data-active': active ? 'true' : 'false',
      },
      h('circle', { cx: 10, cy: 12.5, r: 1.2, fill: 'currentColor', stroke: 'none' }),
      h('path', { d: 'M6.8 10.8a4.2 4.2 0 0 1 6.4 0' }),
      h('path', { d: 'M4.5 8.6a7.2 7.2 0 0 1 11 0' }))
    }

    function PluginConfig({ controller, ctx, view }) {
      const state = useController(controller)
      const t = useT(ctx)
      useEffect(() => { if (view === 'page') void controller.loadHome().catch(error => controller.reportError(error)) }, [view])
      if (view !== 'page') return null
      const ready = (state.home?.channels ?? []).some(channel => channel?.notify?.configured === true)
      return h('div', { className: 'dn-pluginConfig' },
        h('strong', null, ready ? t('pluginReady') : t('noChannels')),
        h('p', null, ready ? resolveText(ctx, state.home?.summary?.detail) : t('noChannelsHint')),
        h('div', { className: 'dn-formActions' },
          h(Button, {
            kind: 'primary',
            onClick: () => {
              try { ctx.layout.selectPanel(PANEL_ID) } catch (error) { controller.reportError(error) }
              controller.navigate({ kind: ready ? 'home' : 'channels', setup: !ready })
            },
          }, ready ? t('openControl') : t('setupFirst'))),
        h('p', { className: 'dn-note' }, t('pluginAdvanced')))
    }

    function Activation({ onDismiss, onOpenDetails, ctx }) {
      const t = useT(ctx)
      return h('div', { className: 'dn-activation' },
        h('strong', null, t('setupActivationTitle')),
        h('p', null, t('setupActivationBody')),
        h('div', { className: 'dn-formActions' },
          h(Button, { onClick: onDismiss }, t('later')),
          h(Button, { kind: 'primary', onClick: onOpenDetails }, t('startSetup'))))
    }

    const CSS = `
      .dn-noticeViewport{position:absolute;z-index:30;top:var(--dsh-frame-overlay-top,20px);right:20px;width:min(380px,calc(100% - 40px));max-height:calc(100% - var(--dsh-frame-overlay-top,20px) - 20px);overflow:auto;display:flex;flex-direction:column;gap:8px;pointer-events:none;color:var(--dsw-alias-label-primary);-webkit-app-region:no-drag}
      .dn-noticeViewport[data-position^="bottom"]{top:auto;bottom:20px}.dn-noticeViewport[data-position$="left"]{right:auto;left:20px}.dn-noticeViewport[data-position$="center"]{right:auto;left:50%;transform:translateX(-50%)}.dn-noticeViewport[data-direction="up"]{flex-direction:column-reverse}
      .dn-notice{pointer-events:auto;flex-shrink:0;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);box-shadow:0 8px 24px rgba(0,0,0,.16);padding:12px;animation:dnNoticeIn .18s ease-out;--dn-enter-x:0px;--dn-enter-y:-10px;-webkit-app-region:no-drag}.dn-notice[data-animation="up"]{--dn-enter-y:10px}.dn-notice[data-animation="left"]{--dn-enter-x:12px;--dn-enter-y:0px}.dn-notice[data-animation="right"]{--dn-enter-x:-12px;--dn-enter-y:0px}.dn-notice[data-animation="fade"]{--dn-enter-y:0px}.dn-notice[data-animation="none"]{animation:none}.dn-noticeOpen{width:100%;border:0;padding:0;background:transparent;color:inherit;text-align:left;cursor:pointer;display:flex;flex-direction:column;gap:4px;font:inherit}.dn-noticeOpen strong{font-size:14px;font-weight:500}.dn-noticeOpen small,.dn-noticeOpen span{color:var(--dsw-alias-label-secondary);font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}.dn-noticeActions{display:flex;justify-content:space-between;align-items:start;margin-top:8px;font-size:12px}.dn-noticeActions summary{cursor:pointer}.dn-muteChoices{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}.dn-muteChoices button{background:var(--dsw-alias-bg-base);color:inherit;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);padding:5px;cursor:pointer}.dn-matrixScroll{overflow-x:auto}.dn-deliveryMatrix{width:100%;border-collapse:collapse;font-size:12px}.dn-deliveryMatrix th,.dn-deliveryMatrix td{text-align:left;padding:6px}.dn-field select,.dn-deliveryMatrix select{max-width:100%;background:var(--dsw-alias-bg-layer-1);color:inherit;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);padding:5px}.dn-notice button:focus-visible,.dn-notice summary:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}@keyframes dnNoticeIn{from{opacity:0;transform:translate(var(--dn-enter-x),var(--dn-enter-y))}to{opacity:1;transform:translate(0,0)}}@media(prefers-reduced-motion:reduce){.dn-notice{animation:none}}
      .dn-page{box-sizing:border-box;max-width:960px;margin:0 auto;padding:28px clamp(24px,4vw,48px) 48px;color:var(--dsw-alias-label-primary);font-family:inherit}
      .dn-scroll{box-sizing:border-box;flex:1 1 auto;width:100%;height:100%;max-height:100%;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain}
      .dn-shell{position:relative;box-sizing:border-box;width:100%;height:100%;min-height:0;display:flex;flex-direction:column}.dn-toastClose{border:0;background:transparent;color:var(--dsw-alias-label-secondary);font-size:18px;line-height:18px;padding:0 2px;cursor:pointer}.dn-pageHead{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;margin:0 0 28px}
      .dn-pageTitle{margin:0;font-size:20px;line-height:28px;font-weight:500}
      .dn-pageIntro{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
      .dn-pageActions,.dn-formActions,.dn-questionActions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
      .dn-section{margin-top:32px}.dn-sectionHead{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
      .dn-sectionTitle{margin:0;font-size:14px;line-height:22px;font-weight:500}
      .dn-list{display:flex;flex-direction:column;gap:2px}
      .dn-row{display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 10px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:inherit;text-align:left}
      .dn-rowButton{width:100%;cursor:pointer}.dn-rowButton:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dn-rowMain{min-width:0;flex:1;display:flex;flex-direction:column}.dn-rowTitle{font-size:14px;line-height:20px;font-weight:500}
      .dn-rowMeta{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}.dn-rowAside{display:flex;flex-direction:column;align-items:flex-end;gap:2px}
      .dn-link{border:0;background:transparent;color:var(--dsw-alias-state-business-primary);font:inherit;font-size:13px;cursor:pointer;padding:2px 0}
      .dn-button{min-height:30px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:5px 10px;font:inherit;font-size:13px;cursor:pointer}
      .dn-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.dn-button:disabled{opacity:.5;cursor:default}
      .dn-button--primary{border-color:transparent;background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-bg-base)}
      .dn-statusLine{display:flex;gap:10px;align-items:flex-start;padding:10px 0}.dn-statusLine>div{display:flex;flex-direction:column}
      .dn-statusLine strong{font-size:14px;line-height:20px;font-weight:500}.dn-statusLine span{font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
      .dn-statusLine--error strong{color:var(--dsw-alias-state-error-primary)}
      .dn-stateDot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-label-tertiary);display:inline-block;flex:0 0 auto;margin-top:6px}
      .dn-stateDot--done{background:var(--dsw-alias-state-success-primary)}.dn-stateDot--warn{background:var(--dsw-alias-state-warn-primary)}.dn-stateDot--error{background:var(--dsw-alias-state-error-primary)}
      .dn-stateDot--ongoing{background:var(--dsw-alias-state-business-primary);animation:dnPulse 1.3s ease-in-out infinite}
      .dn-stateText{flex-direction:row;align-items:center;gap:7px}.dn-stateText .dn-stateDot{margin-top:0}
      .dn-question,.dn-setupCard,.dn-activation{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);padding:16px}
      .dn-question{display:flex;gap:12px}.dn-questionMark{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:var(--dsw-alias-bg-layer-2)}
      .dn-questionBody{flex:1;display:flex;flex-direction:column;gap:6px}.dn-options{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px}
      .dn-consentRefresh{min-height:44px}.dn-consentRefresh[aria-disabled=true]{opacity:.5;cursor:default}
      .dn-consentCard{margin-top:8px;overflow-wrap:anywhere}.dn-consentCard .dn-questionBody{min-width:0}
      .dn-consentCode{margin:4px 0;padding:8px;max-height:180px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--dsw-alias-bg-layer-2);border-radius:var(--dsw-radius-md)}
      .dn-consentFeedback{display:flex;flex-direction:column;gap:4px}.dn-consentFeedback textarea{box-sizing:border-box;width:100%;padding:8px;resize:vertical;font:inherit;color:inherit;background:var(--dsw-alias-bg-layer-2);border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md)}
      .dn-option{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:inherit;border-radius:var(--dsw-radius-md);padding:6px 10px;cursor:pointer}
      .dn-option.is-selected{border-color:var(--dsw-alias-state-business-primary)}
      .dn-switchRow{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:52px;padding:8px 0}
      .dn-switch{position:relative;flex:0 0 auto;width:36px;height:20px;border:.5px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-2);padding:0;cursor:pointer;transition:background .16s ease}
      .dn-switch[aria-checked="true"]{border-color:transparent;background:var(--dsw-alias-state-business-primary)}
      .dn-switch:disabled{opacity:.5;cursor:default}
      .dn-switch:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
      .dn-switchThumb{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--dsw-alias-bg-base);transition:transform .16s ease}
      .dn-switch[aria-checked="true"] .dn-switchThumb{transform:translateX(16px)}
      .dn-platformLine{display:flex;gap:8px;align-items:flex-start;margin:0 0 8px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
      .dn-soundRow{display:flex;flex-direction:column;gap:6px;margin:16px 0 4px}.dn-fieldLabel{font-size:13px;line-height:20px;font-weight:500}
      .dn-radioGroup{display:flex;gap:6px;flex-wrap:wrap}.dn-radioGroup .dn-option:disabled{opacity:.5;cursor:default}
      .dn-channelGlyph{width:36px;height:36px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);display:grid;place-items:center;font-size:11px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1)}
      .dn-empty,.dn-note{font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);margin:8px 0}
      .dn-emptyState{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:12px 0}.dn-emptyState span{color:var(--dsw-alias-label-secondary);font-size:13px}
      .dn-detailBack{margin-bottom:12px}.dn-field{display:flex;flex-direction:column;gap:5px;margin:12px 0;font-size:13px}
      .dn-field input{box-sizing:border-box;width:100%;max-width:560px;height:34px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:7px 10px;font:inherit}
      .dn-field small{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
      .dn-error{color:var(--dsw-alias-state-error-primary);font-size:13px;line-height:20px}.dn-successText,.dn-success{color:var(--dsw-alias-state-success-primary);font-size:13px}
      .dn-success{display:flex;gap:12px;align-items:center;justify-content:space-between;margin-top:12px}
      .dn-inlineStatus{display:flex;gap:8px;align-items:center;font-size:13px}.dn-inlineStatus .dn-stateDot{margin-top:0}
      .dn-channelPicker{display:flex;flex-direction:column;gap:2px;margin-top:12px}.dn-pickerRow{display:flex;justify-content:space-between;border:0;background:transparent;color:inherit;padding:10px;border-radius:var(--dsw-radius-md);cursor:pointer;text-align:left}.dn-pickerRow:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dn-healthGrid{display:flex;gap:16px;flex-wrap:wrap;font-size:13px}.dn-activityTime{width:48px;color:var(--dsw-alias-label-tertiary);font-size:12px}
      .dn-pluginConfig{display:flex;flex-direction:column;gap:8px;padding:8px 0}.dn-pluginConfig>p,.dn-activation>p{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
      @keyframes dnPulse{0%,100%{opacity:.35}50%{opacity:1}}
      @media(max-width:719px){.dn-page{padding:20px 16px 40px}.dn-pageHead{gap:12px}.dn-row{align-items:flex-start}.dn-rowAside{align-items:flex-start}.dn-options{flex-direction:column}.dn-option{width:100%;text-align:left}}
      @media(prefers-reduced-motion:reduce){.dn-stateDot--ongoing{animation:none}.dn-switch,.dn-switchThumb{transition:none}}
    `

    return {
      inject: ['slots', 'connection', 'locale', 'layout', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-notifier: native locale')
        const style = document.createElement('style')
        style.dataset.plugin = 'dsh-notifier'
        style.textContent = CSS
        document.head.appendChild(style)
        ctx.effect(() => () => { style.remove() }, 'dsh-notifier: native styles')

        const controller = createController(ctx)
        ctx.effect(() => installSessionActivation(controller), 'dsh-notifier: session activation')
        // v0.12.1（P2-11）：页面不可见时停止 surface.wait 与 fallback 刷新，恢复时追一次。
        ctx.effect(() => {
          const page = typeof document === 'object' ? document : null
          if (page === null) return
          const onChange = () => controller.setActive(page.visibilityState !== 'hidden')
          onChange()
          page.addEventListener('visibilitychange', onChange)
          return () => page.removeEventListener('visibilitychange', onChange)
        }, 'dsh-notifier: native visibility')
        // v0.14.2：把窗口可见/焦点作为焦点证据上报给服务端（web 只能给这一种证据；
        // unlock/wake 不伪造，capabilities 显式为 false）。周期性心跳让 focus 证据
        // 保持新鲜；页面隐藏后立即上报 away，服务端随即停止抑制。
        ctx.effect(() => {
          const page = typeof document === 'object' ? document : null
          if (page === null || typeof page.addEventListener !== 'function') return
          const desktop = (() => {
            try { return typeof globalThis === 'object' && globalThis !== null && 'dshDesktop' in globalThis } catch { return false }
          })()
          const send = (extra = {}) => {
            const visible = page.visibilityState !== 'hidden'
            let focused = visible
            try { if (typeof page.hasFocus === 'function') focused = page.hasFocus() === true } catch { /* 焦点探测失败按可见性兜底 */ }
            const woke = desktop && extra.woke === true
            void controller.reportPresence({
              source: desktop ? 'desktop' : 'web',
              visible,
              focused,
              capabilities: { focus: true, unlock: false, wake: woke },
              ...(woke ? { woke: true } : {}),
            })
          }
          // v0.14.2：把窗口可见/焦点作为焦点证据上报给服务端（web 只能给这一种证据；
          // unlock 绝不伪造）。定时器在挂起/冻结期间不触发，恢复后的长间隙只在桌面壳
          // 作为「刚唤醒」证据上报；web 的标签页节流会制造同样的间隙，因此不上报。
          // 周期心跳让 focus 证据保持新鲜；页面隐藏后立即上报 away，服务端随即停止抑制。
          send()
          const view = typeof window === 'object' && window !== null ? window : null
          let lastTick = Date.now()
          const timer = setInterval(() => {
            const nowMs = Date.now()
            const gap = nowMs - lastTick
            lastTick = nowMs
            const woke = desktop && gap > 90_000
            if (page.visibilityState !== 'hidden' || woke) send(woke ? { woke: true } : {})
          }, 60_000)
          const onVisibility = () => send()
          const onFocus = () => send()
          const onBlur = () => send()
          page.addEventListener('visibilitychange', onVisibility)
          if (view !== null && typeof view.addEventListener === 'function') {
            view.addEventListener('focus', onFocus)
            view.addEventListener('blur', onBlur)
          }
          return () => {
            clearInterval(timer)
            page.removeEventListener('visibilitychange', onVisibility)
            try {
              view?.removeEventListener?.('focus', onFocus)
              view?.removeEventListener?.('blur', onBlur)
            } catch { /* 反注册失败不致命 */ }
          }
        }, 'dsh-notifier: presence reporting')
        ctx.effect(() => () => controller.dispose(), 'dsh-notifier: native controller')

        const boundary = child => h(ErrorBoundary, {
          message: resolveText(ctx, { zh: zh.renderFailed, en: en.renderFailed }),
          retry: resolveText(ctx, { zh: zh.retry, en: en.retry }),
        }, child)
        const Overlay = () => boundary(h(NotificationOverlay, { controller, ctx }))
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: 'dsh-notifier.notifications' }, Overlay))
        const Main = () => boundary(h(MainPanel, { controller, ctx }))
        const Config = props => boundary(h(PluginConfig, { ...props, controller, ctx }))
        const ActivationView = props => boundary(h(Activation, { ...props, ctx }))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
        }, Main))
        // label 必须是 thunk：宿主 resolveSlotLabel 只对函数求值（`typeof label === 'function' ? label() : label`），
        // 传普通对象会被原样当 React child 渲染 → "Objects are not valid as a React child"，
        // 直接崩掉整个 sidebar slot（2026-09-25 真机 0.1.7-rc.2 复现：data-slot-error="sidebar"）。
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          label: () => resolveText(ctx, { en: 'Notify & Control', zh: '通知与控制' }),
        }, SidebarIcon))
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: 'dsh-notifier',
        }, Config))
        ctx.slots.inject('plugins.bundle.activation', () => ctx.slots.register({
          name: 'plugins.bundle.activation',
          key: 'dsh-notifier',
        }, ActivationView))
      },
    }
  },
})
