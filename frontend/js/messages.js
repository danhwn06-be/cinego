const ERROR_MESSAGES = {
    EMAIL_TAKEN: 'Email này đã được đăng ký.',
    INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng.',
    TOO_MANY_REQUESTS: 'Bạn thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.',
    UNAUTHENTICATED: 'Vui lòng đăng nhập để tiếp tục.',
    SEATS_UNAVAILABLE: 'Rất tiếc, một số ghế bạn chọn vừa có người khác giữ. Sơ đồ đã được cập nhật, vui lòng chọn lại.',
    INVALID_SEATS: 'Ghế được chọn không hợp lệ',
    SHOWTIME_STARTED: 'Suất chiếu này đã bắt đầu',
    NOT_FOUND: 'Không tìm thấy suất chiều',
}

const FIELD_MESSAGES = {
    email: 'Email không hợp lệ.',
    password: 'Mật khẩu phải có ít nhất 8 kí tự (tối đa 72 byte)',
    displayName: 'Tên hiển thị không được để trống (tối đa 60 kí tự)',
    seatIds: 'Vui lòng chọn từ 1 đến 8 ghế.'
};

export const NETWORK_ERROR_MESSAGE = 'Không kết nối được máy chủ. Vui lòng thử lại.';
const DEFAULT_MESSAGE = 'Đã có lỗi xảy ra. Vui lòng thử lại sau.';

export function messageFor(err) {
    if (err.code === 'VALIDATION_ERROR') {
        const lines = err.fields.map((f) => FIELD_MESSAGES[f]).filter(Boolean);
        return lines.length ? lines.join(' ') : DEFAULT_MESSAGE;
    }
    return ERROR_MESSAGES[err.code] ?? DEFAULT_MESSAGE;
}