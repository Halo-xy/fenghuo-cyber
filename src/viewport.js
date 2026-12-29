/**
 * 手机强制横屏舞台管理与精准坐标映射
 * - 手机/触控设备竖握打开时立刻进入全屏横屏渲染（首帧即横屏，无需等系统旋转）
 * - 旋转手机至原生横屏时自动退出强制旋转，零双重旋转
 * - 统一把浏览器视口坐标与 DOM 边界框映射回舞台本地坐标（触控点选、拖拽、双指缩放、飘资源、新手聚光灯 100% 精准）
 */

export function isMobileLikeDevice() {
  if (typeof window === 'undefined') return false;
  const coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const touch = typeof navigator !== 'undefined' && Number(navigator.maxTouchPoints || 0) > 0;
  const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
  return coarse || touch || /Android|iPhone|iPad|iPod|Mobile|MicroMessenger|QQ/i.test(ua);
}

export function shouldForceLandscape(vw, vh, mobileLike = isMobileLikeDevice()) {
  const w = Number(vw) || 0;
  const h = Number(vh) || 0;
  return Boolean(mobileLike && w > 0 && h > w * 1.02);
}

export function isForceLandscape() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('force-landscape');
}

/**
 * 判断当前是否聚焦在文本输入框（防止手机弹出软键盘导致 innerHeight 骤缩误触发横竖屏翻转）
 */
export function isTextInputFocused() {
  if (typeof document === 'undefined') return false;
  const ae = document.activeElement;
  if (!ae) return false;
  const tag = String(ae.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const type = String(ae.type || 'text').toLowerCase();
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file'].includes(type);
  }
  return Boolean(ae.isContentEditable);
}

/**
 * 手机竖握强横屏下软键盘弹起紧凑输入态：
 * 旋转 90° 的舞台仍居中在缩小的视口里，把当前可视高度 visH 写入 --kb-visible-w，
 * 让设置/改名/导入弹窗自动收拢在可见带正中，确保标题、完整输入框与确认/取消按钮 100% 落在屏内可点！
 */
export function syncKeyboardCompactInput() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const root = document.documentElement;
  const forced = root.classList.contains('force-landscape');
  const visH = Math.round(window.visualViewport?.height || window.innerHeight || 0);
  const visW = Math.round(window.visualViewport?.width || window.innerWidth || 0);
  const stageW = parseInt(root.style.getPropertyValue('--stage-w'), 10) || visH;
  const compact = Boolean(forced && isTextInputFocused() && visH > 120 && visH < Math.min(560, stageW - 80));
  root.classList.toggle('kb-compact-input', compact);
  if (compact) {
    root.style.setProperty('--kb-visible-w', `${visH}px`);
    root.style.setProperty('--kb-visible-h', `${visH}px`);
    root.style.setProperty('--kb-visible-vw', `${visW}px`);
  } else {
    root.style.removeProperty('--kb-visible-w');
    root.style.removeProperty('--kb-visible-h');
    root.style.removeProperty('--kb-visible-vw');
  }
  return compact;
}

export function syncForceLandscape(opts = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const root = document.documentElement;
  // 软键盘焦点保护：输入部落名或粘贴存档码期间锁定当前 force-landscape 状态与舞台尺寸，不随键盘弹出乱跳，并自动触发紧凑输入浮层
  if (!opts.ignoreInputFocus && isTextInputFocused()) {
    syncKeyboardCompactInput();
    return root.classList.contains('force-landscape');
  }
  const vw = Math.round(window.innerWidth || 0);
  const vh = Math.round(window.innerHeight || 0);
  const force = shouldForceLandscape(vw, vh);
  root.classList.toggle('force-landscape', force);
  if (force) {
    root.style.setProperty('--stage-w', `${vh}px`);
    root.style.setProperty('--stage-h', `${vw}px`);
  } else {
    root.style.removeProperty('--stage-w');
    root.style.removeProperty('--stage-h');
  }
  syncKeyboardCompactInput();
  return force;
}

export function getStageElement() {
  return typeof document !== 'undefined' ? document.getElementById('app') : null;
}

export function getStageSize() {
  const appEl = getStageElement();
  if (appEl && appEl.clientWidth > 0 && appEl.clientHeight > 0) {
    return { width: appEl.clientWidth, height: appEl.clientHeight };
  }
  if (typeof window !== 'undefined') {
    if (isForceLandscape()) {
      return { width: window.innerHeight || 844, height: window.innerWidth || 390 };
    }
    return { width: window.innerWidth || 1280, height: window.innerHeight || 720 };
  }
  return { width: 1280, height: 720 };
}

/**
 * 将浏览器视口点 (clientX, clientY) 映射为舞台/画布内部未旋转坐标 (x, y)
 * 强制横屏采用顺时针旋转 90°：视口右上角对应横屏左上角 (0, 0)
 */
export function mapViewportPointToStage(clientX, clientY, containerRect, forced = isForceLandscape()) {
  const left = Number(containerRect?.left) || 0;
  const top = Number(containerRect?.top) || 0;
  const sx = clientX - left;
  const sy = clientY - top;
  if (!forced) {
    return { x: sx, y: sy };
  }
  const rectW = Number(containerRect?.width) || 0;
  return {
    x: sy,
    y: rectW - sx,
  };
}

/**
 * 将浏览器视口中的 DOM 矩形映射为舞台内部未旋转坐标系矩形
 */
export function mapViewportRectToStage(rect, containerRect, forced = isForceLandscape()) {
  if (!rect) return null;
  const cLeft = Number(containerRect?.left) || 0;
  const cTop = Number(containerRect?.top) || 0;
  if (!forced) {
    return {
      left: rect.left - cLeft,
      top: rect.top - cTop,
      right: rect.right - cLeft,
      bottom: rect.bottom - cTop,
      width: rect.width,
      height: rect.height,
    };
  }
  const cRight = Number.isFinite(containerRect?.right)
    ? containerRect.right
    : cLeft + (Number(containerRect?.width) || 0);
  const left = rect.top - cTop;
  const right = rect.bottom - cTop;
  const top = cRight - rect.right;
  const bottom = cRight - rect.left;
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

/**
 * 在用户手势中静默尝试原生全屏横屏锁定（安卓主流浏览器生效；iOS/微信不支持时静默回退到强制横屏舞台）
 */
export async function tryLockNativeLandscape() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (!isMobileLikeDevice()) return false;
  try {
    const docEl = document.documentElement;
    if (!document.fullscreenElement && docEl.requestFullscreen) {
      await docEl.requestFullscreen({ navigationUI: 'hide' }).catch(() => docEl.requestFullscreen());
    }
  } catch {
    // 非全屏环境安全忽略
  }
  try {
    if (window.screen?.orientation?.lock) {
      await window.screen.orientation.lock('landscape');
      syncForceLandscape();
      return true;
    }
  } catch {
    // iOS Safari / 微信内置浏览器等不支持系统锁屏，保持 CSS 强制横屏即可
  }
  return false;
}
