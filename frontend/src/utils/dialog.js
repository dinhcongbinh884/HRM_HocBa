/* Global imperative dialog queue — thay thế toàn bộ window.confirm / window.alert / window.prompt
   bằng Modal đồng bộ theo design system Học Bá HRM.
   Dùng được cả trong React component lẫn module thuần JS (vd utils/printVoucher.js). */

let listener = null;
const queue = [];
let active = null;

function notify() {
  if (listener) listener(active);
}

function next() {
  if (active || queue.length === 0) return;
  active = queue.shift();
  notify();
}

export function subscribeDialog(fn) {
  listener = fn;
  fn(active);
  return () => {
    if (listener === fn) listener = null;
  };
}

export function resolveActiveDialog(value) {
  if (!active) return;
  const cur = active;
  active = null;
  cur.resolve(value);
  notify();
  next();
}

function enqueue(spec) {
  return new Promise((resolve) => {
    queue.push({ ...spec, resolve });
    next();
  });
}

function inferAlertVariant(message) {
  const s = String(message || '').toLowerCase();
  if (
    s.startsWith('lỗi') ||
    s.includes('thất bại') ||
    s.includes('không thể') ||
    s.includes('không lưu được') ||
    s.includes('không thực hiện được') ||
    s.includes('không chuyển được') ||
    s.includes('không xoá được') ||
    s.includes('không xóa được') ||
    s.includes('không tạo được') ||
    s.includes('không đổi được')
  ) {
    return 'error';
  }
  if (
    s.startsWith('🎉') ||
    s.startsWith('✅') ||
    s.startsWith('đã ') ||
    s.includes('thành công') ||
    s.includes('hoàn tất')
  ) {
    return 'success';
  }
  if (s.includes('vui lòng') || s.includes('tối đa') || s.includes('phải lớn hơn')) {
    return 'warning';
  }
  return 'info';
}

function inferDanger(message) {
  const s = String(message || '').toLowerCase();
  return /\b(xóa|xoá|huỷ|hủy|gỡ|ẩn|từ chối)\b/.test(s);
}

/**
 * Thay thế window.confirm — trả về Promise<boolean>.
 */
export function uiConfirm(message, opts = {}) {
  const danger = opts.danger !== undefined ? opts.danger : inferDanger(message);
  return enqueue({
    type: 'confirm',
    title: opts.title || (danger ? 'Xác nhận thao tác' : 'Xác nhận'),
    message: String(message ?? ''),
    confirmLabel: opts.confirmLabel || 'Xác nhận',
    cancelLabel: opts.cancelLabel || 'Huỷ',
    danger,
    icon: opts.icon || 'alertCircle',
  });
}

/**
 * Thay thế window.alert — trả về Promise<void>.
 */
export function uiAlert(message, opts = {}) {
  const variant = opts.variant || inferAlertVariant(message);
  const defaultTitle =
    variant === 'error'
      ? 'Thông báo lỗi'
      : variant === 'success'
        ? 'Thành công'
        : variant === 'warning'
          ? 'Lưu ý'
          : 'Thông báo';
  return enqueue({
    type: 'alert',
    variant,
    title: opts.title || defaultTitle,
    message: String(message ?? ''),
    okLabel: opts.okLabel || 'Đóng',
    icon: opts.icon || (variant === 'success' ? 'check' : 'alertCircle'),
  });
}

/**
 * Thay thế window.prompt — trả về Promise<string | null>.
 */
export function uiPrompt(message, defaultValue = '', opts = {}) {
  return enqueue({
    type: 'prompt',
    title: opts.title || 'Nhập thông tin',
    message: String(message ?? ''),
    defaultValue: String(defaultValue ?? ''),
    placeholder: opts.placeholder || '',
    confirmLabel: opts.confirmLabel || 'Xác nhận',
    cancelLabel: opts.cancelLabel || 'Huỷ',
    icon: opts.icon || 'edit',
  });
}
